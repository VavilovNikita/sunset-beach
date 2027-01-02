// Mirrors the JSON shapes returned by the Java API (see openapi.yaml in the
// `sunset` repo). Decimal fields (basePrice/totalPrice) serialize as strings,
// same quirk the old Prisma-backed API had — preserved here on purpose.

// Imported and re-exported rather than redeclared: this used to be its own
// `"ADMIN" | "MANAGER"` union here, a second, stale copy of lib/session.ts's
// real (hierarchical, 4-value) Role. That drift is exactly why UserRoleSelect
// could type-check while a WAITER/CASHIER `User.role` silently rendered as
// MANAGER in the picker — the type lied about what values could show up.
export type { Role, JobFunction } from "@/lib/session";
import type { JobFunction, Role } from "@/lib/session";
// Same deal: this used to be its own `{id, email, role, createdAt}` object
// here, a second copy of lib/session.ts's SessionUser — which is the exact
// same backend `User` schema (GET /auth/me and GET /users both return it).
// SessionUser was missing `createdAt` until now; re-exporting one definition
// means that kind of drift can only happen once instead of twice.
export type { SessionUser as User } from "@/lib/session";
import type { SessionUser } from "@/lib/session";
import type { MenuDepartment } from "@/lib/posTypes";
export type BookingStatus = "NEW" | "CONFIRMED" | "PAID" | "CANCELLED";

// How a booking reached the hotel — a label staff record, not an OTA integration. The public
// form always sets DIRECT server-side; required on POST /bookings/staff; editable afterwards
// via PATCH /bookings/{id}. Unrelated to the backend's internal public/staff "source" field.
// Bookings older than the field read DIRECT (public form) or OTHER (staff-entered).
// CTRIP (Ctrip / Trip.com), HOTELBEDS and AGENT (a travel agent) are kept apart for the booking tracker; the
// SiteMinder import maps names starting with Ctrip/Trip.com and Hotelbeds to the first two, AGENT is staff-entered only.
export type BookingChannel =
  | "DIRECT"
  | "PHONE"
  | "WALK_IN"
  | "BOOKING_COM"
  | "AIRBNB"
  | "AGODA"
  | "EXPEDIA"
  | "CTRIP"
  | "HOTELBEDS"
  | "AGENT"
  | "OTHER";

// Baht per guest per night for breakfast - the two rates the hotel sells (backend BreakfastRate).
export type BreakfastRate = 250 | 350;

// Why the room is occupied — a paying stay, a comp, or internal house use. Independent of
// channel (a comp booked by phone is COMPLIMENTARY + PHONE). Still a booking that occupies the
// room either way; the price isn't forced to zero. The public form is always STANDARD; optional
// on POST /bookings/staff (defaults STANDARD); editable via PATCH /bookings/{id}.
export type BookingPurpose = "STANDARD" | "COMPLIMENTARY" | "HOUSE_USE";

// Response of PATCH /users/{id}/active and PATCH /users/{id}/functions. warning is set (the
// change still succeeds) when the user being disabled, or having THERAPIST removed, holds one
// or more future BOOKED spa appointments - warn, don't block; nothing here cancels those
// appointments automatically.
export type UserUpdateResult = {
  user: SessionUser;
  warning: string | null;
};

// Body of POST /users. email/password are optional together: send both for a login-capable
// account, or neither for one that can't authenticate at all (staff who exist so the roster/
// attendance/pay-rate records have someone to point at, but never sign in - a cook or a
// housekeeper, say). Sending exactly one of the two is a 400. `name` is required either way -
// the one identifier that's never absent, unlike `email`.
export type UserCreateInput = {
  name: string;
  // See User.fullName's own comment. Optional; omitted when left blank.
  fullName?: string;
  email?: string;
  password?: string;
  role?: Role;
  // See User.staffArea's own comment. The roster importer sends the name's own
  // RosterImportNameEntry.suggestedStaffArea.
  staffArea?: StaffArea;
  functions?: JobFunction[];
};

// An extra name the SiteMinder import knows a room type by (GET /integrations/siteminder/room-type-mappings, MANAGER+).
export type SiteMinderRoomTypeMapping = {
  id: string;
  siteMinderRoomType: string;
  roomId: string;
  roomName: string;
  createdAt: string;
  updatedAt: string;
};

export type Room = {
  id: string;
  name: string;
  description: string;
  capacity: number;
  // Replaces the old editable `quantity` — this is a count the backend
  // computes from active RoomUnit rows, not a field the client can set.
  // Rooms are added/removed one at a time via /room-units, not by editing
  // a number on the type.
  activeUnitCount: number;
  basePrice: string;
  images: string[];
  createdAt: string;
};

// A single physical room (e.g. "203") belonging to a Room *type*. Manual
// date blocks live here now, not on the type — see RoomUnitBlock. `label`
// is unique hotel-wide, not just within its room type (per openapi.yaml).
export type RoomUnit = {
  id: string;
  roomId: string;
  label: string;
  isActive: boolean;
  housekeepingStatus: HousekeepingStatus;
  // Normalized (0..1) position on the property map image, set via PATCH /room-units/positions.
  // Both null (never one without the other) means this unit hasn't been placed on the map yet.
  positionX: number | null;
  positionY: number | null;
  createdAt: string;
};

// Cleaning state of a physical room — independent of RoomUnitBlock (which pulls a unit off sale
// for a written reason: maintenance, renovation). A DIRTY room is still sellable/assignable;
// checking a guest into one warns front desk rather than blocking them. Set via
// PATCH /room-units/{id}/housekeeping, CASHIER+ (a lower bar than the rest of /room-units,
// which stays MANAGER+).
export type HousekeepingStatus = "DIRTY" | "CLEAN";

// Body of POST /room-units (openapi.yaml). GET /room-units — including the
// read used to populate any picker built from it — requires MANAGER or
// above; there's no lower-privilege read. PATCH/DELETE for edit/remove
// aren't in the excerpted spec but are implied by "CRUD /room-units".
export type RoomUnitInput = {
  roomId: string;
  label: string;
  isActive?: boolean;
};

// A manual withdrawal-from-sale for one physical room over a date range.
// Replaces the old per-type `blockedCount` withdrawal. `reason` is
// required by the backend; migrated rows carry reasons that start with
// "Auto-migrated from legacy block count" and need staff review — see
// lib/ratesGrid.ts's AUTO_MIGRATED_PREFIX. No PATCH
// exists for this resource (per openapi.yaml) — changing a block's range or
// reason means DELETE the old one and POST a new one.
export type RoomUnitBlock = {
  id: string;
  roomUnitId: string;
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
  reason: string;
  createdAt: string;
  createdByEmail: string | null; // null for blocks created before this was tracked
  maintenanceTask: RoomUnitBlockMaintenanceTask | null;
  // Who must close the block (the notification centre tells whoever is on shift with this function).
  // Absent on a block created before the field existed.
  responsibleFunction?: BlockResponsibleFunction;
};

// A subset of JobFunction: the two jobs a room block can be waiting on.
export type BlockResponsibleFunction = "ENGINEER" | "HOUSEKEEPER";

// The maintenance task this block exists to cover, if any — a block can also be raised directly
// (RoomUnitBlocksPanel.tsx), with no task behind it, which is the null case.
type RoomUnitBlockMaintenanceTask = {
  taskId: string;
  description: string;
  status: MaintenanceTaskStatus;
};

// Body of POST /room-units/{id}/blocks. fromDate <= toDate is enforced
// server-side (RoomUnitBlock_date_range_check).
export type RoomUnitBlockInput = {
  fromDate: string;
  toDate: string;
  reason: string;
  // Omitted = ENGINEER (the server's default).
  responsibleFunction?: BlockResponsibleFunction;
};

// One booking whose stay overlaps a block being created on this unit — enough to name the guest
// and link to the booking, not the full Booking object. checkIn/checkOut/status are the booking's
// own derived-from-segments fields, not necessarily this unit's specific segment (see
// RoomUnitBlockResult).
type RoomUnitBlockAffectedBooking = {
  bookingId: string;
  guestName: string;
  checkIn: string; // YYYY-MM-DD
  checkOut: string; // YYYY-MM-DD
  status: BookingStatus;
};

// Response of POST /room-units/{id}/blocks. The block is always created — warning is set (not a
// refusal) when the blocked range overlaps one or more non-CANCELLED bookings, same warn-don't-
// block shape as CheckInResult. Two distinct populations: affectedBookings are assigned to this
// exact physical unit (a certain conflict); affectedUnassignedBookings are booked into this
// unit's room type with no unit chosen yet — not in this room, but one fewer unit in the pool may
// not be enough for them (the same oversell AvailabilityDay.availableCount already models by not
// clamping at zero). The manager's next move differs for each, so don't merge the two lists.
export type RoomUnitBlockResult = {
  block: RoomUnitBlock;
  warning: string | null;
  affectedBookings: RoomUnitBlockAffectedBooking[];
  affectedUnassignedBookings: RoomUnitBlockAffectedBooking[];
};

// Forward-only in practice (see PATCH /maintenance-tasks/{id}/status): OPEN -> IN_PROGRESS ->
// DONE, skipping IN_PROGRESS is allowed, going backward or repeating the current status is not.
export type MaintenanceTaskStatus = "OPEN" | "IN_PROGRESS" | "DONE";

// A reported problem in a physical room. roomId/roomName/unitLabel are denormalized display
// fields (same pattern as PropertyMapUnit) so the UI doesn't need a second round trip. blockId is
// null until a manager links one via POST /maintenance-tasks/{id}/block — a block is optional,
// not every task needs the room pulled off sale. closedAt is null until status becomes DONE.
export type MaintenanceTask = {
  id: string;
  roomUnitId: string;
  roomId: string;
  roomName: string;
  unitLabel: string;
  description: string;
  status: MaintenanceTaskStatus;
  blockId: string | null;
  // First and last (inclusive) day of the linked block; the last is in the past once it has run out. Absent with no block.
  blockFromDate?: string | null;
  blockToDate?: string | null;
  reportedByUserId: string;
  reportedByEmail: string;
  reportedByName?: string | null;
  // Served under /maintenance-tasks/{id}/photos/{filename} — staff-only, never /uploads/**
  // (see lib/backend.ts's resolveImageUrl, which only special-cases /uploads/** paths; these go
  // through ADMIN_API_URL like any other authenticated read instead).
  photos: string[];
  createdAt: string;
  closedAt: string | null;
};

// Response of POST /maintenance-tasks/{id}/block. blockResult is exactly what
// POST /room-units/{id}/blocks itself returns — linking a block to a task reuses that behavior
// (including the overlap warning) rather than reimplementing it.
export type MaintenanceTaskBlockResult = {
  task: MaintenanceTask;
  blockResult: RoomUnitBlockResult;
};

// One entry of the array body of PATCH /room-units/positions (MANAGER+, batch — the property
// map editor saves every dragged room in one request, not one per drag). Both null clears the
// position; never one without the other.
export type RoomUnitPositionInput = {
  roomUnitId: string;
  positionX: number | null;
  positionY: number | null;
};

// The booking a room unit is showing on the property map right now - either a guest checked in
// this moment, or (only when the unit isn't currently occupied) a guest expected to check in
// today. See PropertyMapUnit — never both at once.
type PropertyMapCurrentBooking = {
  bookingId: string;
  guestName: string;
  checkOut: string; // YYYY-MM-DD
  occupancyStatus: OccupancyStatus;
  outstandingBalance: string; // decimal(10,2) as a string — same PAID-aware figure the checkout warning uses
  owes: boolean; // as Booking.owes: the balance has fallen due (false for an arrival who is merely unpaid)
  // Days past checkOut for a guest still CHECKED_IN (0 otherwise) - server-computed by the
  // backend's OverstayRule, the same figure the night audit's missed departures show.
  overdueDays?: number;
  // The guest is in this room only until their new one is picked.
  pendingRoomMove?: PendingRoomMove | null;
  // This guest was moved in while somebody waiting for a new room is still in it.
  roomStillHeld?: RoomStillHeld | null;
};

// A RoomUnitBlock covering today - independent of PropertyMapUnit.isActive. isActive=false means
// permanently deactivated (RoomUnitManager); activeBlock means temporarily pulled off sale today
// for a reason (RoomUnitBlocksPanel) and will return on its own once toDate passes. Both fields
// are always present and must not be collapsed into one "unavailable" flag - see
// lib/propertyMapDisplay.ts for the display rule that keeps them visually distinct.
type PropertyMapActiveBlock = {
  reason: string;
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
};

// Summary of the most urgent open (OPEN/IN_PROGRESS) MaintenanceTask on a unit, if any - see
// PropertyMapUnit.openMaintenanceTask. blockExpired=true is the one state this exists to catch:
// a linked block's toDate has already passed while the task is still open, so the room has
// silently returned to sale while still broken.
type PropertyMapMaintenanceTask = {
  taskId: string;
  description: string;
  status: MaintenanceTaskStatus;
  blockExpired: boolean;
};

export type PropertyMapUnit = {
  roomUnitId: string;
  roomId: string;
  roomName: string;
  unitLabel: string;
  isActive: boolean;
  housekeepingStatus: HousekeepingStatus;
  positionX: number | null;
  positionY: number | null;
  currentBooking: PropertyMapCurrentBooking | null;
  activeBlock: PropertyMapActiveBlock | null;
  openMaintenanceTask: PropertyMapMaintenanceTask | null;
  // Arriving into this room today, and check-in would be refused: currentBooking is still checked into it.
  waitingArrival?: { bookingId: string; guestName: string } | null;
  // No guest today, yet a booking has the room tonight (missed arrival, no-show, left early without shortening the
  // stay), so it can't be sold. `message` is the server's sentence.
  heldTonight?: { bookingId: string; guestName: string; message: string } | null;
};

// GET /property-map (CASHIER+) — every physical room (placed on the map or not) plus the current
// background image. A dedicated addition to TodayBoard/the booking calendar, not a replacement.
export type PropertyMap = {
  imagePath: string | null; // null until a manager uploads one via POST /property-map/image
  imageUpdatedAt: string | null;
  units: PropertyMapUnit[];
  // Today's arrivals with no room for tonight: no tile can show them.
  arrivalsWithoutRoom?: PropertyMapArrivalWithoutRoom[];
};

// One "room X from date A to date B" leg of a booking's stay — see
// BookingWriter's javadoc (backend) for the full model. checkIn/checkOut here
// are plain "YYYY-MM-DD" dates, the same format Booking.checkIn/checkOut and
// CalendarBooking's below use too. Still route through dateOnlyUTC()
// (lib/bookings.ts) rather than a manual string slice/parse either way.
export type BookingSegment = {
  id: string;
  roomId: string;
  room: Room;
  roomUnitId: string | null;
  roomUnit: RoomUnit | null;
  checkIn: string;
  checkOut: string;
  totalPrice: string;
};

