import { href } from "../ui/route";

export function NotFound({ what = "This page" }: { what?: string }) {
  return (
    <section className="empty">
      <p className="display-sm">Not on the record.</p>
      <p className="muted">{what} doesn't exist on the realm (or not yet).</p>
      <a className="btn" href={href.home()}>
        Back to the overview
      </a>
    </section>
  );
}
