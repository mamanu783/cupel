import { CopyButton } from "./CopyButton.js";

/** `0x76b6…57c2`: enough to recognise a hash or address at a glance. */
export function shortHash(value: string, head = 6, tail = 4): string {
  if (value.length <= head + tail + 1) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

/** Splits a long hex value into groups of eight so it wraps between groups, never inside one. */
export function groupHex(value: string): string[] {
  const prefix = value.startsWith("0x") ? "0x" : "";
  const body = value.slice(prefix.length);
  const groups = body.match(/.{1,8}/g) ?? [];
  return prefix && groups.length > 0 ? [`${prefix}${groups[0]}`, ...groups.slice(1)] : groups;
}

interface HashProps {
  value: string;
  label: string;
  /** Show every character, grouped, instead of the short form. */
  full?: boolean;
}

/** A hash or address in monospace with a copy button; the full value is always what gets copied. */
export function Hash({ value, label, full = false }: HashProps) {
  return (
    <span className="inline-flex max-w-full items-center gap-2 align-middle">
      {full ? (
        <code className="flex min-w-0 flex-wrap gap-x-[0.5ch] text-[13px] leading-6" title={value}>
          {groupHex(value).map((group, i) => (
            <span key={i}>{group}</span>
          ))}
        </code>
      ) : (
        <code className="text-[13px] leading-6 whitespace-nowrap" title={value}>
          {shortHash(value)}
        </code>
      )}
      <CopyButton text={value} ariaLabel={`Copy ${label}`} className="h-7 w-7 rounded-[8px]" />
    </span>
  );
}
