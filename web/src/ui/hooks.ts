import { useCallback, useEffect, useRef, useState } from "react";
import { log } from "../log";
import { errorText } from "./format";

export type Load<T> = { status: "loading" } | { status: "error"; error: string } | { status: "ok"; data: T };

/** Runs a read whenever `key` changes; `retry` runs it again. Stale answers are dropped. */
export function useLoad<T>(key: string, fn: () => Promise<T>): [Load<T>, () => void] {
  const [state, setState] = useState<Load<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` and `attempt` are the triggers; fn is read through a ref.
  useEffect(() => {
    let live = true;
    setState({ status: "loading" });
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
      window.scrollTo({ top: 0 });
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
export function useCountUp(to: number, ms = 1100): number {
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

/** Light/dark: follows the system until the visitor picks one. */
export function useTheme(): [string, () => void] {
  const read = () => {
    try {
      return localStorage.getItem("tamias-theme") ?? "";
    } catch {
      return "";
    }
  };
  const [theme, setTheme] = useState(read);
  useEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
  }, [theme]);
  const toggle = useCallback(() => {
    const dark = theme
      ? theme === "dark"
      : (window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false);
    const next = dark ? "light" : "dark";
    try {
      localStorage.setItem("tamias-theme", next);
    } catch {
      // private mode: the choice lasts for this visit only
    }
    setTheme(next);
  }, [theme]);
  return [theme, toggle];
}
