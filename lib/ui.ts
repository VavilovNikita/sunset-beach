// Shared looks for the two ways of choosing what a page shows. Coral stays for actions and for what needs a person.

// A page's sections (Roster, Reports, Payslips, a settings document): a row of TAB_ROW with a line under the open one.
export const TAB_ROW = "flex overflow-x-auto sm:overflow-visible sm:flex-wrap gap-x-1 border-b border-cream/10 mb-6";

export function tabClass(active: boolean): string {
  return `shrink-0 whitespace-nowrap inline-flex items-center min-h-[44px] px-3 lg:px-4 text-sm border-b-2 sm:-mb-px transition-colors ${
    active ? "border-coral text-cream" : "border-transparent text-cream/60 hover:text-cream"
  }`;
}

// A filter of the list below it.
export function pillClass(active: boolean): string {
  return `rounded-full border px-4 py-2 text-sm transition-colors ${
    active ? "border-cream bg-cream text-ink font-medium" : "border-cream/20 text-cream/70 hover:text-cream hover:border-cream/40"
  }`;
}
