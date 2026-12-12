"use client";

import { useState, type InputHTMLAttributes } from "react";
import { formatBaht } from "@/lib/money";
import { parseMoneyInput, typingMoneyText } from "@/lib/moneyInput";

// An amount of money typed by a person. The text in the box is theirs and is not rewritten while they type (no
// jumping cursor); the parent gets the figure the text means (`parseMoneyInput`, so "12,345.50" is 12345.50) on every
// keystroke, and the box says under itself how it was understood - or why it cannot be. On leaving the box, a
// figure that reads cleanly is shown in its plain form.
type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "inputMode"> & {
  value: string;
  onValueChange: (value: string) => void;
  // false for a cramped cell that has room for no line under it; the error still shows as the box's title.
  showHint?: boolean;
};

export default function MoneyField({ value, onValueChange, showHint = true, onBlur, className, ...rest }: Props) {
  const [text, setText] = useState(value);
  // The parent changed the figure on its own (a reset, a balance that moved): the box follows it.
  if (parseMoneyInput(text).value !== value) setText(value);
  const parsed = parseMoneyInput(text);
  const differs = text !== "" && parsed.value !== text && parsed.error === null && /\d/.test(parsed.value);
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
          const next = typingMoneyText(e.target.value);
          setText(next);
          onValueChange(parseMoneyInput(next).value);
        }}
        onBlur={(e) => {
          if (parsed.error === null) setText(parsed.value);
          onBlur?.(e);
        }}
        className={className}
      />
      {showHint && parsed.error && <span className="block text-xs text-coral mt-1">{parsed.error}</span>}
      {showHint && !parsed.error && differs && (
        <span className="block text-xs text-cream/60 mt-1">= {formatBaht(parsed.value)}</span>
      )}
    </>
  );
}
