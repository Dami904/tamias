import { href } from "../ui/route";

export function NotFoundBody({ what = "This page" }: { what?: string }) {
  return (
    <section className="box empty-box">
      <p className="empty-big">Not on the record.</p>
      <p>{what} doesn't exist on the realm (or not yet).</p>
      <a className="btn btn-ink" href={href.desk()}>
        Back to the desk
      </a>
    </section>
  );
}
