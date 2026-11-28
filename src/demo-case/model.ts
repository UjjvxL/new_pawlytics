// Domain model for the simulated resident-to-officer demo case.
//
// Pure functions only: no DOM, storage or network access, so all of it can be unit
// tested directly. A case record holds an ID, enum values and timestamps. Every
// sentence shown on screen comes from the constants below, never from storage, so an
// edited sessionStorage value cannot put new text on the page.

export const DEMO_CASE_LABEL = "Simulated case · no dispatch";

export const DEMO_ROUTES = {
  citizen: "/demo",
  receipt: "/demo?receipt=1",
  sampleReport: "/demo?report=sample",
  authority: "/demo/authority",
} as const;

/** The fictional incident. Coordinates are the existing NCR sample point. */
export const SAMPLE_INCIDENT = {
  category: "aggression",
  categoryLabel: "Chasing / aggression",
  description: "Two dogs chased pedestrians outside a school gate at dismissal. No bite reported.",
  locationLabel: "Sample school gate, Demo Sector 4 (fictional)",
  lat: 28.4589,
  lng: 77.4947,
  observedMinutesAgo: 10,
  imagePath: "/demo/dogs/street-dog-1.webp",
  imageAlt: "Sample report photo: a dog sitting in grass beside a path.",
  evidenceSummary:
    "Sample image shows dog presence. Chasing was reported by the citizen. Behaviour needs officer review.",
} as const;

export const SAMPLE_WARD_TEAMS = [
  "Ward 12 sanitation team",
  "Ward 12 animal birth control team",
  "Ward 14 rapid response team",
] as const;
export type SampleWardTeam = (typeof SAMPLE_WARD_TEAMS)[number];

/** Simulated travel time for each sample team, shown on the officer map once assigned. */
export const SAMPLE_TEAM_ETA_MINUTES: Record<SampleWardTeam, number> = {
  "Ward 12 sanitation team": 14,
  "Ward 12 animal birth control team": 22,
  "Ward 14 rapid response team": 9,
};

export const SAMPLE_OFFICER_ROLE = "Sample ward officer";
export const INSPECTED_LABEL = "Site inspected · sanitation follow-up assigned";
export const GATE_QUESTION = "Please confirm which school gate.";
export const GATE_REPLY = "East gate, beside the bus stop.";

const EVENT_TYPES = ["submitted", "details-requested", "details-received", "assigned", "inspected"] as const;
export type DemoCaseEventType = (typeof EVENT_TYPES)[number];
export type DemoCaseStatus = "needs-review" | "awaiting-details" | "assigned" | "inspected";

/** The case status after each event. */
const STATUS_AFTER: Record<DemoCaseEventType, DemoCaseStatus> = {
  submitted: "needs-review",
  "details-requested": "awaiting-details",
  "details-received": "needs-review",
  assigned: "assigned",
  inspected: "inspected",
};

/** The only events allowed after each event. Evidence can be requested once, before assignment. */
const NEXT_EVENTS: Record<DemoCaseEventType, readonly DemoCaseEventType[]> = {
  submitted: ["details-requested", "assigned"],
  "details-requested": ["details-received"],
  "details-received": ["assigned"],
  assigned: ["inspected"],
  inspected: [],
};

const OFFICER_EVENTS: readonly DemoCaseEventType[] = ["details-requested", "assigned", "inspected"];

export type DemoCaseEvent = { type: DemoCaseEventType; at: string };
export type DemoCase = {
  version: 2;
  id: string;
  category: typeof SAMPLE_INCIDENT.category;
  observedAt: string;
  createdAt: string;
  status: DemoCaseStatus;
  team: SampleWardTeam | null;
  officerRole: typeof SAMPLE_OFFICER_ROLE | null;
  history: DemoCaseEvent[];
};

const CASE_ID = /^PAW-DEMO-\d{4}$/;

function isIsoTime(value: unknown): value is string {
  return typeof value === "string" && value.length <= 32 && Number.isFinite(Date.parse(value));
}

function isEventType(value: unknown): value is DemoCaseEventType {
  return (EVENT_TYPES as readonly unknown[]).includes(value);
}

export function isSampleWardTeam(value: unknown): value is SampleWardTeam {
  return (SAMPLE_WARD_TEAMS as readonly unknown[]).includes(value);
}

/**
 * Validates an untrusted stored value and returns a clean copy built only from known
 * fields, or null if anything is missing, unknown, inconsistent or out of order.
 */
export function parseDemoCase(value: unknown): DemoCase | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  const { id, observedAt, createdAt, status, team, officerRole, history } = record;
  if (
    record.version !== 2 ||
    typeof id !== "string" ||
    !CASE_ID.test(id) ||
    record.category !== SAMPLE_INCIDENT.category ||
    !isIsoTime(observedAt) ||
    !isIsoTime(createdAt) ||
    !Array.isArray(history)
  )
    return null;

  // Every case starts with a submission, and each later event must be allowed after the one before.
  const events: DemoCaseEvent[] = [];
  for (const entry of history) {
    if (typeof entry !== "object" || entry === null) return null;
    const { type, at } = entry as Record<string, unknown>;
    if (!isEventType(type) || !isIsoTime(at)) return null;
    const previous = events[events.length - 1] as DemoCaseEvent | undefined;
    if (previous ? !NEXT_EVENTS[previous.type].includes(type) : type !== "submitted") return null;
    events.push({ type, at });
  }
  const last = events[events.length - 1] as DemoCaseEvent | undefined;
  if (!last || status !== STATUS_AFTER[last.type]) return null;

  // A team exists only once the case is assigned; an officer role once an officer has acted.
  const assigned = events.some((event) => event.type === "assigned");
  if (assigned ? !isSampleWardTeam(team) : team !== null) return null;
  const officerActed = events.some((event) => OFFICER_EVENTS.includes(event.type));
  if (officerRole !== (officerActed ? SAMPLE_OFFICER_ROLE : null)) return null;

  return {
    version: 2,
    id,
    category: SAMPLE_INCIDENT.category,
    observedAt,
    createdAt,
    status: STATUS_AFTER[last.type],
    team: isSampleWardTeam(team) ? team : null,
    officerRole: officerActed ? SAMPLE_OFFICER_ROLE : null,
    history: events,
  };
}

