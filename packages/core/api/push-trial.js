// PROTOTYPE (#456), never merge. Sends test pushes without a stored key:
// Vercel OIDC token -> Google STS -> service account impersonation -> FCM and Firestore over REST.
import { createHash, randomUUID } from "node:crypto";

const PROJECT = "flaner-v2-dev";
const PROJECT_NUMBER = "199897010532";
const PROVIDER = `//iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/vercel/providers/vercel`;
const SERVICE_ACCOUNT = `push-sender@${PROJECT}.iam.gserviceaccount.com`;
// SHA-256 of the trial key; the key itself stays on the developer's computer and the phone.
const KEY_HASH = "76388ee522250c82fd4874afad2b553df138b2c636b706411acc35054fe06278";
const DOCS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

const bootedAt = Date.now();
let calls = 0;

async function call(url, { token, method = "POST", body } = {}) {
  const res = await fetch(url, {
    method,
    headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw Object.assign(new Error(`${res.status} ${new URL(url).host}`), { detail: json });
  return json;
}

async function googleToken(req, timings) {
  const oidc = req.headers.get("x-vercel-oidc-token");
  if (!oidc) throw new Error("No x-vercel-oidc-token header");
  let t = Date.now();
  const sts = await call("https://sts.googleapis.com/v1/token", {
    body: {
      grantType: "urn:ietf:params:oauth:grant-type:token-exchange",
      requestedTokenType: "urn:ietf:params:oauth:token-type:access_token",
      subjectTokenType: "urn:ietf:params:oauth:token-type:jwt",
      audience: PROVIDER,
      scope: "https://www.googleapis.com/auth/cloud-platform",
      subjectToken: oidc,
    },
  });
  timings.stsMs = Date.now() - t;
  t = Date.now();
  const sa = await call(
    `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${SERVICE_ACCOUNT}:generateAccessToken`,
    { token: sts.access_token, body: { scope: ["https://www.googleapis.com/auth/cloud-platform"] } }
  );
  timings.impersonateMs = Date.now() - t;
  return sa.accessToken;
}

// Every field is stored as a string: enough for a trial.
function save(token, path, data, mustExist) {
  const fields = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, { stringValue: String(v) }]));
  const query = new URLSearchParams(Object.keys(data).map((k) => ["updateMask.fieldPaths", k]));
  if (mustExist) query.set("currentDocument.exists", "true");
  return call(`${DOCS}/${path}?${query}`, { token, method: "PATCH", body: { fields } });
}

async function list(token, collection) {
  const { documents = [] } = await call(`${DOCS}/${collection}?pageSize=300`, { token, method: "GET" });
  return documents.map((d) => ({
    id: d.name.split("/").pop(),
    ...Object.fromEntries(Object.entries(d.fields ?? {}).map(([k, v]) => [k, v.stringValue])),
  }));
}

async function handle(req, input, info) {
  const receivedAt = Date.now();
  const allowed = createHash("sha256").update(String(input.key)).digest("hex") === KEY_HASH;
  // The worker has no key; the random id of an existing send is enough for an ack.
  if (!allowed && input.action !== "ack") return [401, { error: "Wrong trial key" }];

  if (input.action === "whoami") {
    const oidc = req.headers.get("x-vercel-oidc-token");
    const { iss, aud, sub } = oidc ? JSON.parse(Buffer.from(oidc.split(".")[1], "base64url").toString()) : {};
    return [200, { iss, aud, sub }];
  }

  if (input.action === "send" && input.delaySeconds) {
    await new Promise((r) => setTimeout(r, Math.min(Number(input.delaySeconds), 120) * 1000));
  }
  const token = await googleToken(req, info);

  if (input.action === "ack") {
    if (!/^[0-9a-f-]{36}$/.test(input.id)) return [400, { error: "Bad id" }];
    await save(token, `pushTrialSends/${input.id}`, {
      ackAt: receivedAt, phoneReceivedAt: input.phoneReceivedAt, rawPayload: String(input.raw).slice(0, 1500),
    }, true);
    return [200, { ok: true }];
  }
  if (input.action === "register") {
    await save(token, `pushTrialDevices/${encodeURIComponent(input.fid)}`, { label: input.label, seenAt: receivedAt });
    return [200, { ok: true }];
  }
  if (input.action === "results") {
    return [200, { devices: await list(token, "pushTrialDevices"), sends: await list(token, "pushTrialSends") }];
  }
  if (input.action === "send") {
    const id = randomUUID();
    const sentAt = Date.now();
    const data = { id, sentAt: String(sentAt), title: input.title, body: input.body, tag: input.tag ?? id };
    let fcm;
    try {
      fcm = await call(`https://fcm.googleapis.com/v1/projects/${PROJECT}/messages:send`, {
        token,
        body: { message: { fid: input.fid, data, webpush: { headers: { Urgency: "high", TTL: "86400" } } } },
      });
    } catch (e) {
      fcm = { failed: e.message, detail: e.detail };
    }
    info.fcmMs = Date.now() - sentAt;
    await save(token, `pushTrialSends/${id}`, {
      sentAt, fid: input.fid, scenario: input.scenario ?? "", fcm: JSON.stringify(fcm), info: JSON.stringify(info),
    });
    return [fcm.failed ? 502 : 200, { id, fcm }];
  }
  return [400, { error: "Unknown action" }];
}

export async function POST(req) {
  const start = Date.now();
  const info = { cold: calls++ === 0, instanceAgeMs: start - bootedAt, region: process.env.VERCEL_REGION };
  let status, body;
  try {
    [status, body] = await handle(req, await req.json(), info);
  } catch (e) {
    [status, body] = [500, { error: e.message, detail: e.detail }];
  }
  return Response.json({ ...body, info: { ...info, totalMs: Date.now() - start } }, { status });
}
