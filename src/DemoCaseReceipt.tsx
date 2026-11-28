import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { DEMO_CASE_LABEL, formatDemoTime, type DemoCase } from "./demoCase";

/** Citizen-side receipt for the simulated demo case. */
export default function DemoCaseReceipt({ item, close, reset }: { item: DemoCase; close: () => void; reset: () => void }) {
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
        <div className="presentation-note">
          <strong className="demo-case-id">{item.id}</strong> · {item.statusLabel}
        </div>
        <dl className="demo-case-facts">
          <div>
            <dt>Status</dt>
            <dd data-testid="demo-case-status">{item.statusLabel}</dd>
          </div>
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
          Open authority demo
        </a>
        <button type="button" className="demo-sample-photo demo-case-reset" onClick={reset}>
          Reset demo
        </button>
      </section>
    </div>
  );
}
