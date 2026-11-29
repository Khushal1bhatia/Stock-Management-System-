"use client";

import { useRef, useState, useTransition } from "react";
import { ITEM_CLASSIFICATIONS, ITEM_SENSITIVITY, UNITS } from "@/lib/constants";
import type { ItemFormValue } from "@/lib/types";
import { saveItemAction } from "@/app/actions/items";
import { Icon } from "@/components/icons";
import { FieldError, invalidAttrs, invalidClass } from "@/components/dialogs/field-error";
import { handleBackdropClick, useShowModal } from "@/components/dialogs/use-dialog";

export function ItemDialog({
  item,
  categories,
  nextCode,
  onClose,
  onSaved,
  onError
}: {
  item: ItemFormValue | null;
  categories: string[];
  nextCode: string;
  onClose: () => void;
  onSaved: (title: string, message: string) => void;
  onError: (message: string) => void;
}) {
  const isEdit = Boolean(item);
  const dialogRef = useShowModal("[data-autofocus]");
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !formRef.current) return;

    const formData = new FormData(formRef.current);
    startTransition(async () => {
      const result = await saveItemAction(formData);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        onError(result.error);
        return;
      }
      onSaved(isEdit ? "Item updated" : "Item added", result.message ?? "Saved.");
    });
  }

  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      aria-labelledby="item-dialog-title"
      onClick={(event) => handleBackdropClick(event, onClose)}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <form ref={formRef} className="dialog__card" onSubmit={submit} onInput={() => setErrors({})} noValidate>
        <header className="dialog__head">
          <div>
            <h2 id="item-dialog-title">{isEdit ? "Edit item" : "Add item"}</h2>
            <p>
              {isEdit
                ? "Update the item master record. Requirement quantities stay in the location master."
                : "Create a catalogue item. The code is generated automatically."}
            </p>
          </div>
          <button className="icon-btn icon-btn--small" type="button" onClick={onClose} aria-label="Close dialog">
            <Icon name="i-close" />
          </button>
        </header>

        <div className="dialog__body">
          <input type="hidden" name="id" value={item?.id ?? ""} />
          <div className="form-grid">
            <div className="field">
              <label htmlFor="item-code">Code</label>
              <input
                className="input input--mono"
                id="item-code"
                name="sku"
                type="text"
                readOnly
                value={item?.sku ?? nextCode}
              />
              <span className="field-hint">Auto-generated and fixed after creation.</span>
            </div>

            <div className="field">
              <label htmlFor="item-name">Item name</label>
              <input
                className={`input ${invalidClass(errors.name)}`}
                id="item-name"
                name="name"
                type="text"
                autoComplete="off"
                maxLength={100}
                required
                placeholder="e.g. 55” LED TV with cardboard box"
                defaultValue={item?.name ?? ""}
                data-autofocus
                {...invalidAttrs(errors.name)}
              />
              <FieldError message={errors.name} />
            </div>

            <div className="field">
              <label htmlFor="item-standard-name">Standard name</label>
              <input
                className={`input ${invalidClass(errors.standardName)}`}
                id="item-standard-name"
                name="standardName"
                type="text"
                autoComplete="off"
                maxLength={100}
                placeholder="Optional standard label"
                defaultValue={item?.standardName ?? ""}
                {...invalidAttrs(errors.standardName)}
              />
              <FieldError message={errors.standardName} />
            </div>

            <div className="field">
              <label htmlFor="item-subcategory">Subcategory</label>
              <input
                className={`input ${invalidClass(errors.subcategory)}`}
                id="item-subcategory"
                name="subcategory"
                type="text"
                autoComplete="off"
                maxLength={60}
                placeholder="e.g. Electronics"
                defaultValue={item?.subcategory ?? ""}
                {...invalidAttrs(errors.subcategory)}
              />
              <FieldError message={errors.subcategory} />
            </div>

            <div className="field field--full">
              <label htmlFor="item-description">Description</label>
              <input
                className={`input ${invalidClass(errors.description)}`}
                id="item-description"
                name="description"
                type="text"
                autoComplete="off"
                maxLength={240}
                placeholder="Short description of the item"
                defaultValue={item?.description ?? ""}
                {...invalidAttrs(errors.description)}
              />
              <FieldError message={errors.description} />
            </div>

            <div className="field">
              <label htmlFor="item-category">Category</label>
              <input
                className={`input ${invalidClass(errors.category)}`}
                id="item-category"
                name="category"
                type="text"
                autoComplete="off"
                maxLength={60}
                list="item-category-options"
                required
                placeholder="e.g. Electronics"
                defaultValue={item?.category ?? ""}
                {...invalidAttrs(errors.category)}
              />
              <datalist id="item-category-options">
                {categories.map((category) => (
                  <option value={category} key={category} />
                ))}
              </datalist>
              <FieldError message={errors.category} />
            </div>

            <div className="field">
              <label htmlFor="item-classification">Classification</label>
              <input
                className={`input ${invalidClass(errors.classification)}`}
                id="item-classification"
                name="classification"
                type="text"
                autoComplete="off"
                maxLength={40}
                list="item-classification-options"
                required
                defaultValue={item?.classification ?? "unclassified"}
                {...invalidAttrs(errors.classification)}
              />
              <datalist id="item-classification-options">
                {ITEM_CLASSIFICATIONS.map((classification) => (
                  <option value={classification} key={classification} />
                ))}
              </datalist>
              <FieldError message={errors.classification} />
            </div>

            <div className="field">
              <label htmlFor="item-sensitivity">Sensitivity</label>
              <div className="select-wrap">
                <select
                  className={`input ${invalidClass(errors.sensitivity)}`}
                  id="item-sensitivity"
                  name="sensitivity"
                  defaultValue={item?.sensitivity ?? "No"}
                  required
                >
                  {ITEM_SENSITIVITY.map((sensitivity) => (
                    <option value={sensitivity} key={sensitivity}>
                      {sensitivity}
                    </option>
                  ))}
                </select>
                <Icon name="i-chevron-down" />
              </div>
              <FieldError message={errors.sensitivity} />
            </div>

            <div className="field">
              <label htmlFor="item-unit">Unit</label>
              <div className="select-wrap">
                <select
                  className={`input ${invalidClass(errors.unit)}`}
                  id="item-unit"
                  name="unit"
                  defaultValue={item?.unit ?? "pcs"}
                  required
                >
                  {UNITS.map((unit) => (
                    <option value={unit} key={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
                <Icon name="i-chevron-down" />
              </div>
              <FieldError message={errors.unit} />
            </div>

            <div className="field">
              <label htmlFor="item-cost">Unit cost (USD)</label>
              <input
                className={`input input--num ${invalidClass(errors.cost)}`}
                id="item-cost"
                name="cost"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                required
                placeholder="0.00"
                defaultValue={item ? (item.costCents / 100).toFixed(2) : ""}
                {...invalidAttrs(errors.cost)}
              />
              <FieldError message={errors.cost} />
            </div>
          </div>
        </div>

        <footer className="dialog__foot">
          <button className="btn btn--ghost" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn--primary" type="submit" disabled={pending}>
            {pending ? "Saving…" : isEdit ? "Save changes" : "Add item"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
