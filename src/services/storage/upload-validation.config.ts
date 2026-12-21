import type { AllowedFileType, UploadValidationOptions } from "./storage.types.js";

const MEGABYTE = 1024 * 1024;

const IMAGE_FILE_TYPES: readonly AllowedFileType[] = [
  {
    mimeType: "image/jpeg",
    extensions: [".jpg", ".jpeg"],
    signature: "jpeg",
  },
  {
    mimeType: "image/png",
    extensions: [".png"],
    signature: "png",
  },
  {
    mimeType: "image/webp",
    extensions: [".webp"],
    signature: "webp",
  },
];

const DIGITAL_FILE_TYPES: readonly AllowedFileType[] = [
  {
    mimeType: "application/pdf",
    extensions: [".pdf"],
    signature: "pdf",
  },
  {
    mimeType: "application/zip",
    extensions: [".zip"],
    signature: "zip",
  },
  {
    mimeType: "application/x-zip-compressed",
    extensions: [".zip"],
    signature: "zip",
  },
  {
    mimeType: "application/epub+zip",
    extensions: [".epub"],
    signature: "zip",
  },
  {
    mimeType: "image/vnd.adobe.photoshop",
    extensions: [".psd"],
    signature: "psd",
  },
  {
    mimeType: "application/x-photoshop",
    extensions: [".psd"],
    signature: "psd",
  },
];

/**
 * Default safety limits for future multipart upload integration.
 * Callers may provide their own UploadValidationOptions to override these.
 */
export const DEFAULT_UPLOAD_VALIDATION_OPTIONS: UploadValidationOptions = {
  allowedFileTypes: {
    thumbnail: IMAGE_FILE_TYPES,
    preview: IMAGE_FILE_TYPES,
    digitalFile: DIGITAL_FILE_TYPES,
    profileImage: IMAGE_FILE_TYPES,
  },
  maxFileSizeBytes: {
    thumbnail: 5 * MEGABYTE,
    preview: 10 * MEGABYTE,
    digitalFile: 500 * MEGABYTE,
    profileImage: 2 * MEGABYTE,
  },
};
