import { useState } from "react";
import { ADDR_RE, adviceFor } from "tamias-client";
import { LabInputError, type LabRun, runLab, validate } from "../chain/lab";
import {
  type Item,
  type Pending,
  awaitReceipt,
  claimItem,
  gnokeyPay,
  pendingStore,
  readCatalog,
  releaseOffer,
  requestOffer,
  withBuyer,
} from "../chain/shop";
import { tamias } from "../chain/tamias";
import {
  CAN_SWITCH,
  CHAIN_ID,
  CHAIN_NAME,
  DEMO_JOB,
  NETWORK_LABEL,
  REALM,
  RPC_URL,
  SHOP_URL,
} from "../config";
import { log } from "../log";
import { switchPath } from "../network";
import { PublicPage } from "../ui/PublicPage";
import { Stamp } from "../ui/art";
import { Addr, StateStamp } from "../ui/bits";
import { errorText, gnot } from "../ui/format";
import { useLoad } from "../ui/hooks";
import { href } from "../ui/route";
import { useWallet } from "../ui/wallet";

const store = () => pendingStore(window.localStorage, REALM);

export function ShopPage() {
  const [catalog, retry] = useLoad(`shop/${SHOP_URL}`, async () => (SHOP_URL ? readCatalog(SHOP_URL) : []));
  const [open, setOpen] = useState<string | null>(null);
  // Bumped when a purchase is dropped, so the shelf reads the saved offers again.
  const [, setDropped] = useState(0);

  return (
    <PublicPage
      eyebrow="Tavern Shop, a demo seller for agents"
      title="Nothing leaves the shelf"
      accent="until it's paid."
      lead={
        <>
          Pay for an item through your Tamias job; the shop hands it over only after it reads{" "}
          <code>PAID</code> on {CHAIN_NAME}. Over your agent's limit, the realm refuses and the item stays
          locked.
        </>
      }
    >
      {!SHOP_URL ? (
        <div className="box empty-box">
          <p className="empty-big">No shop here.</p>
          <p>The demo seller runs on the Onyx testnet. This site reads Gno.land {NETWORK_LABEL}.</p>
          {CAN_SWITCH && (
            <p>
              <a href={switchPath("/shop", "onyx")} target="_self">
                Open the shop on the Onyx testnet
              </a>
            </p>
          )}
        </div>
      ) : catalog.status === "loading" ? (
        <div className="box empty-box">
          <p className="empty-big">Opening the shop…</p>
          <p>It sleeps when idle, so the first visit can take a minute.</p>
        </div>
      ) : catalog.status === "error" ? (
        <div className="errbox" role="alert">
          <strong>The shop didn't open.</strong>
          <p>{catalog.error}</p>
          <button type="button" className="btn" onClick={retry}>
            Try again
          </button>
        </div>
      ) : (
        <ul className="shop-shelf">
          {catalog.data.map((item) => (
            <li key={item.sku} className="box shop-item">
              <div className="shop-item-head">
                <h2>{item.name}</h2>
                <b className="num">{gnot(item.price)} GNOT</b>
              </div>
              {open === item.sku || store().load(item.sku) ? (
                <Purchase
                  item={item}
                  onDone={() => {
                    setOpen(null);
                    setDropped((n) => n + 1);
                  }}
                />
              ) : (
                <>
                  <p className="shop-locked">Locked until paid.</p>
                  <button type="button" className="btn btn-ink" onClick={() => setOpen(item.sku)}>
                    Buy
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {SHOP_URL && (
        <div className="box shop-how">
          <p className="doc-label">What you need to buy</p>
          <ol>
            <li>
              A job of your own with a deposit (<a href={href.newJob()}>open one</a>).
            </li>
            <li>Your agent's address added to that job, with a limit.</li>
            <li>The shop's address added as a payee. The offer shows it.</li>
          </ol>
          <p className="fine">
            Only want to look? <a href={href.job(DEMO_JOB)}>The demo job</a> shows an AI agent's purchases
            from this shop, including the one the realm refused.
          </p>
        </div>
      )}
    </PublicPage>
  );
}

type Step =
  | { status: "idle" }
  | { status: "busy"; what: string }
  | { status: "error"; error: string }
  | { status: "checked"; run: LabRun }
  | { status: "receipt"; state: string; reason: string }
  | { status: "note"; note: string; unsent?: boolean };

function Purchase({ item, onDone }: { item: Item; onDone: () => void }) {
  const w = useWallet();
  const [p, setP] = useState<Pending | null>(() => store().load(item.sku));
  const [job, setJob] = useState(() => String(p?.job ?? ""));
  const [agent, setAgent] = useState(() => p?.agent ?? "");
  const [step, setStep] = useState<Step>({ status: "idle" });
  // Once a payment may have been sent, the offer keeps the agent it was sent from.
  const who = (p?.sentAt !== undefined && p.agent) || agent || w.address || "";
  const busy = step.status === "busy";

  const keep = (next: Pending) => {
    store().save(next);
    setP(next);
  };

  async function guard(what: string, fn: () => Promise<void>) {
    setStep({ status: "busy", what });
    try {
      await fn();
    } catch (e) {
      log("error", "shop_step_failed", { what, sku: item.sku, error: String(e) });
      setStep({
        status: "error",
        error: e instanceof LabInputError ? e.message : errorText(e),
      });
    }
  }

  const getOffer = () =>
    guard("Asking the shop", async () => {
      keep(await requestOffer(SHOP_URL, item, REALM));
      setStep({ status: "idle" });
    });

  /** The offer with the buyer filled in, saved before anything is signed. */
  function buyer(offer: Pending): Pending {
    const input = validate({
      job,
      agent: who,
      payee: offer.payee,
      amount: String(offer.price),
      op: offer.op,
    });
    const saved = store().current(offer);
    if (saved.sentAt !== undefined) setP(saved); // shows the lock set in another tab
    const next = withBuyer(saved, input.job, input.agent);
    keep(next);
    return next;
  }

  const check = (offer: Pending) =>
    guard("Asking the realm", async () => {
      const b = buyer(offer);
      const run = await runLab(
        validate({
          job: String(b.job),
          agent: b.agent ?? "",
          payee: b.payee,
          amount: String(b.price),
          op: b.op,
        }),
      );
      setStep({ status: "checked", run });
    });

  const payWithAdena = (offer: Pending) =>
    guard("Waiting for Adena", async () => {
      const b = buyer(offer);
      if (b.agent !== w.address) throw new Error("Adena can only sign as its own address.");
      const sending = { ...b, sentAt: Date.now() };
      keep(sending); // before signing, so a reload can't offer a second job
      const out = await w.attempt(`Pay ${gnot(b.price)} GNOT to the shop`, "Pay", [
        String(b.job),
        b.op,
        b.payee,
        String(b.price),
        "shop-page",
      ]);
      if (out === "unsent") {
        // Adena never sent this one; an earlier attempt still counts.
        const back = store().undoSent(sending, b.sentAt);
        setP(back);
        if (back.sentAt === undefined) {
          setStep({ status: "note", note: "The offer is still open.", unsent: true });
          return;
        }
      }
      // A send that failed may have reached the chain: the receipt decides.
      await collect(out === "unsent" ? b : sending, out === "sent" ? 12 : 2);
    });

  async function collect(b: Pending, tries: number) {
    setStep({ status: "busy", what: `Reading the receipt on ${CHAIN_NAME}` });
    const state = await awaitReceipt(
      async () => (await tamias.receipt(b.job ?? 0, b.agent ?? "", b.op)).state,
      { tries },
    );
    if (!state) {
      setStep({
        status: "note",
        note: "No payment seen on-chain yet. Checking again, or paying again from the same job, can't pay twice.",
      });
      return;
    }
    if (state !== "PAID") {
      const lab = await runLab(
        validate({
          job: String(b.job),
          agent: b.agent ?? "",
          payee: b.payee,
          amount: String(b.price),
          op: b.op,
        }),
      ).catch(() => null);
      setStep({ status: "receipt", state, reason: lab?.verdict.reason ?? "" });
      return;
    }
    setStep({ status: "busy", what: "Paid. Collecting from the shop" });
    const got = await claimItem(SHOP_URL, b);
    if (got.kind === "served") {
      keep({ ...b, content: got.content });
      setStep({ status: "idle" });
    } else if (got.kind === "unknown") {
      setStep({ status: "note", note: `Paid on-chain. ${got.detail} Collect again in a moment.` });
    } else if (got.error === "unknown_offer") {
      setStep({
        status: "note",
        note: "Paid on-chain, but the shop no longer has this offer (its free server restarted). The receipt is your proof of payment.",
      });
    } else {
      setStep({ status: "note", note: `The shop didn't serve it: ${got.error}. ${got.detail}` });
    }
  }

  /** Frees the job and agent once the chain shows that the payment never landed. */
  const release = (offer: Pending) =>
    guard("Reading the receipt", async () => {
      const cur = store().current(offer);
      await releaseOffer(
        cur,
        async () => (await tamias.receipt(cur.job ?? 0, cur.agent ?? "", cur.op)).state,
      );
      setP(store().undoSent(cur, undefined));
      setStep({ status: "note", note: "That payment never reached the chain. The offer is open again." });
    });

  const collectNow = (offer: Pending) => guard("Reading the receipt", () => collect(buyer(offer), 3));

  const drop = () => {
    store().clear(item.sku);
    setP(null);
    onDone();
  };

  if (!p) {
    return (
      <div className="shop-buy">
        <p>Ask the shop for an offer: a one-time op id, and a claim token kept in this browser.</p>
        <button type="button" className="btn btn-ink" onClick={() => void getOffer()} disabled={busy}>
          {busy ? "Asking the shop…" : "Get an offer"}
        </button>
        {step.status === "error" && <p className="side-err">{step.error}</p>}
      </div>
    );
  }

  if (p.content) {
    return (
      <div className="shop-buy">
        <Stamp tone="paid">UNLOCKED</Stamp>
        <blockquote className="shop-content">{p.content}</blockquote>
        <p className="fine">
          <a href={href.verify({ job: String(p.job), agent: p.agent ?? "", op: p.op })}>Verify the receipt</a>{" "}
          · op <code>{p.op}</code>
        </p>
        <button type="button" className="btn" onClick={drop}>
          Done
        </button>
      </div>
    );
  }

  const advice = step.status === "receipt" ? adviceFor(step.state, step.reason) : null;
  // A stored refusal is final for this op: buying again needs a new offer.
  const dead = step.status === "receipt" && step.state !== "PENDING_APPROVAL";
  const locked = p.sentAt !== undefined;
  const ready = /^[1-9]\d*$/.test(job) && ADDR_RE.test(who);
  return (
    <div className="shop-buy">
      <p className="fine">
        Offer <code>{p.op}</code>. Pay the shop at <code className="shop-addr">{p.payee}</code>
      </p>
      <div className="form shop-form">
        <label>
          Your job number
          <input
            value={job}
            disabled={locked}
            inputMode="numeric"
            onChange={(e) => setJob(e.target.value.trim())}
          />
        </label>
        <label className="full">
          Agent address
          <input
            value={who}
            disabled={locked}
            spellCheck={false}
            placeholder="g1…"
            onChange={(e) => setAgent(e.target.value.trim())}
          />
        </label>
      </div>
      {locked && (
        <p className="fine">
          A payment from job {p.job} may already be on its way, so this offer stays with that job and agent.{" "}
          <button type="button" className="btn-text" onClick={() => void release(p)} disabled={busy}>
            It failed: change job or agent
          </button>
        </p>
      )}
      <div className="form-actions">
        <button type="button" className="btn" onClick={() => void check(p)} disabled={busy || !ready}>
          Check first
        </button>
        {w.address ? (
          <button
            type="button"
            className="btn btn-ink"
            onClick={() => void payWithAdena(p)}
            disabled={busy || !ready || who !== w.address}
          >
            Pay with Adena
          </button>
        ) : (
          <button type="button" className="btn btn-ink" onClick={() => void w.connect()}>
            Connect Adena
          </button>
        )}
      </div>
      {w.error && (
        <p className="side-err">
          {w.error}
          {w.error.includes("isn't installed") && (
            <>
              {" "}
              <a href="https://www.adena.app" target="_blank" rel="noreferrer">
                Get Adena ↗
              </a>
            </>
          )}
        </p>
      )}
      <details className="shop-cli">
        <summary>Pay from a terminal instead</summary>
        <pre>
          {gnokeyPay(
            { ...p, job: Number(job) || undefined },
            { realm: REALM, rpc: RPC_URL, chainId: CHAIN_ID },
          )}
        </pre>
      </details>
      <div aria-live="polite">
        {step.status === "busy" && <p>{step.what}…</p>}
        {step.status === "error" && <p className="side-err">{step.error}</p>}
        {step.status === "note" && step.unsent && w.tx.status === "error" && (
          <p className="side-err">{w.tx.error}</p>
        )}
        {step.status === "note" && <p>{step.note}</p>}
        {step.status === "checked" && (
          <p>
            {step.run.verdict.outcome === "PAID" ? "The realm would pay this." : step.run.verdict.why}{" "}
            {step.run.verdict.reason && <code className="doc-reason">{step.run.verdict.reason}</code>}
          </p>
        )}
        {step.status === "receipt" && (
          <div className="shop-receipt">
            <StateStamp state={step.state} />
            {step.reason && <code className="doc-reason">{step.reason}</code>}
            <p>{advice?.nextAction}</p>
            <p className="fine">
              <Addr a={p.agent ?? who} /> · the item stays locked.
            </p>
          </div>
        )}
      </div>
      <div className="form-actions">
        <button type="button" className="btn" onClick={() => void collectNow(p)} disabled={busy || !ready}>
          I've paid: collect
        </button>
        <button type="button" className="btn-text" onClick={drop} disabled={busy}>
          {dead ? "Start a new offer" : "Drop this offer"}
        </button>
      </div>
      {!dead && <p className="fine">Dropping an offer you already paid means you can't collect it.</p>}
    </div>
  );
}
