import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { stdin as input, stdout as output } from "node:process";
import mongoose from "mongoose";
import { ObjectId } from "mongodb";
import { connectDB, getMongoDb } from "../config/db.js";
import { env } from "../config/env.js";
import { hashPassword } from "../modules/auth/utils/password.js";
import { User } from "../modules/users/models/user.model.js";
import { isExactMatch, isInteractiveTty, normalizeInput } from "./bootstrap-admin-input.js";

const EXPECTED_DB_NAME = "pixelmart";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LOCK_COLLECTION = "bootstrap_locks";
const LOCK_ID = "bootstrap_admin_pixelmart";
const LOCK_STALE_MS = 15 * 60 * 1000; // 15 minutes; fail-closed if stale/unknown.
const RECOVERY_PHRASE = "RECOVER FIRST ADMIN CREDENTIAL";

type CredentialAccountDoc = {
  _id: ObjectId;
  accountId: string;
  providerId: "credential";
  userId: ObjectId;
  password: string;
  createdAt: Date;
  updatedAt: Date;
};

function assertNormalMode(): void {
  const mode = (env.PIXELMART_DB_MODE ?? "normal").trim().toLowerCase();
  if (mode !== "normal") {
    throw new Error("Refusing to run: PIXELMART_DB_MODE must be 'normal' for admin bootstrap.");
  }
}

function assertExpectedDb(): void {
  const dbName = mongoose.connection.name;
  if (dbName !== EXPECTED_DB_NAME) {
    throw new Error(`Refusing to run: connected database is '${dbName}'. Expected '${EXPECTED_DB_NAME}'.`);
  }
}

function validatePassword(password: string): string | null {
  if (password.length < 6) return "Password must be at least 6 characters long.";
  if (password.length > 128) return "Password cannot exceed 128 characters.";
  if (!/[A-Z]/.test(password)) return "Password must include at least one uppercase letter.";
  if (!/[a-z]/.test(password)) return "Password must include at least one lowercase letter.";
  if (!/[0-9]/.test(password)) return "Password must include at least one number.";
  return null;
}

function restoreTerminalState(): void {
  try {
    if (isInteractiveTty(input) && typeof input.setRawMode === "function") {
      input.setRawMode(false);
    }
  } catch {
    // Best-effort restore; do not mask original errors.
  }
  try { input.pause(); } catch { /* ignore */ }
}

