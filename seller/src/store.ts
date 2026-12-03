// Offers the shop has issued, persisted to a JSON file so a restart never
// forgets an offer an agent may already have paid for.
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export type Offer = {
  op: string;
  sku: string;
  price: string; // ugnot, as a decimal string (bigint-safe)
  tokenHash: string; // sha256 of the claim token; the token itself is never stored
  issuedAt: number; // unix ms
  claimedAt?: number;
  claimedJob?: string;
  claimedAgent?: string;
};

export const hashToken = (token: string): string => createHash("sha256").update(token).digest("hex");

export class OfferStore {
  private offers = new Map<string, Offer>();
  private claiming = new Set<string>(); // in-flight claims, so one op is never served twice

  constructor(
    private readonly file: string,
    private readonly maxUnclaimedAgeMs = 7 * 24 * 3600 * 1000,
  ) {
    try {
      const raw = JSON.parse(readFileSync(file, "utf8")) as Offer[];
      for (const o of raw) this.offers.set(o.op, o);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
  }

  issue(sku: string, price: bigint, now = Date.now()): { offer: Offer; token: string } {
    this.prune(now);
    const op = `shop-${sku}-${randomBytes(8).toString("hex")}`;
    const token = randomBytes(24).toString("hex");
    const offer: Offer = { op, sku, price: price.toString(), tokenHash: hashToken(token), issuedAt: now };
    this.offers.set(op, offer);
    this.save();
    return { offer, token };
  }

  get(op: string): Offer | undefined {
    return this.offers.get(op);
  }

  // Locks an op for the duration of one claim attempt. Returns false if
  // another request is already checking it.
  lock(op: string): boolean {
    if (this.claiming.has(op)) return false;
    this.claiming.add(op);
    return true;
  }

  unlock(op: string): void {
    this.claiming.delete(op);
  }

  // Records the claim durably before anything is served.
  markClaimed(op: string, job: string, agent: string, now = Date.now()): void {
    const o = this.offers.get(op);
    if (!o) throw new Error("unknown offer");
    if (o.claimedAt !== undefined) throw new Error("already claimed");
    o.claimedAt = now;
    o.claimedJob = job;
    o.claimedAgent = agent;
    this.save();
  }

  private prune(now: number): void {
    for (const [op, o] of this.offers) {
      if (o.claimedAt === undefined && now - o.issuedAt > this.maxUnclaimedAgeMs) this.offers.delete(op);
    }
  }

  private save(): void {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify([...this.offers.values()], null, 2));
    renameSync(tmp, this.file); // atomic replace: never a half-written file
  }
}
