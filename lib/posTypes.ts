// Mirrors the JSON shapes returned by the Java API's POS module (menu,
// tables, orders, shifts, payments) — checked against the finalized backend
// contract. Same Decimal convention as lib/types.ts, but note the direction
// matters here: response fields (MenuItem.price, Order.total, etc.) are
// strings; the matching *Input request bodies take plain numbers.
export type Zone = "RESTAURANT" | "BAR" | "SPA" | "POOL" | "ROOM_SERVICE";

// How a table is drawn on its floor plan (TableFloorPlan.tsx). Display only.
export type TableShape = "ROUND" | "SQUARE" | "RECTANGLE";
export type OrderStatus = "OPEN" | "SENT" | "PAID" | "CANCELLED";
export type PaymentMethod = "CASH" | "CARD" | "ROOM_CHARGE" | "OTHER";

// Where a MenuItem's kitchen/bar ticket prints — independent of `category`,
// which is a free-text display grouping for the menu itself (e.g. "Mains",
// "Cocktails") and has no effect on print routing. SPA isn't a real ticket
// printer department — a treatment item never generates a kitchen/bar ticket
// at all (see OrderPrintingService); the guest's receipt still prints
// normally, since that's a separate print path keyed off the order.
export type MenuDepartment = "KITCHEN" | "BAR" | "SPA";

export type MenuItem = {
  id: string;
  name: string;
  description: string;
  category: string;
  department: MenuDepartment;
  price: string;
  isAvailable: boolean;
  // Minutes a scheduled treatment takes - null for every ordinary food/drink item. Frozen onto
  // SpaAppointment.durationMinutes at creation, not read live afterward - see that field.
  durationMinutes: number | null;
  // The item's photo (/uploads/menu/{id}/...) and where it comes from. Absent - not null - when there is none;
  // a photo of the hotel's own has no credit/licence/source.
  imagePath?: string | null;
  imageCredit?: string | null;
  imageLicense?: string | null;
  imageSourceUrl?: string | null;
  createdAt: string;
};

export type MenuItemInput = {
  name: string;
  // Optional - the POS never shows it; omitted or blank is stored as "".
  description?: string;
  category: string;
  department?: MenuDepartment;
  price: number;
  isAvailable?: boolean;
  durationMinutes?: number | null;
};

// What a Printer receives. KITCHEN/BAR get routed kitchen/bar tickets (split
// from order line items by MenuItem.department); CASHIER gets pre-bills,
// guest receipts, and shift Z-reports — nothing routed by menu department
// ever goes there. Not the same enum as MenuDepartment.
export type PrinterDepartment = "KITCHEN" | "BAR" | "CASHIER";

export type PrinterCodepage = "PC437" | "TIS620";

export type Printer = {
  id: string;
  name: string;
  department: PrinterDepartment;
  host: string;
  port: number;
  codepage: PrinterCodepage;
  isActive: boolean;
  createdAt: string;
  // From the print queue, not a heartbeat (nothing polls an idle printer): when it last took a
  // job, and when an attempt to it last failed (dismissed jobs left out). Absent = never.
  // lib/printerHealth.ts turns the pair into the online/offline indicator.
  lastSentAt?: string | null;
  lastFailedAt?: string | null;
};

export type PrinterInput = {
  name: string;
  department: PrinterDepartment;
  host: string;
  port?: number;
  codepage?: PrinterCodepage;
  isActive?: boolean;
};

export type PrintDocumentType = "KITCHEN_TICKET" | "BAR_TICKET" | "PREBILL" | "GUEST_RECEIPT" | "Z_REPORT" | "TEST_PAGE";
export type PrintJobStatus = "PENDING" | "SENT" | "FAILED";

