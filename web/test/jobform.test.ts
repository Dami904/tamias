import { describe, expect, it } from "vitest";
import { EMPTY_JOB, type JobForm, readJobForm } from "../src/ui/jobform";

const full: JobForm = {
  title: "Research sprint",
  budget: "3",
  cap: "1",
  winMax: "2",
  winMins: "60",
  mode: "above",
  threshold: "0.5",
  days: "7",
};

describe("new job form", () => {
  it("starts with nothing filled in", () => {
    expect(Object.entries(EMPTY_JOB).filter(([k, v]) => k !== "mode" && v !== "")).toEqual([]);
  });

  // A blank limit must never turn into "no limit" without the owner saying so.
  it("asks for every blank limit instead of assuming none", () => {
    const r = readJobForm(EMPTY_JOB);
    expect(r.missing).toEqual([
      "Give the job a title.",
      "Enter a budget.",
      "Enter a per-payment cap (0 for none).",
      "Enter a window cap (0 for none).",
      "Enter a threshold.",
      "Enter days until expiry (0 = never).",
    ]);
    expect(r.args).toBeNull();
  });

  it("needs a window length only with a window cap, and a threshold only when asking above one", () => {
    expect(
      readJobForm({ ...full, winMax: "0", winMins: "", mode: "never", threshold: "" }).args,
    ).not.toBeNull();
    expect(readJobForm({ ...full, winMins: "" }).missing).toEqual(["Enter the window length in minutes."]);
  });

  it("builds OpenJob's arguments from what was typed", () => {
    expect(readJobForm(full, 1000).args).toEqual([
      "Research sprint",
      "3000000",
      "1000000",
      "2000000",
      "3600",
      "0",
      "above",
      "500000",
      String(1000 + 7 * 86400),
    ]);
    expect(readJobForm({ ...full, days: "0" }, 1000).args?.[8]).toBe("0");
  });

  it("refuses what the realm would refuse, and words that aren't numbers", () => {
    expect(readJobForm({ ...full, cap: "5" }).problems).toContain(
      "The per-payment cap can't be above the budget.",
    );
    expect(readJobForm({ ...full, budget: "lots" }).args).toBeNull();
    expect(readJobForm({ ...full, days: "soon" }).args).toBeNull();
  });
});