// The guest as a person, distinct from a Booking's own frozen guestName/guestEmail/guestPhone
// snapshot above — created by staff, or found-or-created automatically by email when a booking
// is made or a guest verifies a self-service account (never guessed between duplicate cards),
// searched by name/email/phone (GET /guests?q=), and relinkable on a booking by hand. Carries no
// computed field (no stay count, no lifetime total) — every fact about a guest is reached by
// walking to Booking via guestId, never cached here. email/phone/notes are free text and may be
// null; name is required. vip/dateOfBirth/tags are staff-entered facts, carried on Guest itself
// (not only GuestDetail) so every Booking that embeds its guest shows the VIP flag too.
// dateOfBirth is a date-only "YYYY-MM-DD" key or null; tags is [] (never null) when there are none.
export type Guest = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
  vip: boolean;
  dateOfBirth: string | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
};

// Response of GET /guests/{id} — the full guest card. bookings is this guest's entire stay
// history (every booking with this guestId, any status, cancelled included), newest first.
// Deliberately no lifetime-spend/stay-count total — each booking already shows its own
// totalPrice/status. account is the linked self-service GuestAccount (presence and verification
// only — never credentials), or null when this card has none. emailHistory is every automated
// lifecycle email actually sent to this guest, newest first (a row exists only once a send
// succeeded).
export type GuestDetail = Guest & {
  bookings: Booking[];
  account: GuestAccountLinkSummary | null;
  emailHistory: GuestEmailHistoryEntry[];
};

type GuestAccountLinkSummary = {
  emailVerified: boolean;
  // True once the guest unsubscribed from lifecycle emails (GET /guest-auth/unsubscribe).
  marketingEmailsOptOut: boolean;
};

export type LifecycleEmailType = "PRE_ARRIVAL" | "POST_STAY" | "WIN_BACK";

type GuestEmailHistoryEntry = {
  type: LifecycleEmailType;
  subject: string;
  // date-time with the hotel's own +07:00 offset.
  sentAt: string;
  // The stay the email was about; null for WIN_BACK.
  bookingId: string | null;
};

// GET/PUT /settings/lifecycle-emails (ADMIN only). Controls whether and when each automated
// guest email is sent — never its wording, which is fixed in the backend. Only guests with a
// verified, not-unsubscribed GuestAccount ever receive one.
export type LifecycleEmailSettings = {
  preArrivalEnabled: boolean;
  preArrivalDaysBefore: number;
  postStayEnabled: boolean;
  postStayDaysAfter: number;
  postStayReviewUrl: string | null;
  winBackEnabled: boolean;
  winBackMonthsSinceStay: number;
  updatedAt: string;
};

// Body of PUT /settings/lifecycle-emails — every field (a full replace). Ranges enforced
// server-side: days 0-60, months 1-120; postStayReviewUrl must be http(s) or blank/null for none.
export type LifecycleEmailSettingsUpdateInput = Omit<LifecycleEmailSettings, "updatedAt">;

// /settings/print-layouts (ADMIN only): how each printed document looks on paper. A thermal printer
// has no arbitrary fonts - body text is the printer's own Font A or B, magnified 1x/2x and
// optionally bold. Every layout carries every field; which ones a document actually reads is
// listed in lib/printLayout.ts (and in PrintLayoutInput's description in openapi.yaml).
export type PrintLayoutDocument = "RECEIPT" | "PREBILL" | "KITCHEN_TICKET" | "BAR_TICKET" | "Z_REPORT";
type PrintPaperWidth = "MM58" | "MM80";
type PrintBodyFont = "A" | "B";
export type PrintGlyphSize = 1 | 2;

export type PrintLayoutInput = {
  paperWidth: PrintPaperWidth;
  bodyFont: PrintBodyFont;
  title: string;
  titleSize: PrintGlyphSize;
  headerText: string;
  headerBold: boolean;
  footerText: string;
  showLogo: boolean;
  logoWidthPercent: number;
  showTime: boolean;
  itemSize: PrintGlyphSize;
  showLocation: boolean;
  locationSize: PrintGlyphSize;
  showOrderNumber: boolean;
  showWaiter: boolean;
  showItemNotes: boolean;
  showVatLine: boolean;
  showPaymentMethod: boolean;
  totalSize: PrintGlyphSize;
  totalBold: boolean;
};

export type PrintLayout = PrintLayoutInput & {
  documentType: PrintLayoutDocument;
  updatedAt: string;
};

// GET /settings/print-layouts - all five, in order receipt, pre-bill, kitchen, bar, Z-report. The
// logo is one shared image; `hasLogo` says whether it is uploaded.
export type PrintLayouts = {
  hasLogo: boolean;
  layouts: PrintLayout[];
};

// One printed line as the server's renderer laid it out - the same code builds the real bytes.
type PrintPreviewLine = {
  text: string;
  center: boolean;
  bold: boolean;
  size: PrintGlyphSize;
  fontB: boolean;
};

// POST /settings/print-layouts/{documentType}/preview. `columns` is the line width in Font A/B
// characters at 1x for the chosen paper and font. The logo is black-and-white at its printed size;
// absent when off, not uploaded, or the document never prints it.
export type PrintLayoutPreview = {
  columns: number;
  lines: PrintPreviewLine[];
  logoPngBase64?: string;
  logoWidthDots?: number;
};

// One room type's figures from GET /reports/occupancy, or the property total (roomId/roomName
// null). Money and percentages are decimal strings, computed and rounded server-side; a ratio is
// null when its denominator is zero.
export type OccupancyReportRow = {
  roomId: string | null;
  roomName: string | null;
  activeUnits: number;
  roomNightsAvailable: number;
  roomNightsSold: number;
  occupancyPercent: string | null;
  roomRevenue: string;
  adr: string | null;
  revpar: string | null;
};

// GET /reports/occupancy (MANAGER+). rooms is one row per room type, sorted by name; total sums
// them with its ratios recomputed from the sums. roomNightsAvailable is today's active units ×
// nights, not a historical count, and blocked nights aren't subtracted.
export type OccupancyReport = {
  from: string;
  to: string;
  nights: number;
  rooms: OccupancyReportRow[];
  total: OccupancyReportRow;
};

// GET /reports/revenue-statistic (MANAGER+, legacy Z410). Revenue as charged, VAT inside, by where it comes from; code
// is null on the total row.
export type RevenueStatisticRow = { code: "ROOM" | "FNB" | "SPA" | null; gross: string; vat: string; net: string };

export type RevenueStatisticReport = {
  from: string;
  to: string;
  vatRate: string;
  rows: RevenueStatisticRow[];
  total: RevenueStatisticRow;
};

// GET /reports/trial-balance?asOf= (MANAGER+, legacy Z120): every ledger account's totals up to and including asOf,
// from the day the ledger began. balance is on the account's normal side; below zero is an abnormal balance.
type TrialBalanceRow = {
  accountCode: string;
  accountName: string;
  accountType: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
  normalBalance: "DEBIT" | "CREDIT";
  totalDebit: string;
  totalCredit: string;
  balance: string;
};

export type TrialBalanceReport = {
  asOf: string;
  rows: TrialBalanceRow[];
  totalDebit: string;
  totalCredit: string;
  balanced: boolean;
};

// GET /reports/forecast (MANAGER+, legacy Z440). One row per room type and a total (roomId/roomName null) for each
// date. vacant can be below zero (overbooked).
export type ForecastRow = {
  roomId: string | null;
  roomName: string | null;
  arrivals: number;
  departures: number;
  totalRooms: number;
  outOfOrder: number;
  occupied: number;
  vacant: number;
  occupancyPercent: string | null;
};

type ForecastDay = { date: string; rooms: ForecastRow[]; total: ForecastRow };

export type ForecastReport = { from: string; to: string; days: ForecastDay[] };

// GET /ledger/entries (MANAGER+): posted entries, never edited; a correction is a reversing entry.
type JournalSourceType = "BOOKING" | "POS_ORDER" | "FOLIO_PAYMENT" | "MANUAL" | "OVERSTAY";

export type JournalEntry = {
  id: string;
  entryDate: string;
  description: string;
  sourceType: JournalSourceType;
  sourceId: string | null;
  reversesEntryId: string | null;
  reversedByEntryId: string | null;
  createdByUserId: string | null;
  createdAt: string;
  lines: { accountCode: string; accountName: string; debit: string; credit: string }[];
  totalDebit: string;
  totalCredit: string;
};

// GET /reports/pos-sales-mix (MANAGER+). Items of PAID orders whose payment falls in the range,
// ROOM_CHARGE included. revenue uses each line's frozen price; name/category/department are the
// menu item's current ones. Every list is sorted by revenue, highest first.
type PosSalesMixItem = {
  menuItemId: string;
  name: string;
  category: string;
  department: MenuDepartment;
  quantity: number;
  revenue: string;
};

type PosSalesMixCategory = { category: string; quantity: number; revenue: string };

type PosSalesMixDepartment = { department: MenuDepartment; quantity: number; revenue: string };

export type PosSalesMixReport = {
  from: string;
  to: string;
  totalQuantity: number;
  totalRevenue: string;
  items: PosSalesMixItem[];
  categories: PosSalesMixCategory[];
  departments: PosSalesMixDepartment[];
};

// GET /reports/guest-ltv (MANAGER+). Lifetime, no date range. Non-cancelled bookings linked to a
// guest card, ranked by roomRevenue (room price only). roomChargesTotal is POS spend charged to
// the room, reported alongside, not part of the ranking. lastCheckIn can be in the future.
type GuestLtvRow = {
  guestId: string;
  name: string;
  email: string | null;
  bookingCount: number;
  totalNights: number;
  roomRevenue: string;
  roomChargesTotal: string;
  firstCheckIn: string;
  lastCheckIn: string;
};

export type GuestLtvReport = { guests: GuestLtvRow[] };

// GET /reports/top-production (MANAGER+). One row per producer with room-nights in the range,
// most room-nights first. producer is a BookingChannel value, or COMPLIMENTARY / HOUSE_USE for a
// booking with that purpose (whatever its channel); producer/label are null on the total row.
// Same room-night population and prorated revenue as GET /reports/occupancy.
type TopProductionRow = {
  producer: string | null;
  label: string | null;
  roomNights: number;
  roomNightsPercent: string | null;
  revenue: string;
  revenuePercent: string | null;
  adr: string | null;
};

export type TopProductionReport = {
  from: string;
  to: string;
  producers: TopProductionRow[];
  total: TopProductionRow;
};

// GET /reports/market-segment (MANAGER+). COM = COMPLIMENTARY, HFO = HOUSE_USE, otherwise by
// channel: OTA (Booking.com/Airbnb/Agoda/Expedia, and Other on a SiteMinder import), OTH (Other
// entered by staff - channel not recorded), WLK (walk-in), DIR (direct/phone).
export type MarketSegment = "COM" | "DIR" | "HFO" | "OTA" | "OTH" | "WLK";

// guests is adults + children over the distinct bookings with a night in the range — a head
// count of parties, not guest-nights. segment is null on the total row.
export type MarketSegmentRow = {
  segment: MarketSegment | null;
  roomNights: number;
  roomNightsPercent: string | null;
  guests: number;
  guestsPercent: string | null;
  revenue: string;
  revenuePercent: string | null;
  averageRate: string | null;
};

// Always all six segments, in the order COM, DIR, HFO, OTA, OTH, WLK - the legacy Z360 sheet's
// five plus OTH, so staff-entered "Other" bookings are no longer counted as online agents.
export type MarketSegmentReport = {
  from: string;
  to: string;
  segments: MarketSegmentRow[];
  total: MarketSegmentRow;
};

// GET /night-audit (CASHIER+). missedArrivals: EXPECTED, not CANCELLED, checkIn on or before
// date. missedDepartures: CHECKED_IN, checkOut on or before date. Both are the bookings' state
// now, not a historical snapshot. snapshot counts rooms as the manager report does: a blocked room
// is not available that night. closure is null until someone closes the date.
export type NightAudit = {
  date: string;
  missedArrivals: NightAuditBooking[];
  // Stays whose dates have passed and whose guest never checked in (still EXPECTED, not NO_SHOW, not
  // cancelled). The room is not a debt for them; the desk marks each no-show or cancels it.
  notArrived: NightAuditBooking[];
  missedDepartures: NightAuditBooking[];
  // Stays that are over (checked out, past their check-out and not in the house, or cancelled) and
  // still owe money, whatever their status. Each row carries balanceDue.
  unpaidBalances: NightAuditBooking[];
  // Orders still open although their guest is not in the house: on no folio, to be collected or cancelled.
  unpaidOrders?: OpenBookingOrder[];
  snapshot: OccupancyReportRow;
  // Rooms out of service that night; they are not in snapshot.roomNightsAvailable.
  blockedRooms: number;
  closure: NightAuditClosure | null;
};

export type NightAuditBooking = {
  id: string;
  guestName: string;
  roomName: string;
  roomUnitLabel: string | null;
  checkIn: string;
  checkOut: string;
  status: BookingStatus;
  occupancyStatus: OccupancyStatus;
  // Nights stayed past checkOut, from checkOut through the reviewed date - the backend's OverstayRule.
  // They are charged to the booking (its folio's Overstay line, inside balanceDue).
  // Always 0 on missedArrivals, and 0 for a guest due out today.
  unpaidOverstayNights: number;
  // Those nights at the price they are charged at. Absent without overstay nights.
  unpaidOverstayValue?: string;
  settlement?: SettlementStatus;
  // True when unpaidOverstayNights counts tonight (the reviewed date is today).
  overstayIncludesTonight?: boolean;
  // Set on every unpaidBalances row: BookingFolio.balanceDue.
  balanceDue?: string;
  checkInClosedReason?: string | null;
  // The server's: tonight's part of the stay has no room, so check-in is refused until it gets one.
  checkInRoomNeeded?: CheckInRoomNeeded | null;
};

// A receipt that someone reviewed a date - it locks and blocks nothing. closedByName is the
// user's current name, read live. closedAt is a UTC date-time.
export type NightAuditClosure = {
  date: string;
  closedByUserId: string;
  closedByName: string;
  closedAt: string;
  notes: string | null;
};

// Body of POST /night-audit/close. One closure per date; a second is a 409.
export type NightAuditCloseInput = {
  date: string;
  notes?: string | null;
};

// GET /reports/in-house (CASHIER+, unlike the rest of /reports). One row per room occupied on
// the night `date` by a guest who was physically there: CHECKED_IN, or CHECKED_OUT after that
// night (past dates only). EXPECTED and NO_SHOW are never listed. A booking's segments never
// overlap, so a booking is one row and adults/children are its own counts. arrival/departure are
// the whole booking's checkIn/checkOut. Sorted by room label, unassigned last. Nationality,
// company and remark from the legacy Z180 are not recorded anywhere, so they're absent.
export type InHouseReport = {
  date: string;
  rooms: InHouseRow[];
  total: InHouseTotal;
};

type InHouseRow = {
  bookingId: string;
  roomName: string;
  roomUnitLabel: string | null;
  adults: number;
  children: number;
  guestName: string;
  marketSegment: MarketSegment;
  arrival: string;
  departure: string;
  // Days past checkOut for a guest still CHECKED_IN (0 otherwise) - server-computed by the
  // backend's OverstayRule, the same figure the night audit's missed departures show.
  overdueDays?: number;
};

type InHouseTotal = {
  rooms: number;
  adults: number;
  children: number;
};

// GET /reports/manager (MANAGER+) - one night and the same calendar date a year earlier, each
// computed identically. Ratios and percentages are two-decimal strings, null when their
// denominator is zero. Field-by-field definitions live on the operation in openapi.yaml.
export type ManagerReport = {
  date: string;
  lastYearDate: string;
  today: ManagerReportDay;
  lastYear: ManagerReportDay;
};

