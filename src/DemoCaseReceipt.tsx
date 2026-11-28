import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { DEMO_CASE_LABEL, GATE_QUESTION, GATE_REPLY, confirmGate, saveDemoCase, formatDemoTime, type DemoCase } from "./demoCase";

/** Citizen-side receipt for the simulated demo case. */
export default function DemoCaseReceipt({ item, close, reset, onChange }: { item: DemoCase; onChange: (next: DemoCase) => void; close: () => void; reset: () => void }) {
  const [error, setError] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <div className="scrim">
      <section className="sheet report-sheet demo-case-receipt" role="dialog" aria-modal="true" aria-labelledby="demo-case-receipt-title">
        <div className="sheet-handle" />
        <div className="sheet-title">
          <button onClick={close} aria-label="Close receipt">
            <X />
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
          <span data-testid="demo-case-status" role="status">{item.statusLabel}</span>
        </div>
        {item.status === "awaiting-details" && (
          <section className="gate-reply">
            <strong>{GATE_QUESTION}</strong>
            <p>Sample reply: {GATE_REPLY}</p>
            <button className="submit-report" onClick={() => {
              try { onChange(saveDemoCase(confirmGate(item))); setError(false); }
              catch { setError(true); }
            }}>Send sample reply</button>
            {error && <p role="alert">Could not save the reply. Please retry.</p>}
          </section>
        )}
        <dl className="demo-case-facts">
          <div>
            <dt>Category</dt>
            <dd>{item.categoryLabel}</dd>
          </div>
          <div>
            <dt>Location</dt>
            <dd>{item.locationLabel}</dd>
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
        <a className="submit-report demo-case-link" href="/demo/authority">
          Open officer view
        </a>
        <button type="button" className="demo-sample-photo demo-case-reset" onClick={reset}>
          Reset demo
        </button>
      </section>
    </div>
  );
}
