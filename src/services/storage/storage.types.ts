import type { Readable } from "node:stream";

export const STORAGE_FILE_KINDS = [
  "thumbnail",
  "preview",
  "digitalFile",
  "profileImage",
] as const;

export type StorageFileKind = (typeof STORAGE_FILE_KINDS)[number];

export const STORAGE_PREFIXES: Readonly<Record<StorageFileKind, string>> = {
  thumbnail: "thumbnails",
  preview: "previews",
  digitalFile: "digital-files",
  profileImage: "profile-images",
};

export const FILE_SIGNATURES = [
  "jpeg",
  "png",
  "webp",
  "gif",
  "pdf",
  "zip",
  "psd",
] as const;

export type FileSignature = (typeof FILE_SIGNATURES)[number];

export interface AllowedFileType {
  readonly mimeType: string;
  readonly extensions: readonly string[];
  readonly signature: FileSignature;
}

export interface UploadValidationOptions {
  readonly allowedFileTypes: Readonly<
    Record<StorageFileKind, readonly AllowedFileType[]>
  >;
  readonly maxFileSizeBytes: Readonly<Record<StorageFileKind, number>>;
}

export interface ValidateUploadFileInput {
  kind: StorageFileKind;
  originalFilename: string;
  mimeType: string;
  size: number;
  headerBytes: Uint8Array;
}

export interface ValidatedUploadFile {
  kind: StorageFileKind;
  mimeType: string;
  extension: string;
  size: number;
  originalFilename: string;
  metadataFilename: string;
}

export type StorageUploadBody = Buffer | Uint8Array | Readable;

export interface UploadFileInput {
  kind: StorageFileKind;
  originalFilename: string;
  mimeType: string;
  size: number;
  uploaderId: string;
  body: StorageUploadBody;
  validationOptions?: UploadValidationOptions;
}

export interface StoredFileMetadata {
  storageId: string;
  kind: StorageFileKind;
  mimeType: string;
  size: number;
  originalFilename: string;
  uploaderId: string;
}

export interface RetrievedStorageObject {
  stream: Readable;
  storageId: string;
  kind: StorageFileKind;
  contentType: string;
  contentLength: number;
  lastModified: Date | null;
  originalFilename: string;
  uploaderId: string;
}
