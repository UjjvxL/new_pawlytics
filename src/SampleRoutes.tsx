import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import HeroMap from "./landing/HeroMap";

export default function SampleRoutes({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [route, setRoute] = useState<"direct" | "alternative">("direct");
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  const dismiss = () => {
    dialog.current?.close();
    close();
  };

  return (
    <dialog ref={dialog} className="sample-routes" data-route={route} aria-labelledby="sample-route-title" onCancel={event => { event.preventDefault(); dismiss(); }}>
      <header>
        <div>
          <small>Greater Noida · Sample walking routes</small>
          <h2 id="sample-route-title">Knowledge Park II to Pari Chowk</h2>
        </div>
        <button type="button" className="sample-close" aria-label="Close route comparison" onClick={dismiss}><X size={20} /></button>
      </header>
      <HeroMap comparison />
      <fieldset>
        <legend>Compare the walk</legend>
        <label><input type="radio" name="sample-route" checked={route === "direct"} onChange={() => setRoute("direct")} />Direct path</label>
        <label><input type="radio" name="sample-route" checked={route === "alternative"} onChange={() => setRoute("alternative")} />Alternative · +2 min</label>
      </fieldset>
      <p className="sample-route-result" role="status">{route === "direct"
        ? "The direct path crosses one reported cluster on the approach to Pari Chowk."
        : "The alternative skirts that cluster via two side streets. Estimated extra walk in this example: 2 minutes."}</p>
      <p className="sample-source">Amber and red rings group nearby sightings. Dots mark reports. The amber cluster has three sample reports, the latest 20 minutes before this snapshot. Officer review is pending.</p>
    </dialog>
  );
}
