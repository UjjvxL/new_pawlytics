import { useEffect, useRef, useState } from "react";
import { Share2, X } from "lucide-react";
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
  const [shareNote, setShareNote] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [close]);

  /** Uses the phone's share sheet when there is one, otherwise copies the details. */
  async function shareCase() {
    const text = `Pawlytics case ${item.id}: ${statusLabel(item)}. ${DEMO_CASE_LABEL}. Try the demo:`;
    const url = new URL(DEMO_ROUTES.citizen, window.location.origin).href;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: `Pawlytics case ${item.id}`, text, url });
        setShareNote("");
      } else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        setShareNote("Case details copied. Paste them into any message.");
      }
    } catch (shareError) {
      if (shareError instanceof DOMException && shareError.name === "AbortError") return;
      setShareNote(`Could not share from this browser. The case ID is ${item.id}.`);
    }
  }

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
        <div className="demo-case-receipt-actions">
          <button type="button" className="demo-sample-photo" onClick={() => void shareCase()}>
            <Share2 aria-hidden="true" /> Share case
          </button>
          <button type="button" className="demo-sample-photo" onClick={reset}>
            Reset demo
          </button>
        </div>
        {shareNote && (
          <p className="demo-case-share-note" role="status">
            {shareNote}
          </p>
        )}
      </section>
    </div>
  );
}
