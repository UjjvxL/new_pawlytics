import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { INQUIRY_ROLES } from "./content";
import { inquiryEndpoint, validateInquiry, type InquiryErrors, type InquiryField, type InquiryValues } from "./inquiry";

const EMPTY: InquiryValues = { name: "", email: "", organization: "", role: "", city: "", message: "" };
const FIELD_ORDER: InquiryField[] = ["name", "email", "organization", "role", "city", "message"];

type Status = "idle" | "sending" | "sent" | "error";

export default function ContactForm() {
  const uid = useId();
  const id = (field: string) => `${uid}-${field}`;
  const form = useRef<HTMLFormElement>(null);
  const trap = useRef<HTMLInputElement>(null);
  const doneHeading = useRef<HTMLHeadingElement>(null);
  const [values, setValues] = useState<InquiryValues>(EMPTY);
  const [errors, setErrors] = useState<InquiryErrors>({});
  const [status, setStatus] = useState<Status>("idle");
  const [serverMessage, setServerMessage] = useState("");
  const contactEmail = import.meta.env.VITE_CONTACT_EMAIL;

  useEffect(() => {
    if (status === "sent") doneHeading.current?.focus();
  }, [status]);

  const update = (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const field = event.target.name as InquiryField;
    setValues((current) => ({ ...current, [field]: event.target.value }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status === "sending") return;
    const found = validateInquiry(values);
    setErrors(found);
    const firstInvalid = FIELD_ORDER.find((field) => found[field]);
    if (firstInvalid) {
      form.current?.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }
    setStatus("sending");
    setServerMessage("");
    try {
      const endpoint = inquiryEndpoint();
      if (!endpoint) throw new Error("Inquiry endpoint is not configured.");
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          data: {
            name: values.name.trim(),
            email: values.email.trim(),
            organization: values.organization.trim(),
            role: values.role,
            city: values.city.trim(),
            message: values.message.trim(),
            website: trap.current?.value ?? "",
          },
        }),
      });
      const body = (await response.json().catch(() => null)) as
        | { result?: { ok?: boolean }; error?: { status?: string; message?: string } }
        | null;
      if (!response.ok || !body?.result?.ok) {
        const code = body?.error?.status;
        if ((code === "INVALID_ARGUMENT" || code === "RESOURCE_EXHAUSTED") && body?.error?.message)
          setServerMessage(body.error.message);
        throw new Error(code || `HTTP ${response.status}`);
      }
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  };

  if (status === "sent") {
    const firstName = values.name.trim().split(/\s+/)[0];
    return (
      <div className="lp-form lp-form--done" role="status">
        <svg className="lp-form__check" viewBox="0 0 52 52" aria-hidden="true">
          <circle cx="26" cy="26" r="24" />
          <path d="M15 27l7.5 7.5L37.5 19" />
        </svg>
        <h3 ref={doneHeading} tabIndex={-1} className="lp-h3 lp-display">
          Request sent
        </h3>
        <p>
          Thanks, {firstName}. We'll reply to <strong>{values.email.trim()}</strong>.
        </p>
        <a className="lp-btn lp-btn--ghost" href="/app">
          Open the live map
        </a>
      </div>
    );
  }

  const describedBy = (field: InquiryField, hint?: string) =>
    [errors[field] ? id(`${field}-error`) : "", hint || ""].filter(Boolean).join(" ") || undefined;

  const fieldError = (field: InquiryField) =>
    errors[field] ? (
      <p id={id(`${field}-error`)} className="lp-field__error">
        {errors[field]}
      </p>
    ) : null;

  return (
    <form ref={form} className="lp-form" onSubmit={submit} noValidate aria-labelledby={id("title")}>
      <h3 id={id("title")} className="lp-h3 lp-display">
        Request a walkthrough
      </h3>
      <div className="lp-form__grid">
        <div className="lp-field">
          <label htmlFor={id("name")}>Your name</label>
          <input id={id("name")} name="name" autoComplete="name" value={values.name} onChange={update} aria-invalid={Boolean(errors.name)} aria-describedby={describedBy("name")} maxLength={80} required />
          {fieldError("name")}
        </div>
        <div className="lp-field">
          <label htmlFor={id("email")}>Work email</label>
          <input id={id("email")} name="email" type="email" autoComplete="email" inputMode="email" value={values.email} onChange={update} aria-invalid={Boolean(errors.email)} aria-describedby={describedBy("email")} maxLength={120} required />
          {fieldError("email")}
        </div>
        <div className="lp-field">
          <label htmlFor={id("organization")}>Organisation</label>
          <input id={id("organization")} name="organization" autoComplete="organization" value={values.organization} onChange={update} aria-invalid={Boolean(errors.organization)} aria-describedby={describedBy("organization")} maxLength={120} required />
          {fieldError("organization")}
        </div>
        <div className="lp-field">
          <label htmlFor={id("role")}>Type of organisation</label>
          <select id={id("role")} name="role" value={values.role} onChange={update} aria-invalid={Boolean(errors.role)} aria-describedby={describedBy("role")} required>
            <option value="" disabled>
              Choose one
            </option>
            {INQUIRY_ROLES.map((role) => (
              <option key={role.value} value={role.value}>
                {role.label}
              </option>
            ))}
          </select>
          {fieldError("role")}
        </div>
        <div className="lp-field lp-field--full">
          <label htmlFor={id("city")}>City or district</label>
          <input id={id("city")} name="city" autoComplete="address-level2" value={values.city} onChange={update} aria-invalid={Boolean(errors.city)} aria-describedby={describedBy("city")} maxLength={80} required />
          {fieldError("city")}
        </div>
        <div className="lp-field lp-field--full">
          <label htmlFor={id("message")}>
            Anything we should know? <span className="lp-field__optional">Optional</span>
          </label>
          <textarea id={id("message")} name="message" rows={4} value={values.message} onChange={update} aria-invalid={Boolean(errors.message)} aria-describedby={describedBy("message", id("message-hint"))} maxLength={1500} />
          <p id={id("message-hint")} className="lp-field__hint">
            For example, the wards you cover and how reports reach you today.
          </p>
          {fieldError("message")}
        </div>
      </div>

      <div className="lp-hp" aria-hidden="true">
        <label htmlFor={id("hp")}>Leave this field empty</label>
        <input ref={trap} id={id("hp")} name="pw_hp_field" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      {status === "error" && (
        <p className="lp-form__alert" role="alert">
          {serverMessage || "Your request didn't go through. Check your connection and try again."}
          {contactEmail ? (
            <>
              {" "}
              You can also email <a href={`mailto:${contactEmail}`}>{contactEmail}</a>.
            </>
          ) : null}
        </p>
      )}

      <button className="lp-btn lp-btn--primary lp-btn--lg lp-form__submit" type="submit" disabled={status === "sending"} data-magnetic="">
        {status === "sending" ? "Sending…" : "Send request"}
      </button>
      <p className="lp-form__fine">We'll only use these details to reply to your request.</p>
    </form>
  );
}
