"use client";

import MoneyField from "@/components/MoneyField";
import { moneyProblem } from "@/lib/moneyInput";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ADMIN_API_URL } from "@/lib/backend";
import { adminRequest, adminJsonInit } from "@/lib/adminFetch";
import { usePolling } from "@/lib/usePolling";
import { DiscrepancyBlock, ShiftCloseFields, useShiftClose } from "@/components/admin/pos/shiftClose";
import StatCard from "@/components/admin/StatCard";
import { isLongOpenShift, reconcileCash, shiftOpeningFacts } from "@/lib/shiftReconciliation";
import { longOpenLabel } from "@/lib/posOrders";
import type { ShiftSummary } from "@/lib/posTypes";
import { formatBaht } from "@/lib/money";

// Who opened this drawer, when, and with how much - the float is what the close is reconciled
// against, so it has to be visible for the whole shift, not only in the form that set it.
function OpeningFacts({ shift }: { shift: ShiftSummary }) {
  const facts = shiftOpeningFacts(shift);
  return (
    <dl className="grid sm:grid-cols-3 gap-x-6 gap-y-2 text-sm bg-ink2/40 border border-cream/10 rounded-xl px-5 py-3 mb-6">
      <div>
        <dt className="eyebrow text-cream/50">Opened by</dt>
        <dd className="text-cream truncate">{facts.openedBy}</dd>
      </div>
      <div>
        <dt className="eyebrow text-cream/50">Opened at</dt>
        <dd className="text-cream">{facts.openedAt}</dd>
      </div>
      <div>
        <dt className="eyebrow text-cream/50">Opening cash float</dt>
        <dd className="text-cream">{facts.openingFloat}</dd>
      </div>
      {isLongOpenShift(shift, new Date()) && (
        <p className="sm:col-span-3 text-amber-400">
          {longOpenLabel(shift.openedAt, new Date()).replace("Open", "Shift open")} — longer than a day. Count the drawer and close it.
        </p>
      )}
    </dl>
  );
}