export type PrintJob = {
  id: string;
  printerId: string;
  documentType: PrintDocumentType;
  summary: string;
  status: PrintJobStatus;
  attempts: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
  // When the printer was last tried; absent while no attempt has been made.
  lastAttemptAt?: string;
  // Set once this FAILED job is closed as not-actionable (POST /print-jobs/dismiss) - dismiss
  // never changes `status`, it only stops the job counting toward the default list/badge/banner
  // (GET /print-jobs excludes dismissed jobs unless includeDismissed=true).
  dismissedAt: string | null;
  dismissedByUserId: string | null;
  dismissNote: string | null;
};

// Body of POST /print-jobs/dismiss - bulk (a single job is just an array of one). All-or-nothing:
// every id must exist, be visible to the caller's role, be currently FAILED, and not already
// dismissed, or the whole call is rejected.
export type DismissPrintJobsInput = {
  ids: string[];
  note?: string;
};

// Result of an on-demand print action (test print, pre-bill) that may
// legitimately have nothing to print to — `attempted: false` means there was
// no active printer configured for the target department, not an error.
export type PrintAttemptResult = {
  attempted: boolean;
  job: PrintJob | null;
};

export type Table = {
  id: string;
  zone: Zone;
  label: string;
  capacity: number;
  shape: TableShape;
  isActive: boolean;
  // Normalized (0..1) position on a floor-plan image, set via PATCH /tables/positions - same
  // convention as RoomUnit.positionX/Y. Which plan follows from `zone`: SPA tables on the spa map,
  // every other zone on the restaurant map. Both null = not placed yet.
  positionX: number | null;
  positionY: number | null;
};

export type TableInput = {
  zone: Zone;
  label: string;
  capacity: number;
  // Full replacement: omitted means ROUND.
  shape?: TableShape;
  isActive?: boolean;
};

// Body of one entry in PATCH /tables/positions - mirrors RoomUnitPositionInput exactly.
export type TablePositionInput = {
  tableId: string;
  positionX: number | null;
  positionY: number | null;
};

// The spa's own floor-plan background image metadata (GET /spa-map) - mirrors
// lib/types.ts's PropertyMap in shape/purpose, but carries no table list of its own: SPA-zone
// tables (placed via PATCH /tables/positions). imageUpdatedAt exists only so the frontend can
// cache-bust GET /spa-map/image with a ?v= param, same convention as PropertyMap.imageUpdatedAt.
// GET /restaurant-map - the restaurant's floor plan (see RestaurantMap in openapi.yaml). Every
// non-SPA table, placed or not, active or not, with the ids of its OPEN/SENT orders - the same
// set the POS board treats as "occupied" (more than one is possible).
export type RestaurantMapTable = {
  tableId: string;
  label: string;
  zone: Zone;
  capacity: number;
  shape: TableShape;
  isActive: boolean;
  positionX: number | null;
  positionY: number | null;
  openOrderIds: string[];
};

export type RestaurantMap = {
  imagePath: string | null;
  imageUpdatedAt: string | null;
  tables: RestaurantMapTable[];
};

export type SpaMap = {
  imagePath: string | null;
  imageUpdatedAt: string | null;
  tables: SpaMapTable[];
};

// A summary of one of today's appointments on a SpaMapTable, for the map's own detail panel -
// every status, not just BOOKED/COMPLETED (a cancelled/no-show slot is still part of the day's
// own story). No id-level editing here - just enough to list and link out to the real schedule.
type SpaMapTableAppointment = {
  id: string;
  startTime: string;
  durationMinutes: number;
  status: SpaAppointmentStatus;
  guestName: string;
  treatmentNames: string[];
};

