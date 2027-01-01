// What marking a no-show does, in the three places that ask (Today, the booking page, the night audit).
export default function NoShowExplanation() {
  return (
    <p className="text-sm text-cream/60">
      The room is no longer owed for this stay. The booking&rsquo;s dates don&rsquo;t change and its nights are not released - cancel the
      booking to sell them. If the guest comes after all, use Undo no-show on the booking page before the stay is over.
    </p>
  );
}
