import { eventActor, eventLabel, formatDemoTime, type DemoCase } from "./model";

/** Case history with who acted and when. Shared by the receipt and the officer card. */
export default function DemoCaseTimeline({ item }: { item: DemoCase }) {
  return (
    <ol className="da-timeline demo-case-timeline" aria-label="Case history">
      {item.history.map((event) => (
        <li key={event.type}>
          <i aria-hidden="true" />
          <div>
            <strong>{eventLabel(event.type, item.team)}</strong>
            <span>
              {eventActor(event.type)} · {formatDemoTime(event.at)}
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}
