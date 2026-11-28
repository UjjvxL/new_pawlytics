import { STORY_STEPS } from "./content";
import SplitWords from "./motion/SplitWords";
import { ActVisual, MapVisual, ReportVisual, VerifyVisual } from "./StepVisuals";

const CHAPTERS = [
  {
    heading: "A resident reports what they see",
    text: "They take a photo, say what they saw and send it with the time and place. They can dictate the details in English, Hindi or Marathi.",
    Visual: ReportVisual,
  },
  {
    heading: "Pawlytics checks the evidence",
    text: "The photo has to be a real, new image whose time and place match the report. An AI model then describes what it shows. Anything dangerous or uncertain goes to a person.",
    Visual: VerifyVisual,
  },
  {
    heading: "Checked sightings become hotspots",
    text: "Sightings within 250 m of each other form a hotspot: amber for a few dogs, red for five or more. They fade from the map unless a reviewer confirms them.",
    Visual: MapVisual,
  },
  {
    heading: "Animal-care teams act on it",
    text: "Teams work through a queue for their wards, record each decision with a reason and track ABC work and vaccine stock. The resident sees what happened.",
    Visual: ActVisual,
  },
];

/** "How it works" as a scroll story: each chapter moves the 3D camera to its step. */
export default function Story() {
  return (
    <section id="how-it-works" className="lp-story" aria-labelledby="how-title">
      <div className="lp-wrap lp-story__intro">
        <h2 id="how-title" className="lp-h2 lp-display" data-reveal="split">
          <SplitWords text="From one report to action in the ward" />
        </h2>
        <p className="lp-section-intro" data-reveal="">
          Every report goes through the same four steps. Keep scrolling to follow one through the city.
        </p>
      </div>
      {CHAPTERS.map(({ heading, text, Visual }, index) => {
        const step = STORY_STEPS[index];
        return (
          <article key={step.id} id={step.id} className="lp-chapter" data-world-step={index + 1} aria-labelledby={`${step.id}-title`}>
            <div className="lp-wrap">
              <div className="lp-chapter__panel">
                <p className="lp-chapter__count" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                  <span>{step.label}</span>
                </p>
                <h3 id={`${step.id}-title`} className="lp-chapter__title lp-display">
                  {heading}
                </h3>
                <p className="lp-chapter__text">{text}</p>
                <div className="lp-chapter__visual">
                  <Visual />
                </div>
              </div>
            </div>
          </article>
        );
      })}
    </section>
  );
}
