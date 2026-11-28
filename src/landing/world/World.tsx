import { useEffect, useRef } from "react";
import HeroMap from "../HeroMap";
import { STORY_STEPS } from "../content";
import type { Hover, LabelFrame, LabelKey, World as WorldController } from "./scene";

const LABELS: Array<{ key: LabelKey; text: string; tone?: "teal" | "amber" | "ink" }> = [
  { key: "start", text: "Knowledge Park II" },
  { key: "end", text: "Pari Chowk" },
  { key: "report", text: "New report", tone: "ink" },
  { key: "checked", text: "Checks passed", tone: "teal" },
  { key: "hotspot", text: "Amber hotspot: 3 sightings within 250 m", tone: "amber" },
  { key: "ward", text: "Ward 12", tone: "teal" },
  { key: "team", text: "ABC team assigned", tone: "teal" },
];

const TOOLTIPS: Record<"caution" | "risk", { title: string; text: string }> = {
  caution: { title: "Amber hotspot", text: "3 recent sightings within 250 m" },
  risk: { title: "Red hotspot", text: "5 or more dogs reported nearby" },
};

/**
 * True only for GPU-backed WebGL. Software renderers (SwiftShader, llvmpipe, Windows'
 * basic driver) can draw the scene, but slowly and at a high CPU cost, so those
 * visitors get the 2D map instead.
 */
function hardwareWebgl() {
  try {
    const probe = document.createElement("canvas");
    const gl = (probe.getContext("webgl2") || probe.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return false;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);
  } catch {
    return false;
  }
}