// One SPA-zone table on the map (GET /spa-map), enriched with today's occupancy - the same kind
// of enrichment PropertyMapUnit does for a room unit, computed the same way: one batched read
// (SpaAppointmentService#getSchedule for today), not a query per table. busy and
// nextAppointmentStartTime are two sides of one axis - occupied by a BOOKED/COMPLETED appointment
// covering this exact moment, or free (with nextAppointmentStartTime naming when that changes, or
// null for the rest of the day). isActive is a third, independent fact, exactly like
// PropertyMapUnit.isActive - a deactivated table is still listed here, dimmed, never excluded,
// and its busy/nextAppointmentStartTime/appointments stay the real values.
export type SpaMapTable = {
  tableId: string;
  label: string;
  capacity: number;
  shape: TableShape;
  isActive: boolean;
  positionX: number | null;
  positionY: number | null;
  busy: boolean;
  nextAppointmentStartTime: string | null;
  appointments: SpaMapTableAppointment[];
};

// No denormalized menu item name — items only carry menuItemId. Consumers
// resolve names from a MenuItem[] they already fetched (see OrderTicket's
// menuById map) rather than re-fetching per item.
export type OrderItem = {
  id: string;
  orderId: string;
  menuItemId: string;
  quantity: number;
  unitPrice: string;
  note: string | null;
  createdAt: string;
  // Set the moment this line went out on a printed kitchen/bar ticket (the original send, or a
  // later re-order print) — regardless of whether the print itself reached the printer. A
  // repeated POST /orders/{id}/items only merges into an existing line when this is still null;
  // once set, a matching add becomes its own new (unsent) line instead.
  sentAt: string | null;
};

// A quantity taken off a line after it was sent (POST /orders/{id}/items/{itemId}/void, MANAGER+).
// Never part of Order.items or Order.total - kept so the ticket shows what was voided, by whom, why.
type OrderItemVoid = {
  id: string;
  menuItemId: string;
  quantity: number;
  unitPrice: string;
  note: string | null;
  sentAt: string | null;
  reason: string;
  voidedByUserId: string;
  voidedByEmail: string;
  voidedByName?: string;
  voidedAt: string;
};

export type OrderItemVoidInput = {
  // Omitted voids the whole line.
  quantity?: number;
  reason: string;
};

// Which date GET /orders' from/to filter on: OPENED is Order.createdAt (the default), CLOSED is
// Order.closedAt (paid or cancelled).
export type OrderDateBasis = "OPENED" | "CLOSED";

export type OrderItemInput = {
  menuItemId: string;
  quantity: number;
  note?: string | null;
};

// Both GET /orders and GET /orders/{id} always include items[] — there's no
// lighter-weight list shape, so a single Order type covers both.
export type Order = {
  id: string;
  // Human-readable receipt number - one ever-increasing sequence, printed on tickets and receipts.
  // Shown next to the id, never instead of it (lib/posOrders.ts#orderNumberLabel).
  number: number;
  // When the order was paid or cancelled; null while OPEN/SENT.
  closedAt: string | null;
  // The spa appointment this order bills, or null - marks a spa ticket in the open-tickets lists.
  spaAppointmentId: string | null;
  // The room a table-less order is for (room service, a spa bill): where the guest is. Absent for a table or a takeaway.
  roomLabel?: string | null;
  // Only on the answer to a send/add/void/cancel/close: the server's sentence when a station has no active printer
  // and so got no ticket. Never on a read.
  printWarning?: string | null;
  // Voided-after-sending lines - never in items or total.
  voids: OrderItemVoid[];
  tableId: string | null;
  bookingId: string | null;
  guestName: string | null;
  status: OrderStatus;
  openedByUserId: string;
  // Denormalized the same way ShiftListItem.openedByEmail is — a MANAGER building a staff
  // filter can't fall back to GET /users (ADMIN-only).
  openedByEmail: string;
  // The person's name; absent when the account has none (then the email is shown). lib/staffName.ts.
  openedByName?: string;
  total: string;
  note: string | null;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
  // null until the order is PAID; set once and never changed after that. See the field's
  // openapi.yaml doc for why it's on Order at all (there's no way to fetch a Payment by orderId).
  paymentMethod: PaymentMethod | null;
  // Generated once, server-side, for every order — the dine-in QR ordering token (see
  // lib/guestOrderTypes.ts). null only for an order created before this field existed. Never
  // sent anywhere by this app except into the URL PrintQrButton encodes into the printed QR
  // code itself.
  guestAccessToken: string | null;
};