/** A readable display ID. It is not a secret; a 32-bit draw keeps modulo bias negligible. */
function newCaseId() {
  const [value] = crypto.getRandomValues(new Uint32Array(1));
  return `PAW-DEMO-${String((value % 9999) + 1).padStart(4, "0")}`;
}

/** Creates the case. An unreadable observation time falls back to the submission time. */
export function createDemoCase(observedAt: Date, now = new Date()): DemoCase {
  const at = now.toISOString();
  return {
    version: 2,
    id: newCaseId(),
    category: SAMPLE_INCIDENT.category,
    observedAt: Number.isFinite(observedAt.getTime()) ? observedAt.toISOString() : at,
    createdAt: at,
    status: "needs-review",
    team: null,
    officerRole: null,
    history: [{ type: "submitted", at }],
  };
}

export function canRecord(item: DemoCase, type: DemoCaseEventType): boolean {
  const last = item.history[item.history.length - 1] as DemoCaseEvent | undefined;
  return !!last && NEXT_EVENTS[last.type].includes(type);
}

/** Adds an event if the rules allow it after the current one; otherwise returns the case unchanged. */
function record(item: DemoCase, type: DemoCaseEventType, now: Date, changes: Partial<Pick<DemoCase, "team">> = {}): DemoCase {
  if (!canRecord(item, type)) return item;
  return {
    ...item,
    ...changes,
    status: STATUS_AFTER[type],
    officerRole: OFFICER_EVENTS.includes(type) ? SAMPLE_OFFICER_ROLE : item.officerRole,
    history: [...item.history, { type, at: now.toISOString() }],
  };
}

/** Officer asks the resident which school gate (once, before assignment). */
export function askAboutGate(item: DemoCase, now = new Date()): DemoCase {
  return record(item, "details-requested", now);
}

/** Resident sends the sample reply; the case returns to officer review. */
export function confirmGate(item: DemoCase, now = new Date()): DemoCase {
  return record(item, "details-received", now);
}

export function assignDemoCase(item: DemoCase, team: SampleWardTeam, now = new Date()): DemoCase {
  return isSampleWardTeam(team) ? record(item, "assigned", now, { team }) : item;
}

export function inspectDemoCase(item: DemoCase, now = new Date()): DemoCase {
  return record(item, "inspected", now);
}

export function statusLabel(item: Pick<DemoCase, "status" | "team">): string {
  switch (item.status) {
    case "needs-review":
      return "Needs officer review";
    case "awaiting-details":
      return "Awaiting resident reply";
    case "assigned":
      return `Assigned to ${item.team}`;
    case "inspected":
      return INSPECTED_LABEL;
  }
}

const EVENT_TEXT: Record<DemoCaseEventType, { label: string; actor: string }> = {
  submitted: { label: "Submitted · needs officer review", actor: "Citizen (sample)" },
  "details-requested": { label: GATE_QUESTION, actor: SAMPLE_OFFICER_ROLE },
  "details-received": { label: GATE_REPLY, actor: "Resident (sample)" },
  assigned: { label: "Assigned", actor: SAMPLE_OFFICER_ROLE },
  inspected: { label: INSPECTED_LABEL, actor: SAMPLE_OFFICER_ROLE },
};

export function eventLabel(type: DemoCaseEventType, team: SampleWardTeam | null): string {
  return type === "assigned" && team ? `Assigned to ${team}` : EVENT_TEXT[type].label;
}

export function eventActor(type: DemoCaseEventType): string {
  return EVENT_TEXT[type].actor;
}

const TIME_FORMAT = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

const CLOCK_FORMAT = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

/** When the assigned sample team would arrive, or null before assignment. */
export function teamArrival(item: DemoCase): { minutes: number; at: string } | null {
  const assigned = item.history.find((event) => event.type === "assigned");
  if (!item.team || !assigned) return null;
  const minutes = SAMPLE_TEAM_ETA_MINUTES[item.team];
  return { minutes, at: CLOCK_FORMAT.format(Date.parse(assigned.at) + minutes * 60_000) };
}

export function formatDemoTime(iso: string): string {
  const time = Date.parse(iso);
  return Number.isFinite(time) ? TIME_FORMAT.format(time) : "";
}

/**
 * The sample's observation time as a value for <input type="datetime-local">. It is
 * worked out when the scenario loads, so it is always recent on judging day.
 */
export function sampleObservedAtInput(now = Date.now()): string {
  const observed = new Date(now - SAMPLE_INCIDENT.observedMinutesAgo * 60_000);
  return new Date(observed.getTime() - observed.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
