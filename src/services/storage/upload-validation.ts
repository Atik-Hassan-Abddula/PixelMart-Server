import { StorageValidationError } from "./storage.errors.js";
import { DEFAULT_UPLOAD_VALIDATION_OPTIONS } from "./upload-validation.config.js";
import {
  STORAGE_FILE_KINDS,
  type FileSignature,
  type StorageFileKind,
  type UploadValidationOptions,
  type ValidateUploadFileInput,
  type ValidatedUploadFile,
} from "./storage.types.js";

const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F]/;
const MIME_TYPE_PATTERN = /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/;
const EXTENSION_PATTERN = /^\.[a-z0-9]{1,10}$/;
const MAX_ORIGINAL_FILENAME_LENGTH = 255;
const MAX_METADATA_FILENAME_LENGTH = 200;
const MAX_SIGNATURE_SCAN_BYTES = 64;
const MAX_UPLOADER_ID_LENGTH = 128;

function matchesBytes(
  headerBytes: Uint8Array,
  expected: readonly number[],
  offset = 0
): boolean {
  if (headerBytes.length < offset + expected.length) {
    return false;
  }

  return expected.every(
    (value, index) => headerBytes[offset + index] === value
  );
}

function matchesAscii(
  headerBytes: Uint8Array,
  expected: string,
  offset = 0
): boolean {
  if (headerBytes.length < offset + expected.length) {
    return false;
  }

  for (let index = 0; index < expected.length; index += 1) {
    if (headerBytes[offset + index] !== expected.charCodeAt(index)) {
      return false;
    }
  }

  return true;
}

export function normalizeMimeType(mimeType: string): string {
  if (typeof mimeType !== "string") {
    throw new StorageValidationError("A valid file MIME type is required.");
  }

  const normalized = (mimeType.split(";", 1)[0] ?? "").trim().toLowerCase();

  if (!MIME_TYPE_PATTERN.test(normalized)) {
    throw new StorageValidationError("A valid file MIME type is required.");
  }

  return normalized;
}

export function validateOriginalFilename(originalFilename: string): string {
  if (typeof originalFilename !== "string") {
    throw new StorageValidationError("A valid original filename is required.");
  }

  const trimmed = originalFilename.trim();

  if (!trimmed || trimmed.length > MAX_ORIGINAL_FILENAME_LENGTH) {
    throw new StorageValidationError("A valid original filename is required.");
  }

  if (
    trimmed === "." ||
    trimmed === ".." ||
    trimmed.includes("/") ||
    trimmed.includes("\\") ||
    trimmed.includes("..") ||
    CONTROL_CHARACTERS.test(trimmed)
  ) {
    throw new StorageValidationError("The original filename is not safe.");
  }

  return trimmed;
}

export function extractFileExtension(originalFilename: string): string {
  const lastDot = originalFilename.lastIndexOf(".");

  if (lastDot <= 0 || lastDot === originalFilename.length - 1) {
    throw new StorageValidationError(
      "The file must include a valid filename extension."
    );
  }

  const extension = originalFilename.slice(lastDot).toLowerCase();

  if (!EXTENSION_PATTERN.test(extension)) {
    throw new StorageValidationError(
      "The file must include a valid filename extension."
    );
  }

  return extension;
}

