// Small readers for the Markdown the realm's Render writes. The realm escapes
// every caller-supplied string with a backslash before Markdown characters,
// so cells are split on unescaped pipes and then unescaped.

/** Removes the realm's backslash escapes. */
export function unescapeMd(s: string): string {
  return s.replace(/\\(.)/g, "$1");
}

/** Splits one table row into raw cells (still escaped), dropping the outer pipes. */
export function splitRow(line: string): string[] {
  const cells: string[] = [];
  let cur = "";
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === "\\" && i + 1 < line.length) {
      cur += c + line[i + 1];
      i++;
    } else if (c === "|") {
      cells.push(cur);
      cur = "";
    } else {
      cur += c;
    }
  }
  cells.push(cur);
  // A row "| a | b |" splits to ["", " a ", " b ", ""].
  return cells.slice(1, -1).map((x) => x.trim());
}

/** Tables that follow a heading or line, as arrays of raw rows (header and divider removed). */
export function tableAfter(md: string, marker: string): string[][] {
  const lines = md.split("\n");
  let i = marker === "" ? 0 : lines.findIndex((l) => l.trim() === marker || l.startsWith(marker));
  if (i < 0) return [];
  while (i < lines.length && !(lines[i] ?? "").startsWith("|")) i++;
  const rows: string[][] = [];
  for (let k = i + 2; k < lines.length; k++) {
    const l = lines[k] ?? "";
    if (!l.startsWith("|")) break;
    rows.push(splitRow(l));
  }
  return rows;
}

/** The text inside backticks, or the cell itself. Handles "[`addr`](:agent/addr)" too. */
export function codeText(cell: string): string {
  const m = cell.match(/`([^`]*)`/);
  return m?.[1] ?? cell;
}

/** The target of a "[text](:path)" link, if any. */
export function linkTarget(cell: string): string | undefined {
  return cell.match(/\]\(([^)]*)\)/)?.[1];
}

/** The text of a "[text](...)" link, or the cell. */
export function linkText(cell: string): string {
  return cell.match(/^\[([^\]]*)\]/)?.[1] ?? cell;
}

const GNOT = /^(-?\d+)(?:\.(\d{1,6}))? GNOT$/;

/** "0.25 GNOT" -> 250000n ugnot; "none" -> null. Throws on anything else. */
export function parseGnot(s: string): bigint | null {
  const t = s.trim();
  if (t === "none") return null;
  const m = t.match(GNOT);
  if (!m) throw new Error(`not a GNOT amount: ${JSON.stringify(s)}`);
  const whole = BigInt(m[1] ?? "0");
  const frac = BigInt((m[2] ?? "").padEnd(6, "0") || "0");
  return whole < 0n || (m[1] ?? "").startsWith("-") ? whole * 1_000_000n - frac : whole * 1_000_000n + frac;
}

/** parseGnot for cells that must hold an amount. */
export function gnotCell(s: string): bigint {
  const v = parseGnot(s);
  if (v === null) throw new Error(`expected an amount, got ${JSON.stringify(s)}`);
  return v;
}