export type ManagerReportDay = {
  rooms: ManagerRoomStatistic;
  guests: ManagerGuestStatistic;
  accounts: ManagerAccountCount;
  revenue: ManagerRevenue;
  tomorrow: ManagerForecast;
};

type ManagerRoomStatistic = {
  totalRooms: number;
  outOfOrder: number;
  availableForSale: number;
  occupied: number;
  complimentary: number;
  houseUse: number;
  occupiedExcludingCompAndHouseUse: number;
  occupancyPercent: string | null;
  averageRatePerOccupiedRoom: string | null;
  averageRevenuePerAvailableRoom: string | null;
};

type ManagerGuestStatistic = {
  adultsInHouse: number;
  childrenInHouse: number;
  guestsInHouse: number;
  averageGuestsPerRoom: string | null;
  averageRatePerGuest: string | null;
  averageLengthOfStay: string | null;
  complimentaryGuests: number;
  houseUseGuests: number;
};

type ManagerAccountCount = {
  arrivals: number;
  departures: number;
  cancellations: number;
  noShows: number;
  walkInRooms: number;
};

type ManagerRevenue = {
  roomRevenue: string;
  averageRevenuePerInHouseGuest: string | null;
};

type ManagerForecast = {
  date: string;
  arrivals: number;
  departures: number;
  occupied: number;
  availableForSale: number;
  occupancyPercent: string | null;
};

// Body of POST /guests. Nothing here is checked against existing guests before creating — no
// automatic merging; GET /guests?q= is how a caller checks for a likely duplicate first.
export type GuestCreateInput = {
  name: string;
  email?: string | null;
  phone?: string | null;
  notes?: string | null;
  // Omitted -> false / null / [] on the server.
  vip?: boolean;
  dateOfBirth?: string | null;
  tags?: string[];
};

// Body of PATCH /guests/{id} — full replacement, same convention as RoomUnitUpdateInput: no
// partial update, every field is sent every time. The server rejects a body without vip (400)
// rather than treating it as "unmark VIP, clear tags". dateOfBirth may not be in the future;
// blank and exact-duplicate tags are dropped server-side (see lib/guestProfile.ts).
export type GuestUpdateInput = {
  name: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
  vip: boolean;
  dateOfBirth: string | null;
  tags: string[];
};

export type SettlementStatus = "SETTLED" | "OWES" | "CREDIT";

export type StayStatus = "UPCOMING" | "IN_HOUSE" | "CHECKED_OUT" | "CANCELLED" | "NO_SHOW";

// The nights a checked-out booking still holds from today on, and their agreed price (the server's).
export type HeldNights = { from: string; to: string; nights: number; amount: string };

export type Booking = {
  id: string;
  roomId: string;
  room: Room;
  // A booking can legitimately have no room assigned yet — that's a normal
  // pending state for front desk to fill in, not an error condition.
  roomUnitId: string | null;
  roomUnit: RoomUnit | null;
  // Frozen snapshot of what was given when the booking was made — never changes when guestId/
  // guest below is set or changed, and a never-linked booking reads identically to a linked one.
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  // The optional, independent link to a Guest record (set via PUT /bookings/{id}/guest). Most
  // bookings, most of the time, have this null — especially fresh off the public site, which
  // never touches this link at all. See lib/types.ts's Guest type for why the two coexist.
  guestId: string | null;
  guest: Guest | null;
  checkIn: string;
  checkOut: string;
  totalPrice: string;
  // "0.00" unless an early checkout released nights and staff chose to charge them anyway - owed
  // on top of totalPrice (the nights actually stayed). Optional only for older payloads.
  earlyDepartureFee?: string;
  // What the guest still owes on this booking right now - the server's single folio balance
  // (BookingFolio.balanceDue), sent on every booking whatever its status or occupancy. The "Owes"
  // badge reads this and `owes` and nothing else; never work a balance out from totalPrice and payments here.
  balanceDue: string;
  // The segment the stay is in today (the server's OverstayRule). For a guest in the house its room is where they are;
  // roomUnit is the LAST segment's, which a move planned for a later night has not reached.
  currentSegmentId?: string;
  // The segment whose room the stay is in today: currentSegmentId, except for a guest in the house whose new room isn't
  // picked yet - then the earlier segment whose room they are still in.
  roomSegmentId?: string;
  // The server's: this guest in the house has no room picked for today's part of the stay.
  pendingRoomMove?: PendingRoomMove | null;
  // Only on GET /bookings/{id}: this guest was moved into a room its waiting guest has not left.
  roomStillHeld?: RoomStillHeld | null;
  // The server's: this booking can no longer be checked in (its stay is over) - the sentence to show instead of the button.
  checkInClosedReason?: string | null;
  // The server's: tonight's part of the stay has no room, so check-in is refused until it gets one.
  checkInRoomNeeded?: CheckInRoomNeeded | null;
  // Only on GET /bookings/{id}: another guest still checked into the room this one would be checked into today.
  // The press that can still be taken back today (the server's word; the two routes are MANAGER+).
  occupancyUndo?: "CHECK_IN" | "CHECK_OUT" | null;
  // Only on GET /bookings/{id}: a guest who has left and whose remaining nights still hold the room.
  heldNights?: HeldNights | null;
  roomOccupant?: RoomOccupant | null;
  // True when balanceDue is a debt that has already fallen due (guest in the house or gone,
  // cancelled with charges, stay over) - false for a future unpaid booking. The "Owes" badge shows
  // only when this is true. Optional only for older payloads.
  owes?: boolean;
  status: BookingStatus;
  channel: BookingChannel;
  purpose: BookingPurpose;
  // Party size. Bookings made before these fields existed read 1 adult / 0 children — an
  // assumed default, not a recorded count.
  adults: number;
  children: number;
  paymentNote: string | null;
  // Whether the guest is physically at the hotel — deliberately separate from `status` (which
  // stays commercial only: confirmed/paid/cancelled). One value per booking, not per segment: a
  // relocation mid-stay never touches this. Never affects availability — see OccupancyStatus.
  occupancyStatus: OccupancyStatus;
  // Where the booking stands as a stay, derived by the server from status + occupancyStatus (StayStatus in
  // openapi.yaml). Show this - not `status` - where the question is what happened to the stay (stay history).
  stayStatus?: StayStatus;
  // Where the money stands, from the folio's own balance (server-computed). PAID is only the room's status: read this
  // for "is anything left to settle".
  settlement?: SettlementStatus;
  // Collected beyond what was charged; shown with settlement CREDIT.
  creditBalance?: string;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  // roomId/room/roomUnitId/roomUnit/checkIn/checkOut/totalPrice above are all
  // derived from segments (the *last* segment's room; the first segment's
  // checkIn and the last segment's checkOut; the sum of every segment's
  // totalPrice) — a booking that's never been relocated has exactly one
  // segment and these values equal that segment's own fields exactly.
  // Ordered by checkIn ascending, never empty.
  segments: BookingSegment[];
  // Set only on a booking imported from SiteMinder (null for everything else): SiteMinder's own
  // reference, and the channel name exactly as SiteMinder showed it - what `channel` was mapped
  // from, and the only record of which OTA an OTHER booking came through. SiteMinder is how the
  // booking reached *us*, not a channel the guest booked through, so it is not a BookingChannel.
  externalReference: string | null;
  externalChannel: string | null;
  // Breakfast per night, as staff recorded it (the booking tracker deducts it from the package): both null = none.
  breakfastGuests?: number | null;
  breakfastRate?: BreakfastRate | null;
  // SiteMinder's own "booked on" instant for an imported booking that has it; null otherwise.
  bookedAt?: string | null;
  // Staff notes for the stay (airport pickup, allergies, special requests), up to 1000 characters; null = none.
  // Staff-only, never shown to the guest.
  notes?: string | null;
  // The reason staff gave for the cancellation - set only while status is CANCELLED (a cancelled
  // booking is never reinstated). Null for a cancellation without one (SiteMinder, the
  // expiry sweep) and for cancellations made before it was stored (those are only in the audit log).
  cancellationReason: string | null;
  createdAt: string;
  updatedAt: string;
  // When front desk should look twice: on the response to POST /bookings/staff, more guests than
  // the room type sleeps; on a cancelled booking (PATCH status response and GET /bookings/{id}),
  // a BOOKED spa appointment that is already paid, which the cancellation left untouched. Never
  // stored and absent from lists - GET /bookings/{id} reads it fresh, so it clears once dealt with.
  warning?: string;
  // Only on the two room-unit PUT responses, when the change was made as a move from today: the sentence to show.
  roomMoveNote?: string;
  // Only on GET /bookings?spaDate=: why the spa cannot book this guest for that day (the server's sentence); absent = bookable.
  spaUnavailableReason?: string;
};

// Response of GET /bookings/search - the admin Bookings list, searched, sorted and paged by the
// server (GET /bookings stays a bare array for POS/spa/calendar lookups).
export type BookingSortField = "GUEST_NAME" | "ROOM" | "CHECK_IN" | "CHECK_OUT" | "TOTAL_PRICE" | "STATUS" | "CREATED_AT";
export type SortDirection = "ASC" | "DESC";
export type BookingPage = {
  items: Booking[];
  page: number;
  pageSize: number;
  totalCount: number;
};

// NO_SHOW is a label, not an action: POST /bookings/{id}/no-show changes nothing about the
// booking's dates, status, or availability — releasing the nights is the existing
// cancel/shorten path, a separate deliberate step. Never read by the availability engine.
export type OccupancyStatus = "EXPECTED" | "CHECKED_IN" | "CHECKED_OUT" | "NO_SHOW";

// Response of POST /bookings/{id}/check-in. `warning` is set (check-in still succeeds) when the
// room being checked into is DIRTY — front desk is told, not blocked.
export type CheckInResult = {
  booking: Booking;
  warning: string | null;
};

// Response of POST /bookings/{id}/check-out. `outstandingBalance` is the folio's balanceDue at
// that instant (after any shortening the request asked for) — "0.00" means nothing is owed, not
// that the field was skipped.
export type CheckOutResult = {
  booking: Booking;
  outstandingBalance: string;
};

// Optional body of POST /bookings/{id}/check-out. Only matters for an early checkout:
// shortenStay moves checkOut to today (never before the first night) so the released nights are
// free again everywhere; chargeUnusedNights keeps their agreed price as Booking.earlyDepartureFee.
export type CheckOutInput = { shortenStay: boolean; chargeUnusedNights: boolean };

// GET /bookings/{id}/check-out/preview — what checking out today would release and cost. All
// amounts are server-computed; the dialog only displays them.
export type CheckOutPreview = {
  early: boolean;
  shortenable: boolean;
  reason: string | null;
  shortenedCheckOut: string | null;
  nightsReleased: number;
  unusedNightsAmount: string;
  currentRoomTotal: string;
  shortenedRoomTotal: string;
  outstandingBalance: string;
  // Booking.balanceDue now. Differs from outstandingBalance (what is owed after checking out) when
  // tonightNotCharged: tonight's overstay night has been charged and a check-out today releases it.
  balanceDueNow: string;
  tonightNotCharged: boolean;
  // Balance due if the stay is shortened without charging the released nights; charging them
  // keeps the room total, so that choice's balance is outstandingBalance.
  shortenedOutstandingBalance: string;
  // Orders of this booking nobody has closed: in no balance above, and not chargeable to the room after check-out.
  openOrders?: OpenBookingOrder[];
};

// An OPEN or SENT order that belongs to a booking (room service, a spa bill) and has not been paid.
export type OpenBookingOrder = { id: string; number: number; total: string; bookingId: string; guestName: string };

// One row of GET /bookings/today. Whether a room still needs assigning (booking.roomUnitId) or
// cleaning (booking.roomUnit.housekeepingStatus) is already on the embedded Booking.
export type TodayBoardEntry = {
  booking: Booking;
  outstandingBalance: string;
  // Days past checkOut for a guest still CHECKED_IN (0 otherwise) - server-computed by the
  // backend's OverstayRule, the same figure the night audit's missed departures show.
  overdueDays?: number;
  // The nights charged to the booking as overstay - the one number to show; tonight is among them when the flag is set.
  overstayNights?: number;
  overstayIncludesTonight?: boolean;
  // Arrivals only: another guest is still checked into this arrival's room, so check-in answers 409 until they are
  // checked out or the arrival is moved (the backend's TodayBoardRoomOccupant). Absent or null otherwise.
  roomOccupant?: RoomOccupant | null;
  // Arrivals until 06:00: the server's line for a guest who was due yesterday and may still come tonight.
  dueYesterday?: string | null;
  // As Booking.pendingRoomMove: this guest's new room still has to be picked.
  pendingRoomMove?: PendingRoomMove | null;
  // As Booking.roomStillHeld.
  roomStillHeld?: RoomStillHeld | null;
};

// overdueDays 0: not checked out yet (due out today); more: days past their check-out. awaitingRoom: they are there
// only because their new room isn't picked - the way out is to pick it, not to check them out.
export type RoomOccupant = { bookingId: string; guestName: string; overdueDays: number; awaitingRoom?: boolean };

type RoomConflictKind =
  | "OVERSTAY_ARRIVAL"
  | "ARRIVAL_ROOM_OCCUPIED"
  | "MOVE_ROOM_OCCUPIED"
  | "MOVE_WITHOUT_ROOM"
  | "ARRIVAL_WITHOUT_ROOM"
  | "ARRIVAL_AFTER_DEPARTURE";

export type RoomConflict = {
  kind: RoomConflictKind;
  informational: boolean;
  text: string;
  bookingId: string;
  roomLabel?: string | null;
  roomName?: string | null;
};

// Response of GET /bookings/today — the front desk's daily working set. A booking appears in
// exactly one list: arrivingToday (checkIn = today, occupancyStatus = EXPECTED), departingToday
// (checkOut = today, occupancyStatus = CHECKED_IN), or inHouse (occupancyStatus = CHECKED_IN,
// any date — departingToday is a same-day subset, not a separate population). A booking marked
// NO_SHOW or already CHECKED_OUT appears in none of the three.
export type TodayBoard = {
  // Booking requests from the website nobody has answered yet (still Tentative), oldest first.
  webRequests?: WebBookingRequest[];
  // The server's list of today's room conflicts, the ones to act on first; informational ones are an ordinary turnover.
  roomConflicts?: RoomConflict[];
  arrivingToday: TodayBoardEntry[];
  departingToday: TodayBoardEntry[];
  inHouse: TodayBoardEntry[];
};

export type WebBookingRequest = {
  bookingId: string;
  guestName: string;
  roomName: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  requestedAt: string;
  // From this moment the system cancels it by itself if it is still unanswered.
  cancelsAt: string;
};

export type PricingDay = { date: string; price: number; isOverride: boolean };
export type PricingResponse = { basePrice: number; days: PricingDay[] };

