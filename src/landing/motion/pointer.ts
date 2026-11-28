import type { PointerEvent as ReactPointerEvent } from "react";

let fine: boolean | null = null;
/** True for a mouse or trackpad on a device that hasn't asked for reduced motion. */
export function finePointer() {
  if (fine === null)
    fine =
      typeof window !== "undefined" &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return fine;
}

/** Card tilt with a light glare that follows the pointer. */
export const tilt = {
  onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    if (!finePointer() || event.pointerType !== "mouse") return;
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    el.style.setProperty("--rx", `${((0.5 - y) * 7).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${((x - 0.5) * 9).toFixed(2)}deg`);
    el.style.setProperty("--gx", `${(x * 100).toFixed(1)}%`);
    el.style.setProperty("--gy", `${(y * 100).toFixed(1)}%`);
    el.dataset.tilting = "true";
  },
  onPointerLeave(event: ReactPointerEvent<HTMLElement>) {
    const el = event.currentTarget;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    delete el.dataset.tilting;
  },
};

/** A soft light that follows the pointer across a surface. */
export const spotlight = {
  onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    if (!finePointer()) return;
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--sx", `${(event.clientX - rect.left).toFixed(0)}px`);
    el.style.setProperty("--sy", `${(event.clientY - rect.top).toFixed(0)}px`);
    el.dataset.lit = "true";
  },
  onPointerLeave(event: ReactPointerEvent<HTMLElement>) {
    delete event.currentTarget.dataset.lit;
  },
};
