// Money typed into a form field. A browser's own <input type="number"> prints and parses decimals in the
// browser's locale ("7000,00" in a Russian one), which does not match the rest of the interface (and the API) -
// so amounts are plain text fields (components/MoneyField.tsx). What a field shows is never rewritten while it is
// being typed; the figure the form uses is `parseMoneyInput(text).value`, and the field says under itself how it
// was understood.
//
// The comma, in one place:
//  - a point anywhere in the text: every comma is a thousands separator ("12,345.50" = 12345.50);
//  - no point, a comma followed by exactly three digits: thousands ("12,345" = 12345, "1,234,567" = 1234567);
//  - no point, one comma followed by one or two digits: the decimal separator ("7000,5", "7000,50");
//  - more than two digits after the decimal separator is not cut off: the value is kept as typed and `error` says so.
// Several commas with no point are all thousands separators (an odd grouping like "1,23,456" reads as 123456).

type MoneyParse = { value: string; error: string | null };

export const MONEY_DECIMALS_ERROR = "At most 2 decimals (satang).";

export function parseMoneyInput(raw: string): MoneyParse {
  const cleaned = raw.replace(/[^0-9.,]/g, "");
  let text: string;
  const dot = cleaned.indexOf(".");
  if (dot !== -1) {
    // One decimal point only; anything after a second one is dropped.
    const noCommas = cleaned.replace(/,/g, "");
    const first = noCommas.indexOf(".");
    text = noCommas.slice(0, first + 1) + noCommas.slice(first + 1).replace(/\./g, "");
  } else {
    const parts = cleaned.split(",");
    if (parts.length === 1) {
      text = cleaned;
    } else if (parts.length === 2 && parts[1].length !== 3) {
      text = `${parts[0]}.${parts[1]}`;
    } else {
      text = parts.join("");
    }
  }
  const decimals = text.includes(".") ? text.length - text.indexOf(".") - 1 : 0;
  return { value: text, error: decimals > 2 ? MONEY_DECIMALS_ERROR : null };
}

// The figure a form takes from a typed text. Kept under its old name: every submit and comparison already calls it.
export function normalizeMoneyInput(raw: string): string {
  return parseMoneyInput(raw).value;
}

// What a field accepts while it is typed in: digits, point and comma (spaces are dropped; the text is otherwise as typed).
export function typingMoneyText(raw: string): string {
  return raw.replace(/[^0-9.,]/g, "");
}

// The strict reading, for amounts where a dropped character would change what a person is paid (payslips): a minus, a
// letter or a second decimal point is an error at the field, and the value stays as typed so that no form can send the
// figure without it. Spaces and the baht sign are decoration and are not errors.
export const MONEY_CHARACTERS_ERROR = "Digits only: no minus sign, no letters.";

export function parseStrictMoneyInput(raw: string): MoneyParse {
  const text = raw.replace(/[\s\u200b\u2060\ufeff฿]/g, "");
  if (/[^0-9.,]/.test(text) || (text.match(/\./g) ?? []).length > 1) return { value: text, error: MONEY_CHARACTERS_ERROR };
  return parseMoneyInput(text);
}

export const STRICT_MONEY_FIX_FIRST = "Fix the highlighted amount first.";

export function strictMoneyProblem(values: ReadonlyArray<string | null | undefined>): string | null {
  return values.some((v) => !!v && parseStrictMoneyInput(v).error !== null) ? STRICT_MONEY_FIX_FIRST : null;
}

// The sentence beside a form's submit button while any of its money fields cannot be sent, or null. A form disables its
// button on it: the field's own error stays under the field, this says why the button is off. `values` are the form's
// money strings as it holds them (the figure `parseMoneyInput` gave, which keeps an excess decimal rather than cut it).
export const MONEY_FIX_FIRST = "Fix the highlighted amount first: at most 2 decimals.";

export function moneyProblem(values: ReadonlyArray<string | null | undefined>): string | null {
  return values.some((v) => !!v && parseMoneyInput(v).error !== null) ? MONEY_FIX_FIRST : null;
}
