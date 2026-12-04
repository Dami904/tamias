import { type FormEvent, useState } from "react";
import { gnot } from "../../ui/format";
import { EMPTY_JOB, readJobForm, toUgnot } from "../../ui/jobform";
import { href } from "../../ui/route";
import { useWallet } from "../../ui/wallet";
import { Shell } from "./Shell";

export function NewJob() {
  const w = useWallet();
  const [step, setStep] = useState(1);
  const [f, setF] = useState(EMPTY_JOB);
  const [deposit, setDeposit] = useState("");
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF({ ...f, [k]: e.target.value });
  const { values: v, days, missing, problems, args } = readJobForm(f);
  // Don't greet an empty form with a list of blanks: they show after a try to
  // sign. Rule problems with what has been typed show at once.
  const [tried, setTried] = useState(false);
  const shown = tried ? [...missing, ...problems] : problems;
  const busy = w.tx.status === "busy";
  const amount = toUgnot(deposit);

  async function open(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!args) return;
    setStep(2);
    const ok = await w.run(`open job “${f.title.trim()}”`, "OpenJob", args);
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
        <form className="box form" onSubmit={open} noValidate autoComplete="off">
          <label className="full">
            Title
            <input
              value={f.title}
              onChange={set("title")}
              placeholder="e.g. Research sprint, week 50"
              maxLength={140}
            />
          </label>
          <label>
            Budget (GNOT)
            <input value={f.budget} onChange={set("budget")} inputMode="decimal" placeholder="e.g. 3" />
          </label>
          <label>
            Per-payment cap
            <input
              value={f.cap}
              onChange={set("cap")}
              inputMode="decimal"
              placeholder="e.g. 1, or 0 for none"
            />
          </label>
          <label>
            Window cap (GNOT)
            <input
              value={f.winMax}
              onChange={set("winMax")}
              inputMode="decimal"
              placeholder="e.g. 2, or 0 for none"
            />
          </label>
          <label>
            Window length (minutes)
            <input value={f.winMins} onChange={set("winMins")} inputMode="numeric" placeholder="e.g. 60" />
          </label>
          <label>
            Ask me to approve
            <select value={f.mode} onChange={set("mode")}>
              <option value="never">Never</option>
              <option value="above">Above a threshold</option>
              <option value="always">Every payment</option>
            </select>
          </label>
          {f.mode === "above" && (
            <label>
              Threshold (GNOT)
              <input
                value={f.threshold}
                onChange={set("threshold")}
                inputMode="decimal"
                placeholder="e.g. 0.5"
              />
            </label>
          )}
          <label>
            Expires after (days, 0 = never)
            <input
              value={f.days}
              onChange={set("days")}
              inputMode="numeric"
              placeholder="e.g. 7, or 0 for never"
            />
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
            <li>
              {v.cap === 0n ? "no per-payment cap" : `no payment above ${v.cap ? gnot(v.cap) : "—"} GNOT`}
            </li>
            <li>
              {v.winMax === 0n
                ? "no rate window"
                : `${v.winMax ? gnot(v.winMax) : "—"} GNOT per ${f.winMins || "—"} min`}
            </li>
            <li>
              {f.mode === "never"
                ? "pays without asking"
                : f.mode === "always"
                  ? "every payment waits for you"
                  : `asks you above ${v.threshold ? gnot(v.threshold) : "—"} GNOT`}
            </li>
            <li>{days === 0 ? "no expiry" : `stops paying in ${days ?? "—"} days`}</li>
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
                <input
                  value={deposit}
                  onChange={(e) => setDeposit(e.target.value)}
                  inputMode="decimal"
                  placeholder="e.g. 3"
                />
              </label>
              <a className="btn btn-ink btn-block" href={href.desk()}>
                Go to the desk to fund it →
              </a>
              <span className="fine">{amount ? `${gnot(amount)} GNOT` : ""}</span>
            </div>
          )}
        </aside>
      </div>
    </Shell>
  );
}
