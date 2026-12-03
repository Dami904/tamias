import { type FormEvent, useState } from "react";
import { ADDR_RE, OP_RE, type Receipt, tamias } from "../chain/tamias";
import { REALM } from "../config";
import { log } from "../log";
import { Stamp } from "../ui/art";
import { Addr, stateTone } from "../ui/bits";
import { errorText, gnot } from "../ui/format";
import { Shell } from "./console/Shell";

type Result =
  | { status: "idle" }
  | { status: "busy" }
  | { status: "error"; error: string }
  | { status: "ok"; receipt: Receipt; asked: { job: number; agent: string; op: string } };

/**
 * Asks the realm's Receipt(job, agent, op) directly: the read a seller makes
 * before handing over what was bought. Read-only; nothing is signed.
 */
export function VerifyPage({ params }: { params: Record<string, string> }) {
  const [job, setJob] = useState(params.job ?? "1");
  const [agent, setAgent] = useState(params.agent ?? "");
  const [op, setOp] = useState(params.op ?? "");
  const [result, setResult] = useState<Result>({ status: "idle" });

  const jobN = Number(job);
  const problems = [
    !Number.isSafeInteger(jobN) || jobN < 1 ? "Job is a positive number." : "",
    agent && !ADDR_RE.test(agent.trim()) ? "Agent is a g1… address (40 characters)." : "",
    op && !OP_RE.test(op.trim()) ? "Op id uses letters, digits and . _ : - only (up to 64)." : "",
  ].filter(Boolean);
  const ready = problems.length === 0 && agent.trim() !== "" && op.trim() !== "";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    const asked = { job: jobN, agent: agent.trim(), op: op.trim() };
    setResult({ status: "busy" });
    try {
      const receipt = await tamias.receipt(asked.job, asked.agent, asked.op);
      log("info", "receipt_read", { ...asked, state: receipt.state });
      setResult({ status: "ok", receipt, asked });
    } catch (err) {
      setResult({ status: "error", error: errorText(err) });
    }
  }

  return (
    <Shell tab="verify" title="Did this payment happen?">
      <p className="narrative">
        A seller doesn't have to trust the agent. It asks the realm for the receipt of the agent's op id, and
        hands over the goods only on <b>PAID</b>, to its own address, for the right amount.
      </p>
      <div className="newjob">
        <form className="box form" onSubmit={submit} noValidate>
          <label>
            Job
            <input inputMode="numeric" value={job} onChange={(e) => setJob(e.target.value)} />
          </label>
          <label className="full">
            Agent address
            <input
              value={agent}
              placeholder="g1…"
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => setAgent(e.target.value)}
            />
          </label>
          <label className="full">
            Op id
            <input
              value={op}
              placeholder="e.g. smoke-1796310748"
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => setOp(e.target.value)}
            />
          </label>
          {problems.length > 0 && (
            <ul className="form-err full">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          <div className="full form-actions">
            <button className="btn btn-ink" type="submit" disabled={!ready || result.status === "busy"}>
              {result.status === "busy" ? "Asking the realm…" : "Check the receipt"}
            </button>
            <span className="fine">
              Read-only query: <code>Receipt(job, agent, op)</code> on <code>{REALM}</code>
            </span>
          </div>
        </form>
        <div aria-live="polite">
          {result.status === "idle" && (
            <div className="box empty-box">
              <p className="empty-big">Waiting for a question.</p>
              <p>Open any decision on the desk and press “Verify this receipt” to fill this in.</p>
            </div>
          )}
          {result.status === "error" && (
            <div className="errbox" role="alert">
              <strong>Couldn't read the receipt.</strong>
              <p>{result.error}</p>
            </div>
          )}
          {result.status === "ok" && <ReceiptCard r={result.receipt} asked={result.asked} />}
        </div>
      </div>
    </Shell>
  );
}

function ReceiptCard({ r, asked }: { r: Receipt; asked: { job: number; agent: string; op: string } }) {
  if (!r.state) {
    return (
      <div className="box verdict-box">
        <Stamp tone="muted">NO RECEIPT</Stamp>
        <p className="empty-big">No such payment.</p>
        <p>
          Job {asked.job} has no op <code>{asked.op}</code> from <Addr a={asked.agent} />. A seller should not
          deliver.
        </p>
      </div>
    );
  }
  const paid = r.state === "PAID";
  return (
    <div className={`box verdict-box ${paid ? "vb-paid" : "vb-deny"}`}>
      <Stamp tone={stateTone(r.state)}>{r.state.replaceAll("_", " ")}</Stamp>
      <p className="verdict-amt num">{gnot(r.amount)} GNOT</p>
      <dl className="mini-dl">
        <div>
          <dt>To</dt>
          <dd>
            <Addr a={r.payee} />
          </dd>
        </div>
        <div>
          <dt>Op id</dt>
          <dd>
            <code>{asked.op}</code>
          </dd>
        </div>
      </dl>
      <p>
        {paid
          ? "The coins left the realm to this payee. A seller checks the address and amount are its own, then delivers."
          : "Nothing was paid for this op id. A seller should not deliver."}
      </p>
    </div>
  );
}
