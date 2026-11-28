import assert from "node:assert/strict";
import test from "node:test";
import {
  INQUIRY_HOURLY_LIMIT,
  InquiryValidationError,
  clientIp,
  inquiryHoneypotFilled,
  inquiryRateWindow,
  parsePartnerInquiry,
} from "./inquiry-policy";

const valid = {
  name: "Asha Verma",
  email: "asha.verma@example.org",
  organization: "Ward 12 office",
  role: "municipal",
  city: "Greater Noida",
  message: "",
};

function rejects(data: Record<string, unknown>, field: string) {
  assert.throws(
    () => parsePartnerInquiry(data),
    (error: unknown) =>
      error instanceof InquiryValidationError && error.field === field,
  );
}

test("normalises a valid inquiry without changing its meaning", () => {
  assert.deepEqual(
    parsePartnerInquiry({
      name: "  Asha \t Verma ",
      email: " Asha.Verma@Example.ORG ",
      organization: "<b>Ward 12</b>   office",
      role: "municipal",
      city: " Greater\nNoida ",
      message: "Line one\r\nLine two\u0007 <script>",
    }),
    {
      name: "Asha Verma",
      email: "asha.verma@example.org",
      organization: "bWard 12/b office",
      role: "municipal",
      city: "Greater Noida",
      message: "Line one\nLine two script",
    },
  );
  assert.equal(
    parsePartnerInquiry({ ...valid, message: undefined }).message,
    "",
  );
  assert.equal(parsePartnerInquiry({ ...valid, message: null }).message, "");
});

test("rejects each invalid field with an error naming that field", () => {
  rejects({ ...valid, name: "A" }, "name");
  rejects({ ...valid, name: "x".repeat(81) }, "name");
  rejects({ ...valid, name: 42 }, "name");
  rejects({ ...valid, email: "not-an-email" }, "email");
  rejects({ ...valid, email: "asha@localhost" }, "email");
  rejects({ ...valid, email: "asha verma@example.org" }, "email");
  rejects({ ...valid, email: `${"a".repeat(110)}@example.org` }, "email");
  rejects({ ...valid, organization: "" }, "organization");
  rejects({ ...valid, organization: "x".repeat(121) }, "organization");
  rejects({ ...valid, role: "invented" }, "role");
  rejects({ ...valid, role: undefined }, "role");
  rejects({ ...valid, city: " " }, "city");
  rejects({ ...valid, message: "x".repeat(1501) }, "message");
  rejects({ ...valid, message: { text: "hi" } }, "message");
  assert.throws(() => parsePartnerInquiry(null), InquiryValidationError);
  assert.equal(parsePartnerInquiry({ ...valid, role: "rwa" }).role, "rwa");
  assert.equal(
    parsePartnerInquiry({ ...valid, message: "x".repeat(1500) }).message
      .length,
    1500,
  );
});

test("treats any filled honeypot as a bot submission", () => {
  assert.equal(inquiryHoneypotFilled({ ...valid }), false);
  assert.equal(inquiryHoneypotFilled({ ...valid, website: "" }), false);
  assert.equal(inquiryHoneypotFilled({ ...valid, website: "   " }), false);
  assert.equal(inquiryHoneypotFilled(null), false);
  assert.equal(
    inquiryHoneypotFilled({ ...valid, website: "https://spam.example" }),
    true,
  );
  assert.equal(inquiryHoneypotFilled({ ...valid, website: 1 }), true);
});

test("prefers the resolved client IP and falls back to the first forwarded hop", () => {
  assert.equal(
    clientIp({ ip: "203.0.113.7", headers: { "x-forwarded-for": "1.1.1.1" } }),
    "203.0.113.7",
  );
  assert.equal(
    clientIp({ headers: { "x-forwarded-for": "198.51.100.4, 10.0.0.1" } }),
    "198.51.100.4",
  );
  assert.equal(
    clientIp({ ip: "", headers: { "x-forwarded-for": ["192.0.2.9, 10.0.0.1"] } }),
    "192.0.2.9",
  );
  assert.equal(clientIp({}), "unknown");
});

test("rate-limit windows are fixed per IP and hour and expire at the hour's end", () => {
  const hour = 3_600_000,
    start = 500_000 * hour,
    first = inquiryRateWindow("203.0.113.7", start + 1),
    sameHour = inquiryRateWindow("203.0.113.7", start + hour - 1),
    nextHour = inquiryRateWindow("203.0.113.7", start + hour),
    otherIp = inquiryRateWindow("198.51.100.4", start + 1);
  assert.equal(first.key, sameHour.key);
  assert.notEqual(first.key, nextHour.key);
  assert.notEqual(first.key, otherIp.key);
  assert.equal(first.expiresAtMillis, start + hour);
  assert.equal(INQUIRY_HOURLY_LIMIT, 5);
});
