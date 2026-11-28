import { useEffect, useRef } from "react";

// Illustrative street grid around the Greater Noida demo corridor. Coordinates are
// in a 720 × 600 viewBox; HTML labels are positioned with the same coordinates as
// percentages so they stay legible when the map scales down on phones.
const MAJOR_ROADS = [
  "M-10 160H510",
  "M519 181 60 640",
  "M570 160H730",
  "M540 130V-10",
  "M540 190V610",
  "M561 139 720-20",
];
const MINOR_ROADS = [
  "M60-10V610",
  "M210 40V610",
  "M330-10V420",
  "M440 250V610",
  "M650-10V610",
  "M-10 70H730",
  "M-10 250H730",
  "M-10 370H730",
  "M-10 470H730",
  "M-10 560H730",
];
const DIRECT_PATH = "M210 470H230L519 181";
const SAFER_ROUTE = "M210 470V250H330V160H510";
const CAUTION_PINS = [
  [378, 297],
  [405, 313],
  [388, 333],
] as const;
const RISK_PINS = [
  [574, 444],
  [597, 452],
  [580, 470],
] as const;

const at = (x: number, y: number) => ({ left: `${(x / 720) * 100}%`, top: `${(y / 600) * 100}%` });

export default function HeroMap({ comparison = false }: { comparison?: boolean }) {
  const figure = useRef<HTMLElement>(null);

  // The sequence plays once on load. When the map starts below the fold (phones),
  // hold it until it scrolls into view so the visitor actually sees it.
  useEffect(() => {
    const node = figure.current;
    if (!node || !("IntersectionObserver" in window)) return;
    if (node.getBoundingClientRect().top < window.innerHeight * 0.8) return;
    node.dataset.wait = "true";
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        delete node.dataset.wait;
        observer.disconnect();
      },
      { threshold: 0.35 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <figure ref={figure} className="lp-hero__figure">
      <div className="lp-hero__map">
        <svg viewBox="0 0 720 600" role="img" aria-labelledby="hm-title hm-desc">
          <title id="hm-title">Example walking route in Greater Noida</title>
          <desc id="hm-desc">
            The direct path from Knowledge Park II to Pari Chowk crosses an amber
            hotspot. The route Pawlytics suggests goes around it.
          </desc>
          <defs>
            <mask id="hm-direct-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="720" height="600">
              <path className="hm-direct-reveal" d={DIRECT_PATH} pathLength={1} fill="none" stroke="#fff" strokeWidth="14" strokeLinecap="round" />
            </mask>
          </defs>

          <g className="hm-streets">
            <rect width="720" height="600" fill="#e3e9e6" />
            <rect x="222" y="262" width="96" height="96" rx="6" fill="#d3e4da" />
            <rect x="72" y="82" width="126" height="66" rx="6" fill="#d3e4da" />
            <g fill="none" stroke="#cbd5d0" strokeLinecap="square">
              {MINOR_ROADS.map((d) => (
                <path key={d} d={d} strokeWidth="11" />
              ))}
              {MAJOR_ROADS.map((d) => (
                <path key={d} d={d} strokeWidth="19" />
              ))}
              <circle cx="540" cy="160" r="30" strokeWidth="19" />
            </g>
            <g fill="none" stroke="#fff" strokeLinecap="square">
              {MINOR_ROADS.map((d) => (
                <path key={d} d={d} strokeWidth="7" />
              ))}
              {MAJOR_ROADS.map((d) => (
                <path key={d} d={d} strokeWidth="14" />
              ))}
              <circle cx="540" cy="160" r="30" strokeWidth="14" />
            </g>
            <circle cx="540" cy="160" r="21" fill="#d3e4da" />
          </g>

          <circle className="hm-ring hm-ring--risk" cx="585" cy="456" r="44" fill="#b3261e" fillOpacity="0.12" stroke="#b3261e" strokeWidth="2.5" />
          <circle className="hm-ring" cx="392" cy="312" r="64" fill="#e49b00" fillOpacity="0.17" stroke="#e49b00" strokeWidth="2.5" />
          {RISK_PINS.map(([x, y], index) => (
            <circle key={`r${x}`} className="hm-pin" style={{ animationDelay: `${0.45 + index * 0.08}s` }} cx={x} cy={y} r="6" fill="#8c1d17" stroke="#fff" strokeWidth="2.5" />
          ))}
          {CAUTION_PINS.map(([x, y], index) => (
            <circle key={`c${x}`} className="hm-pin" style={{ animationDelay: `${0.6 + index * 0.08}s` }} cx={x} cy={y} r="6.5" fill="#9a6500" stroke="#fff" strokeWidth="2.5" />
          ))}

          <path className="hm-direct" d={DIRECT_PATH} mask="url(#hm-direct-mask)" fill="none" stroke="#4f5e58" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="1 9" />
          <path className="hm-route" d={SAFER_ROUTE} pathLength={1} fill="none" stroke="#fff" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" />
          <path className="hm-route" d={SAFER_ROUTE} pathLength={1} fill="none" stroke="#136f63" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle className="hm-start" cx="210" cy="470" r="9" fill="#fff" stroke="#136f63" strokeWidth="4.5" />
          <circle className="hm-end" cx="510" cy="160" r="10" fill="#136f63" stroke="#fff" strokeWidth="3.5" />
        </svg>
        <span className="lp-hero__place lp-hero__place--start" style={at(210, 470)} aria-hidden="true">
          Knowledge Park II
        </span>
        <span className="lp-hero__place lp-hero__place--end" style={at(540, 160)} aria-hidden="true">
          Pari Chowk
        </span>
      </div>
      {!comparison && <div className="lp-hero__legend">
        <p>
          <span className="lp-swatch" aria-hidden="true" />
          <span>
            <strong>Suggested route.</strong> Avoids 1 hotspot, about 2 min longer.
          </span>
        </p>
        <p>
          <span className="lp-swatch lp-swatch--direct" aria-hidden="true" />
          <span>
            <strong>Direct path.</strong> Crosses an active hotspot.
          </span>
        </p>
      </div>}
      <figcaption>Illustrative map of the Greater Noida demo area.</figcaption>
    </figure>
  );
}
