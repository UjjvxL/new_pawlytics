import { useEffect, useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";
import DemoCaseTimeline from "./DemoCaseTimeline";
import {
  DEMO_CASE_LABEL,
  DEMO_ROUTES,
  SAMPLE_INCIDENT,
  SAMPLE_WARD_TEAMS,
  askAboutGate,
  assignDemoCase,
  canRecord,
  formatDemoTime,
  inspectDemoCase,
  isSampleWardTeam,
  statusLabel,
  type DemoCase,
  type SampleWardTeam,
} from "./model";
import { useDemoCase } from "./useDemoCase";

/** The resident's simulated case, shown above the seeded sample queue in the officer demo. */
export default function DemoCaseCard() {
  const [item, update] = useDemoCase();
  const [team, setTeam] = useState<SampleWardTeam>(SAMPLE_WARD_TEAMS[0]);
  const [saveError, setSaveError] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const caseId = item?.id;
  useEffect(() => {
    if (caseId) heading.current?.focus();
  }, [caseId]);
  const apply = (next: DemoCase) => setSaveError(!update(next));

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
        <a className="da-primary" href={DEMO_ROUTES.sampleReport}>
          Create sample case
        </a>
      </section>
    );

  const canAssign = canRecord(item, "assigned");
  return (
    <section id="demo-case-card" className="da-card demo-case-card" aria-label={`Citizen case ${item.id}`}>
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
        <img src={SAMPLE_INCIDENT.imagePath} alt={SAMPLE_INCIDENT.imageAlt} width={112} height={84} />
        <div>
          <p className="demo-case-status" data-status={item.status} role="status">
            <span className="da-severity">{statusLabel(item)}</span>
          </p>
          <p>{SAMPLE_INCIDENT.description}</p>
          <p className="demo-case-meta">
            {SAMPLE_INCIDENT.categoryLabel} · {SAMPLE_INCIDENT.locationLabel} · observed {formatDemoTime(item.observedAt)}
          </p>
        </div>
      </div>
      <div className="da-ai">
        <ShieldCheck aria-hidden="true" />
        <div>
          <strong>Simulated evidence summary</strong>
          <span>{SAMPLE_INCIDENT.evidenceSummary}</span>
        </div>
      </div>
      <div className="da-head-actions demo-case-actions">
        <select
          aria-label="Sample ward team"
          value={item.team ?? team}
          disabled={!canAssign}
          onChange={(event) => {
            if (isSampleWardTeam(event.target.value)) setTeam(event.target.value);
          }}
        >
          {SAMPLE_WARD_TEAMS.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <button type="button" onClick={() => apply(assignDemoCase(item, team))} disabled={!canAssign}>
          Assign team
        </button>
        <button type="button" onClick={() => apply(inspectDemoCase(item))} disabled={!canRecord(item, "inspected")}>
          Record site inspection
        </button>
        {canRecord(item, "details-requested") && (
          <button type="button" onClick={() => apply(askAboutGate(item))}>
            Request more evidence
          </button>
        )}
        <a className="da-primary" href={DEMO_ROUTES.receipt}>
          Resident view · View receipt
        </a>
      </div>
      {saveError && (
        <p className="demo-case-warning" role="alert">
          Could not save this decision in this tab. Please retry.
        </p>
      )}
      <DemoCaseTimeline item={item} />
    </section>
  );
}
