import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import { GridFSBucket, ObjectId } from "mongodb";
import { connectDB, getMongoDb } from "../config/db.js";
import { User } from "../modules/users/models/user.model.js";
import { Product } from "../modules/products/models/product.model.js";

const DB_NAME_EXPECTED = "pixelmart";
const V2_MARKER = "PIXELMART_HOMEPAGE_PREVIEW_2026_V2";
const V2_BATCH_ID = V2_MARKER;
const PREVIEW_TAG = "preview-2026";
const BUCKET_NAME = "productFiles";
const CHUNK_SIZE_BYTES = 255 * 1024;

type PreviewSpec = {
  productName: string;
  sellerEmail: string;
  assetFile: string;
};

const PREVIEW_SPECS: PreviewSpec[] = [
  {
    productName: "PixelMart Preview UI Dashboard Kit",
    sellerEmail: "preview.seller.ava.2026@pixelmart-preview.local",
    assetFile: "pixelmart-preview-ui-dashboard-kit.png",
  },
  {
    productName: "PixelMart Preview Mobile App UI Kit",
    sellerEmail: "preview.seller.noor.2026@pixelmart-preview.local",
    assetFile: "pixelmart-preview-mobile-app-ui-kit.png",
  },
  {
    productName: "PixelMart Preview Agency Website Template",
    sellerEmail: "preview.seller.rafi.2026@pixelmart-preview.local",
    assetFile: "pixelmart-preview-agency-website-template.png",
  },
  {
    productName: "PixelMart Preview Portfolio Website Template",
    sellerEmail: "preview.seller.mina.2026@pixelmart-preview.local",
    assetFile: "pixelmart-preview-portfolio-website-template.png",
  },
  {
    productName: "PixelMart Preview React Admin Starter",
    sellerEmail: "preview.seller.ava.2026@pixelmart-preview.local",
    assetFile: "pixelmart-preview-react-admin-starter.png",
  },
  {
    productName: "PixelMart Preview Node API Boilerplate",
    sellerEmail: "preview.seller.noor.2026@pixelmart-preview.local",
    assetFile: "pixelmart-preview-node-api-boilerplate.png",
  },
  {
    productName: "PixelMart Preview Icon Pack",
    sellerEmail: "preview.seller.rafi.2026@pixelmart-preview.local",
    assetFile: "pixelmart-preview-icon-pack.png",
  },
  {
    productName: "PixelMart Preview Illustration Set",
    sellerEmail: "preview.seller.mina.2026@pixelmart-preview.local",
    assetFile: "pixelmart-preview-illustration-set.png",
  },
  {
    productName: "PixelMart Preview Freelance Pricing E-book",
    sellerEmail: "preview.seller.ava.2026@pixelmart-preview.local",
    assetFile: "pixelmart-preview-freelance-pricing-ebook.png",
  },
  {
    productName: "PixelMart Preview UX Research E-book",
    sellerEmail: "preview.seller.noor.2026@pixelmart-preview.local",
    assetFile: "pixelmart-preview-ux-research-ebook.png",
  },
  {
    productName: "PixelMart Preview Pitch Deck Template",
    sellerEmail: "preview.seller.rafi.2026@pixelmart-preview.local",
    assetFile: "pixelmart-preview-pitch-deck-template.png",
  },
  {
    productName: "PixelMart Preview Marketing Slides Template",
    sellerEmail: "preview.seller.mina.2026@pixelmart-preview.local",
    assetFile: "pixelmart-preview-marketing-slides-template.png",
  },
];

type PngInfo = { width: number; height: number; mimeType: "image/png" };

function readPngInfo(bytes: Buffer): PngInfo {
  // PNG signature + IHDR: width/height at bytes 16..23 (big-endian)
  const signature = "89504e470d0a1a0a";
  if (bytes.length < 24 || bytes.subarray(0, 8).toString("hex") !== signature) {
    throw new Error("Asset is not a valid PNG file (bad signature).");
  }
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 2 || height <= 2) {
    throw new Error(`PNG dimensions are invalid or too small (${width}x${height}).`);
  }
  return { width, height, mimeType: "image/png" };
}

