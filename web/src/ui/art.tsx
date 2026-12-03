import { useId } from "react";

// Banknote-style art, drawn in code so it stays crisp and themeable.

/** A guilloche rosette: layered sine-modulated rings, like the seal on a note. */
export function Guilloche({
  size = 420,
  rings = 18,
  petals = 12,
  className = "",
}: { size?: number; rings?: number; petals?: number; className?: string }) {
  const c = size / 2;
  const paths: string[] = [];
  for (let k = 0; k < rings; k++) {
    const base = c * (0.32 + (k / rings) * 0.6);
    const amp = c * 0.06 * (1 + Math.sin(k * 0.7));
    const phase = (k * Math.PI) / rings;
    let d = "";
    for (let i = 0; i <= 360; i++) {
      const t = (i / 360) * Math.PI * 2;
      const r = base + amp * Math.sin(petals * t + phase) + amp * 0.35 * Math.sin(petals * 3 * t - phase);
      const x = c + r * Math.cos(t);
      const y = c + r * Math.sin(t);
      d += `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    paths.push(`${d}Z`);
  }
  return (
    <svg className={`guilloche ${className}`} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      {paths.map((d, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: fixed generated rings
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

/**
 * The Tamias chipmunk, engraved: a silhouette filled with fine hatching and
 * cross-hatching, holding a coin.
 */
export function Chipmunk({ className = "" }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      className={`chipmunk ${className}`}
      viewBox="0 0 200 200"
      role="img"
      aria-label="Tamias, a chipmunk holding a coin"
    >
      <defs>
        <pattern
          id={`h1${id}`}
          width="3.2"
          height="3.2"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(38)"
        >
          <line x1="0" y1="0" x2="0" y2="3.2" className="hatch" />
        </pattern>
        <pattern
          id={`h2${id}`}
          width="3"
          height="3"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-30)"
        >
          <line x1="0" y1="0" x2="0" y2="3" className="hatch" />
        </pattern>
        <pattern
          id={`h3${id}`}
          width="2.2"
          height="2.2"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(60)"
        >
          <line x1="0" y1="0" x2="0" y2="2.2" className="hatch hatch-heavy" />
        </pattern>
      </defs>
      {/* tail: two layers of hatching for depth */}
      <path
        className="ink-line"
        fill={`url(#h2${id})`}
        d="M86 170C46 172 18 146 22 108C25 78 42 52 62 34C70 30 74 36 70 44C62 62 58 80 62 100C66 124 80 142 100 152Z"
      />
      <path
        fill={`url(#h1${id})`}
        opacity=".7"
        d="M80 160C52 158 34 136 36 108C38 86 50 66 62 52C58 72 56 90 62 108C68 128 80 142 96 150Z"
      />
      {/* body and head */}
      <path
        className="ink-line"
        fill={`url(#h1${id})`}
        d="M72 180C62 152 72 120 98 104C104 84 114 62 134 54C144 50 156 54 164 63C171 71 177 82 180 89C182 95 177 99 170 99C162 101 157 106 154 112C152 126 152 146 148 162C146 172 140 180 130 180Z"
      />
      {/* belly, light */}
      <path
        className="paper-fill"
        d="M118 176C110 160 112 136 124 120C134 112 146 112 150 120C150 140 148 160 142 176Z"
      />
      {/* stripes */}
      <path className="stripe" d="M100 106C94 126 92 148 96 172" />
      <path className="stripe stripe-light" d="M106 102C100 124 99 148 103 172" />
      <path className="stripe" d="M112 96C106 120 106 146 110 172" />
      <path className="stripe" d="M140 62C136 70 133 80 133 90" />
      {/* face */}
      <path fill={`url(#h3${id})`} d="M146 70C152 66 160 68 166 74C160 76 154 80 150 84Z" />
      <ellipse cx="136" cy="54" rx="7" ry="10" className="ink-line" fill={`url(#h3${id})`} />
      <circle cx="152" cy="76" r="3.6" className="ink-solid" />
      <circle cx="153.2" cy="75" r="1" className="paper-fill" />
      <circle cx="179" cy="90" r="2.4" className="ink-solid" />
      <path className="ink-thin" d="M172 94l14 2M172 96l13 6M171 92l15-3" />
      {/* the coin, held to the chest */}
      <circle cx="158" cy="128" r="15" className="coin" />
      <circle cx="158" cy="128" r="10.5" className="coin-ring" />
      <path className="coin-ring" d="M154 128h8M158 124v8" />
      <path className="ink-line paper-fill" d="M146 118c4-4 10-4 12 0c-2 4-8 6-12 4Z" />
      {/* ground line */}
      <path className="ink-thin" d="M40 182h150M58 186h110" />
    </svg>
  );
}

/** A rubber stamp, slightly rotated, for a decision's state. */
export function Stamp({ tone, children }: { tone: "paid" | "deny" | "held" | "muted"; children: string }) {
  return (
    <span className={`stamp stamp-${tone}`}>
      <span>{children}</span>
    </span>
  );
}
