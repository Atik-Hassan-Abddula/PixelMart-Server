export function normalizeInput(value: string): string {
  return value.replace(/[\r\n]+$/g, "").trim();
}

export function isExactMatch(actual: string, expected: string): boolean {
  return normalizeInput(actual) === expected;
}

export function isInteractiveTty(stream: { isTTY?: boolean } | undefined | null): boolean {
  return stream?.isTTY === true;
}