export type OrderCreateInput = {
  tableId?: string;
  bookingId?: string;
  guestName?: string;
  // When set, this order becomes SpaAppointment.orderId for that appointment - the one way a
  // treatment's charge gets linked (see that field). An id that doesn't resolve to a real
  // appointment is silently ignored; order creation is never blocked by this.
  spaAppointmentId?: string;
  // Lines added in the same transaction - the POS sends the first line here, so a table's order
  // only comes into existence with something on it (see lib/posDraftOrder.ts).
  items?: OrderItemInput[];
};

// No `amount` — the server always charges order.total itself; partial
// payment isn't supported. The response Order is the source of truth for
// how much was actually charged (see OrderTicket's lastPayment).
export type CloseOrderInput = {
  method: PaymentMethod;
  bookingId?: string;
  // CASH only: what the guest handed over, from the cash dialog. Checked (>= total) and recorded
  // in the audit log by the server, never charged - the payment is always order.total.
  amountTendered?: string;
  // The total that was on screen when the close was confirmed. Never what is charged: when the order
  // costs something else by then the server charges nothing and answers 409 with both sums.
  expectedTotal: string;
};

export type Shift = {
  id: string;
  openedByUserId: string;
  openedAt: string;
  closedByUserId: string | null;
  closedAt: string | null;
  openingCashFloat: string | null;
  closingCashCounted: string | null;
  status: "OPEN" | "CLOSED";
  notes: string | null;
  // Only on the response to closing a shift: other staff's open orders were left open (they don't
  // block a close). Absent otherwise.
  warning?: string;
};

type ShiftTotals = {
  cash: string;
  card: string;
  roomCharge: string;
  other: string;
  paymentCount: number;
  // Folio payments taken at reception during this shift (FolioPayment.shiftId) - on shift reads
  // only, absent from GET /payments/summary. folioCash is in the drawer, so it's in expected cash.
  folioCash?: string;
  folioCard?: string;
  folioOther?: string;
};

// openedByEmail/closedByEmail: who opened/closed the drawer, resolved server-side (a CASHIER
// can't look the ids up through GET /users). closedByEmail is absent while the shift is open.
// expectedCash: float + the shift's cash, orders' and bookings' alike; discrepancy is absent while nothing was counted.
export type ShiftSummary = Shift & {
  totals: ShiftTotals;
  expectedCash: string;
  discrepancy?: string;
  openedByEmail?: string | null;
  closedByEmail?: string | null;
  openedByName?: string;
  closedByName?: string;
};

export type ShiftOpenInput = { openingCashFloat?: number };
export type ShiftCloseInput = { closingCashCounted?: number; notes?: string };

// One row of GET /shifts (MANAGER+), the same reconciliation figures as ShiftSummary's.
export type ShiftListItem = {
  id: string;
  openedByUserId: string;
  openedByEmail: string;
  openedAt: string;
  closedByUserId: string | null;
  closedByEmail: string | null;
  closedAt: string | null;
  openingCashFloat: string | null;
  closingCashCounted: string | null;
  status: "OPEN" | "CLOSED";
  totals: ShiftTotals;
  expectedCash: string;
  discrepancy: string | null;
  // The person's name (their email when the account has none); closedByName is absent while the shift is open.
  openedByName?: string;
  closedByName?: string;
  // A closed shift whose drawer was never counted: nothing to reconcile, which is not the same as a counted drawer that matched.
  cashNotCounted?: boolean;
};

