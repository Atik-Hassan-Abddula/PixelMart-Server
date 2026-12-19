import test from "node:test";
import assert from "node:assert/strict";
import {
  extractMongoDbNameFromUri,
  resolveMongoConnectionConfig,
  resolvePixelMartDbMode,
} from "./db-safety.js";

test("resolvePixelMartDbMode defaults to normal", () => {
  assert.equal(resolvePixelMartDbMode(undefined), "normal");
  assert.equal(resolvePixelMartDbMode(""), "normal");
  assert.equal(resolvePixelMartDbMode("normal"), "normal");
  assert.equal(resolvePixelMartDbMode("TEST"), "test");
});

test("resolvePixelMartDbMode rejects invalid values", () => {
  assert.throws(() => resolvePixelMartDbMode("production"), /PIXELMART_DB_MODE/);
});

test("normal mode selects MONGODB_URI", () => {
  const resolved = resolveMongoConnectionConfig({
    mode: "normal",
    normalUri: "mongodb://localhost:27017/pixelmart",
    testUri: "mongodb://localhost:27017/pixelmart_test",
  });

  assert.deepEqual(resolved, {
    mode: "normal",
    uri: "mongodb://localhost:27017/pixelmart",
    expectedDbName: null,
  });
});

test("test mode selects MONGODB_URI_TEST", () => {
  const resolved = resolveMongoConnectionConfig({
    mode: "test",
    normalUri: "mongodb://localhost:27017/pixelmart",
    testUri: "mongodb://localhost:27017/pixelmart_test",
  });

  assert.deepEqual(resolved, {
    mode: "test",
    uri: "mongodb://localhost:27017/pixelmart_test",
    expectedDbName: "pixelmart_test",
  });
});

test("test mode rejects missing MONGODB_URI_TEST", () => {
  assert.throws(
    () =>
      resolveMongoConnectionConfig({
        mode: "test",
        normalUri: "mongodb://localhost:27017/pixelmart",
        testUri: "",
      }),
    /MONGODB_URI_TEST is missing/
  );
});

test("test mode accepts pixelmart_test database name", () => {
  const dbName = extractMongoDbNameFromUri("mongodb://localhost:27017/pixelmart_test?retryWrites=true");
  assert.equal(dbName, "pixelmart_test");
});

test("accepts multi-host mongodb:// URI with pixelmart_test database", () => {
  const uri =
    "mongodb://user:example@host1.example.net:27017,host2.example.net:27017,host3.example.net:27017/pixelmart_test?replicaSet=atlas-test-shard-0&ssl=true&authSource=admin&retryWrites=true&w=majority";
  assert.equal(extractMongoDbNameFromUri(uri), "pixelmart_test");

  const resolved = resolveMongoConnectionConfig({
    mode: "test",
    normalUri: "mongodb://localhost:27017/pixelmart",
    testUri: uri,
  });
  assert.equal(resolved.expectedDbName, "pixelmart_test");
});

test("accepts mongodb+srv:// URI with pixelmart_test database", () => {
  const uri = "mongodb+srv://user:example@cluster0.example.mongodb.net/pixelmart_test?retryWrites=true&w=majority";
  assert.equal(extractMongoDbNameFromUri(uri), "pixelmart_test");
});

test("test mode rejects database name pixelmart", () => {
  assert.throws(
    () =>
      resolveMongoConnectionConfig({
        mode: "test",
        normalUri: "mongodb://localhost:27017/pixelmart",
        testUri: "mongodb://localhost:27017/pixelmart",
      }),
    /Refusing to use pixelmart in test mode/
  );
});

test("test mode rejects unexpected database name", () => {
  assert.throws(
    () =>
      resolveMongoConnectionConfig({
        mode: "test",
        normalUri: "mongodb://localhost:27017/pixelmart",
        testUri: "mongodb://localhost:27017/pixelmart_prod",
      }),
    /pixelmart_test only/
  );
});

test("rejects multi-host mongodb:// URI when database name is missing or incorrect", () => {
  const missingName =
    "mongodb://user:example@host1.example.net:27017,host2.example.net:27017,host3.example.net:27017/?ssl=true&authSource=admin";
  assert.equal(extractMongoDbNameFromUri(missingName), null);
  assert.throws(
    () =>
      resolveMongoConnectionConfig({
        mode: "test",
        normalUri: "mongodb://localhost:27017/pixelmart",
        testUri: missingName,
      }),
    /must include an explicit database name/
  );

  const wrongName =
    "mongodb://user:example@host1.example.net:27017,host2.example.net:27017,host3.example.net:27017/pixelmart?ssl=true";
  assert.equal(extractMongoDbNameFromUri(wrongName), "pixelmart");
  assert.throws(
    () =>
      resolveMongoConnectionConfig({
        mode: "test",
        normalUri: "mongodb://localhost:27017/pixelmart",
        testUri: wrongName,
      }),
    /Refusing to use pixelmart in test mode/
  );
});

test("test mode rejects URI without a valid database name", () => {
  assert.throws(
    () =>
      resolveMongoConnectionConfig({
        mode: "test",
        normalUri: "mongodb://localhost:27017/pixelmart",
        testUri: "mongodb://localhost:27017/",
      }),
    /must include an explicit database name/
  );

  assert.throws(
    () =>
      resolveMongoConnectionConfig({
        mode: "test",
        normalUri: "mongodb://localhost:27017/pixelmart",
        testUri: "mongodb://localhost:27017",
      }),
    /must include an explicit database name/
  );
});
