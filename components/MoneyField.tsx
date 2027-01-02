"use client";

import { useState, type InputHTMLAttributes } from "react";
import { formatBaht } from "@/lib/money";
import { parseMoneyInput, parseStrictMoneyInput, typingMoneyText } from "@/lib/moneyInput";

// An amount of money typed by a person. The text in the box is theirs and is not rewritten while they type (no
// jumping cursor); the parent gets the figure the text means (`parseMoneyInput`, so "12,345.50" is 12345.50) on every
// keystroke, and the box says under itself how it was understood - or why it cannot be. On leaving the box, a
// figure that reads cleanly is shown in its plain form.
type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "inputMode"> & {
  value: string;
  onValueChange: (value: string) => void;
  // false for a cramped cell that has room for no line under it; the error still shows as the box's title.
  showHint?: boolean;
  // true: what is not part of an amount (a minus, a letter) stays in the box with an error instead of being dropped.
  strict?: boolean;
};

export default function MoneyField({ value, onValueChange, showHint = true, strict = false, onBlur, className, ...rest }: Props) {
  const parse = strict ? parseStrictMoneyInput : parseMoneyInput;
  const [text, setText] = useState(value);
  // The parent changed the figure on its own (a reset, a balance that moved): the box follows it.
  if (parse(text).value !== value) setText(value);
  const parsed = parse(text);
  // Any amount that can be read is echoed ("= ฿7,000.50" for 7000.5 too), so the person sees the figure that will be
  // used - but not a zero: under every empty line of a payslip "= ฿0" was only noise.
  const understood = text !== "" && parsed.error === null && Number(parsed.value) > 0;
  return (
    <>
      <input
        {...rest}
        type="text"
        inputMode="decimal"
        value={text}
        title={parsed.error ?? rest.title}
        aria-invalid={parsed.error ? true : undefined}
        onChange={(e) => {
          const next = strict ? e.target.value : typingMoneyText(e.target.value);
          setText(next);
          onValueChange(parse(next).value);
        }}
        onBlur={(e) => {
          if (parsed.error === null) setText(parsed.value);
          onBlur?.(e);
        }}
        className={className}
      />
      {/* The line is always there (empty when there is nothing to say): a hint that appeared and went away moved the
          button below it between the press and the release of a click. */}
      {showHint && (
        <span className={`block text-xs mt-1 min-h-[1rem] leading-4 ${parsed.error ? "text-coral" : "text-cream/60"}`} aria-live="polite">
          {parsed.error ?? (understood ? `= ${formatBaht(parsed.value)}` : "")}
        </span>
      )}
    </>
  );
}
