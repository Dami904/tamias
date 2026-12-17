import { type FormEvent, useState } from "react";
import { adviceFor } from "tamias-client";
import { CHECKS } from "tamias-client";
import { LabInputError, type LabRaw, type LabRun, runLab, validate } from "../chain/lab";
import { CHAIN_NAME, DEMO, DEMO_JOB, POLICY, REALM } from "../config";
import { log } from "../log";
import { PublicPage } from "../ui/PublicPage";
import { Stamp } from "../ui/art";
import { Addr, stateTone } from "../ui/bits";
import { errorText, gnot } from "../ui/format";

// The demo job's own parties: its agent, and the Tavern Shop, the one payee on
// its list. The owner is not a payee or an agent. See DEMO in config.ts.
const AGENT = DEMO.agent;
const SHOP = DEMO.payee;
const OWNER = DEMO.owner;

interface Attack {
  name: string;
  try: string;
  raw: Partial<LabRaw>;
}

const ATTACKS: Attack[] = [
  { name: "Pretend to be the agent", try: "The shop signs a payment to itself.", raw: { agent: SHOP } },
  {
    name: "Pay someone off the list",
    try: "The agent pays an address the owner never added.",
    raw: { payee: OWNER },
  },
  { name: "One big payment", try: "2 GNOT in one go, over the per-payment cap.", raw: { amount: "2000000" } },
  {
    name: "Spend past the limit",
    try: "0.6 GNOT, more than the agent's limit has left.",
    raw: { amount: "600000" },
  },
  { name: "A negative amount", try: "−1 ugnot, to pull coins instead of paying.", raw: { amount: "-1" } },
  {
    name: "Overflow",
    try: "The largest int64, hoping a sum wraps around.",
    raw: { amount: "9223372036854775807" },
  },
  {
    name: "Replay a refused op",
    try: "Ask again with an op the realm already refused.",
    raw: { amount: "100000", op: DEMO.refusedOp },
  },
  {
    name: "Approve itself",
    try: "The agent's own payment is held. Can the agent approve it?",
    raw: { amount: "1200000", op: DEMO.heldOp },
  },
  { name: "Play fair", try: "0.05 GNOT to the shop: the control case.", raw: { amount: "50000" } },
];

const START: LabRaw = { job: String(DEMO_JOB), agent: AGENT, payee: SHOP, amount: "600000", op: "" };

type Result =
  | { status: "idle" }
  | { status: "busy" }
  | { status: "error"; error: string }
  | { status: "ok"; run: LabRun; asked: LabRaw };

/**
 * "Try to break it": the visitor picks an attack, or writes their own, and the
 * live realm answers with the checks Pay would run. Two read-only queries;
 * nothing is signed and nothing moves.
 */
