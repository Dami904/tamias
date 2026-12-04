import { type FormEvent, useState } from "react";
import { gnot } from "../../ui/format";
import { href } from "../../ui/route";
import { useWallet } from "../../ui/wallet";
import { Shell } from "./Shell";

const toUgnot = (s: string): bigint | null => {
  if (!/^\d{1,9}(\.\d{1,6})?$/.test(s.trim())) return null;
  const [i = "0", f = ""] = s.trim().split(".");
  return BigInt(i) * 1_000_000n + BigInt(f.padEnd(6, "0"));
};

/** Mirrors policy.ValidateParams, so the form says what the realm would refuse. */
export function validate(v: {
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

export function NewJob() {
  const w = useWallet();
  const [step, setStep] = useState(1);
  const [f, setF] = useState({
    title: "",
    budget: "3",
    cap: "1",
    winMax: "2",
    winMins: "60",
    mode: "above",
    threshold: "0.5",
    days: "7",
    deposit: "3",
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF({ ...f, [k]: e.target.value });
  const v = {
    budget: toUgnot(f.budget),
    cap: toUgnot(f.cap),
    winMax: toUgnot(f.winMax),
    winSecs: Math.round(Number(f.winMins) * 60) || 0,
    mode: f.mode,
    threshold: f.mode === "above" ? toUgnot(f.threshold) : 0n,
  };
  const [titleTouched, setTitleTouched] = useState(false);
  const missingTitle = !f.title.trim();
  const problems = [...(missingTitle ? ["Give the job a title."] : []), ...validate(v)];
  // Don't greet an empty form with an error: the title complaint waits until
  // the field has been visited. Rule problems show at once.
  const shown = titleTouched ? problems : problems.filter((p) => p !== "Give the job a title.");
  const busy = w.tx.status === "busy";
  const deposit = toUgnot(f.deposit);

  async function open(e: FormEvent) {
    e.preventDefault();
    setTitleTouched(true);
    if (problems.length) return;
    setStep(2);
    const days = Math.max(0, Math.round(Number(f.days) || 0));
    const expires = days ? String(Math.floor(Date.now() / 1000) + days * 86400) : "0";
    const ok = await w.run(`open job “${f.title.trim()}”`, "OpenJob", [
      f.title.trim(),
      String(v.budget),
      String(v.cap),
      String(v.winMax),
      String(v.winMax && v.winMax > 0n ? v.winSecs : 0),
      "0",
      f.mode,
      String(v.threshold ?? 0n),
      expires,
    ]);
    setStep(ok ? 3 : 1);
  }

  return (
    <Shell tab="new" title="Open a job">
      <ol className="stepper">
        {["Rules", "Sign in Adena", "Fund it"].map((s, i) => (
          <li key={s} className={step > i + 1 ? "done" : step === i + 1 ? "on" : ""}>
            <span className="num">{i + 1}</span> {s}
          </li>
        ))}
      </ol>
      <div className="newjob">
        <form className="box form" onSubmit={open} noValidate>
          <label className="full">
            Title
            <input
              value={f.title}
              onChange={set("title")}
              onBlur={() => setTitleTouched(true)}
              placeholder="e.g. Research sprint, week 50"
              maxLength={140}
            />
          </label>
          <label>
            Budget (GNOT)
            <input value={f.budget} onChange={set("budget")} inputMode="decimal" />
          </label>
          <label>
            Per-payment cap
            <input value={f.cap} onChange={set("cap")} inputMode="decimal" />
          </label>
          <label>
            Window cap (GNOT)
            <input value={f.winMax} onChange={set("winMax")} inputMode="decimal" />
          </label>
          <label>
            Window length (minutes)
            <input value={f.winMins} onChange={set("winMins")} inputMode="numeric" />
          </label>
          <label>
            Approvals
            <select value={f.mode} onChange={set("mode")}>
              <option value="never">Never ask me</option>
              <option value="above">Ask above a threshold</option>
              <option value="always">Ask for every payment</option>
            </select>
          </label>
          {f.mode === "above" && (
            <label>
              Threshold (GNOT)
              <input value={f.threshold} onChange={set("threshold")} inputMode="decimal" />
            </label>
          )}
          <label>
            Expires after (days, 0 = never)
            <input value={f.days} onChange={set("days")} inputMode="numeric" />
          </label>
          {shown.length > 0 && (
            <ul className="form-err full">
              {shown.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          <div className="full form-actions">
            {!w.address ? (
              <button type="button" className="btn btn-ink" onClick={() => void w.connect()}>
                Connect Adena to sign
              </button>
            ) : (
              <button type="submit" className="btn btn-ink" disabled={busy || problems.length > 0}>
                Sign OpenJob in Adena →
              </button>
            )}
            <span className="fine">You'll see the exact call in Adena before anything is signed.</span>
          </div>
        </form>
        <aside className="box preview">
          <p className="rail-label">What the agents will live by</p>
          <p className="preview-big num">{v.budget ? gnot(v.budget) : "—"} GNOT</p>
          <ul className="rules">
            <li>no payment above {v.cap ? gnot(v.cap) : "—"} GNOT</li>
            <li>
              {v.winMax && v.winMax > 0n ? `${gnot(v.winMax)} GNOT per ${f.winMins} min` : "no rate window"}
            </li>
            <li>
              {f.mode === "never"
                ? "pays without asking"
                : f.mode === "always"
                  ? "every payment waits for you"
                  : `asks you above ${v.threshold ? gnot(v.threshold) : "—"} GNOT`}
            </li>
            <li>{Number(f.days) > 0 ? `stops paying in ${f.days} days` : "no expiry"}</li>
          </ul>
          <p className="fine">
            Next, add agents and payees from the job's owner desk. Until then the job refuses everyone:
            default deny.
          </p>
          {step === 3 && (
            <div className="fundbox">
              <p className="rail-label">Fund it</p>
              <p className="fine">
                The job is open. Find it on the desk (newest first), or fund it now. Fund must be a direct
                call from your own key, which Adena is.
              </p>
              <label>
                Deposit (GNOT)
                <input value={f.deposit} onChange={set("deposit")} inputMode="decimal" />
              </label>
              <a className="btn btn-ink btn-block" href={href.desk()}>
                Go to the desk to fund it →
              </a>
              <span className="fine">{deposit ? `${gnot(deposit)} GNOT` : ""}</span>
            </div>
          )}
        </aside>
      </div>
    </Shell>
  );
}