// POST /orders/{id}/close creates this server-side, but the endpoint returns
// the updated Order, not the Payment itself — nothing in this codebase reads
// this type by fetching it; it exists for documentation of the shape that
// exists on the backend. See OrderTicket's lastPayment for how the UI shows
// "paid via X, ฿Y" without it (sourced from what the form just sent).
export type Payment = {
  id: string;
  orderId: string;
  method: PaymentMethod;
  amount: string;
  bookingId: string | null;
  recordedByUserId: string;
  shiftId: string;
  createdAt: string;
};

export type BookingPosOrder = {
  orderId: string;
  // Order.number - the number printed on the receipt ("#1234").
  orderNumber: number;
  amount: string;
  paidAt: string;
  items: { name: string; quantity: number }[];
};

// GET /bookings/{id}/folio — what the stay was charged, what was collected, and what is still
// owed (the backend's BookingFolio; computed server-side, never summed here). balanceDue is THE
// "how much to collect" figure — the same number check-out, the Today board and the property map
// show as outstandingBalance. Charged: roomTotal (nights stayed) + earlyDepartureFee +
// roomChargesGross = folioTotal (a CANCELLED booking's room doesn't count). Collected: paidTotal
// (folio payments, applied to POS charges first) + settledOutside (the rest of the room on a
// booking marked PAID by hand - OTA/bank transfer). roomChargesTotal is the POS charges still
// uncollected. creditBalance is money taken beyond what was charged (a stay shortened after it
// was paid, the deposit of a cancelled booking) - what an administrator can refund (FolioRefundInput).
export type Folio = {
  roomTotal: string;
  earlyDepartureFee: string;
  roomChargesGross: string;
  roomChargesTotal: string;
  folioTotal: string;
  paidTotal: string;
  settledOutside: string;
  balanceDue: string;
  // What a change into PAID must be paid with (BookingStatusInput.payment): the balance as if the
  // booking were not yet paid and not cancelled. Equals balanceDue for a NEW/CONFIRMED booking.
  amountToMarkPaid: string;
  creditBalance: string;
  // The nights a checked-in guest stayed past checkOut, charged to the booking (the server's OverstayChargeService):
  // already inside folioTotal and balanceDue - shown as their own line, never added here.
  overstayNights: number;
  // True when tonight's night is among overstayNights.
  overstayIncludesTonight: boolean;
  overstayTotal: string;
  roomChargeCount: number;
  // For the printed bill: the room as it counts in folioTotal (roomTotal + earlyDepartureFee, "0.00" when the room is
  // not owed - cancelled, no-show, nobody arrived), and the VAT already inside folioTotal with the rate it was taken at.
  roomCharged: string;
  vatRate: string;
  vatIncluded: string;
};

// Excludes ROOM_CHARGE — a room charge can't be settled by charging it to the room.
export type FolioPaymentMethod = "CASH" | "CARD" | "OTHER";

// Money actually collected against a booking's folio — room and POS charges alike (see Folio).
// shiftId is the recorder's open cash shift, if any: the payment counts in that shift's
// totals.folio* and its cash in the shift's expected cash. When a payment covers the room, the
// backend marks the booking PAID itself. Rows accumulate (a guest can pay part now, the rest
// later) and are never edited or deleted: a mistake is a CANCELLATION row, money given back a REFUND
// row, both with a signed amount (below zero for a refund and for a cancelled payment).
export type FolioPaymentKind = "PAYMENT" | "REFUND" | "CANCELLATION";

export type FolioPayment = {
  id: string;
  bookingId: string;
  kind: FolioPaymentKind;
  method: FolioPaymentMethod;
  amount: string;
  reason?: string | null;
  // On a CANCELLATION: the row it takes back.
  cancelsPaymentId?: string | null;
  cancelled?: boolean;
  recordedByUserId: string;
  shiftId?: string | null;
  createdAt: string;
};

// Body of POST /bookings/{id}/folio-payments. Rejected with a 409 if amount would exceed what's
// currently outstanding on the folio's room-charges portion — a fat-finger guard, not a
// restriction on partial payment.
export type FolioPaymentInput = {
  method: FolioPaymentMethod;
  amount: string;
};

