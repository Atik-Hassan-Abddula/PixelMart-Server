import mongoose from "mongoose";
import { GridFSBucket, ObjectId } from "mongodb";
import { connectDB, getMongoDb } from "../config/db.js";
import { Category } from "../modules/categories/models/category.model.js";
import { User } from "../modules/users/models/user.model.js";
import { Product } from "../modules/products/models/product.model.js";
import { Review } from "../modules/reviews/models/review.model.js";
import { Order } from "../modules/orders/models/order.model.js";

const MARKER = "PIXELMART_HOMEPAGE_PREVIEW_2026";
const BATCH_ID = MARKER;
const DB_NAME_EXPECTED = "pixelmart";

// Tiny valid 1x1 transparent PNG.
const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8" +
  "zwAAAgYBAy1l9ZgAAAAASUVORK5CYII=";
const PNG_BYTES = Buffer.from(PNG_BASE64, "base64");
// Minimal valid PDF.
const PDF_BYTES = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length 44>>stream\nBT /F1 18 Tf 20 100 Td (PixelMart Preview) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\nxref\n0 6\n0000000000 65535 f \n0000000010 00000 n \n0000000053 00000 n \n0000000102 00000 n \n0000000212 00000 n \n0000000305 00000 n \ntrailer<</Root 1 0 R/Size 6>>\nstartxref\n360\n%%EOF\n"
);

type AnyDoc = any;

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

async function uploadGridFsFile(params: {
  bucket: GridFSBucket;
  kind: "thumbnail" | "preview" | "digitalFile";
  mimeType: string;
  originalFilename: string;
  uploaderId: string;
  bytes: Buffer;
}) {
  const existing = await getMongoDb().collection("productFiles.files").findOne({
    filename: params.originalFilename,
    "metadata.marker": MARKER,
  });
  if (existing?._id) return existing._id as ObjectId;

  const id = new ObjectId();
  const stream = params.bucket.openUploadStreamWithId(id, params.originalFilename, {
    metadata: {
      kind: params.kind,
      category: params.kind === "thumbnail" ? "thumbnails" : params.kind === "preview" ? "previews" : "digital-files",
      originalFilename: params.originalFilename,
      mimeType: params.mimeType,
      size: params.bytes.length,
      uploaderId: params.uploaderId,
      marker: MARKER,
      batchId: BATCH_ID,
    },
  });

  await new Promise<void>((resolve, reject) => {
    stream.on("error", reject);
    stream.on("finish", () => resolve());
    stream.end(params.bytes);
  });

  return id;
}

