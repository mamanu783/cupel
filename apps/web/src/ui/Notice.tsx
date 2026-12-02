import { CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import type { ReactNode } from "react";

export type NoticeTone = "info" | "warning" | "error" | "success";

interface NoticeProps {
  tone?: NoticeTone;
  title?: string;
  children: ReactNode;
}

const TONE: Record<NoticeTone, { box: string; mark: string; word: string }> = {
  info: { box: "bg-mist", mark: "rounded-full bg-paper", word: "Note" },
  warning: { box: "bg-paper", mark: "rounded-[6px] bg-warn", word: "Warning" },
  error: { box: "bg-paper", mark: "rounded-[6px] bg-danger", word: "Problem" },
  success: { box: "bg-paper", mark: "rounded-full bg-ok", word: "Done" },
};

function ToneIcon({ tone }: { tone: NoticeTone }) {
  const props = { size: 16, strokeWidth: 2.5, "aria-hidden": true } as const;
  if (tone === "success") return <CircleCheck {...props} />;
  if (tone === "warning") return <TriangleAlert {...props} />;
  if (tone === "error") return <X {...props} />;
  return <Info {...props} />;
}

/** A message with its meaning given by an icon shape, a fill colour and a hidden word together. */
export function Notice({ tone = "info", title, children }: NoticeProps) {
  const style = TONE[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`my-3 flex gap-3 rounded-control border border-ink px-4 py-3 leading-relaxed [overflow-wrap:anywhere] ${style.box}`}
    >
      <span
        className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center border border-ink text-ink ${style.mark}`}
      >
        <ToneIcon tone={tone} />
      </span>
      <div className="min-w-0 flex-1">
        <span className="sr-only">{style.word}: </span>
        {title ? <strong className="mb-1 block font-semibold">{title}</strong> : null}
        <div>{children}</div>
      </div>
    </div>
  );
}