// Per-day breakdown by physical room, replacing the old per-type
// quantity/blockedCount/bookedCount aggregate. `units` covers every active
// RoomUnit of the requested room type. Matches openapi.yaml's
// RoomUnitAvailability — isAvailable is exactly `!isBlocked && !isBooked`,
// computed server-side, so the client trusts it rather than re-deriving it.
export type AvailabilityUnitDay = {
  roomUnitId: string;
  label: string;
  isBlocked: boolean;
  isBooked: boolean;
  isAvailable: boolean;
  bookingId: string | null;
  blockReason: string | null;
  // The name on the booking that holds the room that day (set when isBooked). A day with a booking
  // shows this, never the reason of a block laid over it.
  guestName?: string | null;
  // Tonight only: that guest is still in the room because their new one isn't picked. Not in the day's booked count.
  waitingForRoom?: boolean;
};
// availableCount is the server's remainder (unitCount - blockedCount - bookedCount), the same
// InventoryMath figure GET /bookings/calendar's dailyAvailable carries - never re-derive it from
// units[]: an unassigned booking counts in bookedCount but marks no unit booked, so counting
// isAvailable units overstates what's left (the old Availability screen did exactly that and
// disagreed with the calendar). Not clamped: negative means oversold.
export type AvailabilityDay = {
  date: string;
  unitCount: number;
  blockedCount: number;
  bookedCount: number;
  availableCount: number;
  units: AvailabilityUnitDay[];
};
export type AvailabilityResponse = { days: AvailabilityDay[] };

// --- Booking calendar grid (GET /bookings/calendar) ---
//
// A deliberately different read model from AvailabilityResponse above, not a
// third way to compute the same thing: AvailabilityResponse answers "is this
// day/unit sellable" (booleans/counts) for one room type per month;
// BookingCalendarResponse answers "which booking, whose guest, what status"
// across every room type at once, for an arbitrary date range, to power a
// drag/resize Gantt-style grid. See openapi.yaml's GET /bookings/calendar
// description for the full reasoning.

// availableCount mirrors AvailabilityDay's — computed by the same shared
// server-side formula (InventoryMath), deliberately NOT clamped at zero. A
// negative value means more bookings/blocks than currently-active units
// (e.g. after a unit was deactivated) — render it as a distinct warning
// state, never floor it to 0 or show it as an ordinary number.
type RoomTypeDailyAvailability = { date: string; availableCount: number };

type RoomTypeCalendar = {
  roomId: string;
  roomName: string;
  roomUnits: RoomUnit[];
  dailyAvailable: RoomTypeDailyAvailability[];
};

// One booking *segment* as rendered on the grid — a lighter BookingSegment
// projection (no nested room/roomUnit, cross-referenced against
// BookingCalendarResponse.roomTypes instead). `segmentId` is the SEGMENT's
// id, not the booking's — a relocated booking produces more than one
// CalendarBooking entry sharing the same `bookingId`, rendered as separate
// bars that all open the same booking's card on click. Anything that acts on
// the booking (open the card panel, quote/apply a schedule change, relocate)
// must use `bookingId`, never `segmentId` — the field is named for exactly
// what it identifies because a same-named-but-different-meaning `id` here
// once made every drag-to-edit handler send the wrong id and get a silent
// 404. `segmentCount` is the *whole* booking's segment count (1 for the
// overwhelmingly common never-relocated case) — used to decide whether
// drag-resize/drag-move is offered on this bar at all, without a second
// round trip to fetch the full booking.
//
// checkIn/checkOut here are plain "YYYY-MM-DD" dates, the same format
// Booking.checkIn/checkOut use too. Still route both through dateOnlyUTC()
// (lib/bookings.ts) rather than a manual string slice/parse; see that
// function's own comment about the past bug (a bad date parse silently
// zeroed dashboard revenue/occupancy).
export type CalendarBooking = {
  segmentId: string;
  bookingId: string;
  roomId: string;
  roomUnitId: string | null;
  guestName: string;
  checkIn: string;
  checkOut: string;
  status: BookingStatus;
  totalPrice: string;
  segmentCount: number;
  // Only on the last segment of a guest still CHECKED_IN past checkOut: the exclusive end of the
  // nights they're actually occupying beyond the agreed stay (tomorrow, so tonight is covered).
  // Never an agreed or priced date - checkOut above stays what was agreed. See the backend's
  // OverstayRule.
  overstayUntil?: string | null;
  // Tonight, on the segment whose room the guest is still in because their new one isn't picked: drawn as a tail in
  // this row, while the part without a room stays in Unassigned. Not a booked night.
  waitingForRoomNight?: string | null;
  // True once the guest has checked out: the server refuses any change of its dates or room (409).
  checkedOut?: boolean;
};

export type BookingCalendarResponse = {
  from: string;
  to: string;
  roomTypes: RoomTypeCalendar[];
  bookings: CalendarBooking[];
  // Raw RoomUnitBlock rows, overlapping the range — NOT merged/deduplicated
  // server-side (a unit can have overlapping blocks, same as
  // GET /room-units/{id}/blocks). Merging for display is lib/calendarLayout.ts's job.
  blocks: RoomUnitBlock[];
};

// Body of PATCH /bookings/{id}/schedule and POST /bookings/{id}/schedule/quote
// — the booking's full desired schedule (dates + physical room together).
// roomUnitId is always sent (string or explicit null) — see openapi.yaml's
// schema description for why it's not typed optional despite the backend
// technically tolerating omission-as-error only (never rely on omission here).
//
// On a booking with more than one segment (booking.segments), only a change
// that moves exactly one outer edge of the stay is accepted: checkIn alone
// (early/late arrival, applied to the first segment) or checkOut alone
// (extend/shorten the stay, applied to the last segment), each without
// crossing into the neighboring segment. checkIn AND checkOut moving
// together, or neither moving (a room-only change with no segment named to
// apply it to), has no single well-defined segment and is rejected with 409
// — use RelocationInput/relocate for that. A date that would cross into the
// neighboring segment is rejected with 400 instead.
export type BookingScheduleInput = {
  checkIn: string;
  checkOut: string;
  roomUnitId: string | null;
  // What the screen showed when the change was made. If the booking is no longer like that the server refuses (409, and
  // `changedMeanwhile` on the quote) instead of writing over somebody else's change.
  expected?: { checkIn: string; checkOut: string; roomUnitId: string | null };
};

// Response of POST /bookings/{id}/schedule/quote — a
// non-mutating preview (relocation has its own RelocationQuote). totalPrice is always computed;
// available/reason report
// whether applying this exact change would currently succeed. Advisory only,
// not a lock — the apply call re-validates from scratch.
export type BookingScheduleQuote = {
  totalPrice: string;
  nights: number;
  available: boolean;
  reason: string | null;
  // The booking is no longer as `expected` says: `reason` names its present dates and room.
  changedMeanwhile?: boolean;
  // A later departure into nights another booking holds in this room: `reason` says who, from when and what to do
  // first. The server picks that for the caller and flags the link: relocate this guest, or change the room unit.
  // Neither flag with "Ask a manager ...".
  relocateFirst?: boolean;
  roomUnitFirst?: boolean;
  // Every booking in the way, while the room type still has space, each with what the server proposes; and whether
  // all of them can be handled, so "Rearrange and extend" may be offered.
  blockers?: BookingExtensionBlocker[];
  canRearrange?: boolean;
  // Set only for a booking whose room is marked PAID, by the server (never worded here): the change
  // reopens it ("Room paid will be reopened: the guest will owe ฿X.") or leaves it paid with a credit.
  reopensPaid?: boolean;
  paidWarning?: string;
};

// A booking holding nights an extension would add. MOVE: not arrived, `roomUnitId` takes it. UNASSIGN: not arrived,
// no single room is free, left without one. OPEN_BOOKING: that guest has arrived - a person opens the booking.
type BookingExtensionBlocker = {
  bookingId: string;
  segmentId: string;
  guestName: string;
  action: "MOVE" | "UNASSIGN" | "OPEN_BOOKING";
  roomUnitId?: string | null;
  // The server's line, e.g. "Move Ann's booking to Room 104".
  text: string;
};

// Body of POST /bookings/{id}/schedule/rearrange: the quoted change and the blockers exactly as shown; the server
// answers 409 and changes nothing if its plan is no longer that one.
export type BookingRearrangeInput = {
  checkIn: string;
  checkOut: string;
  roomUnitId: string;
  steps: { segmentId: string; roomUnitId: string | null }[];
};

// What the moved nights cost (openapi RelocationRateMode). KEEP_RATE: exactly the prices they
// already have (a complimentary upgrade, or a move the hotel caused) - MANAGER+ across room types.
// NEW_RATE: the new room type's current rate, from today forward. Within one room type the price
// never changes, so no mode is sent.
export type RelocationRateMode = "KEEP_RATE" | "NEW_RATE";

// Body of POST /bookings/{id}/relocate and POST /bookings/{id}/relocate/quote
// — a guest moving to a different room (possibly a different room *type*,
// hence roomId being changeable here unlike BookingScheduleInput)
// from effectiveDate. effectiveDate may be the first night of the segment
// covering it (the whole segment then changes room - a guest arriving today)
// or any later night (the segment is split; past nights stay in the old room).
// Before today is MANAGER+. rateMode is omitted within one room type.
export type RelocationInput = {
  effectiveDate: string;
  roomId: string;
  roomUnitId: string | null;
  rateMode?: RelocationRateMode;
};

// Response of POST /bookings/{id}/relocate/quote. Every amount is the whole booking's and is
// computed by the server with the code the apply call uses - the screen never subtracts prices.
// totalPrice/nights/available/reason keep their BookingScheduleQuote meaning (totalPrice is for
// `rateMode`, the mode that would be applied). keepRate* is the total if the moved nights keep
// their agreed prices; newRate* only exists across room types.
export type RelocationQuote = {
  totalPrice: string;
  nights: number;
  available: boolean;
  reason: string | null;
  currentTotalPrice: string;
  sameRoomType: boolean;
  // The move starts on the segment's first night: no split, nothing for undo.
  wholeSegment: boolean;
  rateMode: RelocationRateMode;
  // Whether the signed-in user may apply KEEP_RATE (a MANAGER+ right across room types).
  mayKeepRate: boolean;
  keepRateTotalPrice: string;
  keepRatePriceDifference: string;
  newRateTotalPrice?: string | null;
  newRatePriceDifference?: string | null;
  // Set only for a booking whose room is marked PAID, by the server (never worded here): the change
  // reopens it ("Room paid will be reopened: the guest will owe ฿X.") or leaves it paid with a credit.
  reopensPaid?: boolean;
  paidWarning?: string;
};

// Body of POST /bookings/{id}/undo-relocation — reverses a relocation,
// merging the two segments meeting at splitDate back into one (keeping the
// *earlier* segment's room). splitDate must be an existing segment boundary.
export type RelocationUndoInput = {
  splitDate: string;
};

// POST /bookings/{id}/undo-relocation/quote: the whole booking's total now and after the undo.
export type RelocationUndoQuote = {
  currentTotalPrice: string;
  newTotalPrice: string;
  reopensPaid?: boolean;
  paidWarning?: string;
};

// Body of POST /bookings/{id}/reprice and POST /bookings/{id}/reprice/quote — the one explicit,
// manager-only way to move an already-agreed price forward to today's rates. segmentId is
// required (not inferred) since a relocated booking has more than one segment and there is no
// single unambiguous default.
export type RepriceInput = {
  segmentId: string;
};

// Response of POST /bookings/{id}/reprice/quote — a non-mutating preview. Only nights from today
// onward within the segment are ever repriced; nightsRepriced is 0 (oldTotalPrice ==
// newTotalPrice) when the segment has nothing left to reprice (entirely in the past).
export type RepriceQuote = {
  oldTotalPrice: string;
  newTotalPrice: string;
  nightsRepriced: number;
  // Set only for a booking whose room is marked PAID, by the server (never worded here): the change
  // reopens it ("Room paid will be reopened: the guest will owe ฿X.") or leaves it paid with a credit.
  reopensPaid?: boolean;
  paidWarning?: string;
};

// Body of POST /bookings/staff — front-desk (walk-in) booking creation.
// Unlike BookingCreateInput (the public guest flow), guest contact details
// are optional and roomUnitId may be assigned immediately, atomically.
export type StaffBookingCreateInput = {
  roomId: string;
  guestName: string;
  guestEmail?: string | null;
  guestPhone?: string | null;
  checkIn: string;
  checkOut: string;
  roomUnitId?: string | null;
  // Required — front desk always knows how a phone/walk-in booking reached them.
  channel: BookingChannel;
  // Omitted means STANDARD.
  purpose?: BookingPurpose;
  // At least 1.
  adults: number;
  // Omitted means 0.
  children?: number;
  // A Guest card picked in the form - links exactly that card instead of find-or-create by
  // guestEmail. 404 if it no longer exists.
  guestId?: string | null;
  // MANAGER+ only (403 otherwise): the price of the whole stay typed by staff instead of the rate plan's.
  // A decimal string, 0 or more, at most 2 decimals; left out of the body when the calculated price is used.
  agreedTotal?: string | null;
  // Tentative (NEW) or Confirmed (CONFIRMED) only; omitted means NEW. Always sent by the create form.
  status?: "NEW" | "CONFIRMED";
  // Optional staff notes, up to 1000 characters; sent only when not empty.
  notes?: string | null;
};

// Body of POST /bookings/staff/quote - the price/availability preview the create form shows
// before saving. Answered with a BookingScheduleQuote (server-computed, never a client sum).
export type StaffBookingQuoteInput = {
  roomId: string;
  checkIn: string;
  checkOut: string;
  roomUnitId?: string | null;
};

// --- Audit log (GET /audit-log) ---
//
// Read-only, append-only, MANAGER+ - see openapi.yaml's AuditLog tag description for the full
// list of what's recorded and why. `summary` is a plain-language sentence written by the backend
// service action that triggered the entry (see AuditLogService's javadoc for why that, and not a
// generic before/after field diff) — render it as-is, it's meant to be read directly.