function assetsDir(): string {
  // server/src/scripts/assets/homepage-preview-thumbnails
  return path.resolve(process.cwd(), "src/scripts/assets/homepage-preview-thumbnails");
}

async function findV2ThumbnailFile(params: {
  originalFilename: string;
  uploaderId: string;
}) {
  return getMongoDb().collection("productFiles.files").findOne({
    filename: params.originalFilename,
    "metadata.marker": V2_MARKER,
    "metadata.kind": "thumbnail",
    "metadata.uploaderId": params.uploaderId,
  });
}

async function uploadPngThumbnail(params: {
  bucket: GridFSBucket;
  bytes: Buffer;
  originalFilename: string;
  uploaderId: string;
}): Promise<ObjectId> {
  const existing = await findV2ThumbnailFile({
    originalFilename: params.originalFilename,
    uploaderId: params.uploaderId,
  });
  if (existing?._id) return existing._id as ObjectId;

  const id = new ObjectId();
  const stream = params.bucket.openUploadStreamWithId(id, params.originalFilename, {
    metadata: {
      kind: "thumbnail",
      category: "thumbnails",
      originalFilename: params.originalFilename,
      mimeType: "image/png",
      size: params.bytes.length,
      uploaderId: params.uploaderId,
      marker: V2_MARKER,
      batchId: V2_BATCH_ID,
    },
  });

  await new Promise<void>((resolve, reject) => {
    stream.on("error", reject);
    stream.on("finish", () => resolve());
    stream.end(params.bytes);
  });

  return id;
}

type PlanRow = {
  productName: string;
  sellerEmail: string;
  sellerId: string;
  productId: string;
  status: string;
  categoryId: string;
  oldThumbnailFileId: string;
  newThumbnailFileId: string;
  assetFile: string;
  assetBytes: number;
  assetWidth: number;
  assetHeight: number;
  action: "update" | "noop";
};

