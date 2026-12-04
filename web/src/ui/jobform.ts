// The "New job" form as a pure function: what is still blank, what the realm
// would refuse, and OpenJob's arguments once neither is true.

export interface JobForm {
  title: string;
  budget: string;
  cap: string;
  winMax: string;
  winMins: string;
  mode: string;
  threshold: string;
  days: string;
}

export const EMPTY_JOB: JobForm = {
  title: "",
  budget: "",
  cap: "",
  winMax: "",
  winMins: "",
  mode: "above",
  threshold: "",
  days: "",
};

export const toUgnot = (s: string): bigint | null => {
  if (!/^\d{1,9}(\.\d{1,6})?$/.test(s.trim())) return null;
  const [i = "0", f = ""] = s.trim().split(".");
  return BigInt(i) * 1_000_000n + BigInt(f.padEnd(6, "0"));
};

/** Mirrors policy.ValidateParams, so the form says what the realm would refuse. */
function rules(v: {
  budget: bigint | null;
  cap: bigint | null;
  winMax: bigint | null;
  winSecs: number;
  mode: string;
  threshold: bigint | null;
}): string[] {
  const p: string[] = [];
  if (v.budget === null || v.budget <= 0n) p.push("Budget must be a positive amount.");
  if (v.cap === null) p.push("Per-payment cap must be an amount (0 for none).");
  if (v.winMax === null) p.push("Window cap must be an amount (0 for none).");
  if (v.budget && v.cap && v.cap > v.budget) p.push("The per-payment cap can't be above the budget.");
  if (v.winMax && v.cap && v.winMax > 0n && v.cap > v.winMax)
    p.push("The per-payment cap can't be above the window cap.");
  if (v.winMax && v.winMax > 0n && v.winSecs <= 0) p.push("A window cap needs a window length.");
  if (v.mode === "above" && (!v.threshold || v.threshold <= 0n)) p.push("“Ask above” needs a threshold.");
  return p;
}

export function readJobForm(f: JobForm, now = Math.floor(Date.now() / 1000)) {
  const winMax = toUgnot(f.winMax);
  const windowed = winMax !== null && winMax > 0n;
  const values = {
    budget: toUgnot(f.budget),
    cap: toUgnot(f.cap),
    winMax,
    winSecs: windowed ? Math.round(Number(f.winMins) * 60) || 0 : 0,
    mode: f.mode,
    threshold: f.mode === "above" ? toUgnot(f.threshold) : 0n,
  };
  const blank = (s: string) => !s.trim();
  const missing = [
    blank(f.title) && "Give the job a title.",
    blank(f.budget) && "Enter a budget.",
    blank(f.cap) && "Enter a per-payment cap (0 for none).",
    blank(f.winMax) && "Enter a window cap (0 for none).",
    windowed && blank(f.winMins) && "Enter the window length in minutes.",
    f.mode === "above" && blank(f.threshold) && "Enter a threshold.",
    blank(f.days) && "Enter days until expiry (0 = never).",
  ].filter((m): m is string => typeof m === "string");

  // Rule problems only for what has been typed; blanks are listed above.
  const typed: Record<string, boolean> = {
    "Budget must be a positive amount.": !blank(f.budget),
    "Per-payment cap must be an amount (0 for none).": !blank(f.cap),
    "Window cap must be an amount (0 for none).": !blank(f.winMax),
    "A window cap needs a window length.": !blank(f.winMins),
    "“Ask above” needs a threshold.": !blank(f.threshold),
  };
  const problems = rules(values).filter((p) => typed[p] ?? true);
  const days = /^\d{1,4}$/.test(f.days.trim()) ? Number(f.days) : null;
  if (!blank(f.days) && days === null) problems.push("Days until expiry must be a whole number.");

  const args =
    missing.length || problems.length
      ? null
      : [
          f.title.trim(),
          String(values.budget),
          String(values.cap),
          String(values.winMax),
          String(values.winSecs),
          "0",
          f.mode,
          String(values.threshold ?? 0n),
          days ? String(now + days * 86400) : "0",
        ];
  return { values, days, missing, problems, args };
}
