import test from "node:test";
import assert from "node:assert/strict";
import { adminAuditRepository } from "./admin-audit.repository.js";

test("adminAuditRepository exposes append-only create (no update/delete methods)", () => {
  assert.deepEqual(Object.keys(adminAuditRepository).sort(), ["create"]);
  assert.equal("update" in adminAuditRepository, false);
  assert.equal("delete" in adminAuditRepository, false);
  assert.equal("remove" in adminAuditRepository, false);
  assert.equal("findByIdAndUpdate" in adminAuditRepository, false);
});
