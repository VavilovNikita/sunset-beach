"use client";

import { useEffect, useRef, useState } from "react";
import { loadCurrentShift } from "@/lib/currentShift";
import { fetchCurrentShift, fetchShift } from "@/lib/pos/shiftsClient";
import { usePolling } from "@/lib/usePolling";
import type { ShiftSummary } from "@/lib/posTypes";

// The caller's own shift, for both shift screens (/pos/shifts and /admin/pos/shifts). /shifts/current works from any
// device under the same account, so no shift id is kept on the client.
//
// Each request is numbered and only the newest may change the screen: React may run the first load twice, and the
// 20-second tick must not let an older answer land after a newer one. A tick that fails leaves the shift on screen
// as it is; with nothing on screen yet it is `failed` (see lib/currentShift.ts) and the tick goes on trying.
export function useCurrentShift() {
  const [shift, setShift] = useState<ShiftSummary | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  const shown = useRef<ShiftSummary | null>(null);

  function put(next: ShiftSummary | null) {
    shown.current = next;
    setShift(next);
    setStatus("ready");
    setError(null);
  }

  function fail(message: string) {
    setStatus("failed");
    setError(message);
  }

  async function reload() {
    const id = ++requestId.current;
    const result = await loadCurrentShift(fetchCurrentShift, fetchShift);
    if (requestId.current !== id) return;
    if (result.state === "open") put(result.shift);
    else if (result.state === "none") put(null);
    else if (shown.current === null) fail(result.error);
  }

  // The shift just opened or closed, read back with its totals (POST answers without them).
  async function show(shiftId: string) {
    const id = ++requestId.current;
    const full = await fetchShift(shiftId);
    if (requestId.current !== id) return;
    if (full.ok) {
      put(full.data);
      return;
    }
    shown.current = null;
    setShift(null);
    fail(full.error);
  }

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  usePolling(reload, 20000, shift?.status === "OPEN" || status === "failed");

  return { shift, status, error, reload, show };
}
