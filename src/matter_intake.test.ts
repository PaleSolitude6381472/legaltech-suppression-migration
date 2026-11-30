import assert from "node:assert/strict";
import { matterIntake } from "./matter_intake.ts";

const result = matterIntake.safeParse({ matterId: "m-1", clientEmail: "client@example.com", clientName: "Ari", documentName: "retainer", followUpDate: "2026-11-03" });
assert.equal(result.success, true);
assert.equal(matterIntake.safeParse({ matterId: "m-1", clientEmail: "not-an-email", clientName: "Ari", documentName: "retainer", followUpDate: "2026-11-03" }).success, false);
console.log("matter intake boundary: passed");
