import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import { GridFSBucket, ObjectId } from "mongodb";
import { connectDB, getMongoDb } from "../config/db.js";
import { env } from "../config/env.js";
import { hashPassword } from "../modules/auth/utils/password.js";
import { User } from "../modules/users/models/user.model.js";
import { Category } from "../modules/categories/models/category.model.js";
import { Product } from "../modules/products/models/product.model.js";

const EXPECTED_DB_NAME = "pixelmart_test";
const SEED_MARKER = "PIXELMART_TEST_SEED_2026";
const BUCKET_NAME = "productFiles";
const CHUNK_SIZE_BYTES = 255 * 1024;

const TEST_EMAILS = {
  admin: "test.admin@pixelmart-test.local",
  buyer: "test.buyer@pixelmart-test.local",
  seller: "test.seller@pixelmart-test.local",
} as const;

const TEST_NAMES = {
  admin: "PixelMart Test Admin",
  buyer: "PixelMart Test Buyer",
  seller: "PixelMart Test Seller",
} as const;

const TEST_CATEGORY = {
  name: "Test Digital Assets",
  slug: "test-digital-assets",
} as const;

const TEST_PRODUCT = {
  name: "PixelMart Test Digital Product",
  shortDescription: "Test-only digital product for Stripe checkout verification.",
  fullDescription:
    "This is a test-only digital product seeded for PixelMart checkout testing in the isolated pixelmart_test database. It is not a real marketplace listing.",
  regularPrice: 12,
  discountPrice: 9,
  fileType: "application/pdf",
  fileSize: 0, // filled after buffer creation
  tags: ["test-seed", "pixelmart-test", "digital"],
} as const;

// Minimal valid PDF (test-only placeholder content).
const PDF_BYTES = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length 44>>stream\nBT /F1 18 Tf 20 100 Td (PixelMart Test Product) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\nxref\n0 6\n0000000000 65535 f \n0000000010 00000 n \n0000000053 00000 n \n0000000102 00000 n \n0000000212 00000 n \n0000000310 00000 n \ntrailer<</Root 1 0 R/Size 6>>\nstartxref\n365\n%%EOF\n"
);

// Tiny valid PNG (1x1 transparent) for thumbnail.
const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8" +
    "zwAAAgYBAy1l9ZgAAAAASUVORK5CYII=",
  "base64"
);

type SeedRole = "ADMIN" | "BUYER" | "SELLER";

type SeedUserResult = {
  email: string;
  role: SeedRole;
  created: boolean;
  updated: boolean;
  passwordGenerated: boolean;
};

function assertTestMode(): void {
  if ((env.PIXELMART_DB_MODE ?? "").trim().toLowerCase() !== "test") {
    throw new Error(
      "Refusing to run: PIXELMART_DB_MODE must be 'test' for seed:test."
    );
  }
}

function assertExpectedDb(): void {
  const dbName = mongoose.connection.name;
  if (dbName !== EXPECTED_DB_NAME) {
    throw new Error(
      `Refusing to run: connected database is '${dbName}'. Expected '${EXPECTED_DB_NAME}'.`
    );
  }
}

function generatePassword(): string {
  // 18 random bytes -> base64url (no ambiguous padding), meets policy in practice.
  return `PmT!${crypto.randomBytes(18).toString("base64url")}9a`;
}

async function upsertGridFsFile(params: {
  bucket: GridFSBucket;
  filename: string;
  mimeType: string;
  bytes: Buffer;
  kind: "thumbnail" | "digitalFile";
  uploaderId: string;
}): Promise<{ id: ObjectId; created: boolean }> {
  const db = getMongoDb();
  const existing = await db.collection(`${BUCKET_NAME}.files`).findOne({
    filename: params.filename,
    "metadata.marker": SEED_MARKER,
    "metadata.kind": params.kind,
  });

  if (existing?._id instanceof ObjectId) {
    return { id: existing._id, created: false };
  }

  const id = new ObjectId();
  const stream = params.bucket.openUploadStreamWithId(id, params.filename, {
    metadata: {
      kind: params.kind,
      category: params.kind === "thumbnail" ? "thumbnails" : "digital-files",
      originalFilename: params.filename,
      mimeType: params.mimeType,
      size: params.bytes.length,
      uploaderId: params.uploaderId,
      marker: SEED_MARKER,
    },
  });

  await new Promise<void>((resolve, reject) => {
    stream.on("error", reject);
    stream.on("finish", () => resolve());
    stream.end(params.bytes);
  });

  return { id, created: true };
}

