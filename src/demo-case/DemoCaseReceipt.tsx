import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import DemoCaseTimeline from "./DemoCaseTimeline";
import {
  DEMO_CASE_LABEL,
  DEMO_ROUTES,
  GATE_QUESTION,
  GATE_REPLY,
  SAMPLE_INCIDENT,
  confirmGate,
  formatDemoTime,
  statusLabel,
  type DemoCase,
} from "./model";

type Props = {
  item: DemoCase;
  /** Saves a change; returns false if the browser refused storage. */
  onChange: (next: DemoCase) => boolean;
  close: () => void;
  reset: () => void;
};

/** Resident-side receipt for the simulated case. Escape or the close button dismisses it. */
export default function DemoCaseReceipt({ item, onChange, close, reset }: Props) {
  const [error, setError] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [close]);

  return (
    <div className="scrim">
      <section className="sheet report-sheet demo-case-receipt" role="dialog" aria-modal="true" aria-labelledby="demo-case-receipt-title">
        <div className="sheet-handle" />
        <div className="sheet-title">
          <button type="button" onClick={close} aria-label="Close receipt">
            <X aria-hidden="true" />
          </button>
          <div>
            <h2 id="demo-case-receipt-title" ref={heading} tabIndex={-1}>
              Case receipt
            </h2>
            <p className="demo-case-label">{DEMO_CASE_LABEL}</p>
          </div>
        </div>
        <div className="presentation-note receipt-status" data-status={item.status}>
          <strong className="demo-case-id">{item.id}</strong>
          <span data-testid="demo-case-status" role="status">
            {statusLabel(item)}
          </span>
        </div>
        {item.status === "awaiting-details" && (
          <section className="gate-reply">
            <strong>{GATE_QUESTION}</strong>
            <p>Sample reply: {GATE_REPLY}</p>
            <button type="button" className="submit-report" onClick={() => setError(!onChange(confirmGate(item)))}>
              Send sample reply
            </button>
            {error && <p role="alert">Could not save the reply. Please retry.</p>}
          </section>
        )}
        <dl className="demo-case-facts">
          <div>
            <dt>Category</dt>
            <dd>{SAMPLE_INCIDENT.categoryLabel}</dd>
          </div>
          <div>
            <dt>Location</dt>
            <dd>{SAMPLE_INCIDENT.locationLabel}</dd>
          </div>
          <div>
            <dt>Observed</dt>
            <dd>{formatDemoTime(item.observedAt)}</dd>
          </div>
          <div>
            <dt>Submitted</dt>
            <dd>{formatDemoTime(item.createdAt)}</dd>
          </div>
          {item.team && (
            <div>
              <dt>Assigned team</dt>
              <dd>{item.team}</dd>
            </div>
          )}
        </dl>
        <h3 className="case-history-title">Case history</h3>
        <DemoCaseTimeline item={item} />
        <a className="submit-report demo-case-link" href={DEMO_ROUTES.authority}>
          Open officer view
        </a>
        <button type="button" className="demo-sample-photo demo-case-reset" onClick={reset}>
          Reset demo
        </button>
      </section>
    </div>
  );
}
