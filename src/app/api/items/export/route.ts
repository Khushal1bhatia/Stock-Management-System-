import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getItemExport } from "@/lib/master-data";
import { itemFilterSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

function csvCell(value: string | number) {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const raw = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsed = itemFilterSchema.safeParse({
    ...raw,
    page: "1",
    perPage: "50"
  });
  if (!parsed.success) {
    return new Response("Invalid filters", { status: 400 });
  }

  const items = await getItemExport(parsed.data);
  if (!items.length) {
    return new Response("No items match those filters.", { status: 404 });
  }

  const header = [
    "Code",
    "Item name",
    "Standard name",
    "Description",
    "Category",
    "Subcategory",
    "Classification",
    "Sensitivity",
    "Unit",
    "Unit cost",
    "Locations tracked",
    "Required",
    "On hand",
    "Shortfall"
  ];

  const rows = items.map((item) =>
    [
      csvCell(item.sku),
      csvCell(item.name),
      csvCell(item.standardName),
      csvCell(item.description),
      csvCell(item.category),
      csvCell(item.subcategory),
      csvCell(item.classification),
      csvCell(item.sensitivity),
      csvCell(item.unit),
      (item.costCents / 100).toFixed(2),
      item.lines.length,
      item.requiredUnits,
      item.onHandUnits,
      item.shortfallUnits
    ].join(",")
  );

  const csv = `\ufeff${header.join(",")}\r\n${rows.join("\r\n")}\r\n`;
  const stamp = new Date().toISOString().slice(0, 10);

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="item-master-${stamp}.csv"`,
      "Cache-Control": "no-store"
    }
  });
}
