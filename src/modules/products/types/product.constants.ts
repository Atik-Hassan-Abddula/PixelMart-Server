export const OBJECT_ID_PATTERN = /^[a-f0-9]{24}$/i;

export const PRODUCT_NAME_MIN_LENGTH = 2;
export const PRODUCT_NAME_MAX_LENGTH = 150;

export const PRODUCT_SHORT_DESCRIPTION_MAX_LENGTH = 300;
export const PRODUCT_FULL_DESCRIPTION_MAX_LENGTH = 5000;

export const PRODUCT_PREVIEW_IMAGES_MAX_COUNT = 10;

export const PRODUCT_TAGS_MAX_COUNT = 20;
export const PRODUCT_TAG_MAX_LENGTH = 30;
export const PRODUCT_TAG_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 _-]*$/;

export const PRODUCT_FILE_TYPE_MAX_LENGTH = 127;
export const MIME_TYPE_PATTERN =
  /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/;

export const PRODUCT_REJECTION_REASON_MAX_LENGTH = 1000;