async function readInteractiveLine(prompt: string, opts: { hidden: boolean }): Promise<string> {
  // Never silently accept empty input from a non-interactive/closed stdin.
  if (!isInteractiveTty(input)) {
    throw new Error("Interactive terminal required. Run this command directly in an interactive terminal: npm run bootstrap:admin");
  }
  if (opts.hidden && typeof input.setRawMode !== "function") {
    throw new Error("Hidden password input requires an interactive TTY terminal. Aborting without reading a password.");
  }

  return await new Promise<string>((resolve, reject) => {
    let value = "";
    let finished = false;

    const cleanup = () => {
      if (finished) return;
      finished = true;
      input.removeListener("data", onData);
      input.removeListener("error", onError);
      input.removeListener("end", onEnd);
      try {
        if (typeof input.setRawMode === "function") input.setRawMode(false);
      } catch {
        // Best-effort terminal restore.
      }
      try { input.pause(); } catch { /* ignore */ }
    };

    const finish = (err?: Error) => {
      const hasErr = err instanceof Error;
      cleanup();
      if (opts.hidden) output.write("\n");
      if (hasErr) reject(err);
      else resolve(value);
    };

    const onError = (err: Error) => finish(err);
    const onEnd = () => {
      // Closed stdin must not be treated as a valid confirmation/password.
      finish(new Error("Interactive input was not received (stdin closed). Run this command in an interactive terminal: npm run bootstrap:admin"));
    };

    const onData = (chunk: Buffer | string) => {
      const s = typeof chunk === "string" ? chunk : chunk.toString("utf8");
      if (!opts.hidden) {
        // Cooked/line mode: terminal handles echo. Collect until newline.
        value += s;
        if (value.includes("\n") || value.includes("\r")) {
          value = value.replace(/[\r\n]+$/g, "");
          finish();
        }
        return;
      }

      // Hidden raw mode: no echo, manual character handling.
      for (let i = 0; i < s.length; i += 1) {
        const ch = s[i] ?? "";
        const code = ch.charCodeAt(0);

        if (ch === "\r" || ch === "\n") {
          if (ch === "\r" && s[i + 1] === "\n") i += 1;
          finish();
          return;
        }
        // Ctrl+C
        if (code === 3) {
          finish(new Error("Input cancelled."));
          return;
        }
        // Ctrl+D (EOF)
        if (code === 4) {
          finish(new Error("Interactive input was not received (stdin closed). Run this command in an interactive terminal: npm run bootstrap:admin"));
          return;
        }
        // Backspace / DEL
        if (code === 8 || code === 127) {
          value = value.slice(0, -1);
          continue;
        }
        // Ignore escape sequences (arrow keys, etc.) so they are not appended to the password.
        if (code === 27) {
          const next = s[i + 1] ?? "";
          if (next === "[" || next === "O") {
            i += 2;
            while (i < s.length) {
              const c = s.charCodeAt(i);
              if (c >= 64 && c <= 126) break;
              i += 1;
            }
          }
          continue;
        }
        // Ignore other control characters.
        if (code < 32 || code === 127) continue;
        value += ch;
      }
    };

    try {
      output.write(prompt);
      // Always restore to normal mode before normal prompts; enable raw only for hidden prompts.
      if (typeof input.setRawMode === "function") input.setRawMode(opts.hidden);
      input.resume();
      input.on("data", onData);
      input.on("error", onError);
      input.on("end", onEnd);
    } catch (error) {
      cleanup();
      reject(error instanceof Error ? error : new Error("Failed to read interactive input."));
    }
  });
}

async function ask(prompt: string): Promise<string> {
  return readInteractiveLine(prompt, { hidden: false });
}

async function promptHidden(prompt: string): Promise<string> {
  return readInteractiveLine(prompt, { hidden: true });
}

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === 11000;
}

function isTransactionUnsupportedError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes("transaction numbers are only allowed") ||
    msg.includes("replica set") ||
    msg.includes("transaction support") ||
    msg.includes("not supported")
  );
}

async function acquireBootstrapLock(): Promise<{ acquired: true; token: string; createdAt: Date } | { acquired: false; reason: string }> {
  const db = getMongoDb();
  const locks = db.collection(LOCK_COLLECTION);
  const now = new Date();
  const token = crypto.randomUUID();
  const doc = { _id: LOCK_ID, token, pid: process.pid, host: os.hostname(), createdAt: now, updatedAt: now };
  try {
    await locks.insertOne(doc as never);
    return { acquired: true, token, createdAt: now };
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    const existing = await locks.findOne({ _id: LOCK_ID as never }) as { createdAt?: Date; token?: string } | null;
    const createdAt = existing?.createdAt instanceof Date ? existing.createdAt : null;
    const ageMs = createdAt ? (Date.now() - createdAt.getTime()) : null;
    if (ageMs !== null && ageMs > LOCK_STALE_MS) {
      return {
        acquired: false,
        reason:
          "A bootstrap lock exists but appears stale. Failing closed. If you are certain no bootstrap is running, manually remove the stale lock document from 'bootstrap_locks' with _id 'bootstrap_admin_pixelmart' after review, then retry.",
      };
    }
    return {
      acquired: false,
      reason:
        "Another admin bootstrap run may be in progress (cross-process lock is held). Failing closed. If you are certain no bootstrap is running and the lock is stale, manually review/remove the 'bootstrap_locks' document with _id 'bootstrap_admin_pixelmart' before retrying.",
    };
  }
}