export default function ShiftPanel({ canExport }: { canExport: boolean }) {
  // The notice above this panel (LongOpenShiftNotice) is drawn by the server from who has a shift open, so the
  // page is read again after opening or closing one.
  const router = useRouter();
  const [shift, setShift] = useState<ShiftSummary | null>(null);
  const [checked, setChecked] = useState(false);
  const [openingFloat, setOpeningFloat] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The close response's warning: other staff's open orders that were left open.
  const [closeWarning, setCloseWarning] = useState<string | null>(null);

  // /shifts/current works from any device under the same account — no more
  // reason to track a shift id client-side.
  //
  // React (Strict Mode in dev, but the same shape can happen from a real double-navigation)
  // mounts this component and runs its effects twice - two concurrent GET /shifts/current calls
  // race, and without a guard the response that resolves *second* could be the stale one,
  // landing after the real answer - or, worse, arrive so out of order that `checked` never
  // actually gets set from the call that mattered, leaving the screen on "Loading…"
  // indefinitely. Each call stamps the request counter and only applies its result if nothing
  // newer has started since - the standard "latest request wins" fix; it also protects the 20s
  // polling tick against an old response arriving after a newer one already updated the screen.
  const requestIdRef = useRef(0);

  async function refetchCurrent() {
    const requestId = ++requestIdRef.current;
    const result = await adminRequest<ShiftSummary>("/shifts/current", undefined, "");
    if (requestIdRef.current !== requestId) return;
    if (result.status === 404) {
      setShift(null);
      setChecked(true);
      return;
    }
    if (!result.ok) {
      setChecked(true);
      return;
    }
    const full = await adminRequest<ShiftSummary>(`/shifts/${result.data.id}`, undefined, "");
    if (requestIdRef.current !== requestId) return;
    setShift(full.ok ? full.data : result.data);
    setChecked(true);
  }

  useEffect(() => {
    refetchCurrent();
  }, []);

  usePolling(refetchCurrent, 20000, shift?.status === "OPEN");
  const close = useShiftClose(shift, async ({ id, warning }) => {
    setCloseWarning(warning);
    // POST .../close returns a plain Shift, not a ShiftSummary — no `totals`,
    // which the stat cards below render unconditionally. Same shape gap as
    // /shifts/current, fixed the same way: fetch the full summary before
    // rendering it.
    const full = await adminRequest<ShiftSummary>(`/shifts/${id}`, undefined, "");
    if (full.ok) setShift(full.data);
    else await refetchCurrent();
    router.refresh();
  });

  const openBlocked = moneyProblem([openingFloat]);

  async function handleOpen(e: React.FormEvent) {
    e.preventDefault();
    if (openBlocked) return;
    setSubmitting(true);
    setError(null);

    const result = await adminRequest<ShiftSummary>(
      "/shifts/open",
      adminJsonInit("POST", { openingCashFloat: openingFloat ? Number(openingFloat) : undefined }),
      "Could not open shift."
    );

    setSubmitting(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }
    const full = await adminRequest<ShiftSummary>(`/shifts/${result.data.id}`, undefined, "");
    setShift(full.ok ? full.data : result.data);
    router.refresh();
  }

  if (!checked) {
    return <p className="text-sm text-cream/50">Loading…</p>;
  }

  if (!shift) {
    return (
      <form onSubmit={handleOpen} className="max-w-md space-y-4 bg-ink2/40 border border-cream/10 rounded-xl p-5">
        <p className="eyebrow text-cream/60">Open a shift</p>
        <div>
          <label className="eyebrow text-cream/60 block mb-1">Opening cash float (฿)</label>
          <MoneyField
            value={openingFloat}
            onValueChange={setOpeningFloat}
            className="w-full bg-transparent border-b border-cream/25 py-2 text-cream text-sm focus:outline-none focus:border-coral"
          />
          <p className="text-xs text-cream/40 mt-1">Cash in the drawer before the first sale — the close is counted against it.</p>
        </div>
        {error && <p className="text-sm text-coral">{error}</p>}
        {openBlocked && <p className="text-sm text-coral" role="alert">{openBlocked}</p>}
        <button
          type="submit"
          disabled={submitting || openBlocked !== null}
          className="w-full rounded-full bg-coral hover:bg-coraldeep transition-colors py-2.5 text-sm font-medium disabled:opacity-60"
        >
          {submitting ? "Opening…" : "Open shift"}
        </button>
      </form>
    );
  }

  const reconciled = reconcileCash(shift, close.counted);

  return (
    <div className="max-w-2xl">
      <OpeningFacts shift={shift} />
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
        <StatCard label="Cash" value={`${formatBaht(shift.totals.cash)}`} />
        <StatCard label="Card" value={`${formatBaht(shift.totals.card)}`} />
        <StatCard label="Room charge" value={`${formatBaht(shift.totals.roomCharge)}`} />
        <StatCard label="Payments" value={String(shift.totals.paymentCount)} />
        {/* Cash taken at reception against a booking's folio - in the drawer, so in expected cash. */}
        {Number(shift.totals.folioCash ?? 0) > 0 && (
          <StatCard label="Folio cash (reception)" value={`${formatBaht(shift.totals.folioCash)}`} />
        )}
      </div>

      {/* /admin/pos/orders (like GET /shifts itself) is MANAGER+ - canExport already carries
          exactly that check, reused here rather than showing a CASHIER a link that 403s. */}
      {canExport && (
        <Link
          href={`/admin/pos/orders?shiftId=${shift.id}`}
          className="block text-sm text-sea hover:text-coral transition-colors underline underline-offset-4 mb-8"
        >
          Orders in this shift →
        </Link>
      )}

      {shift.status === "OPEN" ? (
        // Deliberately no "will be recorded as" confirm step before this money-affecting submit -
        // see PosAttributedConfirm.tsx (this screen is reached from the same till-bound context as the
        // desktop order ticket, not a handed-around phone).
        <form
          onSubmit={(e) => {
            e.preventDefault();
            close.submit();
          }}
          className="space-y-4 bg-ink2/40 border border-cream/10 rounded-xl p-5"
        >
          <p className="eyebrow text-cream/60">Close shift</p>
          <ShiftCloseFields shift={shift} close={close} />
          <button
            type="submit"
            disabled={close.submitting || close.closeBlocked || close.moneyBlocked !== null}
            className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-6 py-2.5 text-sm font-medium disabled:opacity-60"
          >
            {close.submitting ? "Closing…" : "Close shift"}
          </button>
          {close.moneyBlocked && <p className="text-sm text-coral" role="alert">{close.moneyBlocked}</p>}
        </form>
      ) : (
        <div className="space-y-3">
          {closeWarning && <p className="text-sm text-amber-400 bg-amber-400/10 border border-amber-400/30 rounded-lg px-3 py-2">{closeWarning}</p>}
          <p className="text-sm text-cream/50">
            Shift closed.
            {canExport && (
              <>
                {" "}
                <a
                  href={`${ADMIN_API_URL}/shifts/${shift.id}/export`}
                  className="text-sea hover:text-coral transition-colors underline underline-offset-4"
                >
                  Export CSV
                </a>
              </>
            )}
          </p>
          <DiscrepancyBlock {...reconciled} />
        </div>
      )}
    </div>
  );
}