// Body of POST /bookings/{id}/folio-refunds (ADMIN). expectedCredit is the Folio.creditBalance on screen: a
// 409 when the credit has changed, so the same refund sent again after a lost answer pays nothing twice.
export type FolioRefundInput = {
  method: FolioPaymentMethod;
  amount: string;
  reason: string;
  expectedCredit: string;
};

// GET /payments/summary?from&to — MANAGER+. grandTotal deliberately excludes
// totals.roomCharge: a room charge is money moved onto a booking's folio,
// not money collected yet, so folding it into "revenue" here would double
// count it against the room's own payment later. See lib/adminStats.ts for
// how the dashboard keeps this separate from room revenue instead of adding
// them together.
export type PaymentsSummary = {
  from: string;
  to: string;
  totals: {
    cash: string;
    card: string;
    roomCharge: string;
    other: string;
    paymentCount: number;
  };
  grandTotal: string;
  // Money recorded against bookings' folios in the same period (every method). The dashboard's room
  // revenue is this - recorded payments, never a booking's status.
  folioPaymentsTotal: string;
};

// Forward-only from BOOKED in practice: PATCH /spa-appointments/{id}/status accepts
// COMPLETED/CANCELLED/NO_SHOW as targets, never back to BOOKED, never between the three end
// states. Only a BOOKED appointment holds a slot - see SpaAppointment's own backend description.
export type SpaAppointmentStatus = "BOOKED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";

// One treatment on a SpaAppointment - a child row, not a quantity (the same treatment added
// twice is two rows). durationMinutes is frozen at add time from MenuItem.durationMinutes.
// currentPrice is deliberately NOT frozen - a live read of MenuItem.price at response time, same
// "denormalized, not frozen" convention treatmentName uses. Never authoritative for billing and
// never sent to any write endpoint - see the backend CLAUDE.md's Spa billing section for why a
// treatment's price is never frozen the way a room night's is.
export type SpaAppointmentTreatment = {
  id: string;
  treatmentMenuItemId: string;
  treatmentName: string;
  durationMinutes: number;
  currentPrice: string;
};

// A half-hour-grid treatment slot - occupies both a POS Table (SPA zone) and a therapist for
// [startTime, startTime + durationMinutes) on date. Always names a booking - hotel guests only,
// no walk-in path, no separate client record. guestName/tableLabel/therapistName are
// denormalized by the backend at read time, not stored - don't re-derive them here.
// date/startTime are plain date-only and local HH:mm strings - no time zone anywhere.
// therapistEmail is null for a no-login therapist (see UserCreateInput) - THERAPIST is an
// ordinary staff tag, unrelated to login, so therapistName is the field to display, never
// absent.
export type SpaAppointment = {
  id: string;
  bookingId: string;
  guestName: string;
  tableId: string;
  tableLabel: string;
  therapistUserId: string;
  therapistName: string;
  therapistEmail: string | null;
  // The physical room the guest is in on `date` (from the booking's segments, so a relocated
  // stay shows that day's room). Absent when the booking has no room unit assigned.
  roomUnitLabel?: string | null;
  // One row per treatment - always at least one, an appointment cannot exist with zero.
  treatments: SpaAppointmentTreatment[];
  date: string;
  startTime: string;
  // A maintained sum of treatments[].durationMinutes - kept as its own number so the two
  // exclusion constraints behind the double-booking guard keep reading one plain column.
  durationMinutes: number;
  status: SpaAppointmentStatus;
  // The POS order that charged this treatment, if any. A COMPLETED appointment with this still
  // null is a real, visible gap (a treatment settled another way, or one nobody rang up yet) -
  // the grid shows it plainly, it is never hidden or blocked.
  orderId: string | null;
  // Which of this appointment's treatments the linked order doesn't (yet) carry - only ever
  // non-empty once status is COMPLETED. A cancelled linked order counts as carrying nothing, so
  // every treatment shows as missing (a cancelled order bills nothing - see the backend
  // CLAUDE.md's Spa billing section).
  missingTreatmentNames: string[];
  // The number of a linked order that is already paid. Absent when none is. Cancelling the appointment leaves such an
  // order as it is - the money is given back there.
  paidOrderNumber?: number | null;
  // COMPLETED / NO_SHOW marked today, whose booking still stands: a manager may put it back to BOOKED. The server still
  // refuses when the slot has been taken since.
  mayReturnToBooked: boolean;
  createdByUserId: string;
  cancelledByUserId: string | null;
  cancelReason: string | null;
  createdAt: string;
  updatedAt: string;
};

