"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/current-user";
import { writeAudit } from "@/lib/audit";
import { getRequestMeta } from "@/lib/request";
import { centreFormSchema, formString, zodFieldErrors } from "@/lib/validation";
import type { ActionResult } from "@/lib/types";

export async function saveCentreAction(formData: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Your session has expired. Sign in again." };

  const id = formString(formData, "id").trim();
  if (!id) return { ok: false, error: "This centre no longer exists." };

  const parsed = centreFormSchema.safeParse({
    name: formString(formData, "name"),
    code: formString(formData, "code"),
    type: formString(formData, "type"),
    parentId: formString(formData, "parentId"),
    incharge: formString(formData, "incharge"),
    inchargePhone: formString(formData, "inchargePhone"),
    gmail: formString(formData, "gmail")
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: "Check the highlighted fields and try again.",
      fieldErrors: zodFieldErrors(parsed.error)
    };
  }

  const existing = await prisma.centre.findUnique({ where: { id } });
  if (!existing) return { ok: false, error: "This centre no longer exists." };

  const data = parsed.data;
  const parentId = data.type === "Centre" ? null : data.parentId;

  if (parentId) {
    const parent = await prisma.centre.findUnique({
      where: { id: parentId },
      select: { id: true, type: true }
    });
    if (!parent || parent.type !== "Centre" || parent.id === id) {
      return {
        ok: false,
        error: "Choose a valid parent centre.",
        fieldErrors: { parentId: "Choose a valid parent centre." }
      };
    }
  }

  const others = await prisma.centre.findMany({
    where: { id: { not: id } },
    select: { name: true, code: true }
  });
  if (others.some((centre) => centre.name.toLowerCase() === data.name.toLowerCase())) {
    return {
      ok: false,
      error: "A centre with this name already exists.",
      fieldErrors: { name: "A centre with this name already exists." }
    };
  }
  if (others.some((centre) => centre.code === data.code)) {
    return {
      ok: false,
      error: "This badge code is already in use.",
      fieldErrors: { code: "This badge code is already in use." }
    };
  }

  const meta = await getRequestMeta();

  try {
    await prisma.$transaction(async (tx) => {
      await tx.centre.update({
        where: { id },
        data: {
          name: data.name,
          code: data.code,
          type: data.type,
          parentId,
          incharge: data.incharge,
          inchargePhone: data.inchargePhone,
          gmail: data.gmail
        }
      });
      await writeAudit(
        {
          actorId: user.id,
          actorName: user.name,
          action: "CENTRE_UPDATED",
          entityType: "Centre",
          entityId: id,
          detail: `${data.name} (badge ${data.code}) updated in the centre master.`,
          ipAddress: meta.ipAddress
        },
        tx
      );
    }, { timeout: 10_000 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return {
        ok: false,
        error: "A centre with this name already exists.",
        fieldErrors: { name: "A centre with this name already exists." }
      };
    }
    console.error("saveCentreAction failed", error);
    return { ok: false, error: "The centre could not be saved. Try again." };
  }

  revalidatePath("/", "layout");
  return { ok: true, message: `${data.name} updated.` };
}
