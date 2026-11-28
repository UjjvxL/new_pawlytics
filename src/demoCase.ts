// One simulated case shared by /demo and /demo/authority in the same browser tab.
// Fictional sample content only: no image bytes, no personal information and no
// server calls. Nothing here is dispatched anywhere.

export const DEMO_CASE_KEY = "pawlytics:demo-case:v1";
export const DEMO_CASE_LABEL = "Simulated case · no dispatch";

export const SAMPLE_INCIDENT = {
  category: "aggression",
  categoryLabel: "Chasing / aggression",
  description: "Two dogs chased pedestrians outside a school gate at dismissal. No bite reported.",
  locationLabel: "Sample school gate, Demo Sector 4 (fictional)",
  lat: 28.4589,
  lng: 77.4947,
  imagePath: "/demo/dogs/street-dog-1.webp",
  evidenceSummary:
    "Sample image shows dog presence. Chasing was reported by the citizen. Behaviour needs officer review.",
} as const;

export const SAMPLE_WARD_TEAMS = [
  "Ward 12 sanitation team",
  "Ward 12 animal birth control team",
  "Ward 14 rapid response team",
] as const;
export const SAMPLE_OFFICER_ROLE = "Sample ward officer";
export const INSPECTED_LABEL = "Site inspected · sanitation follow-up assigned";

export type DemoCaseStatus = "needs-review" | "awaiting-details" | "assigned" | "inspected";
export type DemoCaseEvent = { status: DemoCaseStatus; label: string; actor: string; at: string };
export type DemoCase = {
  version: 1;
  id: string;
  categoryLabel: string;
  description: string;
  locationLabel: string;
  lat: number;
  lng: number;
  observedAt: string;
  createdAt: string;
  status: DemoCaseStatus;
  statusLabel: string;
  team: string | null;
  officerRole: string | null;
  history: DemoCaseEvent[];
};

function isDemoCase(value: unknown): value is DemoCase {
  const item = value as Partial<DemoCase> | null;
  return (
    !!item &&
    item.version === 1 &&
    typeof item.id === "string" &&
    /^PAW-DEMO-\d{4}$/.test(item.id) &&
    ["needs-review", "awaiting-details", "assigned", "inspected"].includes(item.status as string) &&
    typeof item.statusLabel === "string" &&
    Array.isArray(item.history)
  );
}

export function readDemoCase(): DemoCase | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(DEMO_CASE_KEY) || "null");
    return isDemoCase(value) ? value : null;
  } catch {
    return null;
  }
}

export function saveDemoCase(item: DemoCase) {
  sessionStorage.setItem(DEMO_CASE_KEY, JSON.stringify(item));
  return item;
}

/** Removes only this feature's record; the local report draft and other keys stay. */
export function clearDemoCase() {
  sessionStorage.removeItem(DEMO_CASE_KEY);
}

/** Re-reads the case when the browser restores a page from its back/forward cache,
 *  so pressing Back never shows a stale status. Returns the cleanup function. */
export function onDemoCaseRestore(callback: (item: DemoCase | null) => void) {
  const restore = (event: PageTransitionEvent) => {
    if (event.persisted) callback(readDemoCase());
  };
  window.addEventListener("pageshow", restore);
  return () => window.removeEventListener("pageshow", restore);
}

export function createDemoCase(observedAt: string, now = new Date()): DemoCase {
  const number = (crypto.getRandomValues(new Uint16Array(1))[0] % 9999) + 1;
  const at = now.toISOString();
  return {
    version: 1,
    id: `PAW-DEMO-${String(number).padStart(4, "0")}`,
    categoryLabel: SAMPLE_INCIDENT.categoryLabel,
    description: SAMPLE_INCIDENT.description,
    locationLabel: SAMPLE_INCIDENT.locationLabel,
    lat: SAMPLE_INCIDENT.lat,
    lng: SAMPLE_INCIDENT.lng,
    observedAt,
    createdAt: at,
    status: "needs-review",
    statusLabel: "Needs officer review",
    team: null,
    officerRole: null,
    history: [{ status: "needs-review", label: "Submitted · needs officer review", actor: "Citizen (sample)", at }],
  };
}

export const GATE_QUESTION = "Please confirm which school gate.";
export const GATE_REPLY = "East gate, beside the bus stop.";

export function askAboutGate(item: DemoCase): DemoCase {
  if (item.status !== "needs-review" || item.history.some(event => event.status === "awaiting-details")) return item;
  return {
    ...item, status: "awaiting-details", statusLabel: "Awaiting resident reply",
    history: [...item.history, { status: "awaiting-details", label: GATE_QUESTION, actor: SAMPLE_OFFICER_ROLE, at: new Date().toISOString() }],
  };
}

export function confirmGate(item: DemoCase): DemoCase {
  if (item.status !== "awaiting-details") return item;
  return {
    ...item, status: "needs-review", statusLabel: "Needs officer review",
    history: [...item.history, { status: "needs-review", label: GATE_REPLY, actor: "Resident (sample)", at: new Date().toISOString() }],
  };
}

export function assignDemoCase(item: DemoCase, team: string, now = new Date()): DemoCase {
  const label = `Assigned to ${team}`;
  return {
    ...item,
    status: "assigned",
    statusLabel: label,
    team,
    officerRole: SAMPLE_OFFICER_ROLE,
    history: [...item.history, { status: "assigned", label, actor: SAMPLE_OFFICER_ROLE, at: now.toISOString() }],
  };
}

export function inspectDemoCase(item: DemoCase, now = new Date()): DemoCase {
  return {
    ...item,
    status: "inspected",
    statusLabel: INSPECTED_LABEL,
    history: [...item.history, { status: "inspected", label: INSPECTED_LABEL, actor: SAMPLE_OFFICER_ROLE, at: now.toISOString() }],
  };
}

export function formatDemoTime(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}
