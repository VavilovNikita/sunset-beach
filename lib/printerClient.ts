// Shared client-side calls for /printers (components/admin/pos/PrinterManager.tsx).
import { adminRequest, adminJsonInit, type AdminResult } from "@/lib/adminFetch";
import type { Printer, PrinterInput, PrintJob } from "@/lib/posTypes";

export async function createPrinter(input: PrinterInput): Promise<AdminResult<Printer>> {
  return adminRequest<Printer>("/printers", adminJsonInit("POST", input), "Could not create printer.");
}

// PATCH is a full replace on this API, same as TableManager/MenuItemForm.
export async function updatePrinter(id: string, input: PrinterInput): Promise<AdminResult<Printer>> {
  return adminRequest<Printer>(`/printers/${id}`, adminJsonInit("PATCH", input), "Could not save printer.");
}

export async function testPrint(printerId: string): Promise<AdminResult<PrintJob>> {
  return adminRequest<PrintJob>(`/printers/${printerId}/test`, adminJsonInit("POST"), "Could not reach the printer.");
}
