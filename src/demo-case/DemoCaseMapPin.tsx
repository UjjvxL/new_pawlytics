import { statusLabel, teamArrival } from "./model";
import { useDemoCase } from "./useDemoCase";

/**
 * The resident's case on the illustrated officer map. Once a sample team is assigned,
 * a route and a simulated arrival time appear; after inspection the team is on site.
 */
export default function DemoCaseMapPin() {
  const [item] = useDemoCase();
  if (!item) return null;

  const arrival = item.status === "assigned" ? teamArrival(item) : null;
  const status = statusLabel(item);
  const eta = arrival ? `Arriving in about ${arrival.minutes} min (${arrival.at})` : null;

  return (
    <div className="demo-case-map" data-status={item.status}>
      {arrival && (
        <svg className="demo-case-route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <line x1="90" y1="84" x2="68" y2="59" />
        </svg>
      )}
      {item.team && <span className="demo-case-team" aria-hidden="true" />}
      <a
        className="demo-case-pin"
        href="#demo-case-card"
        aria-label={`Citizen case ${item.id} on the map: ${status}${eta ? `. ${eta}` : ""}. Simulated. Show case details`}
      >
        <span className="demo-case-pin-dot" aria-hidden="true" />
        <span className="demo-case-pin-label" aria-hidden="true">
          <strong>{item.id}</strong>
          <span>{status}</span>
          {eta && <span>{eta}</span>}
          <small>Simulated</small>
        </span>
      </a>
    </div>
  );
}
