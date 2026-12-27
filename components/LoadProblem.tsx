// A page whose side data (a list its form needs, a label) could not be loaded says which, above the part that is
// missing it - an empty list drawn without a word reads as "there are none".
export default function LoadProblem({ what, hint }: { what: (string | false | null)[]; hint: string }) {
  const missing = what.filter((w): w is string => Boolean(w));
  if (missing.length === 0) return null;
  const list = missing.length === 1 ? missing[0] : `${missing.slice(0, -1).join(", ")} and ${missing[missing.length - 1]}`;
  return (
    <p role="alert" className="mb-4 max-w-2xl text-sm text-coral bg-coral/10 border border-coral/30 rounded-lg px-4 py-3">
      Couldn&rsquo;t load {list}. {hint}
    </p>
  );
}
