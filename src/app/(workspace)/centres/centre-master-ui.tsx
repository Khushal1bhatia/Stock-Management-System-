"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { CentreFormValue } from "@/lib/types";
import { saveCentreAction } from "@/app/actions/centres";
import { Icon } from "@/components/icons";
import { useWorkspace } from "@/components/workspace-provider";
import { FieldError, invalidAttrs, invalidClass } from "@/components/dialogs/field-error";
import { handleBackdropClick, useShowModal } from "@/components/dialogs/use-dialog";

type ParentOption = { id: string; name: string };

export function EditCentreButton({
  centre,
  parents
}: {
  centre: CentreFormValue;
  parents: ParentOption[];
}) {
  const router = useRouter();
  const { toast } = useWorkspace();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button className="btn btn--secondary btn--xs" type="button" onClick={() => setOpen(true)}>
        <Icon name="i-edit" />
        Edit centre
      </button>
      {open ? (
        <CentreDialog
          centre={centre}
          parents={parents}
          onClose={() => setOpen(false)}
          onSaved={(title, message) => {
            setOpen(false);
            toast(title, message, "success");
            router.refresh();
          }}
          onError={(message) => toast("Could not save centre", message, "error")}
        />
      ) : null}
    </>
  );
}

function CentreDialog({
  centre,
  parents,
  onClose,
  onSaved,
  onError
}: {
  centre: CentreFormValue;
  parents: ParentOption[];
  onClose: () => void;
  onSaved: (title: string, message: string) => void;
  onError: (message: string) => void;
}) {
  const dialogRef = useShowModal("[data-autofocus]");
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [type, setType] = useState(centre.type);
  const [pending, startTransition] = useTransition();
  const isTopLevel = type === "Centre";

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !formRef.current) return;

    const formData = new FormData(formRef.current);
    startTransition(async () => {
      const result = await saveCentreAction(formData);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        onError(result.error);
        return;
      }
      onSaved("Centre updated", result.message ?? "Saved.");
    });
  }

  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      aria-labelledby="centre-dialog-title"
      onClick={(event) => handleBackdropClick(event, onClose)}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <form ref={formRef} className="dialog__card" onSubmit={submit} onInput={() => setErrors({})} noValidate>
        <header className="dialog__head">
          <div>
            <h2 id="centre-dialog-title">Edit centre</h2>
            <p>Update the location, parent, and contact details. The incharge phone number must be 10 digits.</p>
          </div>
          <button className="icon-btn icon-btn--small" type="button" onClick={onClose} aria-label="Close dialog">
            <Icon name="i-close" />
          </button>
        </header>

        <div className="dialog__body">
          <input type="hidden" name="id" value={centre.id} />
          <div className="form-grid">
            <div className="field field--full">
              <label htmlFor="centre-name">Centre name</label>
              <input
                className={`input ${invalidClass(errors.name)}`}
                id="centre-name"
                name="name"
                type="text"
                autoComplete="off"
                maxLength={60}
                required
                defaultValue={centre.name}
                data-autofocus
                {...invalidAttrs(errors.name)}
              />
              <FieldError message={errors.name} />
            </div>

            <div className="field">
              <label htmlFor="centre-code">Badge code</label>
              <input
                className={`input input--mono ${invalidClass(errors.code)}`}
                id="centre-code"
                name="code"
                type="text"
                inputMode="numeric"
                pattern="\d{4}"
                autoComplete="off"
                maxLength={4}
                required
                placeholder="6012"
                defaultValue={centre.code}
                {...invalidAttrs(errors.code)}
              />
              <FieldError message={errors.code} />
            </div>

            <div className="field">
              <label htmlFor="centre-type">Type</label>
              <div className="select-wrap">
                <select
                  className={`input ${invalidClass(errors.type)}`}
                  id="centre-type"
                  name="type"
                  value={type}
                  onChange={(event) => setType(event.target.value as CentreFormValue["type"])}
                  required
                >
                  <option value="Centre">Centre</option>
                  <option value="SubCentre">Sub-centre</option>
                  <option value="Point">Point</option>
                </select>
                <Icon name="i-chevron-down" />
              </div>
              <FieldError message={errors.type} />
            </div>

            <div className="field field--full">
              <label htmlFor="centre-parent">Parent centre</label>
              <div className="select-wrap">
                <select
                  className={`input ${invalidClass(errors.parentId)}`}
                  id="centre-parent"
                  name="parentId"
                  defaultValue={centre.parentId}
                  disabled={isTopLevel}
                  required={!isTopLevel}
                >
                  <option value="">Select a parent centre</option>
                  {parents.map((parent) => (
                    <option value={parent.id} key={parent.id}>
                      {parent.name}
                    </option>
                  ))}
                </select>
                <Icon name="i-chevron-down" />
              </div>
              <FieldError message={errors.parentId} />
              <span className="field-hint">
                {isTopLevel
                  ? "Top-level centres have no parent."
                  : "Choose the centre this location reports to."}
              </span>
            </div>

            <div className="field">
              <label htmlFor="centre-incharge">Incharge name</label>
              <input
                className={`input ${invalidClass(errors.incharge)}`}
                id="centre-incharge"
                name="incharge"
                type="text"
                autoComplete="off"
                maxLength={60}
                placeholder="e.g. Ravi Kumar"
                defaultValue={centre.incharge}
                {...invalidAttrs(errors.incharge)}
              />
              <FieldError message={errors.incharge} />
            </div>

            <div className="field">
              <label htmlFor="centre-phone">Incharge phone no.</label>
              <input
                className={`input ${invalidClass(errors.inchargePhone)}`}
                id="centre-phone"
                name="inchargePhone"
                type="tel"
                inputMode="numeric"
                pattern="\d{10}"
                autoComplete="off"
                maxLength={10}
                required
                placeholder="e.g. 9876543210"
                title="Enter a 10-digit mobile number."
                defaultValue={centre.inchargePhone}
                {...invalidAttrs(errors.inchargePhone)}
              />
              <FieldError message={errors.inchargePhone} />
            </div>

            <div className="field field--full">
              <label htmlFor="centre-gmail">Email id</label>
              <input
                className={`input ${invalidClass(errors.gmail)}`}
                id="centre-gmail"
                name="gmail"
                type="email"
                autoComplete="off"
                maxLength={80}
                placeholder="e.g. satsangplace@gmail.com"
                defaultValue={centre.gmail}
                {...invalidAttrs(errors.gmail)}
              />
              <FieldError message={errors.gmail} />
            </div>
          </div>
        </div>

        <footer className="dialog__foot">
          <button className="btn btn--ghost" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn--primary" type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save changes"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