// openapi.yaml's AuditAction in full, in its order: the History page's "Action" filter is built from it, and a value
// missing here is a kind of entry nobody can look for.
export const AUDIT_ACTIONS = [
  "BOOKING_CREATED",
  "BOOKING_STATUS_CHANGED",
  "BOOKING_PAYMENT_NOTE_CHANGED",
  "BOOKING_SCHEDULE_CHANGED",
  "BOOKING_ROOM_ASSIGNED",
  "BOOKING_RELOCATED",
  "BOOKING_RELOCATION_UNDONE",
  "BOOKING_REPRICED",
  "BOOKING_CHECKED_IN",
  "BOOKING_CHECKED_OUT",
  "BOOKING_CHECK_IN_UNDONE",
  "BOOKING_CHECK_OUT_UNDONE",
  "BOOKING_NO_SHOW_MARKED",
  "BOOKING_NO_SHOW_UNDONE",
  "BOOKING_FOLIO_PAYMENT_RECORDED",
  "BOOKING_FOLIO_PAYMENT_CANCELLED",
  "BOOKING_FOLIO_REFUNDED",
  "BOOKINGS_EXPORTED",
  "ROOM_PRICE_CHANGED",
  "ROOM_FIRST_PHOTO_CHANGED",
  "RATE_OVERRIDE_CHANGED",
  "ORDER_CLOSED",
  "ORDER_CANCELLED",
  "ROOM_CHARGE_POSTED",
  "SHIFT_OPENED",
  "SHIFT_CLOSED",
  "SHIFT_EXPORTED",
  "USER_CREATED",
  "USER_ROLE_CHANGED",
  "USER_ACTIVE_CHANGED",
  "USER_PASSWORD_RESET",
  "USER_FUNCTIONS_CHANGED",
  "USER_CREDENTIALS_GRANTED",
  "USER_OVERTIME_ELIGIBILITY_CHANGED",
  "USER_ENROLLMENT_NUMBER_CHANGED",
  "USER_STAFF_AREA_CHANGED",
  "USER_FULL_NAME_CHANGED",
  "USER_NAME_CHANGED",
  "USER_EMAIL_CHANGED",
  "USER_SIGNED_OUT_EVERYWHERE",
  "ROOM_UNIT_CREATED",
  "ROOM_UNIT_UPDATED",
  "ROOM_UNIT_DELETED",
  "ROOM_UNIT_BLOCK_CREATED",
  "ROOM_UNIT_BLOCK_DELETED",
  "ROOM_UNIT_HOUSEKEEPING_CHANGED",
  "ROOM_UNIT_POSITION_UPDATED",
  "PROPERTY_MAP_IMAGE_UPDATED",
  "PRINT_JOB_DISMISSED",
  "SPA_APPOINTMENT_CREATED",
  "SPA_APPOINTMENT_STATUS_CHANGED",
  "POS_TABLE_POSITION_UPDATED",
  "MAINTENANCE_TASK_CREATED",
  "MAINTENANCE_TASK_STATUS_CHANGED",
  "MAINTENANCE_TASK_BLOCKED",
  "MAINTENANCE_TASK_BLOCK_LIFTED",
  "GUEST_CREATED",
  "GUEST_UPDATED",
  "GUEST_DELETED",
  "GUESTS_MERGED",
  "BOOKING_GUEST_LINKED",
  "SPA_MAP_IMAGE_UPDATED",
  "BOOKING_SEGMENT_ROOM_CHANGED",
  "BOOKING_ROOMS_SWAPPED",
  "SPA_APPOINTMENT_RESCHEDULED",
  "SPA_APPOINTMENT_TREATMENT_ADDED",
  "SPA_APPOINTMENT_TREATMENT_REMOVED",
  "SPA_APPOINTMENT_TABLES_SWAPPED",
  "SHIFT_CODE_CREATED",
  "SHIFT_CODE_KIND_CHANGED",
  "SHIFT_CODE_DISPLAY_COLOR_CHANGED",
  "SHIFT_CODE_VERSIONED",
  "EMPLOYEE_PATTERN_CHANGED",
  "ROSTER_ENTRY_CREATED",
  "ROSTER_ENTRY_MOVED",
  "ROSTER_ENTRY_REASSIGNED",
  "ROSTER_ENTRIES_SWAPPED",
  "ROSTER_ENTRY_DELETED",
  "ROSTER_ENTRY_LOCKED_CHANGED",
  "ROSTER_MONTH_GENERATED",
  "ROSTER_MONTH_COPIED",
  "STAFF_AREA_COVERAGE_RULE_CHANGED",
  "ATTENDANCE_PUNCH_RECORDED",
  "ATTENDANCE_PUNCH_CORRECTED",
  "ATTENDANCE_DAY_CORRECTED",
  "RECEIPT_SETTINGS_UPDATED",
  "RECEIPT_LOGO_CHANGED",
  "EMPLOYEE_PAY_RATE_CHANGED",
  "ROSTER_ACTUALS_EXPORTED",
  "ROSTER_MONTH_IMPORTED",
  "ROSTER_GRID_EXPORTED",
  "ROSTER_GRID_IMPORTED",
  "ATTENDANCE_DEVICE_CREATED",
  "ATTENDANCE_DEVICE_UPDATED",
  "ATTENDANCE_DEVICE_DELETED",
  "MENU_ITEM_CREATED",
  "MENU_ITEM_UPDATED",
  "MENU_ITEM_DELETED",
  "MENU_CATEGORY_ORDER_CHANGED",
  "REVENUE_EXPORTED",
  "LIFECYCLE_EMAIL_SETTINGS_UPDATED",
  "NIGHT_AUDIT_CLOSED",
  "VAT_SETTINGS_UPDATED",
  "SERVICE_CHARGE_SETTINGS_UPDATED",
  "BOOKING_TRACKER_TARGET_UPDATED",
  "BOOKING_TRACKER_SNAPSHOT_UPDATED",
  "LEDGER_ENTRY_POSTED",
  "LEDGER_ENTRY_REVERSED",
  "LEDGER_ACCOUNT_CREATED",
  "SITEMINDER_ROOM_TYPE_MAPPING_CREATED",
  "SITEMINDER_ROOM_TYPE_MAPPING_UPDATED",
  "SITEMINDER_ROOM_TYPE_MAPPING_DELETED",
  "RESTAURANT_MAP_IMAGE_UPDATED",
  "ORDER_ITEM_VOIDED",
  "GYM_DEVICE_COMMAND",
  "GYM_DEVICE_CREATED",
  "GYM_DEVICE_UPDATED",
  "GYM_DEVICE_DELETED",
  "GYM_RESERVATION_CREATED",
  "GYM_RESERVATION_UPDATED",
  "GYM_RESERVATION_CANCELLED",
  "GYM_AUTOMATION_RESULT",
  "GYM_HALL_SETTINGS_UPDATED",
  "LIGHTING_DEVICE_CREATED",
  "LIGHTING_DEVICE_UPDATED",
  "LIGHTING_DEVICE_DELETED",
  "LIGHTING_DEVICE_COMMAND",
  "NOTIFICATION_SETTINGS_UPDATED",
  "NOTIFICATION_LINK_CODE_CREATED",
  "NOTIFICATION_CHANNEL_LINKED",
  "NOTIFICATION_CHANNEL_UNLINKED",
  "NOTIFICATION_LANGUAGE_UPDATED",
  "SHIFT_CHANGE_REQUESTED",
  "SHIFT_CHANGE_CANCELLED",
  "SHIFT_CHANGE_APPROVED",
  "SHIFT_CHANGE_REJECTED",
  "SHIFT_CHANGE_EXPIRED",
  "STAFF_BOT_SETTINGS_UPDATED",
  "HR_VACATION_CHANGED",
  "STAFF_EVE_REMINDER_CHANGED",
  "STAFF_THERAPIST_MORNING_CHANGED",
  "SHIFT_CODE_CERTIFICATE_CHANGED",
  "SHIFT_CODE_RETIRED",
  "SHIFT_CODE_RESTORED",
  "ROSTER_MEDICAL_LEAVE_RECORDED",
  "MEDICAL_CERTIFICATE_CREATED",
  "MEDICAL_CERTIFICATE_FILES_ADDED",
  "MEDICAL_CERTIFICATE_UPDATED",
  "MEDICAL_CERTIFICATE_DELETED",
  "MEDICAL_CERTIFICATE_FILE_DELETED",
  "MEDICAL_CERTIFICATE_FILE_DOWNLOADED",
  "PAYSLIP_CREATED",
  "PAYSLIP_UPDATED",
  "PAYSLIP_ISSUED",
  "PAYSLIP_VOIDED",
  "PAYSLIP_DELETED",
  "PAYSLIP_SETTINGS_UPDATED",
  "PAYSLIP_PROFILE_UPDATED",
  "ROOM_DELETED",
  "POS_TABLE_CREATED",
  "POS_TABLE_UPDATED",
  "POS_TABLE_DELETED",
  "PRINTER_CREATED",
  "PRINTER_UPDATED",
  "PRINTER_DELETED",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

// SCREAMING_SNAKE_CASE, not PascalCase entity names - see openapi.yaml's AuditEntityType schema
// description: Spring's default query-param enum binding uses the Java constant name, so this
// has to match that, not read nicely as a class name.
// Mirrors openapi.yaml's AuditEntityType in full - the History page's filter dropdown is built from
// AUDIT_ENTITY_TYPES below, and a type missing here is a record nobody can look up by id there.
export const AUDIT_ENTITY_TYPES = [
  "BOOKING",
  "ROOM",
  "ORDER",
  "SHIFT",
  "USER",
  "ROOM_UNIT",
  "PROPERTY_MAP",
  "PRINT_JOB",
  "MAINTENANCE_TASK",
  "TABLE",
  "SPA_APPOINTMENT",
  "GUEST",
  "SPA_MAP",
  "SHIFT_CODE",
  "ROSTER_ENTRY",
  "STAFF_AREA_COVERAGE_RULE",
  "ATTENDANCE_PUNCH",
  "EMPLOYEE_PAY_RATE",
  "ATTENDANCE_DEVICE",
  "MENU_ITEM",
  "PAYMENT",
  "SETTINGS",
  "NIGHT_AUDIT",
  "LEDGER_ENTRY",
  "LEDGER_ACCOUNT",
  "SITEMINDER_ROOM_TYPE_MAPPING",
  "RESTAURANT_MAP",
  "MEDICAL_CERTIFICATE",
  "PRINTER",
  "GYM_DEVICE",
  "GYM_HALL_SETTINGS",
  "GYM_RESERVATION",
  "LIGHTING_DEVICE",
  "SHIFT_CHANGE_REQUEST",
  "PAYSLIP",
] as const;

type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number];

export type AuditLogEntry = {
  id: string;
  actorUserId: string;
  // Snapshot at the time of the action, not a live join to the current User row - see
  // openapi.yaml's AuditLogEntry.actorEmail description. Still the right field to display: it's
  // who did it, even if that account was since renamed or (were deletion ever added) removed.
  actorEmail: string;
  // The person's current name; absent for the system and for an account without one.
  actorName?: string;
  // Null only for a system-initiated action with no authenticated staff principal (e.g. the
  // booking-expiry sweep's auto-cancellation) - see AuditLogService#recordSystemAction's javadoc.
  // Never null for anything a real staff member did.
  actorRole: Role | null;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string | null;
  summary: string;
  createdAt: string;
};

export type AuditLogPage = {
  items: AuditLogEntry[];
  page: number;
  pageSize: number;
  totalCount: number;
};

// --- Staff roster ---------------------------------------------------------
// "Roster" (the plan) and "Attendance" (what actually happened) are deliberately two different
// words, kept apart on purpose so "does the roster match attendance" stays a real question with a
// real answer instead of a tautology - see CLAUDE.md's Naming section. Not named "Department":
// PrinterDepartment/MenuDepartment already mean ticket/print routing in this app.

export type StaffArea = "ADMIN" | "FRONT_OFFICE" | "MAINTENANCE" | "HOUSEKEEPING" | "RESTAURANT" | "KITCHEN";

export type Weekday = "MONDAY" | "TUESDAY" | "WEDNESDAY" | "THURSDAY" | "FRIDAY" | "SATURDAY" | "SUNDAY";

type PunchDirection = "IN" | "OUT";

type PunchSource = "MANUAL" | "SCANNER";

// What a shift code actually is, named rather than re-derived from countsAsWorked/isPaid/interval
// shape (or, worse, from `code` itself - the roster grid's own daily totals used to match
// code === "PH" literally, which silently breaks the moment "PH" is retyped). MORNING/EVENING both
// mean an ordinary single-interval shift - the roster grid's own colour is a continuous scale by
// actual start time, not this field; the distinction here is only which half of the day it falls
// in. SPLIT is a two-interval shift. OPEN_SCHEDULE is OP; ABSENCE is PH and anything like it -
// deliberately not split further (holiday/annual-leave/kept-day-off stay one code, same as PH
// always has). Chosen by a person at creation (see ShiftCodeCreateInput), not inferred.
export type ShiftCodeKind = "MORNING" | "SPLIT" | "EVENING" | "OPEN_SCHEDULE" | "ABSENCE";

// One version of one shift code, optionally scoped to one StaffArea - never edited once a
// RosterEntry references it; "editing" is creating a new version with a later effectiveFrom,
// which retires this one (active=false) for new entries while every entry already pointing here
// keeps its old meaning. Zero intervals (all four times null) means OP - worked, no fixed hours.
// A null staffArea means shared: available to every area. Where a shared and an area-scoped row
// share the same `code`, the area-scoped one wins for that area (see lib/rosterClient.ts's
// listShiftCodes, which resolves this the same way the backend does for a given area).
//
// kind and displayColor are the two fields on this type that ARE mutated in place on an existing
// row (via updateShiftCodeKind / updateShiftCodeDisplayColor) rather than only ever created anew -
// see those functions' own comments. kind is null only for a row that predates the field;
// suggestedKind then offers a default guessed from the row's own shape, shown for confirmation,
// never applied on its own. displayColor is null for every code by default (nothing looks
// different until an admin picks one); suggestedColor offers a default for "9"/"9S" specifically,
// same "suggest, don't silently apply" shape.
export type ShiftCode = {
  id: string;
  staffArea: StaffArea | null;
  code: string;
  startTime1: string | null;
  endTime1: string | null;
  startTime2: string | null;
  endTime2: string | null;
  countsAsWorked: boolean;
  isPaid: boolean;
  effectiveFrom: string;
  active: boolean;
  createdByEmail: string;
  createdAt: string;
  kind: ShiftCodeKind | null;
  suggestedKind: ShiftCodeKind | null;
  displayColor: string | null;
  suggestedColor: string | null;
  // A day with this code is sick leave a medical certificate is expected for ("MC"). ABSENCE codes only;
  // changed in place like kind (updateShiftCodeRequiresCertificate).
  requiresCertificate: boolean;
};

export type ShiftCodeCreateInput = {
  staffArea?: StaffArea | null;
  code: string;
  kind: ShiftCodeKind;
  startTime1?: string | null;
  endTime1?: string | null;
  startTime2?: string | null;
  endTime2?: string | null;
  countsAsWorked: boolean;
  isPaid: boolean;
  effectiveFrom: string;
  // Omitted: kept from the code's previous version (false for a new one).
  requiresCertificate?: boolean;
};

// Body of POST /shift-codes/{id}/versions - the edit action. staffArea and code stay the edited
// code's own. effectiveFrom is the first day the new terms apply (YYYY-MM-DD, past or future;
// the backend defaults it to today). Every other field is sent: an omitted time or colour means
// "none", not "keep the old one".
export type ShiftCodeVersionInput = {
  effectiveFrom?: string;
  kind: ShiftCodeKind;
  startTime1: string | null;
  endTime1: string | null;
  startTime2: string | null;
  endTime2: string | null;
  countsAsWorked: boolean;
  isPaid: boolean;
  displayColor: string | null;
  // The one field here whose omission keeps the current value (false for a non-absence kind).
  requiresCertificate?: boolean;
};

// Body of PATCH /shift-codes/{id}/display-color - unlike kind, displayColor may be omitted or
// sent null to clear a code back to unset, so this field is optional rather than required.
export type ShiftCodeDisplayColorUpdateInput = {
  displayColor?: string | null;
};

// GET /roster/employees - narrower than User/GET /users, same reasoning as
// GET /spa-appointments/therapists' own narrower read. `name` is what the roster grid displays
// and sorts by - unlike `email`, it's never absent, including for a no-login account (see
// UserCreateInput).
export type RosterEmployee = {
  id: string;
  name: string;
  email: string | null;
  active: boolean;
  staffArea: StaffArea | null;
};

