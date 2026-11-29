"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/current-user";
import { writeAudit } from "@/lib/audit";
import { getRequestMeta } from "@/lib/request";
import { formString, itemFormSchema, zodFieldErrors } from "@/lib/validation";
import type { ActionResult } from "@/lib/types";

function slugify(value: string) {
  return (
    value
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "item"
  );
}

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

async function nextItemCode(tx: Prisma.TransactionClient) {
  const rows = await tx.catalogueItem.findMany({ select: { sku: true } });
  let highest = 1725;
  for (const row of rows) {
    const match = /^ITR-(\d+)$/.exec(row.sku);
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  return `ITR-${highest + 1}`;
}

async function uniqueSlug(tx: Prisma.TransactionClient, name: string) {
  const base = slugify(name);
  let slug = base;
  let suffix = 2;
  while (await tx.catalogueItem.findUnique({ where: { slug }, select: { id: true } })) {
    slug = `${base}-${suffix}`;
    suffix += 1;
  }
  return slug;
}

export async function saveItemAction(formData: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Your session has expired. Sign in again." };

  const id = formString(formData, "id").trim();
  const isEdit = Boolean(id);
  const parsed = itemFormSchema.safeParse({
    sku: formString(formData, "sku"),
    name: formString(formData, "name"),
    standardName: formString(formData, "standardName"),
    description: formString(formData, "description"),
    category: formString(formData, "category"),
    subcategory: formString(formData, "subcategory"),
    classification: formString(formData, "classification"),
    sensitivity: formString(formData, "sensitivity"),
    unit: formString(formData, "unit"),
    cost: formString(formData, "cost")
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: "Check the highlighted fields and try again.",
      fieldErrors: zodFieldErrors(parsed.error)
    };
  }

  const data = parsed.data;
  const meta = await getRequestMeta();

  try {
    if (isEdit) {
      const existing = await prisma.catalogueItem.findUnique({ where: { id } });
      if (!existing) return { ok: false, error: "This item no longer exists." };

      await prisma.$transaction(async (tx) => {
        await tx.catalogueItem.update({
          where: { id },
          data: {
            name: data.name,
            standardName: data.standardName,
            description: data.description,
            category: data.category,
            subcategory: data.subcategory,
            classification: data.classification,
            sensitivity: data.sensitivity,
            unit: data.unit,
            costCents: Math.round(data.cost * 100)
          }
        });
        await writeAudit(
          {
            actorId: user.id,
            actorName: user.name,
            action: "ITEM_UPDATED",
            entityType: "CatalogueItem",
            entityId: id,
            detail: `${data.name} (${existing.sku}) updated in the item master.`,
            ipAddress: meta.ipAddress
          },
          tx
        );
      }, { timeout: 10_000 });

      revalidatePath("/", "layout");
      return { ok: true, message: `${data.name} updated.` };
    }

    let code = data.sku;
    if (code) {
      const duplicate = await prisma.catalogueItem.findUnique({ where: { sku: code }, select: { id: true } });
      if (duplicate) {
        return { ok: false, error: "That item code is already in use.", fieldErrors: { sku: "That item code is already in use." } };
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      if (!code) code = await nextItemCode(tx);
      const slug = await uniqueSlug(tx, data.name);
      const sortOrder = (await tx.catalogueItem.count()) + 1;
      const item = await tx.catalogueItem.create({
        data: {
          name: data.name,
          slug,
          sku: code,
          standardName: data.standardName,
          description: data.description,
          category: data.category,
          subcategory: data.subcategory,
          classification: data.classification,
          sensitivity: data.sensitivity,
          unit: data.unit,
          costCents: Math.round(data.cost * 100),
          sortOrder
        }
      });

      // Keep the master consistent: every item is tracked at every location.
      const centres = await tx.centre.findMany({ select: { id: true } });
      if (centres.length) {
        await tx.centreRequirement.createMany({
          data: centres.map((centre) => ({
            centreId: centre.id,
            itemId: item.id,
            required: 0,
            onHand: 0
          }))
        });
      }

      await writeAudit(
        {
          actorId: user.id,
          actorName: user.name,
          action: "ITEM_CREATED",
          entityType: "CatalogueItem",
          entityId: item.id,
          detail: `${item.name} (${item.sku}) added to the item master.`,
          ipAddress: meta.ipAddress
        },
        tx
      );

      return item;
    }, { timeout: 10_000 });

    revalidatePath("/", "layout");
    return { ok: true, message: `${created.name} added to the item master.` };
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, error: "That item code is already in use.", fieldErrors: { sku: "That item code is already in use." } };
    }
    console.error("saveItemAction failed", error);
    return { ok: false, error: "The item could not be saved. Try again." };
  }
}

export async function deleteItemAction(formData: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Your session has expired. Sign in again." };

  const id = formString(formData, "id").trim();
  const item = await prisma.catalogueItem.findUnique({ where: { id } });
  if (!item) return { ok: false, error: "This item no longer exists." };

  const meta = await getRequestMeta();

  try {
    await prisma.$transaction(async (tx) => {
      await tx.catalogueItem.delete({ where: { id } });
      await writeAudit(
        {
          actorId: user.id,
          actorName: user.name,
          action: "ITEM_DELETED",
          entityType: "CatalogueItem",
          entityId: id,
          detail: `${item.name} (${item.sku}) removed from the item master.`,
          ipAddress: meta.ipAddress
        },
        tx
      );
    }, { timeout: 10_000 });
  } catch (error) {
    console.error("deleteItemAction failed", error);
    return { ok: false, error: "The item could not be removed. Try again." };
  }

  revalidatePath("/", "layout");
  return { ok: true, message: `${item.name} removed from the item master.` };
}
