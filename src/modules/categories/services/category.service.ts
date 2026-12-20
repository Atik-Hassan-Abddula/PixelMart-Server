import mongoose from "mongoose";
import { categoryRepository } from "../repositories/category.repository.js";
import { recordAdminAudit } from "../../admin-audit/services/admin-audit.service.js";
import type {
  CreateCategoryInput,
  UpdateCategoryInput,
} from "../validations/category.validation.js";

interface CategoryRecord {
  _id: { toString(): string };
  name: string;
  slug: string;
  isActive: boolean;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
}

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

function slugifyCategoryName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 100);
}

function assertValidSlug(slug: string): string {
  if (!slug) {
    throw createHttpError("Category slug is required.", 400);
  }

  if (slug.length > 100) {
    throw createHttpError("Category slug cannot exceed 100 characters.", 400);
  }

  return slug;
}

function toCategoryDto(category: CategoryRecord): CategoryDto {
  return {
    id: category._id.toString(),
    name: category.name,
    slug: category.slug,
    isActive: category.isActive,
    createdAt: category.createdAt ?? null,
    updatedAt: category.updatedAt ?? null,
  };
}

function getValidCategoryId(categoryId: string): string {
  if (!mongoose.isValidObjectId(categoryId)) {
    throw createHttpError("Invalid category ID.", 400);
  }

  return categoryId;
}

async function ensureSlugAvailable(
  slug: string,
  excludeCategoryId?: string
): Promise<void> {
  const existing = await categoryRepository.findBySlug(slug);

  if (existing && existing._id.toString() !== excludeCategoryId) {
    throw createHttpError("Category slug already exists.", 409);
  }
}

export async function createCategory(
  input: CreateCategoryInput,
  options: { actorUserId: string; requestId?: string | null }
): Promise<CategoryDto> {
  const name = input.name.trim();
  const slugSource = input.slug ?? name;
  const slug = assertValidSlug(slugifyCategoryName(slugSource));

  await ensureSlugAvailable(slug);

  try {
    const category = await categoryRepository.create({
      name,
      slug,
      isActive: input.isActive ?? true,
    });

    const dto = toCategoryDto(category);
    await recordAdminAudit({
      actorUserId: options.actorUserId,
      action: "CATEGORY_CREATED",
      targetType: "CATEGORY",
      targetId: dto.id,
      summary: {
        before: null,
        after: { name: dto.name, slug: dto.slug, isActive: dto.isActive },
      },
      requestId: options.requestId ?? null,
    });

    return dto;
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw createHttpError("Category slug already exists.", 409);
    }

    throw error;
  }
}

export async function listCategories(): Promise<CategoryDto[]> {
  const categories = await categoryRepository.findAll();
  return categories.map((category) => toCategoryDto(category));
}

export async function listActiveCategories(): Promise<CategoryDto[]> {
  const categories = await categoryRepository.findAllActive();
  return categories.map((category) => toCategoryDto(category));
}

export async function updateCategory(
  categoryId: string,
  input: UpdateCategoryInput,
  options: { actorUserId: string; requestId?: string | null }
): Promise<CategoryDto> {
  const validCategoryId = getValidCategoryId(categoryId);
  const existing = await categoryRepository.findById(validCategoryId);

  if (!existing) {
    throw createHttpError("Category not found.", 404);
  }

  const updates: Partial<{ name: string; slug: string; isActive: boolean }> = {};

  if (input.name !== undefined) {
    updates.name = input.name.trim();
  }

  if (input.slug !== undefined) {
    updates.slug = assertValidSlug(slugifyCategoryName(input.slug));
  }

  if (input.isActive !== undefined) {
    updates.isActive = input.isActive;
  }

  if (updates.slug) {
    await ensureSlugAvailable(updates.slug, validCategoryId);
  }

  try {
    const updated = await categoryRepository.updateById(validCategoryId, updates);

    if (!updated) {
      throw createHttpError("Category not found.", 404);
    }

    const dto = toCategoryDto(updated);
    await recordAdminAudit({
      actorUserId: options.actorUserId,
      action: "CATEGORY_UPDATED",
      targetType: "CATEGORY",
      targetId: dto.id,
      summary: {
        before: { name: existing.name, slug: existing.slug, isActive: existing.isActive },
        after: { name: dto.name, slug: dto.slug, isActive: dto.isActive },
      },
      requestId: options.requestId ?? null,
    });

    return dto;
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw createHttpError("Category slug already exists.", 409);
    }

    throw error;
  }
}

export async function deactivateCategory(
  categoryId: string,
  options: { actorUserId: string; requestId?: string | null }
): Promise<CategoryDto> {
  const validCategoryId = getValidCategoryId(categoryId);
  const existing = await categoryRepository.findById(validCategoryId);

  if (!existing) {
    throw createHttpError("Category not found.", 404);
  }

  if (!existing.isActive) {
    // No state mutation; avoid false "successful mutation" audit.
    return toCategoryDto(existing);
  }

  const updated = await categoryRepository.updateById(validCategoryId, {
    isActive: false,
  });

  if (!updated) {
    throw createHttpError("Category not found.", 404);
  }

  const dto = toCategoryDto(updated);
  await recordAdminAudit({
    actorUserId: options.actorUserId,
    action: "CATEGORY_DEACTIVATED",
    targetType: "CATEGORY",
    targetId: dto.id,
    summary: {
      before: { name: existing.name, slug: existing.slug, isActive: existing.isActive },
      after: { name: dto.name, slug: dto.slug, isActive: dto.isActive },
    },
    requestId: options.requestId ?? null,
  });

  return dto;
}

export async function getActiveCategoryById(categoryId: string) {
  if (!mongoose.isValidObjectId(categoryId)) {
    throw createHttpError("Invalid category ID.", 400);
  }

  const category = await categoryRepository.findById(categoryId);

  if (!category) {
    throw createHttpError("Category not found.", 404);
  }

  if (!category.isActive) {
    throw createHttpError("Category is not active.", 400);
  }

  return category;
}
