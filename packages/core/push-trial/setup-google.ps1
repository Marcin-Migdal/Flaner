# PROTOTYPE (#456), DEV only. Lets Vercel preview deployments of `flaner` act as push-sender, without a key.
$P = "flaner-v2-dev"; $N = "199897010532"; $TEAM = "marcinmigdals-projects"
$SA = "push-sender@$P.iam.gserviceaccount.com"
function Invoke-Step($Name, [scriptblock]$Command) {
  Write-Host "== $Name"; & $Command
  if ($LASTEXITCODE -ne 0) { Write-Host "FAILED: $Name"; exit 1 }
}
Invoke-Step "enable APIs" { gcloud services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com --project $P }
Invoke-Step "service account" { gcloud iam service-accounts create push-sender --project $P --display-name "Push sender (Vercel, keyless)" }
Invoke-Step "role: only send messages" { gcloud iam roles create pushSender --project $P --title "Push sender" --permissions cloudmessaging.messages.create --stage GA }
Invoke-Step "grant: send messages" { gcloud projects add-iam-policy-binding $P --member "serviceAccount:$SA" --role "projects/$P/roles/pushSender" --condition None --format none }
Invoke-Step "grant: Firestore read and write" { gcloud projects add-iam-policy-binding $P --member "serviceAccount:$SA" --role "roles/datastore.user" --condition None --format none }
Invoke-Step "identity pool" { gcloud iam workload-identity-pools create vercel --project $P --location global --display-name "Vercel" }
Invoke-Step "identity provider" { gcloud iam workload-identity-pools providers create-oidc vercel --project $P --location global --workload-identity-pool vercel --issuer-uri "https://oidc.vercel.com/$TEAM" --allowed-audiences "https://vercel.com/$TEAM" --attribute-mapping "google.subject=assertion.sub" }
Invoke-Step "trust only previews of flaner" { gcloud iam service-accounts add-iam-policy-binding $SA --project $P --role roles/iam.workloadIdentityUser --member "principal://iam.googleapis.com/projects/$N/locations/global/workloadIdentityPools/vercel/subject/owner:${TEAM}:project:flaner:environment:preview" --format none }
Write-Host "DONE"
