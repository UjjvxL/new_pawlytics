import { expect, test } from "@playwright/test";
import {
  SAMPLE_WARD_TEAMS,
  askAboutGate,
  assignDemoCase,
  canRecord,
  confirmGate,
  createDemoCase,
  eventActor,
  eventLabel,
  inspectDemoCase,
  parseDemoCase,
  sampleObservedAtInput,
  statusLabel,
  type DemoCase,
} from "../src/demo-case/model";

// Pure model checks: no browser is launched, so one project is enough.
test.beforeEach(() => {
  test.skip(test.info().project.name !== "desktop-chrome", "Pure model checks run once.");
});

const minute = (value: number) => new Date(Date.UTC(2026, 10, 28, 10, value));
const newCase = (): DemoCase => createDemoCase(minute(0), minute(10));
const roundTrip = (item: DemoCase) => parseDemoCase(JSON.parse(JSON.stringify(item)));
const timeline = (item: DemoCase) =>
  item.history.map((event) => `${eventActor(event.type)}: ${eventLabel(event.type, item.team)}`);

test("a new case has a readable ID, needs review and stores no free text", () => {
  const item = newCase();
  expect(item.id).toMatch(/^PAW-DEMO-\d{4}$/);
  expect(statusLabel(item)).toBe("Needs officer review");
  expect(item.observedAt).toBe(minute(0).toISOString());
  expect(item.history).toEqual([{ type: "submitted", at: minute(10).toISOString() }]);
  expect(JSON.stringify(item)).not.toMatch(/Two dogs|school gate|East gate|data:|base64/);
  expect(roundTrip(item)).toEqual(item);
});

test("an unreadable observation time falls back to the submission time", () => {
  expect(createDemoCase(new Date("not a date"), minute(10)).observedAt).toBe(minute(10).toISOString());
});

test("assignment and inspection happen in order and record who acted", () => {
  const item = newCase();
  expect(inspectDemoCase(item)).toBe(item);

  const assigned = assignDemoCase(item, SAMPLE_WARD_TEAMS[2], minute(20));
  expect(statusLabel(assigned)).toBe("Assigned to Ward 14 rapid response team");
  expect(assigned.officerRole).toBe("Sample ward officer");
  expect(assignDemoCase(assigned, SAMPLE_WARD_TEAMS[0])).toBe(assigned);
  expect(askAboutGate(assigned)).toBe(assigned);

  const inspected = inspectDemoCase(assigned, minute(30));
  expect(statusLabel(inspected)).toBe("Site inspected · sanitation follow-up assigned");
  expect(inspectDemoCase(inspected)).toBe(inspected);
  expect(timeline(inspected)).toEqual([
    "Citizen (sample): Submitted · needs officer review",
    "Sample ward officer: Assigned to Ward 14 rapid response team",
    "Sample ward officer: Site inspected · sanitation follow-up assigned",
  ]);
  expect(roundTrip(inspected)).toEqual(inspected);
});

test("evidence can be requested once, and assignment waits for the resident's reply", () => {
  const asked = askAboutGate(newCase(), minute(15));
  expect(statusLabel(asked)).toBe("Awaiting resident reply");
  expect(asked.officerRole).toBe("Sample ward officer");
  expect(canRecord(asked, "assigned")).toBe(false);
  expect(assignDemoCase(asked, SAMPLE_WARD_TEAMS[0])).toBe(asked);

  const replied = confirmGate(asked, minute(18));
  expect(statusLabel(replied)).toBe("Needs officer review");
  expect(canRecord(replied, "details-requested")).toBe(false);
  expect(askAboutGate(replied)).toBe(replied);

  const assigned = assignDemoCase(replied, SAMPLE_WARD_TEAMS[0], minute(20));
  expect(timeline(assigned)).toEqual([
    "Citizen (sample): Submitted · needs officer review",
    "Sample ward officer: Please confirm which school gate.",
    "Resident (sample): East gate, beside the bus stop.",
    "Sample ward officer: Assigned to Ward 12 sanitation team",
  ]);
  for (const step of [asked, replied, assigned]) expect(roundTrip(step)).toEqual(step);
});

test("tampered, unknown or inconsistent stored values are rejected", () => {
  const valid = assignDemoCase(newCase(), SAMPLE_WARD_TEAMS[0], minute(20));
  const asked = askAboutGate(newCase(), minute(15));
  const at = minute(20).toISOString();
  const tampered: unknown[] = [
    null,
    "PAW-DEMO-0042",
    [],
    { ...valid, version: 1 },
    { ...valid, id: "PAW-DEMO-42" },
    { ...valid, id: "<b>PAW-DEMO-0042</b>" },
    { ...valid, category: "bite" },
    { ...valid, status: "closed" },
    { ...valid, status: "inspected" },
    { ...valid, team: "<img src=x onerror=alert(1)>" },
    { ...valid, team: null },
    { ...valid, officerRole: "Commissioner" },
    { ...valid, officerRole: null },
    { ...valid, observedAt: "yesterday" },
    { ...valid, history: [] },
    { ...valid, history: [...valid.history].reverse() },
    { ...valid, history: [valid.history[0], { type: "assigned", at: "soon" }] },
    { ...valid, history: [valid.history[0], { type: "escalated", at }] },
    { ...asked, status: "needs-review" },
    { ...asked, status: "assigned", team: SAMPLE_WARD_TEAMS[0], history: [...asked.history, { type: "assigned", at }] },
    { ...newCase(), team: SAMPLE_WARD_TEAMS[0] },
  ];
  for (const value of tampered) expect(parseDemoCase(value), JSON.stringify(value)).toBeNull();
});

test("parsing keeps only known fields", () => {
  const item = newCase();
  const parsed = parseDemoCase({ ...item, description: "Injected text", note: "<script>alert(1)</script>" });
  expect(parsed).toEqual(item);
  expect(JSON.stringify(parsed)).not.toMatch(/Injected|script/);
});

test("the sample observation time is ten minutes before load, as a datetime-local value", () => {
  const now = minute(45).getTime();
  const value = sampleObservedAtInput(now);
  expect(value).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  expect(now - new Date(value).getTime()).toBe(10 * 60_000);
});
