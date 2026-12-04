import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { log } from "../log";
import { errorText } from "./format";

export type Load<T> = { status: "loading" } | { status: "error"; error: string } | { status: "ok"; data: T };

/** Runs a read whenever `key` changes; `retry` runs it again. Stale answers are dropped. */
export function useLoad<T>(key: string, fn: () => Promise<T>): [Load<T>, () => void] {
  const [state, setState] = useState<Load<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useEffect(() => {
    let live = true;
    setState((s) => (s.status === "ok" && attempt > 0 ? s : { status: "loading" }));
    fnRef.current().then(
      (data) => {
        if (live) setState({ status: "ok", data });
      },
      (e: unknown) => {
        if (!live) return;
        log("error", "page_load_failed", { key, error: String(e) });
        setState({ status: "error", error: errorText(e) });
      },
    );
    return () => {
      live = false;
    };
  }, [key, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return [state, retry];
}

export function useHash(): string {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const on = () => {
      setHash(window.location.hash);
      if (!window.location.hash.includes("/pay/")) window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return hash;
}

export function useReducedMotion(): boolean {
  const q = "(prefers-reduced-motion: reduce)";
  const [reduced, setReduced] = useState(() => window.matchMedia?.(q).matches ?? false);
  useEffect(() => {
    const m = window.matchMedia?.(q);
    if (!m) return;
    const on = () => setReduced(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduced;
}

/** Counts from 0 up to `to` once, easing out. Jumps straight there with reduced motion. */
export function useCountUp(to: number, ms = 1200): number {
  const reduced = useReducedMotion();
  const [v, setV] = useState(reduced ? to : 0);
  useEffect(() => {
    if (reduced) {
      setV(to);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      setV(to * (1 - (1 - t) ** 3));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms, reduced]);
  return v;
}

/**
 * How far the page has scrolled through an element, from 0 (its top reaches
 * the top of the viewport) to 1 (its bottom reaches the bottom).
 */
export function useScrollProgress(ref: RefObject<HTMLElement | null>): number {
  const [p, setP] = useState(0);
  useEffect(() => {
    // Measured on every scroll event, not deferred to an animation frame: a
    // throttled or background tab may run frames late, and the track then
    // shows where you were a scroll ago. React batches the state updates.
    const measure = () => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const span = r.height - window.innerHeight;
      setP(span <= 0 ? (r.top <= 0 ? 1 : 0) : Math.min(1, Math.max(0, -r.top / span)));
    };
    measure();
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [ref]);
  return p;
}

/** Adds `is-in` to elements with [data-reveal] as they enter the viewport. */
export function useReveal(dep: unknown): void {
  // biome-ignore lint/correctness/useExhaustiveDependencies: `dep` is the trigger to look for new elements.
  useEffect(() => {
    const els = [...document.querySelectorAll<HTMLElement>("[data-reveal]:not(.is-in)")];
    if (!("IntersectionObserver" in window)) {
      for (const el of els) el.classList.add("is-in");
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    for (const el of els) io.observe(el);
    return () => io.disconnect();
  }, [dep]);
}
