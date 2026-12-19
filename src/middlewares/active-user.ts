export function getBlockedAccountResponse(status: unknown): { statusCode: number; message: string } | null {
  if (status !== "ACTIVE") {
    return { statusCode: 403, message: "Your account is blocked." };
  }
  return null;
}
