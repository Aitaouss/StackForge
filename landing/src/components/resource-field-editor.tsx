"use client";

import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { useId, useLayoutEffect, useRef } from "react";
import type { EffectiveResourceField, ResourceFieldDraft, ResourceFieldType, ResourceValidationError } from "@/lib/build-resource-command";

const fieldTypes: ResourceFieldType[] = ["string", "int", "float", "decimal"];

type Props = {
  fields: readonly ResourceFieldDraft[];
  errors: readonly ResourceValidationError[];
  defaults?: EffectiveResourceField[];
  onChange: (fields: readonly ResourceFieldDraft[]) => void;
};

export function ResourceFieldEditor({ fields, errors, defaults, onChange }: Props) {
  const id = useId();
  const nextId = useRef(0);
  const focusTarget = useRef<string | null>(null);
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const addButton = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const target = focusTarget.current;
    if (target === null) return;
    focusTarget.current = null;
    (inputs.current.get(target) ?? addButton.current)?.focus();
  }, [fields]);

  function addField() {
    const rowId = `added-${nextId.current++}`;
    focusTarget.current = rowId;
    onChange([...fields, { id: rowId, name: "", type: "string" }]);
  }

  function removeField(index: number) {
    focusTarget.current = fields[index + 1]?.id ?? fields[index - 1]?.id ?? "";
    onChange(fields.filter((_, i) => i !== index));
  }

  function updateField(rowId: string, patch: Partial<Pick<ResourceFieldDraft, "name" | "type">>) {
    onChange(fields.map(field => field.id === rowId ? { ...field, ...patch } : field));
  }

  const fieldError = errors.find(error => error.input === "fields");
  return (
    <fieldset className="sf-field min-w-0" aria-describedby={`${id}-help${fieldError ? ` ${id}-error` : ""}`}>
      <legend className="sf-field-label">Resource fields</legend>
      <p id={`${id}-help`} className="sf-field-help">All declared fields are required.</p>
      <div className="mt-2 grid gap-3">
        {fields.map((field, index) => {
          const row = `${id}-${field.id}`;
          const rowErrors = (input: "fieldName" | "fieldType") => errors
            .filter(error => error.input === input && error.rowId === field.id)
            .map(error => error.message).join(" ");
          const nameError = rowErrors("fieldName");
          const typeError = rowErrors("fieldType");
          return (
            <div className="sf-resource-field-row" key={field.id}>
              <div className="min-w-0">
                <label htmlFor={`${row}-name`} className="sf-field-label">Field {index + 1} name</label>
                <input id={`${row}-name`} className="sf-input" value={field.name}
                  ref={element => { if (element) inputs.current.set(field.id, element); else inputs.current.delete(field.id); }}
                  autoCapitalize="none" autoComplete="off" spellCheck={false} aria-invalid={!!nameError}
                  aria-describedby={nameError ? `${row}-name-error` : undefined}
                  onChange={event => updateField(field.id, { name: event.target.value })} />
                {nameError && <p id={`${row}-name-error`} className="sf-field-help" data-error="true">{nameError}</p>}
              </div>
              <div className="min-w-0">
                <label htmlFor={`${row}-type`} className="sf-field-label">Field {index + 1} type</label>
                <div className="sf-resource-select-wrap">
                  <select id={`${row}-type`} className="sf-input sf-resource-select" value={field.type} aria-invalid={!!typeError}
                    aria-describedby={typeError ? `${row}-type-error` : undefined}
                    onChange={event => updateField(field.id, { type: event.target.value as ResourceFieldType })}>
                    {fieldTypes.map(type => <option key={type} value={type}>{type}</option>)}
                  </select>
                  <ChevronDown size={15} aria-hidden="true" />
                </div>
                {typeError && <p id={`${row}-type-error`} className="sf-field-help" data-error="true">{typeError}</p>}
              </div>
              <button type="button" className="sf-action sf-action-muted sf-resource-remove"
                aria-label={`Remove field ${index + 1}`} onClick={() => removeField(index)}>
                <Trash2 size={16} aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
      {fieldError && <p id={`${id}-error`} className="sf-field-help" data-error="true">{fieldError.message}</p>}
      {defaults && <p className="sf-field-help">CLI defaults: {defaults.map(field => `${field.name} (${field.type})`).join(", ")}.</p>}
      <button type="button" ref={addButton} className="sf-action sf-action-muted mt-3" onClick={addField}>
        <Plus size={16} aria-hidden /> Add field
      </button>
    </fieldset>
  );
}