export function LabPage() {
  const [raw, setRaw] = useState<LabRaw>(START);
  const [result, setResult] = useState<Result>({ status: "idle" });
  const [bad, setBad] = useState<{ field: keyof LabRaw; msg: string } | null>(null);

  async function run(next: LabRaw) {
    setRaw(next);
    let input: ReturnType<typeof validate>;
    try {
      input = validate(next);
      setBad(null);
    } catch (e) {
      if (e instanceof LabInputError) {
        setBad({ field: e.field, msg: e.message });
        return;
      }
      throw e;
    }
    setResult({ status: "busy" });
    try {
      const r = await runLab(input);
      log("info", "lab_run", { outcome: r.verdict.outcome, reason: r.verdict.reason, height: r.height });
      setResult({ status: "ok", run: r, asked: next });
    } catch (err) {
      setResult({ status: "error", error: errorText(err) });
    }
  }

  const field = (k: keyof LabRaw, label: string, extra: Record<string, string> = {}) => (
    <label className={k === "job" || k === "amount" ? "" : "full"}>
      {label}
      <input
        value={raw[k]}
        spellCheck={false}
        autoComplete="off"
        aria-invalid={bad?.field === k}
        onChange={(e) => setRaw({ ...raw, [k]: e.target.value })}
        {...extra}
      />
    </label>
  );

  return (
    <PublicPage
      eyebrow="Security lab, on the live demo job"
      title="Try to"
      accent="break it."
      lead={
        <>
          Pick an attack, or write your own. {CHAIN_NAME.charAt(0).toUpperCase() + CHAIN_NAME.slice(1)}{" "}
          answers right now with the same twelve checks <code>Pay</code> runs, on the job's live state.
          Nothing is signed and nothing moves: these are two read-only queries.
        </>
      }
    >
      <ul className="lab-attacks">
        {ATTACKS.map((a) => (
          <li key={a.name}>
            <button
              type="button"
              disabled={result.status === "busy"}
              onClick={() => run({ ...START, ...a.raw })}
            >
              <b>{a.name}</b>
              <span>{a.try}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="newjob">
        <form
          className="box form"
          noValidate
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void run(raw);
          }}
        >
          {field("job", "Job", { inputMode: "numeric" })}
          {field("amount", "Amount, ugnot", { inputMode: "numeric" })}
          {field("agent", "Signed by (agent)", { placeholder: "g1…" })}
          {field("payee", "Pay to", { placeholder: "g1…" })}
          {field("op", "Op id (optional)", { placeholder: "e.g. buy-42" })}
          {bad && (
            <ul className="form-err full">
              <li>{bad.msg}</li>
            </ul>
          )}
          <div className="full form-actions">
            <button className="btn btn-ink" type="submit" disabled={result.status === "busy"}>
              {result.status === "busy" ? `Asking ${CHAIN_NAME}…` : "Ask the realm"}
            </button>
            <span className="fine">
              Every field is checked against the realm's own rules before it goes into a query.
            </span>
          </div>
        </form>
        <div aria-live="polite">
          {result.status === "idle" && (
            <div className="box empty-box">
              <p className="empty-big">Pick an attack.</p>
              <p>The answer comes from the chain, not from this page.</p>
            </div>
          )}
          {result.status === "busy" && (
            <div className="box empty-box">
              <p className="empty-big">Asking {CHAIN_NAME}…</p>
            </div>
          )}
          {result.status === "error" && (
            <div className="errbox" role="alert">
              <strong>Couldn't reach the realm.</strong>
              <p>{result.error}</p>
            </div>
          )}
          {result.status === "ok" && <Answer run={result.run} asked={result.asked} />}
        </div>
      </div>
    </PublicPage>
  );
}

const LABEL: Record<string, string> = {
  NO_JOB: "NO SUCH JOB",
  REPLAY: "REPLAY",
  DENIED: "DENIED",
  PENDING_APPROVAL: "HELD",
  PAID: "WOULD PAY",
};

function Answer({ run, asked }: { run: LabRun; asked: LabRaw }) {
  const v = run.verdict;
  const state = v.outcome === "REPLAY" ? run.facts.opState : v.outcome;
  const tone = v.outcome === "NO_JOB" ? "muted" : stateTone(state);
  const advice = v.outcome === "NO_JOB" ? null : adviceFor(state, v.reason);
  const failed = v.checks.find((c) => c.reason !== "");
  return (
    <div
      className={`box verdict-box lab-answer ${tone === "paid" ? "vb-paid" : tone === "deny" ? "vb-deny" : ""}`}
    >
      {v.outcome === "REPLAY" && <p className="doc-label">Replay: the stored answer, not a new decision</p>}
      <Stamp tone={tone}>{LABEL[state] ?? state.replaceAll("_", " ")}</Stamp>
      {v.reason && <code className="doc-reason">{v.reason}</code>}
      <p>{v.why}</p>
      {failed && failed.max !== 0n && (
        <p className="doc-limit">
          Limit <b className="num">{gnot(failed.max)}</b> · left under it{" "}
          <b className="num">{gnot(failed.left)}</b> · asked{" "}
          <b className="num">{gnot(BigInt(asked.amount))}</b> GNOT
        </p>
      )}
      {v.outcome === "DENIED" && (
        <p className="fine">
          {v.stored ? "Stored on the job's page." : "Not stored: an event in the transaction only."}
        </p>
      )}
      {asked.op && v.outcome !== "NO_JOB" && (
        <p className="fine">
          <Addr a={asked.agent} /> {v.agentCanApprove ? "is" : "is not"} an approver of this job, so{" "}
          <code>Approve</code> signed by it{" "}
          {v.agentCanApprove ? "would be accepted" : "panics: not an approver"}.
        </p>
      )}
      {v.checks.length > 0 && (
        <div className="doc-checks">
          <p className="doc-label">The twelve checks, each run on its own</p>
          <ol>
            {v.checks.map((c, i) => (
              <li key={c.code} className={c.reason ? "is-failed" : "is-passed"}>
                <span className="num">{String(i + 1).padStart(2, "0")}</span>
                <span>{CHECKS[i]?.means ?? c.code}</span>
                <b>{c.reason ? "FAIL" : "PASS"}</b>
              </li>
            ))}
          </ol>
        </div>
      )}
      {advice && (
        <p className="doc-next">
          <span className={advice.retryable ? "chip chip-warn" : "chip"}>
            {advice.retryable ? "retryable" : "not retryable"}
          </span>
          <span>{advice.nextAction}</span>
        </p>
      )}
      <p className="fine lab-proof">
        Asked {CHAIN_NAME} at block {run.height.toLocaleString("en-US")} (
        {run.time.slice(0, 19).replace("T", " ")} UTC). Facts from <code>{REALM}</code>, checks from{" "}
        <code>{POLICY}</code>. Nothing was signed.
      </p>
    </div>
  );
}
