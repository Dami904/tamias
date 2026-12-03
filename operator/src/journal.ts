// Every purchase the operator starts, saved before any money moves, so a
// crash between paying and claiming never loses the claim token.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export type PurchaseStatus = "offered" | "paying" | "paid" | "held" | "refused" | "unknown" | "served";

export type Purchase = {
  op: string;
  shop: string;
  sku: string;
  item: string;
  price: string; // ugnot
  payee: string;
  token: string; // the shop's claim secret; never shown to the model
  status: PurchaseStatus;
  reason?: string;
  at: number;
};

export class Journal {
  private items = new Map<string, Purchase>();

  constructor(private readonly file: string) {
    try {
      for (const p of JSON.parse(readFileSync(file, "utf8")) as Purchase[]) this.items.set(p.op, p);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
  }

  get(op: string): Purchase | undefined {
    return this.items.get(op);
  }

  all(): Purchase[] {
    return [...this.items.values()];
  }

  put(p: Purchase): void {
    this.items.set(p.op, p);
    this.save();
  }

  update(op: string, patch: Partial<Pick<Purchase, "status" | "reason">>): Purchase {
    const p = this.items.get(op);
    if (!p) throw new Error("unknown purchase");
    Object.assign(p, patch);
    this.save();
    return p;
  }

  private save(): void {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.all(), null, 2));
    renameSync(tmp, this.file);
  }
}
