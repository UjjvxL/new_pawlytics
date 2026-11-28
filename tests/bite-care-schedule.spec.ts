import { expect, test } from "@playwright/test";
import {
  DOSE_SCHEDULES,
  buildDoseCalendar,
  doseDates,
  findSchedule,
  parseDateInput,
  toDateInputValue,
} from "../src/bite-care/schedule";

// Pure schedule checks: no browser is launched, so one project is enough.
test.beforeEach(() => {
  test.skip(test.info().project.name !== "desktop-chrome", "Pure schedule checks run once.");
});

const firstDose = new Date(2026, 10, 29); // 29 Nov 2026, local time

test("dose dates follow the chosen schedule across month ends", () => {
  const arm = doseDates(firstDose, findSchedule("intramuscular").days).map(toDateInputValue);
  expect(arm).toEqual(["2026-11-29", "2026-12-02", "2026-12-06", "2026-12-13", "2026-12-27"]);
  const skin = doseDates(firstDose, findSchedule("intradermal").days).map(toDateInputValue);
  expect(skin).toEqual(["2026-11-29", "2026-12-02", "2026-12-06", "2026-12-27"]);
  expect(findSchedule("unknown")).toBe(DOSE_SCHEDULES[0]);
});

test("date inputs are read as real local dates only", () => {
  expect(parseDateInput("2026-11-29")?.getTime()).toBe(firstDose.getTime());
  for (const value of ["", "2026-02-30", "29/11/2026", "2026-13-01"]) expect(parseDateInput(value), value).toBeNull();
  expect(toDateInputValue(new Date(2027, 0, 5))).toBe("2027-01-05");
});

test("the calendar file has one 9:00 reminder per dose in valid iCalendar format", () => {
  const dates = doseDates(firstDose, findSchedule("intradermal").days);
  const ics = buildDoseCalendar(dates, new Date(Date.UTC(2026, 10, 29, 3, 30)));
  const lines = ics.split("\r\n");
  expect(ics.endsWith("\r\n")).toBe(true);
  expect(lines[0]).toBe("BEGIN:VCALENDAR");
  expect(lines.filter((line) => line === "BEGIN:VEVENT")).toHaveLength(4);
  expect(lines.filter((line) => line === "BEGIN:VALARM")).toHaveLength(4);
  expect(lines).toContain("DTSTART:20261129T090000");
  expect(lines).toContain("DTSTART:20261227T090000");
  expect(lines).toContain("SUMMARY:Rabies vaccine dose 4 of 4");
  expect(lines).toContain("UID:pawlytics-rabies-20261129-1@pawlytics");
  expect(lines).toContain("DTSTAMP:20261129T033000Z");
  for (const line of lines) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  expect(buildDoseCalendar(dates, new Date(0))).toContain("UID:pawlytics-rabies-20261129-4@pawlytics");
});