async function main() {
  const apply = process.argv.includes("--apply");
  const dryRun = !apply;

  await connectDB();

  const dbName = mongoose.connection.name;
  if (dbName !== DB_NAME_EXPECTED) {
    throw new Error(
      `Refusing to run: connected database is "${dbName}", expected "${DB_NAME_EXPECTED}".`
    );
  }

  // Validate unique spec names.
  const nameSet = new Set(PREVIEW_SPECS.map((s) => s.productName));
  if (nameSet.size !== PREVIEW_SPECS.length) {
    throw new Error("Preview spec product names must be unique.");
  }

  // Resolve sellers.
  const sellerEmails = [...new Set(PREVIEW_SPECS.map((s) => s.sellerEmail.toLowerCase()))];
  const sellers = await User.find({
    email: { $in: sellerEmails },
    role: "SELLER",
  }).select("_id email name role status").lean();

  const sellerByEmail = new Map<string, any>();
  for (const s of sellers as any[]) {
    sellerByEmail.set(String(s.email).toLowerCase(), s);
  }
  const missingSellers = sellerEmails.filter((e) => !sellerByEmail.has(e));
  if (missingSellers.length > 0) {
    throw new Error(`Missing expected preview sellers: ${missingSellers.join(", ")}`);
  }

  // Resolve products.
  const names = PREVIEW_SPECS.map((s) => s.productName);
  const products = await Product.find({
    name: { $in: names },
    tags: PREVIEW_TAG,
  }).select("_id name sellerId categoryId status thumbnailFileId previewImageFileIds digitalFileId tags").lean();

  // Index by name+sellerId for exact match.
  const productByKey = new Map<string, any>();
  for (const p of products as any[]) {
    const key = `${String(p.name)}::${String(p.sellerId)}`;
    if (productByKey.has(key)) {
      throw new Error(`Ambiguous product match for ${key}`);
    }
    productByKey.set(key, p);
  }

  // Ensure each spec matches exactly one product and all matched products are unique.
  const matchedProductIds = new Set<string>();
  const plan: Array<Omit<PlanRow, "newThumbnailFileId" | "action"> & { product: any; seller: any; bytes: Buffer; png: PngInfo }> = [];

  for (const spec of PREVIEW_SPECS) {
    const seller = sellerByEmail.get(spec.sellerEmail.toLowerCase());
    if (!seller) throw new Error(`Seller not resolved: ${spec.sellerEmail}`);
    const key = `${spec.productName}::${String(seller._id)}`;
    const product = productByKey.get(key);
    if (!product) {
      throw new Error(`Missing expected preview product: "${spec.productName}" for seller ${spec.sellerEmail}`);
    }
    const productId = String(product._id);
    if (matchedProductIds.has(productId)) {
      throw new Error(`Duplicate matched product id: ${productId}`);
    }
    matchedProductIds.add(productId);

    // Safety: only touch APPROVED preview products (status preserved; we refuse unexpected status)
    if (String(product.status) !== "APPROVED") {
      throw new Error(`Product is not APPROVED (refusing): ${spec.productName} (${productId}) status=${String(product.status)}`);
    }
    const tags: string[] = Array.isArray(product.tags) ? product.tags.map(String) : [];
    if (!tags.includes(PREVIEW_TAG)) {
      throw new Error(`Product missing required tag ${PREVIEW_TAG}: ${spec.productName} (${productId})`);
    }

    const assetPath = path.join(assetsDir(), spec.assetFile);
    if (!fs.existsSync(assetPath)) {
      throw new Error(`Missing asset file: ${assetPath}`);
    }
    const bytes = fs.readFileSync(assetPath);
    const png = readPngInfo(bytes);
    if (bytes.length > 5 * 1024 * 1024) {
      throw new Error(`Asset exceeds 5MB thumbnail limit: ${spec.assetFile} (${bytes.length} bytes)`);
    }

    plan.push({
      productName: spec.productName,
      sellerEmail: spec.sellerEmail,
      sellerId: String(seller._id),
      productId,
      status: String(product.status),
      categoryId: String(product.categoryId),
      oldThumbnailFileId: String(product.thumbnailFileId),
      assetFile: spec.assetFile,
      assetBytes: bytes.length,
      assetWidth: png.width,
      assetHeight: png.height,
      product,
      seller,
      bytes,
      png,
    });
  }

  if (plan.length !== 12) {
    throw new Error(`Expected exactly 12 matched products, found ${plan.length}.`);
  }
  if (matchedProductIds.size !== 12) {
    throw new Error(`Expected 12 unique matched product IDs, found ${matchedProductIds.size}.`);
  }

  // Ensure no extra preview-tagged products with these names are ignored in a confusing way.
  // (We only operate on the exact name+seller pairs above.)
  const extraNameMatches = (products as any[]).filter((p) => !matchedProductIds.has(String(p._id)));
  // extraNameMatches may include same-name wrong-seller records; refuse to be ambiguous.
  if (extraNameMatches.length > 0) {
    const details = extraNameMatches.map((p) => `${String(p.name)}::${String(p.sellerId)}`).join(", ");
    throw new Error(`Found preview-tagged products with expected names but non-matching seller pairs (ambiguous): ${details}`);
  }

  const bucket = new GridFSBucket(getMongoDb(), { bucketName: BUCKET_NAME, chunkSizeBytes: CHUNK_SIZE_BYTES });

  // Build dry-run/apply plan with target IDs.
  const rows: PlanRow[] = [];
  for (const item of plan) {
    const existingV2 = await findV2ThumbnailFile({
      originalFilename: item.assetFile,
      uploaderId: item.sellerId,
    });
    const targetId = existingV2?._id ? String(existingV2._id) : "(new GridFS file)";
    const action: "update" | "noop" = item.oldThumbnailFileId === targetId ? "noop" : "update";
    rows.push({
      productName: item.productName,
      sellerEmail: item.sellerEmail,
      sellerId: item.sellerId,
      productId: item.productId,
      status: item.status,
      categoryId: item.categoryId,
      oldThumbnailFileId: item.oldThumbnailFileId,
      newThumbnailFileId: targetId,
      assetFile: item.assetFile,
      assetBytes: item.assetBytes,
      assetWidth: item.assetWidth,
      assetHeight: item.assetHeight,
      action,
    });
  }

  const summary = {
    mode: dryRun ? "dry-run" : "apply",
    database: dbName,
    bucket: BUCKET_NAME,
    marker: V2_MARKER,
    matchedProducts: rows.length,
    plannedUpdates: rows.filter((r) => r.action === "update").length,
    plannedNoops: rows.filter((r) => r.action === "noop").length,
    rows,
  };

  console.log(JSON.stringify(summary, null, 2));

  if (dryRun) {
    console.log("DRY RUN ONLY. No files uploaded and no products updated. Re-run with --apply to execute.");
    await mongoose.disconnect();
    return;
  }

  // APPLY: upload (idempotent) and update only thumbnailFileId.
  const applied: Array<{
    productId: string;
    productName: string;
    oldThumbnailFileId: string;
    newThumbnailFileId: string;
    uploaded: boolean;
    updated: boolean;
  }> = [];

  for (const item of plan) {
    const before = await findV2ThumbnailFile({
      originalFilename: item.assetFile,
      uploaderId: item.sellerId,
    });
    const existedBefore = Boolean(before?._id);

    const newId = await uploadPngThumbnail({
      bucket,
      bytes: item.bytes,
      originalFilename: item.assetFile,
      uploaderId: item.sellerId,
    });
    const newIdStr = String(newId);

    let updated = false;
    if (item.oldThumbnailFileId !== newIdStr) {
      const result = await Product.updateOne(
        {
          _id: new ObjectId(item.productId),
          sellerId: new ObjectId(item.sellerId),
          name: item.productName,
          tags: PREVIEW_TAG,
          status: "APPROVED",
        },
        { $set: { thumbnailFileId: newId } }
      );

      // Mongoose updateOne returns matchedCount/modifiedCount
      if (result.matchedCount !== 1) {
        throw new Error(`Refusing/failed to update product (matchedCount=${result.matchedCount}): ${item.productName} (${item.productId})`);
      }
      updated = result.modifiedCount === 1;
      // If matched but not modified, it may already be set (race/idempotent) - verify.
      const after = await Product.findById(item.productId).select("thumbnailFileId").lean() as any;
      if (!after || String(after.thumbnailFileId) !== newIdStr) {
        throw new Error(`Post-update verification failed for product ${item.productName} (${item.productId})`);
      }
    }

    applied.push({
      productId: item.productId,
      productName: item.productName,
      oldThumbnailFileId: item.oldThumbnailFileId,
      newThumbnailFileId: newIdStr,
      uploaded: !existedBefore,
      updated,
    });
  }

  // Write rollback mapping (local file, no secrets).
  const mappingPath = path.resolve(process.cwd(), "src/scripts/assets/homepage-preview-thumbnails/old-to-new-thumbnail-map.v2.json");
  const mapping = {
    marker: V2_MARKER,
    batchId: V2_BATCH_ID,
    database: dbName,
    generatedAt: new Date().toISOString(),
    items: applied.map((a) => ({
      productId: a.productId,
      productName: a.productName,
      oldThumbnailFileId: a.oldThumbnailFileId,
      newThumbnailFileId: a.newThumbnailFileId,
    })),
  };
  fs.writeFileSync(mappingPath, JSON.stringify(mapping, null, 2) + "\n", "utf8");

  console.log(JSON.stringify({ mode: "apply-result", mappingPath, applied }, null, 2));

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("replace-homepage-preview-thumbnails failed:", err instanceof Error ? err.message : String(err));
  try {
    await mongoose.disconnect();
  } catch {
    // ignore disconnect error
  }
  process.exit(1);
});
