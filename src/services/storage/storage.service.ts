import { randomBytes } from "node:crypto";
import { PassThrough, Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { GridFSBucket, ObjectId, type GridFSFile } from "mongodb";
import { getMongoDb } from "../../config/db.js";
import { StorageError, StorageValidationError } from "./storage.errors.js";
import {
  STORAGE_PREFIXES,
  type RetrievedStorageObject,
  type StorageFileKind,
  type StoredFileMetadata,
  type UploadFileInput,
  type ValidatedUploadFile,
} from "./storage.types.js";
import { validateUploadFile, validateUploaderId } from "./upload-validation.js";

export const GRIDFS_BUCKET_NAME = "productFiles";

const GRIDFS_CHUNK_SIZE_BYTES = 255 * 1024;
const STORAGE_ID_PATTERN = /^[a-f0-9]{24}$/i;
const HEADER_SAMPLE_BYTES = 64;

export function getGridFSBucket(): GridFSBucket {
  try {
    return new GridFSBucket(getMongoDb(), {
      bucketName: GRIDFS_BUCKET_NAME,
      chunkSizeBytes: GRIDFS_CHUNK_SIZE_BYTES,
    });
  } catch {
    logStorageFailure("initialization");

    throw new StorageError(
      "File storage is unavailable.",
      500,
      "STORAGE_UNAVAILABLE"
    );
  }
}

function logStorageFailure(operation: string): void {
  console.error(`GridFS storage ${operation} failed.`);
}

function parseStorageId(storageId: string): ObjectId {
  if (typeof storageId !== "string" || !STORAGE_ID_PATTERN.test(storageId)) {
    throw new StorageValidationError("Invalid storage ID.");
  }

  return new ObjectId(storageId);
}

function isStorageFileKind(value: unknown): value is StorageFileKind {
  return (
    value === "thumbnail" ||
    value === "preview" ||
    value === "digitalFile" ||
    value === "profileImage"
  );
}

function generateStorageFilename(
  kind: StorageFileKind,
  extension: string
): string {
  const prefix = STORAGE_PREFIXES[kind];
  const uniqueToken = randomBytes(24).toString("hex");

  return `${prefix}/${uniqueToken}${extension}`;
}

function toBufferChunk(value: unknown): Buffer {
  if (Buffer.isBuffer(value)) {
    return value;
  }

  if (value instanceof Uint8Array) {
    return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  }

  if (typeof value === "string") {
    return Buffer.from(value);
  }

  throw new StorageValidationError("Invalid upload stream data.");
}

interface PeekedStream {
  headerBytes: Uint8Array;
  bodyStream: Readable;
}

async function peekStreamHeader(
  source: Readable,
  byteLimit: number
): Promise<PeekedStream> {
  const iterator = source[Symbol.asyncIterator]();
  const bufferedChunks: Buffer[] = [];
  let bufferedBytes = 0;
  let sourceDone = false;

  try {
    while (bufferedBytes < byteLimit) {
      const next = await iterator.next();

      if (next.done) {
        sourceDone = true;
        break;
      }

      const chunk = toBufferChunk(next.value);

      if (chunk.length === 0) {
        continue;
      }

      bufferedChunks.push(chunk);
      bufferedBytes += chunk.length;
    }
  } catch (error) {
    if (!source.destroyed) {
      source.destroy();
    }

    if (error instanceof StorageValidationError) {
      throw error;
    }

    logStorageFailure("stream read");

    throw new StorageError(
      "Unable to read upload stream.",
      500,
      "STORAGE_UPLOAD_STREAM_FAILED"
    );
  }

  const headerBytes = Buffer.allocUnsafe(
    Math.min(bufferedBytes, byteLimit)
  );
  let copiedBytes = 0;

  for (const chunk of bufferedChunks) {
    if (copiedBytes >= headerBytes.length) {
      break;
    }

    const remaining = headerBytes.length - copiedBytes;
    const piece =
      chunk.length <= remaining ? chunk : chunk.subarray(0, remaining);

    piece.copy(headerBytes, copiedBytes);
    copiedBytes += piece.length;
  }

  async function* streamChunks(): AsyncGenerator<Buffer> {
    try {
      for (const chunk of bufferedChunks) {
        yield chunk;
      }

      if (!sourceDone) {
        while (true) {
          const next = await iterator.next();

          if (next.done) {
            sourceDone = true;
            break;
          }

          yield toBufferChunk(next.value);
        }
      }
    } finally {
      sourceDone = true;

      if (!source.destroyed) {
        source.destroy();
      }
    }
  }

  const bodyStream = Readable.from(streamChunks(), { objectMode: false });

  return { headerBytes, bodyStream };
}

function createSizeValidator(expectedSize: number): Transform {
  let actualSize = 0;

  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      const buffer = toBufferChunk(chunk);
      actualSize += buffer.length;

      if (actualSize > expectedSize) {
        callback(
          new StorageValidationError(
            "The uploaded file exceeds the declared size.",
            "STORAGE_SIZE_MISMATCH"
          )
        );
        return;
      }

      callback(null, buffer);
    },
    flush(callback) {
      if (actualSize !== expectedSize) {
        callback(
          new StorageValidationError(
            "The declared file size does not match the uploaded content.",
            "STORAGE_SIZE_MISMATCH"
          )
        );
        return;
      }

      callback();
    },
  });
}