// An employee's normal roster shape - what POST /roster/generate reads. defaultShiftCodeId is
// nullable: some employees genuinely have no single "usual" code, so generation leaves their
// dates blank for a manager to fill by hand. employeeEmail is null for a no-login account (see
// UserCreateInput) - employeeName is the field to display, never absent.
export type EmployeePattern = {
  employeeUserId: string;
  employeeName: string;
  employeeEmail: string | null;
  staffArea: StaffArea;
  defaultShiftCodeId: string | null;
  weeklyDayOff: Weekday;
  updatedByEmail: string;
  updatedAt: string;
};

export type EmployeePatternInput = {
  staffArea: StaffArea;
  defaultShiftCodeId?: string | null;
  weeklyDayOff: Weekday;
};

// One employee's shift on one date. A day off is the absence of a row here, never a row of its
// own kind. employeeEmail is null for a no-login account (see UserCreateInput) - employeeName is
// the field to display, never absent.
export type RosterEntry = {
  id: string;
  employeeUserId: string;
  employeeName: string;
  employeeEmail: string | null;
  date: string;
  shiftCode: ShiftCode;
  note: string | null;
  locked: boolean;
  // A PENDING shift request on this entry (at most one); absent when there is none.
  pendingShiftRequestId?: string;
  pendingShiftRequestType?: ShiftChangeRequestType;
  // GET /roster only, on a code that needs a certificate: the newest certificate covering this day.
  certificateId?: string | null;
  // On the answer to a write only: this shift runs into the employee's shift of the next or the previous day.
  warning?: string;
  createdAt: string;
  updatedAt: string;
};

// --- Medical certificates (/medical-certificates, POST /roster/medical-leave) ---

// One file's metadata; the content is a separate download (HR director and administrators only).
export type MedicalCertificateFile = {
  id: string;
  originalName: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
};

// A certificate for one employee and a period of hotel dates, both ends inclusive. `note` and `files` are
// health data: the server sends them to the HR director and administrators only, and leaves both out for anyone
// else (a manager), who gets `fileCount` alone.
export type MedicalCertificate = {
  id: string;
  employeeUserId: string;
  employeeName: string;
  fromDate: string;
  toDate: string;
  note?: string;
  uploadedByUserId: string;
  uploadedByName: string;
  createdAt: string;
  fileCount: number;
  files?: MedicalCertificateFile[];
};

// PATCH /medical-certificates/{id}: an omitted field is kept; note null clears it.
export type MedicalCertificateUpdateInput = {
  fromDate?: string;
  toDate?: string;
  note?: string | null;
};

export type RosterMedicalLeaveResult = {
  createdDates: string[];
  replacedDates: string[];
  unchangedDates: string[];
  unlockedDates: string[];
  certificate?: MedicalCertificate | null;
};

export type RosterEntryCreateInput = {
  employeeUserId: string;
  date: string;
  shiftCodeId: string;
  note?: string | null;
};

export type RosterMoveInput = { date: string };
export type RosterReassignInput = { employeeUserId: string };
export type RosterSwapInput = { otherEntryId: string };
// One (staffArea, date) below its StaffAreaCoverageRule.minimumWorking - a warning, never a
// reason a roster can't be saved.
export type RosterCoverageWarning = {
  staffArea: StaffArea;
  date: string;
  workingCount: number;
  minimumWorking: number;
};

// POST /roster/copy - leave both source dates out to copy the whole previous month.
export type RosterCopyInput = {
  year: number;
  month: number;
  sourceFrom?: string;
  sourceTo?: string;
};

export type RosterCopyResult = {
  month: RosterMonth;
  sourceFrom: string;
  sourceTo: string; // the last source date actually used - the range cut to whole weeks
  created: number;
  skippedExisting: number;
  skippedNoCurrentCode: number;
  skippedSickLeave: number; // sick days are never copied
};

export type RosterMonth = {
  year: number;
  month: number;
  entries: RosterEntry[];
  employees: RosterEmployee[];
  // Absent for a manager without the HR function.
  coverageWarnings?: RosterCoverageWarning[];
  // POST /roster/generate only: days left empty because a pattern's default code is sick leave.
  skippedSickLeave?: number;
};

export type StaffAreaCoverageRule = {
  staffArea: StaffArea;
  minimumWorking: number;
  updatedByEmail: string;
  updatedByName?: string;
  updatedAt: string;
};

// --- Excel schedule import ------------------------------------------------
// Two shifts are both written "9" in the hotel's own file - yellow (single) or light blue
// (split), the fill is the only thing telling them apart. See the backend's FillColor doc.
type FillColor = "YELLOW" | "BLUE";

// One distinct name found in the sheet. mapped:false means POST /roster/import/name-mappings
// must resolve it (to an existing account or a new no-login one) before commit can succeed.
export type RosterImportNameEntry = {
  rawName: string;
  occurrences: number;
  mapped: boolean;
  employeeUserId?: string;
  employeeName?: string;
  // The department this name's row sits under. Shown for context on every name; for one resolved
  // by creating a new account, send this same value back as that call's own `staffArea` (see
  // RosterImportNameMappingInput) - it becomes User.staffArea, not part of an EmployeePattern.
  suggestedStaffArea?: StaffArea;
};

// One distinct code, grouped by text alone (plus fillColor for the ambiguous "9") - never by
// area. Which ShiftCode a code text means for a given cell is resolved separately, per area, at
// commit time; the colour-to-text mapping itself is the same fact everywhere in the file.
export type RosterImportCodeEntry = {
  rawCode: string;
  fillColor?: FillColor;
  occurrences: number;
  resolved: boolean;
  shiftCodeDescription?: string;
};

type RosterImportIssue = {
  cellRef?: string;
  message: string;
};

// A cell whose date already has a RosterEntry for that employee - always skipped, never
// overwritten. Resolving one (if the new value should win) means clearing the existing entry by
// hand first and re-running the import.
type RosterImportCollision = {
  employeeName: string;
  date: string;
  existingShiftCodeDescription: string;
  newShiftCodeDescription: string;
};

// An existing entry "Replace this month" leaves although the file says something else for that
// day: locked, or sick leave (a code that needs a medical certificate, with or without one).
export type RosterImportKeptEntry = {
  employeeName: string;
  date: string;
  existingShiftCode: string;
  existingShiftCodeDescription: string;
  reason: "LOCKED" | "SICK_LEAVE" | "INACTIVE";
};

// Response of POST /roster/import/preview - a dry run, writes nothing. canCommit is true only
// once every name is mapped, every "9" colour is resolved, and issues is empty.
export type RosterImportPreview = {
  importId: string;
  year: number;
  month: number;
  names: RosterImportNameEntry[];
  codes: RosterImportCodeEntry[];
  issues: RosterImportIssue[];
  collisions: RosterImportCollision[];
  // With replaceMonth it counts the new days and the replacements of a different code.
  entriesToCreate: number;
  canCommit: boolean;
  // The mode the upload was made with (the server keeps it with the staged file). The next three
  // are 0 / empty unless it is true, and collisions is empty then.
  replaceMonth: boolean;
  entriesToRemove: number;
  entriesUnchanged: number;
  kept: RosterImportKeptEntry[];
  // Days of the month the sheet has no column for - no entry on them is added or removed.
  missingDays: number[];
};

// Body of POST /roster/import/name-mappings - exactly one of employeeUserId or newEmployeeName.
export type RosterImportNameMappingInput = {
  rawName: string;
  employeeUserId?: string;
  newEmployeeName?: string;
  // Meaningful only with newEmployeeName - send RosterImportNameEntry.suggestedStaffArea back
  // here to become the new account's User.staffArea. Ignored when mapping to an existing account.
  staffArea?: StaffArea;
};

export type RosterImportNameMappingResult = {
  rawName: string;
  employeeUserId: string;
  employeeName: string;
};

// Not scoped to an area - which code text a colour means is the same fact everywhere in the
// file. shiftCodeId just needs to point at an active ShiftCode whose own shape (single interval
// or two) matches fillColor.
export type RosterImportColorMappingInput = {
  rawCode: string;
  fillColor: FillColor;
  shiftCodeId: string;
};

export type RosterImportColorMappingResult = {
  rawCode: string;
  fillColor: FillColor;
  resolvedCode: string;
};

export type RosterImportResult = {
  year: number;
  month: number;
  created: number;
  skippedCollisions: number;
  // Replace mode only; 0 in the ordinary one.
  removed: number;
  unchanged: number;
  kept: number;
};

// --- Roster grid re-import (ADMIN only) - re-imports a file THIS app's own GET /roster/export
// produced, not the hotel's hand-built schedule (RosterImport* above is that one). See
// RosterGridImportService's own doc: a cell resolves positionally against a hidden export
// timestamp/shift-code dictionary the export embeds - never by matching code text, since
// ShiftCode.code is only unique per (staffArea, code, effectiveFrom), not globally - falling back
// to ordinary name/code-text resolution only for a row or cell with no metadata (added or
// retyped by hand since export). Sync semantics, not wholesale replace: diffRows lists only the
// (employeeUserId, date) cells that actually differ from the current RosterEntry state.

export type RosterGridImportDiffRow = {
  employeeUserId: string;
  employeeName: string;
  date: string;
  // ADD: blank in the DB, coded in the file. REMOVE: coded in the DB, blank in the file. CHANGE: coded differently in each.
  changeType: "ADD" | "REMOVE" | "CHANGE";
  previousCode?: string;
  newCode?: string;
  // POSITIONAL: both the row and this cell matched the export's own hidden metadata. FALLBACK_*:
  // the row and/or this cell had none (added or retyped by hand since export), so that side
  // resolved the ordinary way - by name against /roster/import/name-mappings, and/or by matching
  // newCode against an active ShiftCode for this employee's own area.
  resolution: "POSITIONAL" | "FALLBACK_NAME" | "FALLBACK_CODE" | "FALLBACK_BOTH";
  // True when this REMOVE/CHANGE's existing RosterEntry has locked: true - never overwritten by
  // commit regardless of the file, counted in RosterGridImportResult.skippedLocked instead.
  lockedConflict: boolean;
  // True when the existing RosterEntry (REMOVE/CHANGE only) was created or modified after this
  // file's own exportedAt - the file may not know about a change made after it was exported.
  // Never blocks commit; list it in RosterGridImportCommitInput.excludeCells to skip it.
  staleSinceExport: boolean;
  // Set when newCode resolves, by metadata, to a ShiftCode id listed in RosterGridImportPreview.retiredCodes.
  pendingRetiredCodeId?: string;
  // True when newCode has no metadata and matches no active ShiftCode - listed in RosterGridImportPreview.unknownCodes.
  pendingUnknownCode: boolean;
};

// A ShiftCode id the file's metadata names that no longer resolves to an *active* row -
// superseded by a later definition of the same (staffArea, code) since export. Every field here
// is the exact historical definition read from the export's own metadata, never a guess -
// recreate it (edited first, if the reason it needed recreating is that something was wrong)
// via RosterGridImportRetiredCodeResolution with the same shiftCodeId.
export type RosterGridImportRetiredCode = {
  shiftCodeId: string;
  staffArea: StaffArea | null;
  code: string;
  kind: ShiftCodeKind;
  startTime1?: string;
  endTime1?: string;
  startTime2?: string;
  endTime2?: string;
  countsAsWorked: boolean;
  isPaid: boolean;
  effectiveFrom: string; // the retired row's own original date - recreating always uses today's date instead
  displayColor?: string;
  occurrences: number;
};

// A code with no export metadata at all for this cell (added or retyped by hand since export)
// and no active ShiftCode matching its text either - nothing to prefill from, define it from
// scratch via RosterGridImportUnknownCodeResolution, the same fields POST /shift-codes takes.
export type RosterGridImportUnknownCode = {
  rawCode: string;
  staffArea: StaffArea | null;
  occurrences: number;
};

export type RosterGridImportPreview = {
  importId: string;
  year: number;
  month: number;
  exportedAt: string;
  diffRows: RosterGridImportDiffRow[];
  addCount: number;
  removeCount: number;
  changeCount: number;
  unchangedCount: number;
  // Part of unchangedCount: not edited in the file, but changed on the roster since the export - left as they are.
  notEditedCount: number;
  // People of this month's roster whose row was deleted from the file. Their shifts are left as they are.
  missingEmployees: string[];
  staleCount: number;
  lockedConflictCount: number;
  // A row with no matching employee in the metadata and no exact-name match either - resolve
  // exactly like the hand-built importer's own name entries, via POST /roster/import/name-mappings
  // (the same remembered mapping either importer resolves reuses the other's).
  unmatchedEmployees: RosterImportNameEntry[];
  retiredCodes: RosterGridImportRetiredCode[];
  unknownCodes: RosterGridImportUnknownCode[];
  // True only once unmatchedEmployees, retiredCodes and unknownCodes are all empty - a
  // lockedConflict or staleSinceExport diff row never blocks it.
  canCommit: boolean;
};

export type RosterGridImportRetiredCodeResolution = {
  shiftCodeId: string;
  staffArea?: StaffArea | null;
  code: string;
  kind: ShiftCodeKind;
  startTime1?: string | null;
  endTime1?: string | null;
  startTime2?: string | null;
  endTime2?: string | null;
  countsAsWorked: boolean;
  isPaid: boolean;
  effectiveFrom: string;
  displayColor?: string | null;
};

export type RosterGridImportUnknownCodeResolution = {
  rawCode: string;
  staffArea?: StaffArea | null;
  code: string;
  kind: ShiftCodeKind;
  startTime1?: string | null;
  endTime1?: string | null;
  startTime2?: string | null;
  endTime2?: string | null;
  countsAsWorked: boolean;
  isPaid: boolean;
  effectiveFrom: string;
  displayColor?: string | null;
};

type RosterGridImportExcludedCell = {
  employeeUserId: string;
  date: string;
};

export type RosterGridImportCommitInput = {
  importId: string;
  retiredCodeResolutions?: RosterGridImportRetiredCodeResolution[];
  unknownCodeResolutions?: RosterGridImportUnknownCodeResolution[];
  // Non-locked cells to leave untouched even though the file's diff would otherwise apply them -
  // typically ones flagged staleSinceExport. A locked cell is already always excluded.
  excludeCells?: RosterGridImportExcludedCell[];
};

export type RosterGridImportResult = {
  year: number;
  month: number;
  created: number;
  removed: number;
  changed: number;
  skippedLocked: number;
  skippedExcluded: number;
  createdShiftCodes: number;
};

export type StaffAreaCoverageRuleInput = { minimumWorking: number };

// One raw clock-in or clock-out - not a paired session. Pairing consecutive IN/OUT punches into
// worked intervals happens at read time (GET /attendance/summary), never at write time.
// employeeEmail is null for a no-login account (see UserCreateInput) - attendance exists
// specifically for staff who punch in and out without ever signing into this system, so
// employeeName is the field to display, never absent.
export type AttendancePunch = {
  id: string;
  employeeUserId: string;
  employeeName: string;
  employeeEmail: string | null;
  punchAt: string;
  // The work day the punch counts on - the day before its own date for a clock-out after midnight.
  workDate: string;
  direction: PunchDirection;
  source: PunchSource;
  recordedByEmail: string | null;
  note: string | null;
  createdAt: string;
  // Set on a punch recorded by a day correction (PUT /attendance/day).
  correctionId?: string;
  // Present only on a voided punch - replaced by a correction, counted nowhere, kept as history.
  // Only returned when asked for (GET /attendance?includeVoided=true).
  voidedAt?: string;
  // Absent when the server itself removed a duplicate scan.
  voidedByEmail?: string;
  voidReason?: string;
  // The correction that voided it - the correctionId of the punches that correction recorded.
  voidedByCorrectionId?: string;
};

