import type { CSSProperties } from "react";
import { Check, MapPin, Mic } from "lucide-react";

export function ReportVisual() {
  return (
    <div className="lp-viz">
      <div className="lp-report">
        <img
          className="lp-report__photo"
          src="/demo/dogs/street-dog-1.webp"
          alt="The photo attached to the report: a dog sitting in grass beside a path."
          width={960}
          height={720}
          loading="lazy"
          decoding="async"
        />
        <dl className="lp-report__fields">
          <div>
            <dt>Seen</dt>
            <dd>A dog sitting near the park gate</dd>
          </div>
          <div>
            <dt>Dogs</dt>
            <dd>1, calm</dd>
          </div>
          <div>
            <dt>When</dt>
            <dd>Today, 7:42 pm</dd>
          </div>
          <div>
            <dt>Where</dt>
            <dd>
              <MapPin aria-hidden="true" /> Knowledge Park II, Greater Noida
            </dd>
          </div>
        </dl>
        <p className="lp-report__voice">
          <Mic aria-hidden="true" /> Details dictated in Hindi
        </p>
      </div>
      <p className="lp-viz__caption">Example report</p>
    </div>
  );
}

const CHECKS = [
  ["Real image file", "A genuine JPEG photo, not a renamed file"],
  ["Not seen before", "No earlier report used this photo"],
  ["Time and place match", "Taken 3 minutes before sending, 40 m from the pin"],
  ["AI review", "1 dog, calm, no signs of editing"],
] as const;

export function VerifyVisual() {
  return (
    <div className="lp-viz">
      <ul className="lp-checks">
        {CHECKS.map(([title, text], index) => (
          <li key={title} style={{ "--i": index } as CSSProperties}>
            <span className="lp-checks__icon">
              <Check aria-hidden="true" />
            </span>
            <span>
              <strong>{title}</strong>
              <span>{text}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="lp-checks__result">
        <span className="lp-chip">Unconfirmed</span>
        Shown on the map until a reviewer confirms it
      </p>
      <p className="lp-viz__caption">Dangerous or uncertain reports skip the map and wait for a reviewer.</p>
    </div>
  );
}

export function MapVisual() {
  return (
    <div className="lp-viz">
      <svg className="lp-minimap" viewBox="0 0 360 230" role="img" aria-labelledby="mm-title">
        <title id="mm-title">An amber hotspot with three sightings and a red hotspot with six</title>
        <rect width="360" height="230" rx="14" fill="#e3e9e6" />
        <g fill="none" stroke="#fff" strokeWidth="7">
          <path d="M0 64H360M0 168H360M92 0V230M236 0V230M300 0 170 230" />
        </g>
        <circle cx="140" cy="108" r="54" fill="#e49b00" fillOpacity="0.17" stroke="#e49b00" strokeWidth="2" />
        <circle cx="268" cy="150" r="46" fill="#b3261e" fillOpacity="0.12" stroke="#b3261e" strokeWidth="2" />
        {[
          [124, 96],
          [152, 102],
          [138, 126],
        ].map(([x, y]) => (
          <circle key={`a${x}`} cx={x} cy={y} r="6" fill="#9a6500" stroke="#fff" strokeWidth="2" />
        ))}
        {[
          [252, 136],
          [274, 128],
          [288, 150],
          [262, 160],
          [280, 172],
          [250, 182],
        ].map(([x, y]) => (
          <circle key={`r${x}${y}`} cx={x} cy={y} r="5.5" fill="#8c1d17" stroke="#fff" strokeWidth="2" />
        ))}
      </svg>
      <ul className="lp-minimap__legend">
        <li>
          <span className="lp-dot lp-dot--caution" aria-hidden="true" /> 1 to 4 dogs
        </li>
        <li>
          <span className="lp-dot lp-dot--risk" aria-hidden="true" /> 5 or more dogs
        </li>
      </ul>
      <p className="lp-viz__caption">Unconfirmed sightings leave the map within hours. Confirmed ones stay for a day by default.</p>
    </div>
  );
}

const ABC_STAGES = ["Captured", "Vet cleared", "Sterilised", "Vaccinated", "Recovery", "Released"];

export function ActVisual() {
  return (
    <div className="lp-viz">
      <div className="lp-queue">
        <p className="lp-queue__title">Ward 12 review queue</p>
        <ul>
          <li>
            <span>A dog sitting near the park gate</span>
            <span className="lp-chip lp-chip--confirmed">Confirmed</span>
          </li>
          <li>
            <span>Three dogs at the bus bay</span>
            <span className="lp-chip">Needs review</span>
          </li>
          <li>
            <span>Same photo sent twice</span>
            <span className="lp-chip lp-chip--muted">Duplicate</span>
          </li>
        </ul>
      </div>
      <div className="lp-abc">
        <p className="lp-queue__title">ABC record for a dog in Ward 12</p>
        <ol className="lp-abc__stages">
          {ABC_STAGES.map((stage, index) => (
            <li key={stage} data-state={index < 3 ? "done" : index === 3 ? "current" : "next"}>
              {stage}
            </li>
          ))}
        </ol>
      </div>
      <p className="lp-viz__caption">The resident sees: “Your report was confirmed.”</p>
    </div>
  );
}
