export const INQUIRY_ROLES = [
  "municipal",
  "health",
  "ngo",
  "rwa",
  "campus",
  "other",
] as const;
export type InquiryRole = (typeof INQUIRY_ROLES)[number];

export interface PartnerInquiry {
  name: string;
  email: string;
  organization: string;
  role: InquiryRole;
  city: string;
  message: string;
}

export const INQUIRY_HOURLY_LIMIT = 5;
const HOUR_MS = 3_600_000;
const EMAIL_PATTERN = /^[^\s@<>"]+@[^\s@<>".]+(?:\.[^\s@<>".]+)+$/;

export class InquiryValidationError extends Error {
  constructor(
    readonly field: keyof PartnerInquiry,
    message: string,
  ) {
    super(message);
    this.name = "InquiryValidationError";
  }
}

// Single-line fields: drop markup brackets and control characters, collapse
// runs of whitespace. Non-strings become empty so they fail validation.
function singleLine(value: unknown) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[<>]/g, "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function multiLine(value: string) {
  return value
    .replace(/[<>]/g, "")
    .replace(/\r\n?/g, "\n")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
    .trim();
}

function requireLength(
  field: keyof PartnerInquiry,
  value: string,
  min: number,
  max: number,
  message: string,
) {
  if (value.length < min || value.length > max)
    throw new InquiryValidationError(field, message);
  return value;
}

/** A filled-in hidden "website" field means the form was completed by a bot. */
export function inquiryHoneypotFilled(data: unknown) {
  const value = (data as Record<string, unknown> | null | undefined)?.website;
  if (typeof value === "string") return value.trim() !== "";
  return value !== undefined && value !== null;
}

/** Validates and normalises a landing-page inquiry, or throws InquiryValidationError. */
export function parsePartnerInquiry(data: unknown): PartnerInquiry {
  const input = (data && typeof data === "object" ? data : {}) as Record<
    string,
    unknown
  >;
  const name = requireLength(
    "name",
    singleLine(input.name),
    2,
    80,
    "Enter your name (2–80 characters).",
  );
  const email = singleLine(input.email).toLowerCase();
  if (email.length > 120 || !EMAIL_PATTERN.test(email))
    throw new InquiryValidationError(
      "email",
      "Enter a valid work email address.",
    );
  const organization = requireLength(
    "organization",
    singleLine(input.organization),
    2,
    120,
    "Enter your organization (2–120 characters).",
  );
  const role = singleLine(input.role) as InquiryRole;
  if (!INQUIRY_ROLES.includes(role))
    throw new InquiryValidationError(
      "role",
      "Choose the option that best describes your organization.",
    );
  const city = requireLength(
    "city",
    singleLine(input.city),
    2,
    80,
    "Enter your city (2–80 characters).",
  );
  if (
    input.message !== undefined &&
    input.message !== null &&
    typeof input.message !== "string"
  )
    throw new InquiryValidationError("message", "Enter the message as text.");
  const message = requireLength(
    "message",
    multiLine(typeof input.message === "string" ? input.message : ""),
    0,
    1500,
    "Keep the message under 1,500 characters.",
  );
  return { name, email, organization, role, city, message };
}

/** Client IP for rate limiting: the proxy-resolved IP, then the first forwarded hop. */
export function clientIp(request: {
  ip?: string | null;
  headers?: Record<string, string | string[] | undefined>;
}) {
  const direct = typeof request.ip === "string" ? request.ip.trim() : "";
  if (direct) return direct;
  const forwarded = request.headers?.["x-forwarded-for"],
    first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)
      ?.split(",")[0]
      ?.trim();
  return first || "unknown";
}

/** Fixed one-hour window: the key to hash and when its counter can be deleted. */
export function inquiryRateWindow(ip: string, now = Date.now()) {
  const bucket = Math.floor(now / HOUR_MS);
  return {
    key: `inquiry:${ip}:${bucket}`,
    expiresAtMillis: (bucket + 1) * HOUR_MS,
  };
}
