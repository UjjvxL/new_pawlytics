import { useEffect, useRef } from "react";
import { finePointer } from "./pointer";

/** A giant wordmark whose letters widen as the pointer passes, using Anek's width axis. */
export default function Wordmark({ text }: { text: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !finePointer()) return;
    const letters = [...el.querySelectorAll<HTMLElement>("[data-letter]")];
    // Letters near the pointer widen and the rest narrow, so the word keeps roughly its width.
    const BASE = 85;
    const current = letters.map(() => BASE);
    let goal = letters.map(() => BASE);
    let frame = 0;
    let running = false;

    const tick = () => {
      let moving = false;
      letters.forEach((letter, i) => {
        current[i] += (goal[i] - current[i]) * 0.14;
        if (Math.abs(goal[i] - current[i]) > 0.15) moving = true;
        letter.style.fontStretch = `${current[i].toFixed(1)}%`;
      });
      if (moving) frame = requestAnimationFrame(tick);
      else running = false;
    };
    const wake = () => {
      if (!running) {
        running = true;
        frame = requestAnimationFrame(tick);
      }
    };
    const onMove = (event: PointerEvent) => {
      const raw = letters.map((letter) => {
        const rect = letter.getBoundingClientRect();
        const distance = Math.hypot(event.clientX - (rect.left + rect.width / 2), (event.clientY - (rect.top + rect.height / 2)) * 0.5);
        return 75 + 50 * Math.max(0, 1 - distance / 260);
      });
      const shift = BASE - raw.reduce((sum, value) => sum + value, 0) / raw.length;
      goal = raw.map((value) => Math.min(125, Math.max(75, value + shift)));
      wake();
    };
    const onLeave = () => {
      goal = letters.map(() => BASE);
      wake();
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <div ref={ref} className="lp-wordmark" aria-hidden="true">
      {[...text].map((letter, index) => (
        <span key={index} data-letter="">
          {letter}
        </span>
      ))}
    </div>
  );
}