// Body of PUT /attendance/day: the complete list of that hotel-local day's punches as HH:mm hotel
// time, increasing. Directions aren't sent - they alternate IN/OUT by position. Empty clears the
// day. The old punches are voided, never deleted.
export type AttendanceDayCorrectionInput = {
  employeeUserId: string;
  date: string;
  times: string[];
  reason: string;
};

type ShiftInterval = { startTime: string; endTime: string };

// One day of GET /attendance/summary. shiftCode is null on a day with no RosterEntry (a day off)
// - distinct from OP, which has a shiftCode but an empty plannedIntervals, so a genuinely open day
// never shows a fabricated "0 minutes planned". incomplete is true when punches don't pair off
// evenly (an odd count) - closed only by recording another punch with a note, never inferred.
export type AttendanceDaySummary = {
  date: string;
  shiftCode: ShiftCode | null;
  plannedIntervals: ShiftInterval[];
  punches: AttendancePunch[];
  workedMinutes: number | null;
  incomplete: boolean;
  // The work day is behind us. False for yesterday while its night shift can still be running: only a day that is
  // over is missed or lacks a clock-out.
  over: boolean;
};

// GET /attendance/terminal-health: with no active terminal or a silent one, nobody's "late" or "missed" can be trusted.
export type TerminalHealth = { healthy: boolean; noActiveTerminal: boolean; silentTerminals: string[] };

// "Who's on shift right now" - GET /attendance/today. Computed live from today's ShiftCode
// interval(s) plus today's AttendancePunch rows, same pairing GET /attendance/summary uses - never
// cached, so this is meant to be polled, not fetched once. Only employees with a countsAsWorked
// RosterEntry today appear at all: an ABSENCE-kind entry (PH) and an employee with no entry today
// are both simply absent, same "day off is the absence of a row" convention RosterEntry uses.
export type TodayShiftState =
  | "NOT_YET_ARRIVED"
  | "ON_SHIFT"
  | "FINISHED"
  | "SCHEDULED"
  | "ARRIVING_SOON"
  | "LATE"
  | "BETWEEN_SHIFTS"
  | "MISSED";

// referenceTime's meaning switches with state, deliberately - a raw timestamp, not a
// pre-formatted "in 23 minutes" string, so the frontend derives (and re-derives, every poll tick)
// the relative time itself and it never goes stale between polls on its own. SCHEDULED/
// ARRIVING_SOON/LATE/BETWEEN_SHIFTS/MISSED: the current interval's own expected start time, today.
// ON_SHIFT: the actual punch time of the trailing unmatched IN. FINISHED: the punch time of the
// last completed pair's OUT. NOT_YET_ARRIVED: null - there is nothing to report yet.
export type TodayShiftStatus = {
  // The roster day of this shift: today, or yesterday for a night shift still running past midnight.
  date: string;
  employeeUserId: string;
  employeeName: string;
  staffArea: StaffArea | null;
  shiftCode: ShiftCode;
  state: TodayShiftState;
  referenceTime: string | null;
  // True when there's no RosterEntry behind this row: the employee punched today without being
  // rostered, and `shiftCode` is the server's display-only "OP" fallback, not a planned shift.
  unscheduled: boolean;
  // The employee has no number on the fingerprint terminal, so no punch of theirs can arrive: "late" would be untrue.
  noTerminalPin?: boolean;
};

// GET /attendance/server-time - a diagnostic snapshot of what the backend's own injected Clock
// currently thinks "now" is, so a clock/timezone drift shows up at a glance instead of only as a
// subtly wrong attendance status. `now` is read straight off that clock's own zone, never
// reformatted client-side, so it's never contaminated by the viewer's browser timezone either.
export type ServerTime = {
  now: string;
  zone: string;
};

// A fingerprint terminal (ZKTeco K60) the backend polls for its attendance log - it never calls
// this app. lastSeenAt is set on every successful poll and is the one signal that tells a quiet
// month (nobody punched) apart from a terminal that quietly stopped reporting - see the backend's
// AttendanceDevice doc. Null until the device has ever been reached.
export type AttendanceDevice = {
  id: string;
  name: string;
  serial: string;
  address: string;
  port: number;
  timezone: string;
  active: boolean;
  lastSeenAt: string | null;
  // True if the most recent poll that actually tried a windowed read found this device
  // rejecting it, so every poll since has read the entire log instead of a window - set from
  // what the device answered, never a config guess, cleared the moment a window later succeeds.
  windowedReadUnsupported: boolean;
  createdAt: string;
};

// Full replacement on PATCH, same convention as PrinterInput.
export type AttendanceDeviceInput = {
  name: string;
  serial: string;
  address: string;
  port?: number;
  timezone: string;
  active?: boolean;
};

// Gym equipment over the Tuya cloud (GET /gym/devices and friends). A relay (a fan) reports its real
// state; an air conditioner behind an IR hub cannot, so it only carries the last command this server
// sent. isOn/online/stateReadAt/stateError are absent or null when unknown.
export type GymDeviceType = "RELAY" | "AC_IR";

export type GymAcCommandInput = {
  power: number; // 0 off, 1 on
  mode: number; // 0 cool, 1 heat, 2 auto, 3 fan, 4 dry
  temp: number; // 16..30
  wind: number; // 0 auto, 1..3
};

export type GymAcCommand = GymAcCommandInput & { sentAt: string; sentBy: string };

export type GymDevice = {
  id: string;
  name: string;
  type: GymDeviceType;
  sortOrder: number;
  isOn?: boolean | null;
  online?: boolean | null;
  stateReadAt?: string | null;
  stateError?: string | null;
  lastCommand?: GymAcCommand | null;
};

export type GymDeviceList = { devices: GymDevice[]; fetchedAt: string };

// GET /gym/status - answered from the server's own configuration, never by calling Tuya.
export type GymStatus = {
  // The server has Tuya keys (says nothing about whether Tuya is reachable).
  tuyaConfigured: boolean;
  // Active devices the reservation automation switches (inBookings).
  automatedDeviceCount: number;
};

export type GymDeviceConfig = {
  id: string;
  name: string;
  type: GymDeviceType;
  tuyaDeviceId: string;
  infraredId?: string | null;
  remoteId?: string | null;
  switchCode?: string | null;
  sortOrder: number;
  active: boolean;
  // Whether the reservation automation switches this device (backend default: true for every device).
  inBookings: boolean;
};

export type GymDeviceConfigInput = {
  name: string;
  type: GymDeviceType;
  tuyaDeviceId: string;
  infraredId?: string;
  remoteId?: string;
  switchCode?: string;
  active?: boolean;
  // Omitted: kept on update, true on create.
  inBookings?: boolean;
};

export type TuyaDiscoveredDevice = {
  id: string;
  name: string;
  category: string; // kg switch, wnykq IR hub, qt IR remote
  productName?: string | null;
  online: boolean;
  sub: boolean;
};

export type TuyaRemote = { remoteId: string; name?: string | null };

export type GymTuyaUsage = { month: string; calls: number; quotaHint: number };

// ---- Gym reservations (GET /gym/reservations, /guest/gym/**) ----
// A hotel booking reserves the exclusive gym for a 30-minute-grid slot; the equipment is switched
// around it by the backend's automation (GymAutomation says what it did).
type GymReservationStatus = "BOOKED" | "COMPLETED" | "CANCELLED";

export type GymAutomationDeviceResult = {
  deviceName: string;
  status: "PENDING" | "OK" | "FAILED" | "SKIPPED";
  skipReason?: "COVERED_BY_PREVIOUS" | "NEXT_BOOKING_SOON" | "MISSED" | "CANCELLED" | "DEVICE_REMOVED" | null;
  error?: string | null;
  attempts: number;
};

export type GymAutomationPhase = {
  state: "PENDING" | "OK" | "PARTIAL" | "FAILED" | "SKIPPED";
  at?: string | null;
  results: GymAutomationDeviceResult[];
};

// A phase is absent until the automation reaches it.
export type GymAutomation = { switchOn?: GymAutomationPhase | null; switchOff?: GymAutomationPhase | null };

export type GymReservation = {
  id: string;
  bookingId: string;
  guestName: string;
  roomLabel?: string | null;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  durationMinutes: number;
  status: GymReservationStatus;
  createdByType: "GUEST" | "STAFF";
  createdByName: string;
  cancelledBy?: string | null;
  cancelReason?: string | null;
  automation: GymAutomation;
  createdAt: string;
};

export type GymSchedule = {
  from: string;
  to: string;
  openTime: string;
  closeTime: string;
  stepMinutes: number;
  minDurationMinutes: number;
  maxDurationMinutes: number;
  maxDailyMinutes: number;
  reservations: GymReservation[];
};

export type GymReservationCreateInput = { bookingId: string; date: string; startTime: string; durationMinutes: number };
export type GymReservationScheduleInput = { date: string; startTime: string; durationMinutes: number };

export type GymHallSettings = {
  openTime: string;
  closeTime: string;
  leadMinutes: number;
  acMode: number; // 0 cool, 1 heat, 2 auto, 3 fan, 4 dry
  acTemp: number; // 16..30
  acWind: number; // 0 auto, 1..3
};

// PUT /gym/settings/hall: `saved` is false (nothing written) when the new hours would leave reservations
// outside them and the request was not forced; `outsideHours` lists them either way.
export type GymHallSettingsResult = { settings: GymHallSettings; saved: boolean; outsideHours: GymReservation[] };

type GymGuestStay = { bookingId: string; roomLabel: string | null; checkIn: string; checkOut: string };

export type GymGuestInfo = {
  eligible: boolean;
  message?: string | null;
  stays: GymGuestStay[];
  openTime: string;
  closeTime: string;
  stepMinutes: number;
  minDurationMinutes: number;
  maxDurationMinutes: number;
  maxDailyMinutes: number;
};

export type GymSlot = {
  startTime: string;
  status: "FREE" | "TAKEN" | "PAST" | "DAILY_LIMIT";
  maxDurationMinutes: number; // 0 unless FREE
};

export type GymSlotDay = {
  date: string;
  bookingId: string;
  openTime: string;
  closeTime: string;
  stepMinutes: number;
  remainingMinutes: number;
  slots: GymSlot[];
};

export type GymGuestReservation = {
  id: string;
  bookingId: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  status: GymReservationStatus;
  canCancel: boolean;
};

// ---- Lighting (WLED controllers, GET /lighting/devices and friends) ----
// Mirrors the backend's openapi.yaml, tag Lighting. When a controller does not answer it is
// online:false with stateError, and isOn/brightness/presetId are absent.

// GET /lighting/status - the server's own configuration, never a call to a controller.
export type LightingStatus = {
  // False until the server has LIGHTING_ALLOWED_CIDRS: lighting is then off (409 on the calls that
  // would send a request to a controller, an empty device list).
  configured: boolean;
};

export type LightingPreset = { id: number; name: string };

export type LightingDevice = {
  id: string;
  name: string;
  location?: string | null;
  sortOrder?: number;
  online: boolean;
  isOn?: boolean;
  // WLED's bri: 0-255, the last brightness while the lights are off.
  brightness?: number;
  // null = no preset applied (WLED clears it when the look is changed by hand).
  presetId?: number | null;
  // This controller's own presets.
  presets: LightingPreset[];
  stateReadAt?: string;
  stateError?: string;
};

export type LightingDeviceList = { configured: boolean; devices: LightingDevice[]; fetchedAt: string };

// At least one field. brightness 0 means off to WLED.
export type LightingStateInput = { isOn?: boolean; brightness?: number; presetId?: number };

export type LightingDeviceConfig = {
  id: string;
  name: string;
  host: string;
  port: number;
  location?: string | null;
  active: boolean;
  sortOrder: number;
};

export type LightingDeviceCreateInput = { name: string; host: string; port?: number; location?: string; active?: boolean };

// Partial: only the fields present change; location "" clears it.
export type LightingDeviceUpdateInput = { name?: string; host?: string; port?: number; location?: string; active?: boolean };

export type LightingDeviceCheckInput = { host: string; port?: number };

type LightingDeviceInfo = { name: string; version: string; ledCount: number; mac: string };

export type LightingDeviceCheckResult = { reachable: boolean; error?: string; info?: LightingDeviceInfo };

// ---- Staff notification centre (backend: Notifications tag, /settings/notifications) -------------------

export type NotificationChannel = "TELEGRAM";

export type NotificationLanguage = "EN" | "TH" | "RU";

export type NotificationType =
  | "LATE"
  | "ABSENT"
  | "BLOCK_CREATED"
  | "BLOCK_LAST_DAY"
  | "BLOCK_EXPIRED_OPEN"
  | "TERMINAL_OFFLINE"
  | "TERMINAL_ONLINE"
  | "SHIFT_REQUEST_NEW"
  | "SHIFT_REQUEST_DECIDED"
  | "SHIFT_REQUEST_EXPIRED"
  | "SHIFT_REQUEST_REMINDER"
  | "SHIFT_EVE_REMINDER"
  | "ROSTER_CHANGED"
  | "MORNING_SUMMARY"
  | "THERAPIST_MORNING"
  | "MANUAL_UPDATED";

// NO_CHANNEL: the recipient had no linked chat when the message was raised.
export type NotificationDeliveryStatus = "PENDING" | "SENT" | "FAILED" | "NO_CHANNEL";

// GET /notifications/status - the server's own configuration, no call to Telegram. botUsername is
// absent until the server has asked Telegram for it once.
export type NotificationStatus = {
  telegramConfigured: boolean;
  botUsername?: string | null;
  lastSuccessAt?: string | null; // when Telegram last answered the poll; absent until the first answer since start
  failingSince?: string | null; // start of the current series of failed polls; absent while Telegram answers
  consecutiveFailures: number;
  // How requests go out right now. With a proxy configured DIRECT means the server fell back and is probing again.
  telegramRoute: "DIRECT" | "PROXY";
  telegramProxyConfigured: boolean; // the address itself is never returned
  manualFeedConfigured: boolean; // whether the server is told where the manual's "What's new" list is
  manualFeedReadAt?: string | null; // when it last read it; absent while it never did since start
  manualFeedFailingSince?: string | null; // start of the current series of failed reads
  manualFeedUnreadable?: boolean; // configured, but the last read failed or none has succeeded for two sweeps
};

// GET/PUT /settings/notifications (ADMIN). Times are hotel (Asia/Bangkok) "HH:mm".
export type NotificationSettings = {
  lateEnabled: boolean;
  lateGraceMinutes: number;
  minLateGraceMinutes: number; // read only: the terminal's poll interval in minutes
  absenceEnabled: boolean;
  absenceMinutes: number;
  blockCreatedEnabled: boolean;
  blockLastDayEnabled: boolean;
  blockExpiredEnabled: boolean;
  terminalAlertsEnabled: boolean;
  terminalSilenceMinutes: number;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
  morningTime: string;
  defaultLanguage: NotificationLanguage;
  lateRecipientUserIds: string[];
  directorUserIds: string[];
  manualUpdatesEnabled: boolean; // tell the directors about a new "What's new" note, one message a day at most
  updatedAt: string;
};

