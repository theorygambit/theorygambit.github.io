import { router } from "../Router";

/** Any address we do not know lands here, with a way out. No dead ends. */
export function NotFoundScreen({ what }: { what?: string }) {
  return (
    <main className="screen page center-page">
      <div className="col">
        <span className="eyebrow">Off the map</span>
        <h1 className="display">Nothing here yet.</h1>
        <p className="lede-s">{what ?? "That address is not part of the book."} Start from the contents, or play something.</p>
        <div className="btnrow">
          <a className="btn btn-solid" href={router.href("/contents")}>
            Contents
          </a>
          <a className="btn" href={router.href("/")}>
            Home
          </a>
          <a className="btn" href={router.href("/games")}>
            Games
          </a>
        </div>
      </div>
    </main>
  );
}
