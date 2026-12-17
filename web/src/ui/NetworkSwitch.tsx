import { CAN_SWITCH, NETWORK } from "../config";
import { NETWORKS, type Network, switchPath } from "../network";

/** Short names: the header has little room on a phone. */
const CHOICES: [Network, string][] = [
  ["mainnet", "mainnet"],
  ["onyx", "testnet"],
];

/**
 * Mainnet or Onyx. The links load the page again (`target="_self"` keeps the
 * router out of it), so every read and every wallet call uses the new chain.
 */
export function NetworkSwitch() {
  if (!CAN_SWITCH) return null;
  return (
    <nav className="net-switch" aria-label="Network">
      {CHOICES.map(([n, short]) => (
        <a
          key={n}
          className={n === NETWORK ? "on" : ""}
          aria-current={n === NETWORK ? "true" : undefined}
          href={switchPath(window.location.pathname, n)}
          target="_self"
          title={NETWORKS[n].label}
        >
          {short}
        </a>
      ))}
    </nav>
  );
}