// Body of POST /spa-appointments. treatmentMenuItemId must reference a SPA-department item with
// durationMinutes set - the appointment's first treatment; add more afterward with
// POST /spa-appointments/{id}/treatments. date outside the named booking's [checkIn, checkOut]
// (inclusive both ends - the guest is still in the hotel on the departure day) is a warning, not
// a rejection.
export type SpaAppointmentCreateInput = {
  bookingId: string;
  tableId: string;
  therapistUserId: string;
  treatmentMenuItemId: string;
  date: string;
  startTime: string;
};

// Body of POST /spa-appointments/{id}/treatments.
export type SpaAppointmentTreatmentCreateInput = {
  treatmentMenuItemId: string;
};

// Response of POST /spa-appointments. warning is set (creation still succeeds) when date falls
// outside the named booking's stay.
export type SpaAppointmentResult = {
  appointment: SpaAppointment;
  warning: string | null;
};

// Body of PATCH /spa-appointments/{id}/status. COMPLETED and NO_SHOW only once the appointment has started; BOOKED puts
// a completed or no-show one back (MANAGER+, see SpaAppointment.mayReturnToBooked). cancelReason is only meaningful (and only read) when status is CANCELLED.
export type SpaAppointmentStatusUpdateInput = {
  status: SpaAppointmentStatus;
  cancelReason?: string;
};

// Body of PATCH /spa-appointments/{id}/schedule - the drag-to-reschedule operation. Full
// replacement of all four fields, not a partial update (a drag always knows where it's dropping -
// see the endpoint's own backend description). durationMinutes is never sent - it stays frozen
// from creation, the appointment moves, it doesn't resize. Only legal while status is BOOKED.
export type SpaAppointmentScheduleInput = {
  tableId: string;
  therapistUserId: string;
  date: string;
  startTime: string;
};

// Body of POST /spa-appointments/{id}/swap-table - the drag-onto-another-appointment operation.
// The URL names the dragged appointment; this names the other side. Table only: date, startTime,
// therapistUserId, and durationMinutes never move on either side, which is what keeps this
// well-defined regardless of how long either treatment runs - see the endpoint's own backend
// description. Both appointments must be BOOKED.
export type SwapSpaAppointmentTableInput = {
  otherAppointmentId: string;
};

// Response of GET /spa-appointments?date=. openingTime/closingTime/slotMinutes come from the
// backend's own config, not a frontend constant, so the grid can never render slots the server
// wouldn't accept. tables is every active SPA-zone Table (the grid's rows); appointments is
// every appointment on date regardless of status.
export type SpaSchedule = {
  date: string;
  openingTime: string;
  closingTime: string;
  slotMinutes: number;
  tables: Table[];
  appointments: SpaAppointment[];
};

// GET /spa-appointments/therapists - narrower than GET /users (ADMIN-only) so a CASHIER
// creating an appointment can list valid therapists without that escalation. Excludes an
// inactive user. email is absent for a no-login account (see UserCreateInput) - THERAPIST is an
// ordinary staff tag, unrelated to login, so name is the field this picker displays, never
// absent.
export type SpaTherapist = {
  id: string;
  name: string;
  email: string | null;
};