async function releaseBootstrapLock(lock: { token: string; createdAt: Date } | null): Promise<void> {
  if (!lock) return;
  try {
    const db = getMongoDb();
    await db.collection(LOCK_COLLECTION).deleteOne({ _id: LOCK_ID as never, token: lock.token } as never);
  } catch {
    // Best-effort release; operator may need to inspect lock if disconnect happened.
  }
}

function buildCredentialAccount(userId: ObjectId, passwordHash: string, now: Date): CredentialAccountDoc {
  return {
    _id: new ObjectId(),
    accountId: String(userId),
    providerId: "credential",
    userId,
    password: passwordHash,
    createdAt: now,
    updatedAt: now,
  };
}

async function findCredentialAccount(userId: ObjectId) {
  const db = getMongoDb();
  return db.collection("accounts").findOne({ providerId: "credential", userId: userId as never }) as Promise<Record<string, unknown> | null>;
}

async function createUserAndCredentialAccountAtomic(args: {
  name: string;
  email: string;
  passwordHash: string;
}): Promise<{ userId: ObjectId; email: string }> {
  const db = getMongoDb();
  const now = new Date();
  const session = await mongoose.startSession();
  try {
    let createdUserId: ObjectId | null = null;
    await session.withTransaction(async () => {
      const created = await User.create([
        {
          name: args.name,
          email: args.email,
          password: args.passwordHash,
          role: "ADMIN",
          status: "ACTIVE",
        },
      ], { session });
      const userDoc = created[0];
      if (!userDoc) throw new Error("Failed to create admin user.");
      createdUserId = userDoc._id as ObjectId;

      // Safety checks inside transaction: do not overwrite unrelated existing credential account.
      const existingAccount = await db.collection("accounts").findOne(
        { providerId: "credential", userId: createdUserId as never },
        { session: session as never },
      );
      if (existingAccount) {
        throw new Error("Refusing to continue: a credential account already exists for the new user. No overwrite performed.");
      }
      await db.collection("accounts").insertOne(buildCredentialAccount(createdUserId, args.passwordHash, now) as never, { session: session as never });
    });
    if (!createdUserId) throw new Error("Failed to create admin user.");
    return { userId: createdUserId, email: args.email };
  } catch (error) {
    if (!isTransactionUnsupportedError(error)) throw error;

    // Fallback for deployments without transaction support.
    // Safety: only roll back the user we just created (by its own _id). Never touch pre-existing users.
    const created = await User.create({
      name: args.name,
      email: args.email,
      password: args.passwordHash,
      role: "ADMIN",
      status: "ACTIVE",
    } as never);
    const createdId = created._id as ObjectId;
    try {
      const existingAccount = await findCredentialAccount(createdId);
      if (existingAccount) {
        throw new Error("Refusing to continue: a credential account already exists for the new user. No overwrite performed.");
      }
      await db.collection("accounts").insertOne(buildCredentialAccount(createdId, args.passwordHash, now) as never);
      return { userId: createdId, email: args.email };
    } catch (accountError) {
      // Roll back ONLY the newly created user from this failed run.
      try {
        await User.deleteOne({ _id: createdId, email: args.email, role: "ADMIN" } as never);
      } catch {
        // If rollback fails, surface a clear error; do not attempt further repairs.
      }
      const reason = accountError instanceof Error ? accountError.message : "Credential account creation failed.";
      throw new Error(`Admin user creation was rolled back because credential account creation failed: ${reason}`);
    }
  } finally {
    await session.endSession();
  }
}

