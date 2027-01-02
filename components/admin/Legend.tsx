// What the colours and marks of a grid, map or table mean: a swatch beside plain words, never the palette's own names.
// `swatch` is the classes of the small square (the same ones the thing itself is drawn with).
type LegendItem = { swatch: string; label: React.ReactNode; dot?: boolean };

export default function Legend({ items, className = "", label = "Legend" }: { items: LegendItem[]; className?: string; label?: string }) {
  return (
    <ul className={`flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-cream/70 ${className}`} aria-label={label}>
      {items.map((item, i) => (
        <li key={i} className="flex items-center gap-2">
          <span aria-hidden="true" className={`inline-block shrink-0 ${item.dot ? "w-2.5 h-2.5 rounded-full" : "w-4 h-4 rounded"} ${item.swatch}`} />
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}