export function sanitizeFilenameForMetadata(
  originalFilename: string
): string {
  const safe = originalFilename
    .replace(/[^\x20-\x7E]/g, "_")
    .replace(/[\\/:*?"<>|\r\n\t]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_METADATA_FILENAME_LENGTH);

  return safe.length > 0 ? safe : "file";
}

export function validateUploaderId(uploaderId: string): string {
  if (typeof uploaderId !== "string") {
    throw new StorageValidationError("A valid uploader ID is required.");
  }

  const trimmed = uploaderId.trim();

  if (
    !trimmed ||
    trimmed.length > MAX_UPLOADER_ID_LENGTH ||
    CONTROL_CHARACTERS.test(trimmed)
  ) {
    throw new StorageValidationError("A valid uploader ID is required.");
  }

  return trimmed;
}

export function detectFileSignature(
  headerBytes: Uint8Array
): FileSignature | null {
  if (!(headerBytes instanceof Uint8Array) || headerBytes.length === 0) {
    throw new StorageValidationError("File content could not be verified.");
  }

  const sample = headerBytes.subarray(0, MAX_SIGNATURE_SCAN_BYTES);

  if (matchesBytes(sample, [0xff, 0xd8, 0xff])) {
    return "jpeg";
  }

  if (
    matchesBytes(sample, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  ) {
    return "png";
  }

  if (matchesAscii(sample, "RIFF") && matchesAscii(sample, "WEBP", 8)) {
    return "webp";
  }

  if (matchesAscii(sample, "GIF87a") || matchesAscii(sample, "GIF89a")) {
    return "gif";
  }

  if (matchesAscii(sample, "%PDF-")) {
    return "pdf";
  }

  if (matchesAscii(sample, "8BPS")) {
    return "psd";
  }

  if (
    sample.length >= 4 &&
    sample[0] === 0x50 &&
    sample[1] === 0x4b &&
    ((sample[2] === 0x03 && sample[3] === 0x04) ||
      (sample[2] === 0x05 && sample[3] === 0x06) ||
      (sample[2] === 0x07 && sample[3] === 0x08))
  ) {
    return "zip";
  }

  return null;
}

function assertKnownKind(kind: StorageFileKind): void {
  if (!STORAGE_FILE_KINDS.includes(kind)) {
    throw new StorageValidationError("Unsupported storage file kind.");
  }
}

export function validateUploadFile(
  input: ValidateUploadFileInput,
  options: UploadValidationOptions = DEFAULT_UPLOAD_VALIDATION_OPTIONS
): ValidatedUploadFile {
  assertKnownKind(input.kind);

  const originalFilename = validateOriginalFilename(input.originalFilename);
  const extension = extractFileExtension(originalFilename);
  const mimeType = normalizeMimeType(input.mimeType);

  const allowedTypes = options.allowedFileTypes[input.kind];
  const allowedType = allowedTypes.find(
    (candidate) => candidate.mimeType === mimeType
  );

  if (!allowedType) {
    throw new StorageValidationError(
      "This file type is not allowed for the requested storage category.",
      "STORAGE_UNSUPPORTED_FILE_TYPE"
    );
  }

  if (
    !allowedType.extensions.some(
      (allowedExtension) => allowedExtension.toLowerCase() === extension
    )
  ) {
    throw new StorageValidationError(
      "The file extension does not match the declared file type.",
      "STORAGE_FILE_TYPE_MISMATCH"
    );
  }

  if (!Number.isSafeInteger(input.size) || input.size <= 0) {
    throw new StorageValidationError("The file size is invalid.");
  }

  const maxSize = options.maxFileSizeBytes[input.kind];

  if (!Number.isSafeInteger(maxSize) || maxSize <= 0) {
    throw new StorageValidationError(
      "The storage upload size configuration is invalid.",
      "STORAGE_INVALID_CONFIGURATION"
    );
  }

  if (input.size > maxSize) {
    throw new StorageValidationError(
      "The file exceeds the maximum allowed size for this storage category.",
      "STORAGE_FILE_TOO_LARGE"
    );
  }

  const detectedSignature = detectFileSignature(input.headerBytes);

  if (detectedSignature !== allowedType.signature) {
    throw new StorageValidationError(
      "The file content does not match the declared file type.",
      "STORAGE_FILE_CONTENT_MISMATCH"
    );
  }

  return {
    kind: input.kind,
    mimeType,
    extension,
    size: input.size,
    originalFilename,
    metadataFilename: sanitizeFilenameForMetadata(originalFilename),
  };
}