function createSafeDownloadStream(downloadStream: Readable): Readable {
  const safeStream = new PassThrough();

  downloadStream.on("error", () => {
    logStorageFailure("download stream");
    safeStream.destroy(
      new StorageError(
        "Unable to stream file.",
        500,
        "STORAGE_DOWNLOAD_FAILED"
      )
    );
  });

  safeStream.on("close", () => {
    if (!downloadStream.destroyed) {
      downloadStream.destroy();
    }
  });

  downloadStream.pipe(safeStream);

  return safeStream;
}

async function findFileDocument(
  bucket: GridFSBucket,
  fileId: ObjectId
): Promise<GridFSFile | null> {
  const files = await bucket.find({ _id: fileId }).limit(1).toArray();

  return files[0] ?? null;
}

function mapFileDocumentToMetadata(file: GridFSFile): StoredFileMetadata {
  if (!(file._id instanceof ObjectId)) {
    throw new Error("Invalid stored file identifier.");
  }

  const metadata = file.metadata;

  if (!metadata || typeof metadata !== "object") {
    throw new Error("Invalid stored file metadata.");
  }

  const kind = metadata.kind;
  const mimeType = metadata.mimeType;
  const originalFilename = metadata.originalFilename;
  const uploaderId = metadata.uploaderId;

  if (
    !isStorageFileKind(kind) ||
    typeof mimeType !== "string" ||
    mimeType.length === 0 ||
    typeof originalFilename !== "string" ||
    originalFilename.length === 0 ||
    typeof uploaderId !== "string" ||
    uploaderId.length === 0 ||
    !Number.isSafeInteger(file.length) ||
    file.length < 0
  ) {
    throw new Error("Invalid stored file metadata.");
  }

  return {
    storageId: file._id.toHexString(),
    kind,
    mimeType,
    size: file.length,
    originalFilename,
    uploaderId,
  };
}

async function cleanupFailedUpload(
  bucket: GridFSBucket,
  fileId: ObjectId
): Promise<void> {
  try {
    // GridFS delete also removes orphaned chunks before reporting a missing file.
    await bucket.delete(fileId);
  } catch {
    // Best-effort compensation; the original failure is reported safely.
  }
}

export async function uploadFile(
  input: UploadFileInput
): Promise<StoredFileMetadata> {
  const uploaderId = validateUploaderId(input.uploaderId);
  let bodyStream: Readable;
  let headerBytes: Uint8Array;
  let sourceStream: Readable | null = null;

  if (input.body instanceof Uint8Array) {
    if (input.body.byteLength !== input.size) {
      throw new StorageValidationError(
        "The declared file size does not match the uploaded content.",
        "STORAGE_SIZE_MISMATCH"
      );
    }

    const byteBuffer = Buffer.isBuffer(input.body)
      ? input.body
      : Buffer.from(
          input.body.buffer,
          input.body.byteOffset,
          input.body.byteLength
        );

    headerBytes = byteBuffer.subarray(0, HEADER_SAMPLE_BYTES);
    bodyStream = Readable.from([byteBuffer], { objectMode: false });
  } else if (input.body instanceof Readable) {
    sourceStream = input.body;

    const peeked = await peekStreamHeader(input.body, HEADER_SAMPLE_BYTES);

    headerBytes = peeked.headerBytes;
    bodyStream = peeked.bodyStream;
  } else {
    throw new StorageValidationError("Invalid upload body.");
  }

  let validated: ValidatedUploadFile;

  try {
    validated = validateUploadFile(
      {
        kind: input.kind,
        originalFilename: input.originalFilename,
        mimeType: input.mimeType,
        size: input.size,
        headerBytes,
      },
      input.validationOptions
    );
  } catch (error) {
    if (!bodyStream.destroyed) {
      bodyStream.destroy();
    }

    if (sourceStream && !sourceStream.destroyed) {
      sourceStream.destroy();
    }

    throw error;
  }

  const fileId = new ObjectId();
  const storedFilename = generateStorageFilename(
    validated.kind,
    validated.extension
  );

  const metadata = {
    kind: validated.kind,
    category: STORAGE_PREFIXES[validated.kind],
    originalFilename: validated.originalFilename,
    mimeType: validated.mimeType,
    size: validated.size,
    uploaderId,
  };

  let bucket: GridFSBucket | undefined;

  try {
    bucket = getGridFSBucket();

    const uploadStream = bucket.openUploadStreamWithId(
      fileId,
      storedFilename,
      { metadata }
    );

    await pipeline(
      bodyStream,
      createSizeValidator(validated.size),
      uploadStream
    );
  } catch (error) {
    if (!bodyStream.destroyed) {
      bodyStream.destroy();
    }

    if (sourceStream && !sourceStream.destroyed) {
      sourceStream.destroy();
    }

    if (bucket) {
      await cleanupFailedUpload(bucket, fileId);
    }

    if (error instanceof StorageValidationError) {
      throw error;
    }

    logStorageFailure("upload");

    throw new StorageError(
      "Unable to store file.",
      500,
      "STORAGE_UPLOAD_FAILED"
    );
  }

  return {
    storageId: fileId.toHexString(),
    kind: validated.kind,
    mimeType: validated.mimeType,
    size: validated.size,
    originalFilename: validated.originalFilename,
    uploaderId,
  };
}