async function main() {
  await connectDB();

  const dbName = mongoose.connection.name;
  if (dbName !== DB_NAME_EXPECTED) {
    throw new Error(`Refusing to write: connected database is "${dbName}", expected "${DB_NAME_EXPECTED}".`);
  }

  const summary = {
    database: dbName,
    marker: MARKER,
    categoriesInserted: 0,
    categoriesExisting: 0,
    sellersInserted: 0,
    sellersExisting: 0,
    buyersInserted: 0,
    buyersExisting: 0,
    productsInserted: 0,
    productsExisting: 0,
    reviewsInserted: 0,
    reviewsExisting: 0,
    gridFsFilesInserted: 0,
    gridFsFilesExisting: 0,
  };

  const bucket = new GridFSBucket(getMongoDb(), { bucketName: "productFiles", chunkSizeBytes: 255 * 1024 });

  // Categories
  const categorySpecs = [
    { name: "UI Kits", slug: "ui-kits-preview-2026" },
    { name: "Website Templates", slug: "website-templates-preview-2026" },
    { name: "Source Code", slug: "source-code-preview-2026" },
    { name: "Graphics & Illustrations", slug: "graphics-illustrations-preview-2026" },
    { name: "E-books", slug: "ebooks-preview-2026" },
    { name: "Presentation Templates", slug: "presentation-templates-preview-2026" },
  ];

  const categories: AnyDoc[] = [];
  for (const spec of categorySpecs) {
    let cat = await Category.findOne({ slug: spec.slug });
    if (!cat) {
      cat = await Category.create({ name: spec.name, slug: spec.slug, isActive: true });
      summary.categoriesInserted++;
    } else {
      summary.categoriesExisting++;
    }
    categories.push(cat);
  }

  // Sellers
  const sellerSpecs = [
    { name: "Preview Studio Ava", email: "preview.seller.ava.2026@pixelmart-preview.local" },
    { name: "Preview Studio Noor", email: "preview.seller.noor.2026@pixelmart-preview.local" },
    { name: "Preview Studio Rafi", email: "preview.seller.rafi.2026@pixelmart-preview.local" },
    { name: "Preview Studio Mina", email: "preview.seller.mina.2026@pixelmart-preview.local" },
  ];
  const sellers: AnyDoc[] = [];
  for (const spec of sellerSpecs) {
    let user = await User.findOne({ email: spec.email.toLowerCase() });
    if (!user) {
      user = await User.create({ name: spec.name, email: spec.email.toLowerCase(), role: "SELLER", status: "ACTIVE" });
      summary.sellersInserted++;
    } else {
      summary.sellersExisting++;
    }
    sellers.push(user);
  }

  // Buyers for reviews (schema requires buyerId/orderId; reviews must be realistic but demo-only)
  const buyerSpecs = [
    { name: "Preview Buyer Liam", email: "preview.buyer.liam.2026@pixelmart-preview.local" },
    { name: "Preview Buyer Sara", email: "preview.buyer.sara.2026@pixelmart-preview.local" },
    { name: "Preview Buyer Arif", email: "preview.buyer.arif.2026@pixelmart-preview.local" },
    { name: "Preview Buyer Nila", email: "preview.buyer.nila.2026@pixelmart-preview.local" },
  ];
  const buyers: AnyDoc[] = [];
  for (const spec of buyerSpecs) {
    let user = await User.findOne({ email: spec.email.toLowerCase() });
    if (!user) {
      user = await User.create({ name: spec.name, email: spec.email.toLowerCase(), role: "BUYER", status: "ACTIVE" });
      summary.buyersInserted++;
    } else {
      summary.buyersExisting++;
    }
    buyers.push(user);
  }

  // Helper to count existing gridfs file by marker filename
  const gridFsExists = async (filename: string) => Boolean(await getMongoDb().collection("productFiles.files").findOne({ filename, "metadata.marker": MARKER }));

  // Products
  const productSpecs = [
    { name: "PixelMart Preview UI Dashboard Kit", category: "UI Kits", seller: 0, price: 29, discount: 19, fileType: "application/zip", ext: "zip", desc: "A clean dashboard UI kit for SaaS products.", full: "Includes reusable dashboard screens, charts, and settings layouts for modern SaaS applications. Preview sample record." , tags: ["ui-kit","dashboard","saas"] },
    { name: "PixelMart Preview Mobile App UI Kit", category: "UI Kits", seller: 1, price: 24, discount: 17, fileType: "application/zip", ext: "zip", desc: "Mobile app screens for fintech and productivity apps.", full: "A polished mobile UI kit with onboarding, profile, and analytics screens. Preview sample record.", tags: ["mobile","ui-kit","figma-ready"] },
    { name: "PixelMart Preview Agency Website Template", category: "Website Templates", seller: 2, price: 39, discount: 29, fileType: "application/zip", ext: "zip", desc: "Responsive agency landing page template.", full: "A modern responsive agency template with portfolio, services, and contact sections. Preview sample record.", tags: ["website","agency","template"] },
    { name: "PixelMart Preview Portfolio Website Template", category: "Website Templates", seller: 3, price: 22, discount: null, fileType: "application/zip", ext: "zip", desc: "Personal portfolio template for creators.", full: "A minimal personal portfolio website template with project and about sections. Preview sample record.", tags: ["portfolio","website","personal"] },
    { name: "PixelMart Preview React Admin Starter", category: "Source Code", seller: 0, price: 49, discount: 35, fileType: "application/zip", ext: "zip", desc: "React admin starter with auth-ready layouts.", full: "Source code starter for admin dashboards with reusable components and layouts. Preview sample record.", tags: ["react","source-code","admin"] },
    { name: "PixelMart Preview Node API Boilerplate", category: "Source Code", seller: 1, price: 34, discount: 25, fileType: "application/zip", ext: "zip", desc: "Node.js API boilerplate for SaaS backends.", full: "A clean Node.js API starter with modular structure and common backend patterns. Preview sample record.", tags: ["nodejs","api","boilerplate"] },
    { name: "PixelMart Preview Icon Pack", category: "Graphics & Illustrations", seller: 2, price: 18, discount: 12, fileType: "application/zip", ext: "zip", desc: "500 clean line icons for web and apps.", full: "A versatile icon pack with business, UI, and marketing icons. Preview sample record.", tags: ["icons","graphics","vector"] },
    { name: "PixelMart Preview Illustration Set", category: "Graphics & Illustrations", seller: 3, price: 27, discount: 20, fileType: "application/zip", ext: "zip", desc: "Flat illustrations for startup landing pages.", full: "A colorful illustration set for hero sections, empty states, and onboarding screens. Preview sample record.", tags: ["illustration","startup","graphics"] },
    { name: "PixelMart Preview Freelance Pricing E-book", category: "E-books", seller: 0, price: 15, discount: 9, fileType: "application/pdf", ext: "pdf", desc: "Practical e-book on freelance pricing.", full: "A concise e-book covering freelance pricing strategies, proposals, and value-based pricing. Preview sample record.", tags: ["ebook","freelance","business"] },
    { name: "PixelMart Preview UX Research E-book", category: "E-books", seller: 1, price: 19, discount: null, fileType: "application/pdf", ext: "pdf", desc: "Beginner-friendly UX research guide.", full: "An e-book introducing UX research methods, interview scripts, and usability testing basics. Preview sample record.", tags: ["ebook","ux","research"] },
    { name: "PixelMart Preview Pitch Deck Template", category: "Presentation Templates", seller: 2, price: 21, discount: 14, fileType: "application/zip", ext: "zip", desc: "Startup pitch deck presentation template.", full: "A modern pitch deck template with investor-ready slides and clean typography. Preview sample record.", tags: ["presentation","pitch-deck","startup"] },
    { name: "PixelMart Preview Marketing Slides Template", category: "Presentation Templates", seller: 3, price: 16, discount: 11, fileType: "application/zip", ext: "zip", desc: "Marketing presentation slides for campaigns.", full: "Presentation template for marketing plans, campaign reports, and growth metrics. Preview sample record.", tags: ["presentation","marketing","slides"] },
  ];

  const createdProducts: AnyDoc[] = [];
  for (let i = 0; i < productSpecs.length; i++) {
    const spec = productSpecs[i];
    if (!spec) {
      throw new Error("Preview seed setup error: missing product spec.");
    }
    const seller = sellers[spec.seller];
    const category = categories.find((c) => c.name === spec.category);
    if (!seller || !category) throw new Error("Preview seed setup error: missing seller/category");

    const existing = await Product.findOne({ name: spec.name, sellerId: seller._id });
    if (existing) {
      summary.productsExisting++;
      createdProducts.push(existing);
      continue;
    }

    // Upload thumbnail (PNG) and digital file (PDF or ZIP bytes as appropriate)
    const thumbName = `${MARKER.toLowerCase()}-${slugify(spec.name)}-thumb.png`;
    const digitalName = `${MARKER.toLowerCase()}-${slugify(spec.name)}-digital.${spec.ext}`;
    const thumbExisted = await gridFsExists(thumbName);
    const digitalExisted = await gridFsExists(digitalName);

    const thumbnailFileId = await uploadGridFsFile({
      bucket,
      kind: "thumbnail",
      mimeType: "image/png",
      originalFilename: thumbName,
      uploaderId: String(seller._id),
      bytes: PNG_BYTES,
    });
    const ZIP_BYTES = Buffer.from([80,75,5,6,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]);
    const digitalBytes = spec.ext === "pdf" ? PDF_BYTES : ZIP_BYTES; // minimal valid empty ZIP for preview placeholder
    const digitalMime = spec.ext === "pdf" ? "application/pdf" : "application/zip";
    const digitalFileId = await uploadGridFsFile({
      bucket,
      kind: "digitalFile",
      mimeType: digitalMime,
      originalFilename: digitalName,
      uploaderId: String(seller._id),
      bytes: digitalBytes,
    });

    if (!thumbExisted) summary.gridFsFilesInserted++; else summary.gridFsFilesExisting++;
    if (!digitalExisted) summary.gridFsFilesInserted++; else summary.gridFsFilesExisting++;

    const product = await Product.create({
      name: spec.name,
      categoryId: category._id,
      shortDescription: spec.desc,
      fullDescription: spec.full,
      thumbnailFileId,
      previewImageFileIds: [],
      digitalFileId,
      regularPrice: spec.price,
      discountPrice: spec.discount,
      tags: [...spec.tags, "preview-2026"],
      fileType: digitalMime,
      fileSize: digitalBytes.length,
      sellerId: seller._id,
      status: "APPROVED",
      rejectionReason: null,
    });
    summary.productsInserted++;
    createdProducts.push(product);
  }

  // Reviews (visible, associated with demo buyers and inserted products only)
  // Review schema requires orderId and unique (productId,buyerId). We create demo orders owned by preview buyers for eligibility traceability marker? 
  // BUT instruction says "Do not create fake Stripe transactions, real payment records..." and also "Do not fabricate successful payment events".
  // Creating PAID orders would fabricate paid status; creating PENDING is not PAID.
  // However review records themselves can exist if inserted directly? The public reviews API only reads reviews with visibilityStatus VISIBLE and approved product; it does not re-check payment.
  // The review *creation API* enforces eligibility, but we are inserting data via script (not via API). We must not violate schema constraints.
  // Schema requires orderId (ObjectId) and buyerId/productId/rating. It does not require payment record. We'll create PENDING_PAYMENT demo orders (no payment record, not paid) as order linkage for schema, owned by preview buyers only.
  // This does not fabricate successful payment events/transactions/sessions.

  // Order model imported above
  const reviewSpecs = [
    { buyer: 0, product: 0, rating: 5, comment: "Clean layout and very easy to customize. Great preview sample." },
    { buyer: 1, product: 1, rating: 4, comment: "Useful screens and solid structure for a starter project." },
    { buyer: 2, product: 2, rating: 5, comment: "The template looks professional and responsive." },
    { buyer: 3, product: 4, rating: 5, comment: "Saved me a lot of setup time. Well organized code." },
    { buyer: 0, product: 6, rating: 4, comment: "Nice icon variety and consistent style." },
    { buyer: 1, product: 8, rating: 5, comment: "Clear writing and practical pricing advice." },
    { buyer: 2, product: 10, rating: 4, comment: "Good slide structure for startup presentations." },
    { buyer: 3, product: 11, rating: 5, comment: "Polished marketing slides with modern visuals." },
  ];

  for (const spec of reviewSpecs) {
    const buyer = buyers[spec.buyer];
    const product = createdProducts[spec.product];
    if (!buyer || !product) continue;

    const existingReview = await Review.findOne({ buyerId: buyer._id, productId: product._id });
    if (existingReview) {
      summary.reviewsExisting++;
      continue;
    }

    // Create a demo pending order as schema linkage only (no paid status, no payment record).
    const orderMarkerKey = `${MARKER}:order:${String(buyer._id)}:${String(product._id)}`;
    let order = await Order.findOne({ buyerId: buyer._id, checkoutIdempotencyKey: orderMarkerKey });
    if (!order) {
      const effectivePrice = product.discountPrice ?? product.regularPrice;
      order = await Order.create({
        buyerId: buyer._id,
        items: [{
          productId: product._id,
          sellerId: product.sellerId,
          productNameSnapshot: product.name,
          categoryId: product.categoryId,
          thumbnailFileId: product.thumbnailFileId,
          digitalFileId: product.digitalFileId,
          unitPrice: product.regularPrice,
          discountPrice: product.discountPrice ?? null,
          effectivePrice,
          quantity: 1,
          lineTotal: effectivePrice,
        }],
        subtotal: effectivePrice,
        total: effectivePrice,
        currency: "USD",
        paymentStatus: "PENDING_PAYMENT",
        checkoutIdempotencyKey: orderMarkerKey,
        paidAt: null,
        paymentId: null,
      });
    }

    await Review.create({
      productId: product._id,
      buyerId: buyer._id,
      orderId: order._id,
      rating: spec.rating,
      comment: spec.comment,
      visibilityStatus: "VISIBLE",
    });
    summary.reviewsInserted++;
  }

  console.log(JSON.stringify(summary, null, 2));
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Seed failed:", err instanceof Error ? err.message : String(err));
  try { await mongoose.disconnect(); } catch {}
  process.exit(1);
});
