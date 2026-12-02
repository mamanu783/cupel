import { CopyButton } from "../../ui/CopyButton.js";
import { badgeImageUrl, badgeMarkdown, verifyPageUrl } from "./badgeUrl.js";

interface BadgeSnippetProps {
  owner: string;
  repo: string;
  score: number;
  origin?: string;
}

export function BadgeSnippet({ owner, repo, score, origin }: BadgeSnippetProps) {
  const resolvedOrigin = origin ?? (typeof window !== "undefined" ? window.location.origin : "");
  const imgUrl = badgeImageUrl(score);
  const linkUrl = verifyPageUrl(resolvedOrigin, owner, repo);
  const markdown = badgeMarkdown(resolvedOrigin, owner, repo, score);

  return (
    <section aria-labelledby="badge-title" className="rounded-card border border-ink bg-mist p-5 sm:p-7">
      <h3 id="badge-title" className="text-lg font-semibold">
        README badge
      </h3>
      <p className="mt-1 text-sm text-muted">
        The picture can be copied by anyone; the link behind it opens the verify page, which checks the chain.
      </p>
      <div className="mt-4">
        <a href={linkUrl} target="_blank" rel="noreferrer" className="inline-block rounded-tag">
          <img src={imgUrl} alt={`Cupel quantum readiness ${score}/100`} />
        </a>
      </div>
      <pre className="mt-4 overflow-x-auto rounded-control border border-ink bg-paper p-3 text-[13px] leading-5">
        <code>{markdown}</code>
      </pre>
      <CopyButton text={markdown} label="Copy Markdown" className="mt-3" />
    </section>
  );
}
