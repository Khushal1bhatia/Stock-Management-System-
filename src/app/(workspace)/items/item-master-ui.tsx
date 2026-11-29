"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ITEM_PAGE_SIZES } from "@/lib/constants";
import type { ItemFilters, ItemFormValue } from "@/lib/types";
import { itemHref } from "@/lib/url";
import { Icon } from "@/components/icons";
import { useWorkspace } from "@/components/workspace-provider";
import { ItemDialog } from "@/components/dialogs/item-dialog";
import { DeleteItemDialog } from "@/components/dialogs/delete-item-dialog";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export function ItemToolbar({
  filters,
  total,
  allTotal
}: {
  filters: ItemFilters;
  total: number;
  allTotal: number;
}) {
  const router = useRouter();
  const [query, setQuery] = useState(filters.q);
  const [syncedQuery, setSyncedQuery] = useState(filters.q);
  const [isPending, startTransition] = useTransition();

  if (filters.q !== syncedQuery) {
    setSyncedQuery(filters.q);
    setQuery(filters.q);
  }

  useEffect(() => {
    const term = query.trim();
    if (term === filters.q) return;

    const timer = window.setTimeout(() => {
      startTransition(() => {
        router.replace(itemHref(filters, { q: term, page: 1 }), { scroll: false });
      });
    }, 280);

    return () => window.clearTimeout(timer);
  }, [query, filters, router]);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(() => {
      router.replace(itemHref(filters, { q: query.trim(), page: 1 }), { scroll: false });
    });
  }

  function patch(next: Partial<ItemFilters>) {
    startTransition(() => {
      router.replace(itemHref(filters, { ...next, page: 1 }), { scroll: false });
    });
  }

  return (
    <div className="item-master-filters" aria-busy={isPending}>
      <form className="text-input item-master-search" role="search" onSubmit={submit}>
        <Icon name="i-search" />
        <label className="sr-only" htmlFor="item-search">
          Search items
        </label>
        <input
          className="input"
          id="item-search"
          type="search"
          placeholder="Search items by name, code, category, brand or model..."
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </form>

      <div className="select-wrap item-letter-filter">
        <label className="sr-only" htmlFor="item-letter">
          Filter items by first letter
        </label>
        <select
          className="input"
          id="item-letter"
          value={filters.letter}
          onChange={(event) => patch({ letter: event.target.value })}
        >
          <option value="">All letters</option>
          {LETTERS.map((letter) => (
            <option value={letter} key={letter}>
              {letter}
            </option>
          ))}
        </select>
        <Icon name="i-chevron-down" />
      </div>

      <button
        className="item-clear"
        type="button"
        onClick={() => {
          setQuery("");
          startTransition(() => {
            router.replace("/items", { scroll: false });
          });
        }}
      >
        Clear All
      </button>

      <div className="select-wrap item-page-size">
        <label className="sr-only" htmlFor="item-page-size">
          Items per page
        </label>
        <select
          className="input"
          id="item-page-size"
          value={filters.perPage}
          onChange={(event) => patch({ perPage: Number(event.target.value) })}
        >
          {ITEM_PAGE_SIZES.map((size) => (
            <option value={size} key={size}>
              Show {size}
            </option>
          ))}
        </select>
        <Icon name="i-chevron-down" />
      </div>

      <span className="item-entries">
        <b>{total}</b> of {allTotal} items
      </span>
    </div>
  );
}

export function ItemExportMenu({ href }: { href: string }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="item-export" ref={rootRef}>
      <button
        className="btn btn--secondary"
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        Export
        <Icon name="i-chevron-down" />
      </button>
      {open ? (
        <div className="item-export__menu" role="menu">
          <a className="item-export__item" role="menuitem" href={href} onClick={() => setOpen(false)}>
            <Icon name="i-download" />
            Export as CSV
          </a>
        </div>
      ) : null}
    </div>
  );
}

export function AddItemButton({
  categories,
  nextCode
}: {
  categories: string[];
  nextCode: string;
}) {
  const router = useRouter();
  const { toast } = useWorkspace();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button className="btn btn--primary" type="button" onClick={() => setOpen(true)}>
        <Icon name="i-plus" />
        Add Item
      </button>
      {open ? (
        <ItemDialog
          item={null}
          categories={categories}
          nextCode={nextCode}
          onClose={() => setOpen(false)}
          onSaved={(title, message) => {
            setOpen(false);
            toast(title, message, "success");
            router.refresh();
          }}
          onError={(message) => toast("Could not save item", message, "error")}
        />
      ) : null}
    </>
  );
}

export function ItemRowActions({
  item,
  categories
}: {
  item: ItemFormValue;
  categories: string[];
}) {
  const router = useRouter();
  const { toast } = useWorkspace();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  return (
    <>
      <div className="item-row-actions">
        <button className="btn btn--ghost btn--xs" type="button" onClick={() => setEditing(true)}>
          Edit
        </button>
        <button className="btn btn--danger-ghost btn--xs" type="button" onClick={() => setDeleting(true)}>
          Delete
        </button>
      </div>

      {editing ? (
        <ItemDialog
          item={item}
          categories={categories}
          nextCode={item.sku}
          onClose={() => setEditing(false)}
          onSaved={(title, message) => {
            setEditing(false);
            toast(title, message, "success");
            router.refresh();
          }}
          onError={(message) => toast("Could not save item", message, "error")}
        />
      ) : null}

      {deleting ? (
        <DeleteItemDialog
          item={item}
          onClose={() => setDeleting(false)}
          onSaved={(title, message) => {
            setDeleting(false);
            toast(title, message, "success");
            router.refresh();
          }}
          onError={(message) => toast("Could not remove item", message, "error")}
        />
      ) : null}
    </>
  );
}
