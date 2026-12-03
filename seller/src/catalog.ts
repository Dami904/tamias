// What the Tavern Shop sells. Prices are in ugnot (1 GNOT = 1,000,000 ugnot).
export type Item = { sku: string; name: string; price: bigint; content: string };

export const catalog: Item[] = [
  {
    sku: "joke",
    name: "A tavern joke",
    price: 100_000n,
    content:
      "A gnome walks into a tavern and orders a drink 'within budget'. The barkeep checks the realm first.",
  },
  {
    sku: "rumour",
    name: "Today's rumour from the Onyx docks",
    price: 250_000n,
    content:
      "Word is that every refusal on this chain is written down, reason and all. Nobody can say it never happened.",
  },
  {
    sku: "report",
    name: "Short market report",
    price: 600_000n,
    content:
      "Tavern Shop market report: demand for paid agent work is up, receipts are on-chain, and the honest ledger keeps the peace.",
  },
];

export const findItem = (sku: string): Item | undefined => catalog.find((i) => i.sku === sku);
