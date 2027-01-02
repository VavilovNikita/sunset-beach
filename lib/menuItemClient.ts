// Shared client-side call for POST/PATCH /menu (components/admin/pos/MenuItemForm.tsx).
import { adminRequest, adminJsonInit, type AdminResult } from "@/lib/adminFetch";
import type { MenuDepartment, MenuItem } from "@/lib/posTypes";

export type MenuItemInput = {
  name: string;
  description: string;
  category: string;
  department: Exclude<MenuDepartment, "SPA">;
  price: number;
  isAvailable: boolean;
  durationMinutes: null;
};

export async function createMenuItem(input: MenuItemInput): Promise<AdminResult<MenuItem>> {
  return adminRequest<MenuItem>("/menu", adminJsonInit("POST", input), "Something went wrong.");
}

export async function updateMenuItem(itemId: string, input: MenuItemInput): Promise<AdminResult<MenuItem>> {
  return adminRequest<MenuItem>(`/menu/${itemId}`, adminJsonInit("PATCH", input), "Something went wrong.");
}

// Only "on the menu or not": the full PATCH above replaces the whole item.
export async function setMenuItemAvailability(itemId: string, isAvailable: boolean): Promise<AdminResult<MenuItem>> {
  return adminRequest<MenuItem>(`/menu/${itemId}/availability`, adminJsonInit("PATCH", { isAvailable }), "Could not change this item.");
}

export async function setMenuCategoryOrder(categories: string[]): Promise<AdminResult<MenuItem[]>> {
  return adminRequest<MenuItem[]>("/menu/category-order", adminJsonInit("PATCH", { categories }), "Could not save the order.");
}
