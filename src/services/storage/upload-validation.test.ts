import test from "node:test";
import assert from "node:assert/strict";
import { validateUploadFile, validateOriginalFilename, normalizeMimeType } from "./upload-validation.js";

const jpegHeader = new Uint8Array([0xff, 0xd8, 0xff, 0x00, 0x10]);

test("validateUploadFile accepts valid thumbnail jpeg", () => {
  const result = validateUploadFile({
    kind: "thumbnail",
    originalFilename: "thumb.jpg",
    mimeType: "image/jpeg",
    size: 1024,
    headerBytes: jpegHeader,
  });
  assert.equal(result.kind, "thumbnail");
  assert.equal(result.mimeType, "image/jpeg");
  assert.equal(result.extension, ".jpg");
});

test("validateUploadFile rejects mismatched signature", () => {
  assert.throws(() => validateUploadFile({
    kind: "thumbnail",
    originalFilename: "thumb.jpg",
    mimeType: "image/jpeg",
    size: 1024,
    headerBytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
  }));
});

test("validateUploadFile rejects unsupported kind/type combo", () => {
  assert.throws(() => validateUploadFile({
    kind: "thumbnail",
    originalFilename: "file.pdf",
    mimeType: "application/pdf",
    size: 1024,
    headerBytes: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]),
  }));
});

test("validateUploadFile rejects path traversal filename", () => {
  assert.throws(() => validateOriginalFilename("../evil.jpg"));
  assert.throws(() => validateOriginalFilename("..\\evil.jpg"));
});

test("normalizeMimeType lowercases and strips params", () => {
  assert.equal(normalizeMimeType("IMAGE/JPEG; charset=binary"), "image/jpeg");
});