async function upsertTestUser(params: {
  name: string;
  email: string;
  role: SeedRole;
  generatedPasswords: Record<string, string>;
}): Promise<SeedUserResult> {
  const email = params.email.toLowerCase();
  const now = new Date();
  const existing = await User.findOne({ email }).select("+password");

  if (existing) {
    let updated = false;
    if (existing.name !== params.name) {
      existing.name = params.name;
      updated = true;
    }
    if (existing.role !== params.role) {
      existing.role = params.role;
      updated = true;
    }
    if (existing.status !== "ACTIVE") {
      existing.status = "ACTIVE";
      updated = true;
    }
    if (updated) {
      await existing.save();
    }

    // Ensure a Better Auth credential account exists when a password hash is already present.
    const db = getMongoDb();
    const accounts = db.collection("accounts");
    const existingAccount = await accounts.findOne({ providerId: "credential", userId: existing._id });
    if (!existingAccount) {
      const hash = (existing as unknown as { password?: string }).password;
      if (typeof hash === "string" && hash.startsWith("$2")) {
        await accounts.insertOne({
          _id: new ObjectId(),
          accountId: String(existing._id),
          providerId: "credential",
          userId: existing._id,
          password: hash,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    return { email, role: params.role, created: false, updated, passwordGenerated: false };
  }

  const plainPassword = generatePassword();
  const passwordHash = await hashPassword(plainPassword);
  const created = await User.create({
    name: params.name,
    email,
    password: passwordHash,
    role: params.role,
    status: "ACTIVE",
  } as never);

  // Better Auth credential login uses the `accounts` collection.
  // We insert a compatible credential account record for the test user.
  const db = getMongoDb();
  const accounts = db.collection("accounts");
  const userId = created._id;
  const existingAccount = await accounts.findOne({
    providerId: "credential",
    userId,
  });

  if (!existingAccount) {
    await accounts.insertOne({
      _id: new ObjectId(),
      accountId: String(userId),
      providerId: "credential",
      userId,
      password: passwordHash,
      createdAt: now,
      updatedAt: now,
    });
  }

  params.generatedPasswords[email] = plainPassword;
  return { email, role: params.role, created: true, updated: false, passwordGenerated: true };
}

async function upsertCategory() {
  const existing = await Category.findOne({ slug: TEST_CATEGORY.slug });
  if (existing) {
    let updated = false;
    if (existing.name !== TEST_CATEGORY.name) {
      existing.name = TEST_CATEGORY.name;
      updated = true;
    }
    if (existing.isActive !== true) {
      existing.isActive = true;
      updated = true;
    }
    if (updated) await existing.save();
    return { id: existing._id, created: false, updated };
  }

  const created = await Category.create({
    name: TEST_CATEGORY.name,
    slug: TEST_CATEGORY.slug,
    isActive: true,
  });
  return { id: created._id, created: true, updated: false };
}

async function upsertProduct(params: {
  categoryId: mongoose.Types.ObjectId | ObjectId;
  sellerId: mongoose.Types.ObjectId | ObjectId;
  thumbnailFileId: ObjectId;
  digitalFileId: ObjectId;
}) {
  const existing = await Product.findOne({
    name: TEST_PRODUCT.name,
    sellerId: params.sellerId,
  });

  if (existing) {
    let updated = false;
    const desired = {
      categoryId: params.categoryId,
      shortDescription: TEST_PRODUCT.shortDescription,
      fullDescription: TEST_PRODUCT.fullDescription,
      thumbnailFileId: params.thumbnailFileId,
      previewImageFileIds: [],
      digitalFileId: params.digitalFileId,
      regularPrice: TEST_PRODUCT.regularPrice,
      discountPrice: TEST_PRODUCT.discountPrice,
      tags: TEST_PRODUCT.tags,
      fileType: TEST_PRODUCT.fileType,
      fileSize: PDF_BYTES.length,
      status: "APPROVED",
      rejectionReason: null,
    } as const;

    // Update only known seeded fields to keep test product valid/idempotent.
    if (String(existing.categoryId) !== String(desired.categoryId)) { existing.categoryId = desired.categoryId as never; updated = true; }
    if (existing.shortDescription !== desired.shortDescription) { existing.shortDescription = desired.shortDescription; updated = true; }
    if (existing.fullDescription !== desired.fullDescription) { existing.fullDescription = desired.fullDescription; updated = true; }
    if (String(existing.thumbnailFileId) !== String(desired.thumbnailFileId)) { existing.thumbnailFileId = desired.thumbnailFileId as never; updated = true; }
    if (String(existing.digitalFileId) !== String(desired.digitalFileId)) { existing.digitalFileId = desired.digitalFileId as never; updated = true; }
    if (existing.regularPrice !== desired.regularPrice) { existing.regularPrice = desired.regularPrice; updated = true; }
    if (existing.discountPrice !== desired.discountPrice) { existing.discountPrice = desired.discountPrice; updated = true; }
    if (existing.fileType !== desired.fileType) { existing.fileType = desired.fileType; updated = true; }
    if (existing.fileSize !== desired.fileSize) { existing.fileSize = desired.fileSize; updated = true; }
    if (existing.status !== desired.status) { existing.status = desired.status; updated = true; }
    if (existing.rejectionReason !== desired.rejectionReason) { existing.rejectionReason = desired.rejectionReason; updated = true; }
    const tags = Array.isArray(existing.tags) ? existing.tags : [];
    if (tags.length !== desired.tags.length || desired.tags.some((t, i) => tags[i] !== t)) {
      existing.tags = [...desired.tags] as never;
      updated = true;
    }
    if (updated) await existing.save();
    return { id: existing._id, created: false, updated };
  }

  const created = await Product.create({
    name: TEST_PRODUCT.name,
    categoryId: params.categoryId,
    shortDescription: TEST_PRODUCT.shortDescription,
    fullDescription: TEST_PRODUCT.fullDescription,
    thumbnailFileId: params.thumbnailFileId,
    previewImageFileIds: [],
    digitalFileId: params.digitalFileId,
    regularPrice: TEST_PRODUCT.regularPrice,
    discountPrice: TEST_PRODUCT.discountPrice,
    tags: [...TEST_PRODUCT.tags],
    fileType: TEST_PRODUCT.fileType,
    fileSize: PDF_BYTES.length,
    sellerId: params.sellerId,
    status: "APPROVED",
    rejectionReason: null,
  });
  return { id: (created as unknown as { _id: mongoose.Types.ObjectId })._id, created: true, updated: false };
}

async function main() {
  assertTestMode();
  await connectDB();
  assertExpectedDb();

  const generatedPasswords: Record<string, string> = {};
  const userResults: SeedUserResult[] = [];

  userResults.push(await upsertTestUser({
    name: TEST_NAMES.admin,
    email: TEST_EMAILS.admin,
    role: "ADMIN",
    generatedPasswords,
  }));
  userResults.push(await upsertTestUser({
    name: TEST_NAMES.seller,
    email: TEST_EMAILS.seller,
    role: "SELLER",
    generatedPasswords,
  }));
  userResults.push(await upsertTestUser({
    name: TEST_NAMES.buyer,
    email: TEST_EMAILS.buyer,
    role: "BUYER",
    generatedPasswords,
  }));

  const seller = await User.findOne({ email: TEST_EMAILS.seller.toLowerCase() });
  if (!seller?._id) {
    throw new Error("Seed failed: seller user record is missing after upsert.");
  }

  const category = await upsertCategory();
  const bucket = new GridFSBucket(getMongoDb(), { bucketName: BUCKET_NAME, chunkSizeBytes: CHUNK_SIZE_BYTES });

  const thumbnail = await upsertGridFsFile({
    bucket,
    filename: "pixelmart-test-product-thumbnail.png",
    mimeType: "image/png",
    bytes: PNG_BYTES,
    kind: "thumbnail",
    uploaderId: String(seller._id),
  });
  const digital = await upsertGridFsFile({
    bucket,
    filename: "pixelmart-test-product.pdf",
    mimeType: "application/pdf",
    bytes: PDF_BYTES,
    kind: "digitalFile",
    uploaderId: String(seller._id),
  });

  const product = await upsertProduct({
    categoryId: category.id as unknown as ObjectId,
    sellerId: seller._id as unknown as ObjectId,
    thumbnailFileId: thumbnail.id,
    digitalFileId: digital.id,
  });

  let credentialsFile: string | null = null;
  if (Object.keys(generatedPasswords).length > 0) {
    credentialsFile = path.resolve(process.cwd(), ".pixelmart-test-seed.local.json");
    const payload = {
      marker: SEED_MARKER,
      database: EXPECTED_DB_NAME,
      createdAt: new Date().toISOString(),
      note: "Test-only credentials. Do not use for production. Do not commit this file.",
      accounts: Object.entries(generatedPasswords).map(([email, password]) => ({ email, password })),
    };
    fs.writeFileSync(credentialsFile, JSON.stringify(payload, null, 2), { encoding: "utf8" });
  }

  // Print safe summary only (no secrets, no URIs).
  console.log(JSON.stringify({
    ok: true,
    marker: SEED_MARKER,
    database: EXPECTED_DB_NAME,
    users: userResults.map(({ passwordGenerated: _pw, ...safe }) => safe),
    category: { slug: TEST_CATEGORY.slug, created: category.created, updated: category.updated },
    gridFs: {
      thumbnailCreated: thumbnail.created,
      digitalFileCreated: digital.created,
      bucket: BUCKET_NAME,
    },
    product: { name: TEST_PRODUCT.name, created: product.created, updated: product.updated },
    credentialsFile: credentialsFile ? path.basename(credentialsFile) : null,
    credentialsNote: credentialsFile
      ? "Generated passwords were written to a local gitignored file. Do not print or commit it."
      : "No new passwords generated (existing test users were reused).",
  }, null, 2));

  await mongoose.disconnect();
}

main().catch(async (error) => {
  // Do not print env values/URIs. Keep message generic.
  const message = error instanceof Error ? error.message : "Unknown seed error.";
  console.error(`seed:test failed: ${message}`);
  try { await mongoose.disconnect(); } catch { /* ignore */ }
  process.exit(1);
});
