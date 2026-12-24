import { randomUUID } from "node:crypto";
import { vi } from "vitest";

// No unit spec signs in to Firebase, so the real endpoint would report "signed out" and lock every unlocked test budget.
// A spec about sign-out or a user change drives the listener passed to this mock itself.
vi.mock("./src/api/auth", () => ({ onSignedInUserChange: vi.fn(() => () => {}) }));

// Node's BroadcastChannel reaches every worker thread: keep "Lock budget" in one spec file from locking the others
const file = randomUUID();
globalThis.BroadcastChannel = class extends BroadcastChannel {
  constructor(name: string) {
    super(`${name}:${file}`);
  }
};
