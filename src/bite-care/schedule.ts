// Rabies vaccine dose reminders after a dog bite.
//
// Pure functions only, so they are unit tested directly. The two schedules are the
// common ones in India's national rabies prophylaxis guidelines; the person picks the
// one written on their vaccination card. The calendar file is built in the browser,
// so no account, server or paid service is involved.

export const DOSE_SCHEDULES = [
  { id: "intramuscular", label: "Injection in the arm", detail: "Days 0, 3, 7, 14 and 28", days: [0, 3, 7, 14, 28] },
  { id: "intradermal", label: "Injection in the skin", detail: "Days 0, 3, 7 and 28", days: [0, 3, 7, 28] },
] as const;
export type DoseSchedule = (typeof DOSE_SCHEDULES)[number];
export type DoseScheduleId = DoseSchedule["id"];

export function findSchedule(id: string): DoseSchedule {
  return DOSE_SCHEDULES.find((schedule) => schedule.id === id) ?? DOSE_SCHEDULES[0];
}

const pad = (value: number) => String(value).padStart(2, "0");

/** A local date as the value of <input type="date">. */
export function toDateInputValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Reads an <input type="date"> value as local midnight, or null if it is not a real date. */
export function parseDateInput(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
  const date = new Date(year, month, day);
  return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day ? date : null;
}

/** Calendar dates of each dose, counting day 0 as the first dose. */
export function doseDates(firstDose: Date, days: readonly number[]): Date[] {
  return days.map((day) => new Date(firstDose.getFullYear(), firstDose.getMonth(), firstDose.getDate() + day));
}

const compactDate = (date: Date) => `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
const utcStamp = (date: Date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** Escapes text for an iCalendar property value (RFC 5545, section 3.3.11). */
function escapeText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Folds lines longer than 75 octets (RFC 5545, section 3.1). */
function fold(line: string): string {
  const parts: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    parts.push(rest.slice(0, 74));
    rest = ` ${rest.slice(74)}`;
  }
  parts.push(rest);
  return parts.join("\r\n");
}

/**
 * An .ics file with one 09:00 reminder per dose, in the phone's own time zone, each
 * with an alert an hour before. Re-downloading updates the same events (stable UIDs).
 */
export function buildDoseCalendar(dates: Date[], now = new Date()): string {
  const first = dates[0] ? compactDate(dates[0]) : "none";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Pawlytics//Rabies vaccine reminders//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];
  dates.forEach((date, index) => {
    const day = compactDate(date);
    lines.push(
      "BEGIN:VEVENT",
      `UID:pawlytics-rabies-${first}-${index + 1}@pawlytics`,
      `DTSTAMP:${utcStamp(now)}`,
      `DTSTART:${day}T090000`,
      `DTEND:${day}T093000`,
      `SUMMARY:${escapeText(`Rabies vaccine dose ${index + 1} of ${dates.length}`)}`,
      `DESCRIPTION:${escapeText("Bring your vaccination card. Follow the schedule your doctor gave you. Reminder from Pawlytics.")}`,
      "BEGIN:VALARM",
      "TRIGGER:-PT60M",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeText("Rabies vaccine dose today")}`,
      "END:VALARM",
      "END:VEVENT",
    );
  });
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