export async function getFileMetadata(
  storageId: string
): Promise<StoredFileMetadata> {
  const fileId = parseStorageId(storageId);
  const bucket = getGridFSBucket();
  let file: GridFSFile | null;

  try {
    file = await findFileDocument(bucket, fileId);
  } catch {
    logStorageFailure("metadata lookup");

    throw new StorageError(
      "Unable to retrieve file metadata.",
      500,
      "STORAGE_METADATA_FAILED"
    );
  }

  if (!file) {
    throw new StorageError("File not found.", 404, "STORAGE_OBJECT_NOT_FOUND");
  }

  try {
    return mapFileDocumentToMetadata(file);
  } catch {
    logStorageFailure("metadata validation");

    throw new StorageError(
      "Stored file metadata is invalid.",
      500,
      "STORAGE_METADATA_FAILED"
    );
  }
}

export async function objectExists(storageId: string): Promise<boolean> {
  const fileId = parseStorageId(storageId);
  const bucket = getGridFSBucket();

  try {
    return (await findFileDocument(bucket, fileId)) !== null;
  } catch {
    logStorageFailure("existence check");

    throw new StorageError(
      "Unable to check file storage.",
      500,
      "STORAGE_EXISTS_FAILED"
    );
  }
}

export async function deleteObject(storageId: string): Promise<void> {
  const fileId = parseStorageId(storageId);
  const bucket = getGridFSBucket();

  try {
    const file = await findFileDocument(bucket, fileId);

    if (!file) {
      return;
    }

    await bucket.delete(fileId);
  } catch {
    logStorageFailure("delete");

    throw new StorageError(
      "Unable to delete file.",
      500,
      "STORAGE_DELETE_FAILED"
    );
  }
}

export async function getObjectStream(
  storageId: string
): Promise<RetrievedStorageObject> {
  const fileId = parseStorageId(storageId);
  const bucket = getGridFSBucket();
  let file: GridFSFile | null;

  try {
    file = await findFileDocument(bucket, fileId);
  } catch {
    logStorageFailure("download lookup");

    throw new StorageError(
      "Unable to retrieve file.",
      500,
      "STORAGE_DOWNLOAD_FAILED"
    );
  }

  if (!file) {
    throw new StorageError("File not found.", 404, "STORAGE_OBJECT_NOT_FOUND");
  }

  let metadata: StoredFileMetadata;

  try {
    metadata = mapFileDocumentToMetadata(file);
  } catch {
    logStorageFailure("download metadata");

    throw new StorageError(
      "Stored file metadata is invalid.",
      500,
      "STORAGE_DOWNLOAD_FAILED"
    );
  }

  let stream: Readable;

  try {
    stream = createSafeDownloadStream(bucket.openDownloadStream(fileId));
  } catch {
    logStorageFailure("download stream");

    throw new StorageError(
      "Unable to retrieve file.",
      500,
      "STORAGE_DOWNLOAD_FAILED"
    );
  }

  return {
    stream,
    storageId: metadata.storageId,
    kind: metadata.kind,
    contentType: metadata.mimeType,
    contentLength: metadata.size,
    lastModified:
      file.uploadDate instanceof Date ? file.uploadDate : null,
    originalFilename: metadata.originalFilename,
    uploaderId: metadata.uploaderId,
  };
}