async function recoverMissingCredentialAccountAtomic(args: {
  adminUserId: ObjectId;
  adminEmail: string;
  existingPasswordHash: string;
}): Promise<void> {
  const db = getMongoDb();
  const now = new Date();
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const user = await User.findOne({ _id: args.adminUserId, role: "ADMIN", email: args.adminEmail }).select("+password").session(session);
      if (!user) throw new Error("Refusing to recover: ADMIN user no longer matches the confirmed email/id.");
      if (!user.password) throw new Error("Refusing to recover: existing ADMIN has no password hash; cannot create credential account without resetting password.");
      if (user.password !== args.existingPasswordHash) {
        throw new Error("Refusing to recover: ADMIN password hash changed during confirmation window. No changes made.");
      }
      const existingAccount = await db.collection("accounts").findOne(
        { providerId: "credential", userId: args.adminUserId as never },
        { session: session as never },
      );
      if (existingAccount) {
        throw new Error("Refusing to recover: a credential account already exists. No overwrite performed.");
      }
      await db.collection("accounts").insertOne(buildCredentialAccount(args.adminUserId, args.existingPasswordHash, now) as never, { session: session as never });
    });
  } catch (error) {
    if (!isTransactionUnsupportedError(error)) throw error;

    // Fallback without transaction: narrow, insert-only repair. Never overwrite/reset.
    const user = await User.findOne({ _id: args.adminUserId, role: "ADMIN", email: args.adminEmail }).select("+password");
    if (!user) throw new Error("Refusing to recover: ADMIN user no longer matches the confirmed email/id.");
    if (!user.password) throw new Error("Refusing to recover: existing ADMIN has no password hash; cannot create credential account without resetting password.");
    if (user.password !== args.existingPasswordHash) {
      throw new Error("Refusing to recover: ADMIN password hash changed during confirmation window. No changes made.");
    }
    const existingAccount = await findCredentialAccount(args.adminUserId);
    if (existingAccount) {
      throw new Error("Refusing to recover: a credential account already exists. No overwrite performed.");
    }
    await db.collection("accounts").insertOne(buildCredentialAccount(args.adminUserId, args.existingPasswordHash, now) as never);
  } finally {
    await session.endSession();
  }
}

