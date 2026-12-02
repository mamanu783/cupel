import { Link } from "react-router-dom";

export function NotFound() {
  return (
    <div className="mx-auto max-w-[1100px] px-4 pt-12 sm:px-8 sm:pt-20">
      <div className="card flex flex-col gap-6 p-8 sm:p-14">
        <p className="text-7xl font-bold tabular-nums sm:text-8xl">
          <span className="highlight">404</span>
        </p>
        <h1 className="text-3xl font-bold sm:text-4xl">There's no page here.</h1>
        <p className="text-lg">Scan a repository or verify a badge.</p>
        <div className="flex flex-wrap gap-3">
          <Link to="/" className="btn-primary">
            Scan a repository
          </Link>
          <Link to="/verify" className="btn-secondary">
            Verify a badge
          </Link>
        </div>
      </div>
    </div>
  );
}