export type NotificationSettingsUpdateInput = Omit<NotificationSettings, "minLateGraceMinutes" | "updatedAt">;

// GET /notifications/staff (MANAGER+)
export type NotificationStaffMember = {
  userId: string;
  name: string;
  role: Role;
  isActive: boolean;
  language?: NotificationLanguage; // absent = the settings' default
  telegramLinked: boolean;
  telegramLinkedAt?: string;
  mayManageLink: boolean; // false for a manager looking at an administrator or the HR director
};

// POST /notifications/links/code
export type NotificationLinkCode = {
  userId: string;
  url: string; // https://t.me/<bot>?start=<code>
  expiresAt: string;
};

// GET /notifications/log (MANAGER+)
export type NotificationLogEntry = {
  id: string;
  type: NotificationType;
  recipientUserId: string;
  recipientName: string;
  language: NotificationLanguage;
  text: string;
  createdAt: string;
  deliveryStatus: NotificationDeliveryStatus;
  attempts: number;
  sendAfter?: string; // while PENDING: the earliest moment it will be sent
  sentAt?: string;
  error?: string;
};

// ---- Shift requests and the staff Telegram bot (backend: ShiftRequests tag, /settings/staff-bot) -------------

export type ShiftChangeRequestType = "MOVE" | "DELETE";
export type ShiftChangeRequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" | "EXPIRED";
type ShiftChangeRequestChannel = "TELEGRAM" | "ADMIN_UI";

// How many of the employee's department would still work on the day(s) concerned. Present only while the
// request is PENDING and only when the department has a minimum. A warning, never a block.
export type ShiftRequestCoverage = {
  staffArea: StaffArea;
  minimumWorking: number;
  sourceDate: string;
  sourceWorkingAfter: number;
  targetDate?: string;
  targetWorkingAfter?: number;
  belowMinimum: boolean;
};

// GET /shift-change-requests. The shift fields are a snapshot from when the request was filed.
export type ShiftChangeRequest = {
  id: string;
  employeeUserId: string;
  employeeName: string;
  rosterEntryId?: string; // absent once the entry was deleted
  type: ShiftChangeRequestType;
  status: ShiftChangeRequestStatus;
  channel: ShiftChangeRequestChannel;
  reason?: string;
  shiftDate: string;
  shiftCode: string;
  shiftTimes?: string;
  targetDate?: string;
  coverage?: ShiftRequestCoverage;
  createdAt: string;
  decidedByUserId?: string;
  decidedByName?: string;
  decidedAt?: string;
  decisionComment?: string;
  expiredReason?: string;
  // The caller is one of today's deciders for THIS request and it is still PENDING.
  callerMayDecide: boolean;
  // Filed by the HR director: they never decide their own, an administrator does (even with the fallback off).
  requiresAdministrator: boolean;
};

export type ShiftChangeDecisionInput = { decision: "APPROVE" | "REJECT"; comment?: string };

export type ShiftRequestDeciders = {
  hrUserId?: string;
  hrName?: string;
  vacationFrom?: string;
  vacationTo?: string;
  onVacationToday: boolean;
  fallbackToAdmin: boolean;
  effectiveDeciders: string[];
  callerMayDecide: boolean;
};

export type HrVacationInput = { from?: string; to?: string };

// GET/PUT /settings/staff-bot (ADMIN). Times are hotel "HH:mm".
export type StaffBotSettings = {
  myShiftsEnabled: boolean;
  myDayEnabled: boolean;
  myMonthEnabled: boolean;
  myRequestsEnabled: boolean;
  botSettingsEnabled: boolean;
  requestsEnabled: boolean;
  moveRequestsEnabled: boolean;
  deleteRequestsEnabled: boolean;
  requestMinHoursBefore: number;
  allowTodayRequests: boolean;
  moveWindowDays: number;
  moveMaxDaysAhead: number;
  reasonRequired: boolean;
  myShiftsDays: number;
  fallbackToAdmin: boolean;
  pendingReminderEnabled: boolean;
  pendingReminderHours: number;
  eveReminderEnabled: boolean;
  eveReminderTime: string;
  eveReminderDefaultOn: boolean;
  rosterChangeEnabled: boolean;
  rosterChangeHorizonDays: number;
  rosterChangeDelayMinutes: number;
  // Part two: role screens, the managers' summary and the morning messages (hotel times are "HH:mm").
  engineerTasksEnabled: boolean;
  housekeeperBlocksEnabled: boolean;
  housekeeperBlocksDays: number;
  therapistScheduleEnabled: boolean;
  therapistScheduleDays: number;
  therapistMorningEnabled: boolean;
  therapistMorningTime: string;
  therapistMorningDefaultOn: boolean;
  whoIsOnShiftEnabled: boolean;
  whoIsOnShiftForHr: boolean;
  summaryCommandEnabled: boolean;
  morningSummaryEnabled: boolean;
  morningSummaryTime: string;
  summaryArrivals: boolean;
  summaryDepartures: boolean;
  summaryInHouse: boolean;
  summaryOccupancy: boolean;
  summaryRooms: boolean;
  summaryStaff: boolean;
  summaryRequests: boolean;
  summaryRoomConflicts: boolean;
  updatedAt: string;
};

export type StaffBotSettingsUpdateInput = Omit<StaffBotSettings, "updatedAt">;

// --- Booking tracker (GET /reports/booking-tracker, MANAGER+) -------------------------------------------
// Every figure is the server's: money is a decimal string, a percentage is percent with two decimals, and a figure
// that cannot be computed is null. Nothing here is ever summed or divided on the client.

// One stay month; with month null it is the total row (and physicalRooms is null there too).
export type BookingTrackerMonth = {
  month: string | null;
  physicalRooms: number | null;
  nightsInMonth: number;
  blockedRoomNights: number;
  availableRoomNights: number;
  bookedRoomNights: number;
  occupancyPercent: string | null;
  grossRevenue: string;
  packageRevenue: string;
  serviceCharge: string;
  vat: string;
  breakfastRevenue: string;
  netRoomRevenue: string;
  netAdr: string | null;
  baselineRoomNights: number | null;
  baselineNetRevenue: string | null;
  targetRoomNights: number | null;
  stillNeededRoomNights: number | null;
  pickupVsBaseline: number | null;
};

type BookingTrackerChannelRow = {
  channel: BookingChannel | null; // null on the total row
  roomNights: number;
  netRoomRevenue: string;
  netAdr: string | null;
  roomNightSharePercent: string | null;
  revenueSharePercent: string | null;
};

type BookingTrackerChannelRank = {
  rank: number;
  channel: BookingChannel;
  netRoomRevenue: string;
  roomNights: number;
};

type BookingTrackerBucket = {
  label: string;
  fromDays: number;
  toDays: number | null;
  roomNights: number;
  netRoomRevenue: string;
  roomNightSharePercent: string | null;
};

type BookingTrackerWeek = {
  weekStart: string;
  roomNights: number;
  netRoomRevenue: string;
};

// One Friday's frozen reading of one stay month; only reason / nextAction / owner / dueDate are editable.
export type BookingTrackerSnapshot = {
  id: string;
  snapshotDate: string;
  stayMonth: string;
  late: boolean;
  roomNights: number;
  netRoomRevenue: string;
  occupancyPercent: string | null;
  pickupRoomNights: number | null;
  pickupNetRevenue: string | null;
  reason: string | null;
  nextAction: string | null;
  owner: string | null;
  dueDate: string | null;
};

export type BookingTrackerReport = {
  fromMonth: string;
  toMonth: string;
  stayMonth: string | null;
  positionDate: string;
  vatRate: string;
  serviceChargeRate: string;
  months: BookingTrackerMonth[];
  total: BookingTrackerMonth;
  channels: { rows: BookingTrackerChannelRow[]; total: BookingTrackerChannelRow; ranking: BookingTrackerChannelRank[] };
  trends: { averageBookingWindowDays: string | null; buckets: BookingTrackerBucket[]; weeks: BookingTrackerWeek[] };
  weeklyReview: BookingTrackerSnapshot[];
};

// PUT /reports/booking-tracker/months/{month}: replaces the three inputs, an omitted or null one is cleared.
export type BookingTrackerMonthTargetsInput = {
  targetRoomNights: number | null;
  baselineRoomNights: number | null;
  baselineNetRevenue: string | null;
};

export type BookingTrackerMonthTargets = BookingTrackerMonthTargetsInput & { month: string };

// PATCH /reports/booking-tracker/snapshots/{id}: an omitted field is left alone, null clears it.
export type BookingTrackerSnapshotUpdateInput = {
  reason?: string | null;
  nextAction?: string | null;
  owner?: string | null;
  dueDate?: string | null;
};

// GET/PUT /settings/service-charge (ADMIN): the rate the tracker takes out of room prices, for that analysis only.
export type ServiceChargeSettings = { serviceChargeRate: string; updatedAt: string };

// GET/PUT /settings/vat (ADMIN).
export type VatSettings = { vatRate: string; updatedAt: string };

// GET /reports/future-bookings (MANAGER+): arrivals in a date range by status. Every figure is the server's.
type FutureBookingRow = {
  bookingId: string;
  guestName: string;
  // The room type and physical room of the booking's first night.
  roomName: string;
  roomUnitLabel: string | null;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  channel: BookingChannel;
  status: BookingStatus;
  totalPrice: string;
  balanceDue: string;
  notes: string | null;
};

type FutureBookingsStatusSummary = {
  status: BookingStatus;
  bookings: number;
  nights: number;
  // Sum of the rows' totalPrice, computed by the server.
  totalPrice: string;
};

export type FutureBookingsReport = {
  from: string;
  to: string;
  statuses: BookingStatus[];
  rows: FutureBookingRow[];
  summary: FutureBookingsStatusSummary[];
};

// One row of GET /housekeeping/rooms (CASHIER+ or the HOUSEKEEPER function): a room's cleaning state and whether
// someone is in it. Deliberately nothing about who, or about money.
export type HousekeepingRoom = {
  roomUnitId: string;
  roomId: string;
  roomName: string;
  unitLabel: string;
  isActive: boolean;
  housekeepingStatus: HousekeepingStatus;
  occupied: boolean;
  // A guest expected today who has not checked in - also while someone is still in the room.
  arrivingToday: boolean;
  departingToday: boolean;
  overdueDays: number;
  outOfOrder: boolean;
};

// Booking.checkInRoomNeeded: the part of the stay that must get a room before check-in today, and the server's sentence
// (its 400). `checkIn`/`checkOut` are that part's own dates.
export type SegmentNeedingRoom = {
  segmentId: string;
  roomId: string;
  roomName: string;
  checkIn: string;
  checkOut: string;
  reason: string;
};

type CheckInRoomNeeded = SegmentNeedingRoom & { night: string };

// Booking.pendingRoomMove: a guest in the house whose move took effect with no room picked. `reason` is the line to
// show; `stayingInRoom` the room they are still in.
type PendingRoomMove = SegmentNeedingRoom & { stayingInRoom?: string | null };

// The warning on a guest a planned move put into a room an earlier guest has not left: `reason` is the line to show,
// `bookingId` that earlier guest's, `state` why they are still there.
type RoomStillHeldState = "PAST_CHECK_OUT" | "AWAITING_ROOM" | "DUE_OUT_TODAY";
export type RoomStillHeld = { bookingId: string; guestName: string; state: RoomStillHeldState; reason: string };

export type PropertyMapArrivalWithoutRoom = { bookingId: string; guestName: string; roomNeeded: CheckInRoomNeeded };

// ---- Payslips (Staff -> Payslips; ADMIN or the HR function) ----------------------------------------------------
// Mirrors openapi.yaml's Payslip* schemas. Every total is the server's - the client never sums. An optional field the
// server has no value for arrives as null (not absent), hence "| null".

export type PayslipSide = "INCOME" | "DEDUCTION";
export type PayslipStatus = "DRAFT" | "ISSUED" | "VOID";

export type PayslipLine = {
  id: string;
  side: PayslipSide;
  position: number;
  // A frozen copy of the template's label; displayLabel is what is printed ("Other (uniform)").
  label: string;
  displayLabel: string;
  allowsNote: boolean;
  note?: string | null;
  amount: string;
};

export type Payslip = {
  id: string;
  employeeUserId: string;
  period: string; // YYYY-MM
  employeeName: string;
  department?: string | null;
  position?: string | null;
  joinDate?: string | null; // YYYY-MM-DD
  codeName?: string | null;
  title: string;
  companyNameTh: string;
  addressTh: string;
  addressEn: string;
  status: PayslipStatus;
  lines: PayslipLine[];
  totalIncome: string;
  totalDeduction: string;
  netIncome: string;
  issuedAt?: string | null;
  issuedByName?: string | null;
  voidedAt?: string | null;
  voidedByName?: string | null;
  voidReason?: string | null;
  createdAt: string;
  updatedAt: string;
  // Only on the response of POST /payslips: where the new draft's content came from.
  prefilledFrom?: PayslipPrefillSource | null;
};

export type PayslipPrefillSource = "EMPLOYEE_DEFAULTS" | "PREVIOUS_SLIP" | "EMPLOYEE_RECORD";

export type PayslipSummary = {
  id: string;
  employeeUserId: string;
  employeeName: string;
  department?: string | null;
  period: string;
  status: PayslipStatus;
  netIncome: string;
  issuedAt?: string | null;
};

// POST /payslips/issue-all: every draft of a month issued one by one; `failed` names the ones that stayed drafts.
export type PayslipIssueAllResult = { issuedCount: number; failed: { id: string; employeeName: string; reason: string }[] };

export type PayslipTemplateLine = { label: string; allowsNote: boolean };

// GET /payslips/profiles, PUT /payslips/profiles/{employeeUserId}, POST /payslips/{id}/save-as-profile: what stays
// the same from one payslip of an employee to the next. Standard amounts are inputs, not totals - nothing here is summed.
type PayslipProfileLine = {
  side: PayslipSide;
  label: string;
  amount: string;
  // False when the template no longer has this label: the amount is ignored when a slip is made.
  inTemplate: boolean;
};

export type PayslipProfile = {
  employeeUserId: string;
  employeeName: string; // the user record's name
  active: boolean;
  hasProfile: boolean;
  displayName?: string | null;
  department?: string | null;
  position?: string | null;
  joinDate?: string | null; // YYYY-MM-DD
  codeName?: string | null;
  standardLines: PayslipProfileLine[];
};

export type PayslipProfileOverview = {
  incomeLines: PayslipTemplateLine[];
  deductionLines: PayslipTemplateLine[];
  employees: PayslipProfile[];
};

// GET/PUT /settings/payslip (ADMIN): what a NEW payslip copies.
export type PayslipSettings = {
  title: string;
  companyNameTh: string;
  addressTh: string;
  addressEn: string;
  incomeLines: PayslipTemplateLine[];
  deductionLines: PayslipTemplateLine[];
  updatedAt: string;
};
