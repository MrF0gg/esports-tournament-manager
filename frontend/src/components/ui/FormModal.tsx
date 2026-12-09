import { useState, type ReactNode } from "react";

export interface FormField {
  name: string;
  label: string;
  /** "number" also applies to a dropdown: its value is sent as a number */
  type?: "text" | "number" | "email" | "password" | "date" | "datetime-local";
  options?: { value: string | number; label: string }[];
  required?: boolean;
  min?: number;
  max?: number;
  minLength?: number;
}

/** A form shown inside Modal.Window. Closes on success; shows the server's message when refused. */
function FormModal({ title, intro, fields, initial = {}, submitLabel = "Save", onSubmit, onCloseModal }: {
  title: string;
  intro?: ReactNode;
  fields: FormField[];
  initial?: Record<string, unknown>;
  submitLabel?: string;
  /** receives the filled fields; numbers are numbers, empty fields are left out */
  onSubmit: (values: Record<string, any>) => Promise<unknown>;
  onCloseModal?: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.name, initial[f.name] === null || initial[f.name] === undefined ? "" : String(initial[f.name])])));
  const [isWorking, setIsWorking] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsWorking(true);
    setError("");
    const out: Record<string, any> = {};
    for (const f of fields) {
      const v = values[f.name];
      if (v === "") continue;
      out[f.name] = f.type === "number" ? Number(v) : v;
    }
    try {
      await onSubmit(out);
      onCloseModal?.();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsWorking(false);
    }
  }

  return (
    <form className="ui-form" onSubmit={handleSubmit}>
      <h3>{title}</h3>
      {intro && <p className="ui-confirm__text">{intro}</p>}
      {fields.map((f) => (
        <label key={f.name} className="pg-field">
          <span className="pg-field__label">{f.label}</span>
          {f.options ? (
            <select className="pg-input" required={f.required} value={values[f.name]}
              onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}>
              <option value="">Choose…</option>
              {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          ) : (
            <input className="pg-input" type={f.type ?? "text"} required={f.required} min={f.min} max={f.max} minLength={f.minLength}
              value={values[f.name]} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} />
          )}
        </label>
      ))}
      {error && <p className="ui-confirm__error" role="alert">{error}</p>}
      <div className="ui-confirm__actions">
        <button type="button" className="pg-btn pg-btn--ghost" disabled={isWorking} onClick={onCloseModal}>Cancel</button>
        <button type="submit" className="pg-btn pg-btn--primary" disabled={isWorking}>{isWorking ? "Please wait…" : submitLabel}</button>
      </div>
    </form>
  );
}

export default FormModal;