async function main() {
  assertNormalMode();

  let lock: { token: string; createdAt: Date } | null = null;
  try {
    console.log("PixelMart Admin Bootstrap (production database only)");
    console.log("This script creates a first ADMIN account only when safe.");
    console.log("It will never print or overwrite passwords, and it will never modify unrelated users.");
    console.log("");

    const confirmDb = normalizeInput(await ask(`Type the exact database name to continue (${EXPECTED_DB_NAME}): `));
    if (!isExactMatch(confirmDb, EXPECTED_DB_NAME)) {
      throw new Error("Confirmation did not match. Aborting without connecting/writing.");
    }

    const confirmPhrase = normalizeInput(await ask("Type CREATE FIRST ADMIN to continue: "));
    if (!isExactMatch(confirmPhrase, "CREATE FIRST ADMIN")) {
      throw new Error("Confirmation phrase did not match. Aborting.");
    }

    await connectDB();
    assertExpectedDb();

    // Cross-process lock (best-effort atomic acquisition). Fail closed if not safely acquired.
    const lockResult = await acquireBootstrapLock();
    if (!lockResult.acquired) {
      throw new Error(lockResult.reason);
    }
    lock = { token: lockResult.token, createdAt: lockResult.createdAt };

    const admins = await User.find({ role: "ADMIN" }).select("_id email role password").limit(2);
    if (admins.length > 1) {
      throw new Error("Refusing to run: multiple ADMIN accounts exist. Manual review required. No changes were made.");
    }

    if (admins.length === 1) {
      const admin = admins[0];
      if (!admin) {
        throw new Error("Refusing to run: ADMIN lookup failed unexpectedly. No changes were made.");
      }
      const adminId = admin._id as ObjectId;
      const existingAccount = await findCredentialAccount(adminId);
      if (existingAccount) {
        throw new Error("Refusing to run: an ADMIN account already exists. No changes were made.");
      }

      // Narrow recovery path for interrupted bootstrap (ADMIN exists but missing credential account).
      console.log("");
      console.log("Detected an ADMIN user without a credential account. Recovery is limited and requires explicit confirmation.");
      console.log("This recovery will NOT reset or overwrite any existing password.");
      const recoveryDb = normalizeInput(await ask(`Type the exact database name to recover (${EXPECTED_DB_NAME}): `));
      if (!isExactMatch(recoveryDb, EXPECTED_DB_NAME)) {
        throw new Error("Recovery DB confirmation did not match. No changes were made.");
      }
      const recoveryEmail = normalizeInput(await ask("Type the exact existing ADMIN email to recover: ")).toLowerCase();
      if (!isExactMatch(recoveryEmail, String(admin.email).toLowerCase())) {
        throw new Error("Recovery email confirmation did not match. No changes were made.");
      }
      const recoveryPhrase = normalizeInput(await ask(`Type ${RECOVERY_PHRASE} to continue: `));
      if (!isExactMatch(recoveryPhrase, RECOVERY_PHRASE)) {
        throw new Error("Recovery confirmation phrase did not match. No changes were made.");
      }
      const existingPasswordHash = typeof admin.password === "string" && admin.password.length > 0 ? admin.password : null;
      if (!existingPasswordHash) {
        throw new Error("Refusing to recover: existing ADMIN has no password hash; cannot create credential account without resetting password. No changes were made.");
      }

      await recoverMissingCredentialAccountAtomic({
        adminUserId: adminId,
        adminEmail: String(admin.email).toLowerCase(),
        existingPasswordHash,
      });

      console.log("");
      console.log("Missing credential account recovered for existing ADMIN (no password reset, no overwrite).");
      console.log(`Database: ${EXPECTED_DB_NAME}`);
      console.log("Role: ADMIN");
      console.log(`Email: ${String(admin.email).toLowerCase()}`);
      console.log("Password was not printed or changed.");
      return;
    }

    // First-admin creation path (no existing admin).
    const email = normalizeInput(await ask("Admin email: ")).toLowerCase();
    if (!EMAIL_PATTERN.test(email)) {
      throw new Error("Invalid email address.");
    }

    const name = normalizeInput(await ask("Admin name (2-50 chars): "));
    if (name.length < 2 || name.length > 50) {
      throw new Error("Admin name must be between 2 and 50 characters.");
    }

    const password = await promptHidden("Admin password: ");
    const confirmPassword = await promptHidden("Confirm password: ");
    if (password !== confirmPassword) {
      throw new Error("Passwords do not match.");
    }
    const passwordError = validatePassword(password);
    if (passwordError) {
      throw new Error(passwordError);
    }

    const existing = await User.findOne({ email }).select("_id role");
    if (existing) {
      throw new Error("Refusing to run: a user with this email already exists. No changes were made.");
    }

    const passwordHash = await hashPassword(password);
    await createUserAndCredentialAccountAtomic({ name, email, passwordHash });

    console.log("");
    console.log("Admin account created successfully.");
    console.log(`Database: ${EXPECTED_DB_NAME}`);
    console.log("Role: ADMIN");
    console.log(`Email: ${email}`);
    console.log("Password was not printed.");
  } finally {
    await releaseBootstrapLock(lock);
    restoreTerminalState();
    try { await mongoose.disconnect(); } catch { /* ignore */ }
  }
}

const isDirectRun = (() => {
  try {
    const argv1 = process.argv[1];
    if (!argv1) return false;
    return path.resolve(fileURLToPath(import.meta.url)) === path.resolve(argv1);
  } catch {
    return false;
  }
})();

if (isDirectRun) {
  main().catch((error) => {
    const message = error instanceof Error ? error.message : "Admin bootstrap failed.";
    console.error(`bootstrap:admin failed: ${message}`);
    process.exit(1);
  });
}
