export type PixelMartDbMode = "normal" | "test";

export const NORMAL_DB_NAME = "pixelmart";
export const TEST_DB_NAME = "pixelmart_test";

export type ResolveMongoUriInput = {
  mode: unknown;
  normalUri: string | undefined;
  testUri: string | undefined;
};

export type ResolvedMongoConnection = {
  mode: PixelMartDbMode;
  uri: string;
  expectedDbName: string | null;
};

export function resolvePixelMartDbMode(value: unknown): PixelMartDbMode {
  const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (raw === "" || raw === "normal") return "normal";
  if (raw === "test") return "test";
  throw new Error(
    "Invalid PIXELMART_DB_MODE. Expected 'normal' or 'test'."
  );
}

export function extractMongoDbNameFromUri(uri: string): string | null {
  const trimmed = uri.trim();
  if (!trimmed) return null;

  const schemeMatch = /^(mongodb(?:\+srv)?:\/\/)/i.exec(trimmed);
  if (!schemeMatch) return null;

  // Remove scheme, then strip query/fragment. The DB name is the first path
  // segment after the authority (supports multi-host mongodb:// URIs where URL()
  // parsing can fail).
  const scheme = schemeMatch[1];
  if (!scheme) return null;
  const withoutScheme = trimmed.slice(scheme.length);
  const queryOrFragmentIndex = withoutScheme.search(/[?#]/);
  const withoutQuery =
    queryOrFragmentIndex === -1 ? withoutScheme : withoutScheme.slice(0, queryOrFragmentIndex);
  const slashIndex = withoutQuery.indexOf("/");
  if (slashIndex < 0) return null;

  const path = withoutQuery.slice(slashIndex + 1).trim();
  if (!path) return null;

  // Defensive: reject unexpected extra path segments.
  if (path.includes("/")) return null;

  try {
    return decodeURIComponent(path);
  } catch {
    return null;
  }
}

export function resolveMongoConnectionConfig(
  input: ResolveMongoUriInput
): ResolvedMongoConnection {
  const mode = resolvePixelMartDbMode(input.mode);

  if (mode === "test") {
    const testUri = (input.testUri ?? "").trim();
    if (!testUri) {
      throw new Error(
        "MONGODB_URI_TEST is missing. Test mode requires a separate pixelmart_test MongoDB URI."
      );
    }

    const dbName = extractMongoDbNameFromUri(testUri);
    if (!dbName) {
      throw new Error(
        "MONGODB_URI_TEST must include an explicit database name. Expected database name: pixelmart_test."
      );
    }

    if (dbName === NORMAL_DB_NAME) {
      throw new Error(
        "Refusing to use pixelmart in test mode. MONGODB_URI_TEST must point to pixelmart_test."
      );
    }

    if (dbName !== TEST_DB_NAME) {
      throw new Error(
        "Refusing to connect: test mode requires MONGODB_URI_TEST to target pixelmart_test only."
      );
    }

    return {
      mode,
      uri: testUri,
      expectedDbName: TEST_DB_NAME,
    };
  }

  const normalUri = (input.normalUri ?? "").trim();
  if (!normalUri) {
    throw new Error("MONGODB_URI is missing from the .env file.");
  }

  return {
    mode,
    uri: normalUri,
    expectedDbName: null,
  };
}
