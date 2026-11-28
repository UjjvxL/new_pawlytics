import { useEffect, useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";
import {
  DEMO_CASE_LABEL,
  SAMPLE_INCIDENT,
  SAMPLE_WARD_TEAMS,
  askAboutGate,
  assignDemoCase,
  formatDemoTime,
  inspectDemoCase,
  onDemoCaseRestore,
  readDemoCase,
  saveDemoCase,
  type DemoCase,
} from "./demoCase";

/** The citizen's simulated case, shown above the seeded sample queue in the authority demo. */
export default function DemoCaseCard() {
  const [item, setItem] = useState<DemoCase | null>(() => readDemoCase());
  const heading = useRef<HTMLHeadingElement>(null);
  const [saveError, setSaveError] = useState(false);
  const caseId = item?.id;
  useEffect(() => {
    if (caseId) heading.current?.focus();
  }, [caseId]);
  const [team, setTeam] = useState<string>(SAMPLE_WARD_TEAMS[0]);
  useEffect(() => onDemoCaseRestore(setItem), []);
  const update = (next: DemoCase) => {
    try {
      setItem(saveDemoCase(next));
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  };

  if (!item)
    return (
      <section className="da-card demo-case-card" aria-label="Citizen demo case">
        <div className="da-card-title">
          <div>
            <h2>No citizen case in this tab yet</h2>
            <p>Submit the sample incident in the citizen demo and it appears here.</p>
          </div>
          <span className="demo-case-label">{DEMO_CASE_LABEL}</span>
        </div>
        <a className="da-primary" href="/demo?report=sample">
          Create sample case
        </a>
      </section>
    );

  return (
    <section className="da-card demo-case-card" aria-label={`Citizen case ${item.id}`}>
      <div className="da-card-title">
        <div>
          <h2 ref={heading} tabIndex={-1}>
            Citizen case <span className="demo-case-id">{item.id}</span>
          </h2>
          <p>Officer view · Resident report</p>
        </div>
        <span className="demo-case-label">{DEMO_CASE_LABEL}</span>
      </div>
      <div className="demo-case-body">
        <img src={SAMPLE_INCIDENT.imagePath} alt="Sample report photo: a dog sitting in grass beside a path." />
        <div>
          <p className="demo-case-status" data-status={item.status}>
            <span className="da-severity">{item.statusLabel}</span>
          </p>
          <p>{item.description}</p>
          <p className="demo-case-meta">
            {item.categoryLabel} · {item.locationLabel} · observed {formatDemoTime(item.observedAt)}
          </p>
        </div>
      </div>
      <div className="da-ai">
        <ShieldCheck />
        <div>
          <strong>Simulated evidence summary</strong>
          <span>{SAMPLE_INCIDENT.evidenceSummary}</span>
        </div>
      </div>
      <div className="da-head-actions demo-case-actions">
        <select aria-label="Sample ward team" value={item.team ?? team} onChange={(event) => setTeam(event.target.value)} disabled={item.status !== "needs-review"}>
          {SAMPLE_WARD_TEAMS.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <button type="button" onClick={() => update(assignDemoCase(item, team))} disabled={item.status !== "needs-review"}>
          Assign team
        </button>
        <button type="button" onClick={() => update(inspectDemoCase(item))} disabled={item.status !== "assigned"}>
          Record site inspection
        </button>
        {item.status === "needs-review" && !item.history.some(event => event.status === "awaiting-details") && (
          <button type="button" onClick={() => update(askAboutGate(item))}>Request more evidence</button>
        )}
        {saveError && <p role="alert">Could not save this decision in this tab. Please retry.</p>}
        <a className="da-primary" href="/demo?receipt=1">
          Resident view · View receipt
        </a>
      </div>
      <div className="da-timeline" aria-label="Case history">
        {item.history.map((event) => (
          <article key={`${event.status}-${event.at}`} className="done">
            <i />
            <div>
              <strong>{event.label}</strong>
              <span>
                {event.actor} · {formatDemoTime(event.at)}
              </span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
