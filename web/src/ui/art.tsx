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

/** The Tamias mark: a striped chipmunk holding a coin, on the green seal (public/tamias-mark.svg). */
export function Mark({ className = "", label }: { className?: string; label?: string }) {
  return (
    <img
      className={`mark ${className}`}
      src={`${import.meta.env.BASE_URL}tamias-mark.svg`}
      alt={label ?? ""}
      aria-hidden={label ? undefined : true}
      draggable={false}
    />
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
