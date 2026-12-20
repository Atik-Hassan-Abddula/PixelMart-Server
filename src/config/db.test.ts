import test from "node:test";
import assert from "node:assert/strict";
import { connectDB, resetMongoConnectionStateForTests, type MongoConnectDeps } from "./db.js";

function makeDeps(overrides: Partial<MongoConnectDeps> & { state?: { readyState: number; name?: string } } = {}) {
  const state = overrides.state ?? { readyState: 0, name: "pixelmart" };
  let connectCalls = 0;
  let disconnectCalls = 0;
  const deps: MongoConnectDeps = {
    connect: async () => {
      connectCalls += 1;
      state.readyState = 1;
    },
    disconnect: async () => {
      disconnectCalls += 1;
      state.readyState = 0;
    },
    getReadyState: () => state.readyState,
    getDbName: () => state.name,
    getConnectionConfig: () => ({ mode: "normal", uri: "mongodb://localhost:27017/pixelmart", expectedDbName: "pixelmart" }),
    ...overrides,
  };
  return { deps, state, getConnectCalls: () => connectCalls, getDisconnectCalls: () => disconnectCalls };
}

test("connectDB reuses an already-connected connection", async () => {
  resetMongoConnectionStateForTests();
  const { deps, getConnectCalls } = makeDeps({ state: { readyState: 1, name: "pixelmart" } });
  await connectDB(deps);
  await connectDB(deps);
  assert.equal(getConnectCalls(), 0);
});

test("connectDB shares one in-flight connection attempt for concurrent calls", async () => {
  resetMongoConnectionStateForTests();
  const state = { readyState: 0, name: "pixelmart" };
  let resolveConnect: (() => void) | undefined;
  let connectCalls = 0;
  const deps: MongoConnectDeps = {
    connect: async () => {
      connectCalls += 1;
      await new Promise<void>((resolve) => { resolveConnect = resolve; });
      state.readyState = 1;
    },
    disconnect: async () => { state.readyState = 0; },
    getReadyState: () => state.readyState,
    getDbName: () => state.name,
    getConnectionConfig: () => ({ mode: "normal", uri: "mongodb://localhost:27017/pixelmart", expectedDbName: "pixelmart" }),
  };

  const p1 = connectDB(deps);
  const p2 = connectDB(deps);
  assert.equal(connectCalls, 1);
  if (resolveConnect) resolveConnect();
  await Promise.all([p1, p2]);
  assert.equal(connectCalls, 1);
});

test("connectDB clears failed in-flight promise so later retry can succeed", async () => {
  resetMongoConnectionStateForTests();
  const state = { readyState: 0, name: "pixelmart" };
  let connectCalls = 0;
  const deps: MongoConnectDeps = {
    connect: async () => {
      connectCalls += 1;
      if (connectCalls === 1) {
        throw new Error("temporary failure");
      }
      state.readyState = 1;
    },
    disconnect: async () => { state.readyState = 0; },
    getReadyState: () => state.readyState,
    getDbName: () => state.name,
    getConnectionConfig: () => ({ mode: "normal", uri: "mongodb://localhost:27017/pixelmart", expectedDbName: "pixelmart" }),
  };

  await assert.rejects(() => connectDB(deps), /MongoDB connection failed/);
  assert.equal(state.readyState, 0);
  await connectDB(deps);
  assert.equal(connectCalls, 2);
  assert.equal(state.readyState, 1);
});
