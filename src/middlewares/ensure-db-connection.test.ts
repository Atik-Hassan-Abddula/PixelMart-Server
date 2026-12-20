import test from "node:test";
import assert from "node:assert/strict";
import { createEnsureDbConnectionMiddleware } from "./ensure-db-connection.js";

function makeRes() {
  return {} as any;
}

test("ensureDbConnection middleware waits for DB init and calls next on success", async () => {
  let connected = false;
  let nextCalled = 0;
  const mw = createEnsureDbConnectionMiddleware({
    connect: async () => { connected = true; },
  });
  await mw({} as any, makeRes(), ((err?: unknown) => { if (err) throw err; nextCalled++; }) as any);
  assert.equal(connected, true);
  assert.equal(nextCalled, 1);
});

test("ensureDbConnection middleware does not call downstream on failure and forwards controlled error", async () => {
  let nextErr: any = null;
  const mw = createEnsureDbConnectionMiddleware({
    connect: async () => { throw new Error("MongoDB connection failed."); },
  });
  await mw({} as any, makeRes(), ((err?: unknown) => { nextErr = err; }) as any);
  assert.ok(nextErr);
  assert.equal(nextErr.statusCode, 503);
  assert.equal(nextErr.message, "Database service is temporarily unavailable.");
});
