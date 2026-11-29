import type { Metadata } from "next";
import Link from "next/link";
import { getItemCategories, getItemMasterData, getNextItemCode } from "@/lib/master-data";
import { itemExportHref, itemHref, parseItemFilters } from "@/lib/url";
import { plural } from "@/lib/format";
import type { CatalogueItemView, ItemFilters, ItemFormValue } from "@/lib/types";
import { Icon } from "@/components/icons";
import { Pagination } from "@/components/pagination";
import { AddItemButton, ItemExportMenu, ItemRowActions, ItemToolbar } from "./item-master-ui";

export const metadata: Metadata = { title: "Item Master" };

function SortLink({
  label,
  column,
  filters
}: {
  label: string;
  column: ItemFilters["sort"];
  filters: ItemFilters;
}) {
  const active = filters.sort === column;
  const direction = active && filters.dir === "asc" ? "desc" : "asc";

  return (
    <Link
      className={`th-sort ${active ? "is-sorted" : ""} ${active && filters.dir === "desc" ? "is-desc" : ""}`}
      href={itemHref(filters, { sort: column, dir: direction, page: 1 })}
      aria-label={`Sort by ${label}`}
    >
      {label}
      <Icon name="i-sort" />
    </Link>
  );
}

function ariaSort(filters: ItemFilters, column: ItemFilters["sort"]) {
  if (filters.sort !== column) return "none" as const;
  return filters.dir === "asc" ? ("ascending" as const) : ("descending" as const);
}

function toFormValue(item: CatalogueItemView): ItemFormValue {
  return {
    id: item.id,
    name: item.name,
    sku: item.sku,
    standardName: item.standardName,
    description: item.description,
    category: item.category,
    subcategory: item.subcategory,
    classification: item.classification,
    sensitivity: item.sensitivity,
    unit: item.unit,
    costCents: item.costCents
  };
}

function dash(value: string) {
  return value ? value : <span className="item-muted">-</span>;
}

export default async function ItemsPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = parseItemFilters(await searchParams);
  const [data, categories, nextCode] = await Promise.all([
    getItemMasterData(filters),
    getItemCategories(),
    getNextItemCode()
  ]);
  const { items, allItems, total, page, pageCount, stats } = data;
  const filtered = Boolean(filters.q) || Boolean(filters.letter) || filters.status !== "all";

  return (
    <div className="view">
      <section className="panel inventory-panel item-master-panel" aria-label="Item master">
        <header className="item-master-head">
          <div className="item-master-head__text">
            <h2 className="item-master-title">Inventory Masters</h2>
            <p className="item-master-sub">
              Centre master (edit Satsang places), item catalogue with auto-generated codes, and
              document master for GRN &amp; SCI form PDFs.
            </p>
          </div>
          <div className="item-master-head__actions">
            <ItemExportMenu href={itemExportHref(filters)} />
            <AddItemButton categories={categories} nextCode={nextCode} />
          </div>
        </header>

        <ItemToolbar filters={filters} total={total} allTotal={allItems.length} />

        {items.length ? (
          <>
            <div className="table-wrap">
              <table className="data-table item-master-table">
                <colgroup>
                  <col className="item-col-code" />
                  <col className="item-col-name" />
                  <col className="item-col-standard" />
                  <col className="item-col-description" />
                  <col className="item-col-category" />
                  <col className="item-col-subcategory" />
                  <col className="item-col-classification" />
                  <col className="item-col-sensitivity" />
                  <col className="item-col-actions" />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col" aria-sort={ariaSort(filters, "code")}>
                      <SortLink label="Code" column="code" filters={filters} />
                    </th>
                    <th scope="col" aria-sort={ariaSort(filters, "name")}>
                      <SortLink label="Item name" column="name" filters={filters} />
                    </th>
                    <th scope="col" aria-sort={ariaSort(filters, "standardName")}>
                      <SortLink label="Standard name" column="standardName" filters={filters} />
                    </th>
                    <th scope="col" aria-sort={ariaSort(filters, "description")}>
                      <SortLink label="Description" column="description" filters={filters} />
                    </th>
                    <th scope="col" aria-sort={ariaSort(filters, "category")}>
                      <SortLink label="Category" column="category" filters={filters} />
                    </th>
                    <th scope="col" aria-sort={ariaSort(filters, "subcategory")}>
                      <SortLink label="Subcategory" column="subcategory" filters={filters} />
                    </th>
                    <th scope="col" aria-sort={ariaSort(filters, "classification")}>
                      <SortLink label="Classification" column="classification" filters={filters} />
                    </th>
                    <th scope="col" aria-sort={ariaSort(filters, "sensitivity")}>
                      <SortLink label="Sensitivity" column="sensitivity" filters={filters} />
                    </th>
                    <th scope="col">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <span className="item-code">{item.sku}</span>
                      </td>
                      <td>
                        <Link className="item-name-link" href={`/items/${item.slug}`} title={item.name}>
                          {item.name}
                        </Link>
                      </td>
                      <td>
                        <span className="item-standard" title={item.standardName || undefined}>
                          {dash(item.standardName)}
                        </span>
                      </td>
                      <td>
                        <span className="item-description" title={item.description || undefined}>
                          {dash(item.description)}
                        </span>
                      </td>
                      <td>{dash(item.category)}</td>
                      <td>{dash(item.subcategory)}</td>
                      <td>
                        <span className="classification-chip">{item.classification}</span>
                      </td>
                      <td>{item.sensitivity}</td>
                      <td>
                        <ItemRowActions item={toFormValue(item)} categories={categories} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="table-foot">
              <span>
                Showing <b>{items.length}</b> of {total} {plural(total, "item")}
              </span>
              <span className="table-foot__right">
                <span className="foot-note">
                  {filtered
                    ? `${stats.centres} locations · ${stats.shortfallUnits.toLocaleString()} units short`
                    : "Every item in the shared catalogue"}
                </span>
                <Pagination
                  page={page}
                  pageCount={pageCount}
                  hrefFor={(value) => itemHref(filters, { page: value })}
                />
              </span>
            </div>
          </>
        ) : (
          <div className="empty-state">
            <div className="empty-state__icon">
              <Icon name="i-items" />
            </div>
            <h3>No items match this view</h3>
            <p>Try a different search, letter, or show every item in the catalogue.</p>
            <Link className="btn btn--secondary" href="/items">
              Show all items
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
