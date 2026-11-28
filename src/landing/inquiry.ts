export type InquiryField = "name" | "email" | "organization" | "role" | "city" | "message";
export type InquiryValues = Record<InquiryField, string>;
export type InquiryErrors = Partial<Record<InquiryField, string>>;

// Mirrors functions/src/inquiry-policy.ts so most mistakes are caught before sending.
const EMAIL_PATTERN = /^[^\s@<>"]+@[^\s@<>".]+(?:\.[^\s@<>".]+)+$/;
const ROLES = new Set(["municipal", "health", "ngo", "rwa", "campus", "other"]);

export function validateInquiry(values: InquiryValues): InquiryErrors {
  const errors: InquiryErrors = {};
  const length = (value: string) => value.trim().length;
  if (length(values.name) < 2 || length(values.name) > 80) errors.name = "Enter your name.";
  const email = values.email.trim();
  if (email.length > 120 || !EMAIL_PATTERN.test(email)) errors.email = "Enter a valid work email address.";
  if (length(values.organization) < 2 || length(values.organization) > 120)
    errors.organization = "Enter the name of your organisation.";
  if (!ROLES.has(values.role)) errors.role = "Choose the type of organisation.";
  if (length(values.city) < 2 || length(values.city) > 80) errors.city = "Enter your city or district.";
  if (length(values.message) > 1500) errors.message = "Keep the message under 1,500 characters.";
  return errors;
}

/** The callable function's HTTPS endpoint, called with plain fetch so the landing page never loads the Firebase SDK. */
export function inquiryEndpoint() {
  const project = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  const region = import.meta.env.VITE_FIREBASE_FUNCTIONS_REGION || "asia-south1";
  return project ? `https://${region}-${project}.cloudfunctions.net/submitPartnerInquiry` : null;
}
