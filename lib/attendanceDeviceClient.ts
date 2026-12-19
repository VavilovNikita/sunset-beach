// Shared client-side calls for /attendance/devices (components/admin/AttendanceDeviceManager.tsx).
// Mirrors lib/printerClient.ts exactly - same physical-networked-device CRUD shape.
import { adminRequest, adminJsonInit, type AdminResult } from "@/lib/adminFetch";
import type { AttendanceDevice, AttendanceDeviceInput } from "@/lib/types";

export async function createAttendanceDevice(input: AttendanceDeviceInput): Promise<AdminResult<AttendanceDevice>> {
  return adminRequest<AttendanceDevice>("/attendance/devices", adminJsonInit("POST", input), "Could not register the device.");
}

// PATCH is a full replace on this API, same as PrinterManager.
export async function updateAttendanceDevice(id: string, input: AttendanceDeviceInput): Promise<AdminResult<AttendanceDevice>> {
  return adminRequest<AttendanceDevice>(`/attendance/devices/${id}`, adminJsonInit("PATCH", input), "Could not save the device.");
}

// Plain list refetch - AttendanceDeviceManager polls this so lastSeenAt (and the next-poll
// countdown derived from it) moves without a manual page refresh.
export async function listAttendanceDevices(): Promise<AdminResult<AttendanceDevice[]>> {
  return adminRequest<AttendanceDevice[]>("/attendance/devices", undefined, "Could not load devices.");
}

// Forces a full re-read regardless of the device's usual windowed poll - see the backend's
// POST /attendance/devices/{id}/resync doc. Returns 200 either way; whether it actually reached
// the device is read off the returned lastSeenAt, not a separate success flag.
export async function resyncAttendanceDevice(id: string): Promise<AdminResult<AttendanceDevice>> {
  return adminRequest<AttendanceDevice>(`/attendance/devices/${id}/resync`, adminJsonInit("POST"), "Could not reach the device.");
}
