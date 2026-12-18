# MongoDB GridFS Private Storage

PixelMart stores product thumbnails, preview images, and digital product files in MongoDB GridFS using the existing MongoDB Atlas connection. No Cloudflare R2 or other external object-storage provider is used.

## Configuration

No storage-specific environment variables are required. GridFS reuses the existing `MONGODB_URI` configuration and the existing Mongoose connection in `src/config/db.ts`.

- Database: existing configured `pixelmart` database connection.
- GridFS bucket: `productFiles`
- Collections used by GridFS: `productFiles.files` and `productFiles.chunks`
- Chunk size: 255 KB (GridFS default)

No second database connection is created. Existing collections and records are not dropped, migrated, or overwritten; GridFS creates only its own bucket collections/indexes as needed on first upload.

## Storage Service

`src/services/storage/storage.service.ts` provides:

- `uploadFile(input)` — validates and streams the file into GridFS, writes metadata, and returns the generated GridFS storage ID plus safe metadata.
- `getFileMetadata(storageId)` — retrieves stored metadata for a GridFS file ID.
- `objectExists(storageId)` — checks whether a GridFS file ID exists.
- `deleteObject(storageId)` — deletes a GridFS file and its chunks; deleting an unknown valid ID is a no-op.
- `getObjectStream(storageId)` — opens a backend-only `Readable` download stream with metadata for future authorized routes.

Storage IDs are server-generated MongoDB `ObjectId` hex strings. GridFS itself uses unique ObjectIds for each file, and the generated GridFS `filename` is an internal safe key under separate prefixes:

- `thumbnails/`
- `previews/`
- `digital-files/`

User-provided filenames are never used as storage IDs, filenames, or paths. They are validated and retained only as metadata.

### Stored Metadata

Each GridFS file document stores metadata including:

- `kind`: `thumbnail`, `preview`, or `digitalFile`
- `category`: `thumbnails`, `previews`, or `digital-files`
- `originalFilename`
- `mimeType`
- `size`
- `uploaderId`

The actual byte length is also maintained by GridFS in the file document's `length` field and is verified during streaming upload.

## Upload Safety

`src/services/storage/upload-validation.ts` provides reusable validation:

- Safe original filename validation (rejects path separators, traversal patterns, control characters, empty/oversized names).
- MIME type normalization and allow-list validation.
- Extension matching against the declared MIME type.
- File signature/magic-byte verification (JPEG, PNG, WebP, GIF, PDF, ZIP-based formats including EPUB, and PSD).
- Configurable maximum file-size limits.
- Uploader ID validation.
- Metadata filename sanitization.

For byte bodies, the leading bytes are validated directly. For streams, the service peeks at most the first 64 bytes to validate the file signature, then streams the buffered prefix plus the remaining stream through a byte-counting transform. Files are never loaded entirely into memory; uploads use GridFS streaming with backpressure. The actual streamed byte count must match the declared size, and cleanup removes partial chunks/file data if streaming or validation fails.

Default limits are defined in `src/services/storage/upload-validation.config.ts` and can be overridden by passing `UploadValidationOptions`:

| Kind | Default max size | Default allowed MIME types |
| --- | --- | --- |
| `thumbnail` | 5 MB | `image/jpeg`, `image/png`, `image/webp` |
| `preview` | 10 MB | `image/jpeg`, `image/png`, `image/webp` |
| `digitalFile` | 500 MB | `application/pdf`, `application/zip`, `application/x-zip-compressed`, `application/epub+zip`, `image/vnd.adobe.photoshop`, `application/x-photoshop` |

These are foundation defaults and remain configurable through `UploadValidationOptions`.

## Security and Access

- No public download endpoint is implemented in this task.
- No presigned URLs, public URLs, public bucket access, or static file serving are implemented.
- Future download routes must authenticate the user and verify authorization (owner, admin, or successful purchase entitlement for digital files) before calling `getObjectStream`.
- Provider/database errors are wrapped in safe storage errors; MongoDB credentials and raw database error details are never returned to API clients or written by the storage service.
- Download responses should stream with safe headers and never expose direct database identifiers beyond the authorized operation's needs.

## Verification

Run:

```bash
npm run typecheck
npm run build
npm run storage:verify
```

`storage:verify` connects through the existing `connectDB()` configuration and performs read-only checks that the `productFiles` GridFS bucket is queryable and reports whether its collections exist. It does not upload test files, delete records, or print connection strings/credentials.

Live GridFS upload/download tests require a disposable test database or explicit approval to write test files; they are not run against production data by default.