export default function World() {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const labelLayer = useRef<HTMLDivElement>(null);
  const tooltip = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLElement>(null);

  useEffect(() => {
    const host = root.current;
    const surface = canvas.current;
    const stage = host?.closest<HTMLElement>(".lp-stage");
    if (!host || !surface || !stage) return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData || !hardwareWebgl()) {
      stage.dataset.world = "fallback";
      return;
    }
    stage.dataset.world = "loading";

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lowPower = window.matchMedia("(max-width: 899px)").matches || (navigator.hardwareConcurrency ?? 8) <= 4;
    const labelEls = new Map<LabelKey, HTMLElement>();
    labelLayer.current?.querySelectorAll<HTMLElement>("[data-label]").forEach((el) => labelEls.set(el.dataset.label as LabelKey, el));
    const railEl = rail.current;
    const railFill = railEl?.querySelector<HTMLElement>(".lp-rail__fill");
    const railCount = railEl?.querySelector<HTMLElement>(".lp-rail__current");
    const railSteps = railEl ? [...railEl.querySelectorAll<HTMLElement>("[data-rail-step]")] : [];

    // Scroll position → story progress: 0 at the hero, 1–4 at each step's centre, 5 at the end.
    let anchors: number[] = [];
    const measure = () => {
      const scrollY = window.scrollY;
      const stageTop = scrollY + stage.getBoundingClientRect().top;
      const steps = [...stage.querySelectorAll<HTMLElement>("[data-world-step]")]
        .filter((el) => Number(el.dataset.worldStep) > 0)
        .sort((a, b) => Number(a.dataset.worldStep) - Number(b.dataset.worldStep))
        .map((el) => {
          const rect = el.getBoundingClientRect();
          return scrollY + rect.top + rect.height / 2 - window.innerHeight / 2;
        });
      anchors = [stageTop, ...steps, stageTop + stage.offsetHeight - window.innerHeight];
    };
    const progress = () => {
      const y = window.scrollY;
      if (anchors.length < 2 || y <= anchors[0]) return 0;
      for (let i = 0; i < anchors.length - 1; i++) {
        if (y < anchors[i + 1]) return i + (y - anchors[i]) / Math.max(1, anchors[i + 1] - anchors[i]);
      }
      return anchors.length - 1;
    };
    measure();

    let lastStep = -1;
    let inStory: boolean | null = null;
    const drawFrame = (labels: LabelFrame[], f: number) => {
      const storyNow = f > 0.6 && f < 4.6;
      if (storyNow !== inStory) {
        inStory = storyNow;
        stage.dataset.story = String(storyNow);
      }
      for (const label of labels) {
        const el = labelEls.get(label.key);
        if (!el) continue;
        el.style.opacity = String(label.opacity);
        if (label.opacity > 0) el.style.transform = `translate3d(${label.x.toFixed(1)}px, ${label.y.toFixed(1)}px, 0)`;
      }
      if (!railEl || !railFill || !railCount) return;
      const visible = f > 0.55 && f < 4.6;
      railEl.dataset.visible = visible ? "true" : "false";
      railFill.style.transform = `scaleX(${Math.min(1, Math.max(0, (f - 1) / 3)).toFixed(4)})`;
      const step = Math.min(4, Math.max(1, Math.round(f)));
      if (step !== lastStep) {
        lastStep = step;
        railCount.textContent = String(step).padStart(2, "0");
        railSteps.forEach((el, i) => el.toggleAttribute("aria-current", i + 1 === step));
        railSteps.forEach((el, i) => (el.dataset.state = i + 1 < step ? "done" : i + 1 === step ? "current" : "next"));
      }
    };

    let hoverId: string | null = null;
    const showHover = (hover: Hover) => {
      const tip = tooltip.current;
      if (!tip) return;
      const id = hover?.id ?? null;
      if (id !== hoverId) {
        hoverId = id;
        surface.dataset.cursor = id ? "hotspot" : "map";
        surface.dataset.cursorLabel = id ? "Hotspot" : "Explore";
        window.dispatchEvent(new Event("lp:cursor-refresh"));
        tip.dataset.visible = id ? "true" : "false";
        tip.dataset.tone = id === "risk" ? "red" : "amber";
        if (id) {
          tip.querySelector("strong")!.textContent = TOOLTIPS[id as "caution" | "risk"].title;
          tip.querySelector("span")!.textContent = TOOLTIPS[id as "caution" | "risk"].text;
        }
      }
      if (hover) {
        const box = host.getBoundingClientRect();
        tip.style.transform = `translate3d(${(hover.x - box.left + 18).toFixed(0)}px, ${(hover.y - box.top + 18).toFixed(0)}px, 0)`;
      }
    };

    let world: WorldController | null = null;
    let disposed = false;
    let inView = true;
    const playIntro = window.scrollY < 40;

    const onPointer = (event: PointerEvent) => world?.pointer(event.clientX, event.clientY, event.target === surface);
    const onLeave = () => world?.pointer(0, 0, false);
    const onResize = () => {
      measure();
      world?.resize();
    };
    const onContextLost = (event: Event) => {
      event.preventDefault();
      world?.stop();
      stage.dataset.world = "fallback";
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(stage);
    const visibility = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (inView && document.visibilityState === "visible") world?.start();
      else world?.stop();
    });
    visibility.observe(stage);
    const onVisibility = () => {
      if (document.visibilityState === "visible" && inView) world?.start();
      else world?.stop();
    };
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    surface.addEventListener("webglcontextlost", onContextLost);
    void document.fonts?.ready.then(measure);

    import("./scene")
      .then(({ createWorld }) => {
        if (disposed) return;
        world = createWorld({
          canvas: surface,
          reducedMotion,
          lowPower,
          playIntro,
          getProgress: progress,
          onFrame: drawFrame,
          onHover: showHover,
          onFirstFrame: () => {
            stage.dataset.world = "ready";
          },
        });
        if (inView && document.visibilityState === "visible") world.start();
      })
      .catch(() => {
        stage.dataset.world = "fallback";
      });

    return () => {
      disposed = true;
      world?.dispose();
      resizeObserver.disconnect();
      visibility.disconnect();
      window.removeEventListener("pointermove", onPointer);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      surface.removeEventListener("webglcontextlost", onContextLost);
    };
  }, []);

  return (
    <div ref={root} className="lp-world">
      <div className="lp-world__poster">
        <HeroMap />
      </div>
      <div className="lp-world__scene" aria-hidden="true">
        <canvas ref={canvas} className="lp-world__canvas" data-cursor="map" data-cursor-label="Explore" />
        <div ref={labelLayer} className="lp-world__labels">
          {LABELS.map((label) => (
            <span key={label.key} className="lp-world__label" data-label={label.key} data-tone={label.tone ?? "plain"}>
              <i aria-hidden="true" />
              {label.text}
            </span>
          ))}
        </div>
        <div ref={tooltip} className="lp-world__tooltip" data-visible="false">
          <strong />
          <span />
        </div>
      </div>
      <nav ref={rail} className="lp-rail" aria-label="Story steps" data-visible="false">
        <div className="lp-rail__track" aria-hidden="true">
          <span className="lp-rail__fill" />
        </div>
        <ol>
          {STORY_STEPS.map((step, index) => (
            <li key={step.id}>
              <a href={`#${step.id}`} data-rail-step={index + 1} data-state={index === 0 ? "current" : "next"} data-magnetic="">
                <span className="lp-rail__dot">{index + 1}</span>
                <span className="lp-rail__label">{step.label}</span>
              </a>
            </li>
          ))}
        </ol>
        <p className="lp-rail__count" aria-hidden="true">
          <span className="lp-rail__current">01</span> / 04
        </p>
      </nav>
    </div>
  );
}
