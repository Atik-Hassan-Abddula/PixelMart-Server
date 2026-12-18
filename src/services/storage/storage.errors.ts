export class StorageError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(message: string, statusCode: number, code: string) {
    super(message);
    this.name = "StorageError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class StorageValidationError extends StorageError {
  constructor(message: string, code = "STORAGE_VALIDATION_FAILED") {
    super(message, 400, code);
    this.name = "StorageValidationError";
  }
}
