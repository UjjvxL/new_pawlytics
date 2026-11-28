import { useEffect, useRef } from "react";

type Mode = "default" | "link" | "media" | "map" | "hotspot" | "text";
type Print = { x: number; y: number; angle: number; born: number };

const SIZES: Record<Mode, number> = { default: 30, link: 54, media: 96, map: 46, hotspot: 70, text: 0 };

function drawPaw(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, alpha: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + Math.PI / 2);
  ctx.scale(1.45, 1.45);
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.ellipse(0, 2.2, 3.6, 3, 0, 0, Math.PI * 2);
  for (const [tx, ty, r] of [
    [-3.7, -1.8, 1.3],
    [-1.35, -3.9, 1.4],
    [1.35, -3.9, 1.4],
    [3.7, -1.8, 1.3],
  ]) {
    ctx.moveTo(tx + r, ty);
    ctx.ellipse(tx, ty, r, r * 1.18, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}

/** A trailing ring cursor: magnetic on buttons, labelled on cards, paw prints over the map. */
export default function Cursor() {
  const root = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const trail = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = root.current;
    const ringEl = ring.current;
    const dotEl = dot.current;
    const labelEl = label.current;
    const canvas = trail.current;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fine || reduced || !el || !ringEl || !dotEl || !labelEl || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const html = document.documentElement;
    html.classList.add("lp-cursor-on");

    const sizeCanvas = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#136f63";
    };
    sizeCanvas();

    const pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const drawn = { x: pointer.x, y: pointer.y, w: SIZES.default, h: SIZES.default, r: 999 };
    let mode: Mode = "default";
    let magnet: HTMLElement | null = null;
    let magnetRadius = 999;
    const offsets = new Map<HTMLElement, { x: number; y: number }>();
    const prints: Print[] = [];
    let lastPrint = { x: pointer.x, y: pointer.y };
    let side = 1;
    let frame = 0;
    let running = false;

    const setMode = (next: Mode, text: string) => {
      if (next !== mode) {
        mode = next;
        el.dataset.mode = next;
      }
      if (labelEl.textContent !== text) labelEl.textContent = text;
    };

    const resolve = (target: Element | null) => {
      if (!target) return;
      el.dataset.theme = target.closest("[data-theme='dark']") ? "dark" : "light";
      if (target.closest("input, textarea, select")) {
        setMagnet(null);
        setMode("text", "");
        return;
      }
      const interactive = target.closest<HTMLElement>("a, button, summary, label, [data-cursor]");
      const kind = interactive?.dataset.cursor;
      const next: Mode = !interactive
        ? "default"
        : kind === "map" || kind === "hotspot" || kind === "media"
          ? kind
          : "link";
      setMagnet(interactive?.closest<HTMLElement>("[data-magnetic]") ?? null);
      setMode(next, magnet ? "" : (interactive?.dataset.cursorLabel ?? ""));
    };

    const setMagnet = (next: HTMLElement | null) => {
      if (next === magnet) return;
      magnet = next;
      el.dataset.magnet = next ? "true" : "false";
      if (next) {
        const radius = parseFloat(getComputedStyle(next).borderTopLeftRadius) || 10;
        magnetRadius = Math.min(radius + 6, 999);
        if (!offsets.has(next)) offsets.set(next, { x: 0, y: 0 });
      }
    };

    const wake = () => {
      if (!running) {
        running = true;
        frame = requestAnimationFrame(tick);
      }
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      if (el.dataset.visible !== "true") {
        el.dataset.visible = "true";
        drawn.x = pointer.x;
        drawn.y = pointer.y;
      }
      resolve(event.target as Element);
      if (mode === "map" || mode === "hotspot") {
        const dx = pointer.x - lastPrint.x;
        const dy = pointer.y - lastPrint.y;
        if (Math.hypot(dx, dy) > 34) {
          const angle = Math.atan2(dy, dx);
          side = -side;
          prints.push({
            x: pointer.x - Math.sin(angle) * side * 6,
            y: pointer.y + Math.cos(angle) * side * 6,
            angle,
            born: performance.now(),
          });
          if (prints.length > 16) prints.shift();
          lastPrint = { x: pointer.x, y: pointer.y };
        }
      } else {
        lastPrint = { x: pointer.x, y: pointer.y };
      }
      wake();
    };

    const ringNode = ringEl;
    const dotNode = dotEl;
    const tick = (now: number) => {
      let busy = false;

      // Magnetic pull on the hovered control; everything else eases home.
      for (const [target, offset] of offsets) {
        let goalX = 0;
        let goalY = 0;
        if (target === magnet) {
          const rect = target.getBoundingClientRect();
          const cx = rect.left - offset.x + rect.width / 2;
          const cy = rect.top - offset.y + rect.height / 2;
          goalX = Math.max(-12, Math.min(12, (pointer.x - cx) * 0.28));
          goalY = Math.max(-9, Math.min(9, (pointer.y - cy) * 0.32));
        }
        offset.x += (goalX - offset.x) * 0.2;
        offset.y += (goalY - offset.y) * 0.2;
        target.style.translate = `${offset.x.toFixed(2)}px ${offset.y.toFixed(2)}px`;
        if (target !== magnet && Math.abs(offset.x) < 0.05 && Math.abs(offset.y) < 0.05) {
          target.style.translate = "";
          offsets.delete(target);
        } else busy = true;
      }

      // Ring: wraps the magnetic control, otherwise trails the pointer.
      let goal = { x: pointer.x, y: pointer.y, w: SIZES[mode], h: SIZES[mode], r: 999 };
      if (magnet) {
        const rect = magnet.getBoundingClientRect();
        goal = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, w: rect.width + 12, h: rect.height + 12, r: magnetRadius };
      }
      const ease = magnet ? 0.3 : 0.2;
      drawn.x += (goal.x - drawn.x) * ease;
      drawn.y += (goal.y - drawn.y) * ease;
      drawn.w += (goal.w - drawn.w) * 0.24;
      drawn.h += (goal.h - drawn.h) * 0.24;
      drawn.r = goal.r;
      if (Math.abs(goal.x - drawn.x) + Math.abs(goal.y - drawn.y) + Math.abs(goal.w - drawn.w) + Math.abs(goal.h - drawn.h) > 0.3) busy = true;
      ringNode.style.width = `${drawn.w.toFixed(1)}px`;
      ringNode.style.height = `${drawn.h.toFixed(1)}px`;
      ringNode.style.borderRadius = `${drawn.r}px`;
      ringNode.style.transform = `translate3d(${(drawn.x - drawn.w / 2).toFixed(1)}px, ${(drawn.y - drawn.h / 2).toFixed(1)}px, 0)`;
      dotNode.style.transform = `translate3d(${pointer.x.toFixed(1)}px, ${pointer.y.toFixed(1)}px, 0)`;

      // Paw prints fade out over about a second.
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      for (let i = prints.length - 1; i >= 0; i--) {
        const age = (now - prints[i].born) / 1100;
        if (age >= 1) {
          prints.splice(i, 1);
          continue;
        }
        drawPaw(ctx, prints[i].x, prints[i].y, prints[i].angle, (1 - age) * 0.55);
        busy = true;
      }

      if (busy) frame = requestAnimationFrame(tick);
      else running = false;
    };

    const onDown = () => el.setAttribute("data-pressed", "true");
    const onUp = () => el.removeAttribute("data-pressed");
    const onOut = (event: PointerEvent) => {
      if (!event.relatedTarget) el.dataset.visible = "false";
    };
    const onScroll = () => {
      // Elements move under a still pointer while scrolling.
      resolve(document.elementFromPoint(pointer.x, pointer.y));
      wake();
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    document.addEventListener("pointerout", onOut);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("lp:cursor-refresh", onScroll);
    window.addEventListener("resize", sizeCanvas);

    return () => {
      window.removeEventListener("lp:cursor-refresh", onScroll);
      cancelAnimationFrame(frame);
      html.classList.remove("lp-cursor-on");
      for (const target of offsets.keys()) target.style.translate = "";
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointerout", onOut);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", sizeCanvas);
    };
  }, []);

  return (
    <div ref={root} className="lp-cursor" aria-hidden="true" data-visible="false" data-mode="default">
      <canvas ref={trail} className="lp-cursor__trail" />
      <div ref={ring} className="lp-cursor__ring">
        <span ref={label} />
      </div>
      <div ref={dot} className="lp-cursor__dot" />
    </div>
  );
}
