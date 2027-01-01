import Link from "next/link";
import { backendJson } from "@/lib/backendServer";
import { ADMIN_API_URL } from "@/lib/backend";
import { requireRoleAtLeast, hasRoleAtLeast } from "@/lib/rbac";
import { MENU_DEPARTMENT_LABELS } from "@/lib/posOrders";
import DeleteButton from "@/components/admin/DeleteButton";
import { filterMenuByName, menuCategoryTabs, resolveSelectedCategory } from "@/lib/menuCategories";
import type { MenuItem } from "@/lib/posTypes";
import { formatBaht } from "@/lib/money";
import MenuThumb from "@/components/MenuThumb";
import MenuAvailabilityButton from "@/components/admin/MenuAvailabilityButton";
import MenuCategoryOrder from "@/components/admin/MenuCategoryOrder";
import MenuGuestQr from "@/components/admin/MenuGuestQr";

export const metadata = { title: "Menu" };

export default async function AdminMenuPage(props: { searchParams: Promise<{ category?: string; q?: string }> }) {
  const searchParams = await props.searchParams;
  const user = await requireRoleAtLeast("WAITER");
  const allItems = await backendJson<MenuItem[]>("/menu", { auth: true });
  const canManage = hasRoleAtLeast(user.role, "MANAGER");
  // SPA-department items live on their own screen now (/admin/spa/treatments) - a treatment was
  // never really a restaurant menu item, and duplicating it here would just be a second, stale-
  // prone place to find the same row. The item itself, and its ability to be added to a ticket,
  // are unaffected - see OrderMenuPicker's own "Spa" grouping
  // optgroup, neither of which filters SPA items out.
  const nonSpaItems = allItems.filter((item) => item.department !== "SPA");
  // One category at a time, as tabs - the same grouping OrderMenuPicker gives staff on the floor.
  // A link per tab (not client state), so the selection survives a reload or a back from Edit.
  const tabs = menuCategoryTabs(nonSpaItems);
  const selectedCategory = resolveSelectedCategory(tabs, searchParams.category);
  // A search looks across every category and then replaces the tab filter; without one the open tab decides.
  const query = (searchParams.q ?? "").trim();
  const items = query ? filterMenuByName(nonSpaItems, query) : nonSpaItems.filter((item) => item.category === selectedCategory);

  return (
    <div className="max-w-4xl">
      <div className="flex items-center justify-between mb-8">
        <div>
          <p className="eyebrow text-sea mb-2">Restaurant</p>
          <h1 className="font-display italic text-3xl">Menu</h1>
        </div>
        {canManage && (
          <Link
            href="/admin/pos/menu/new"
            className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2.5 text-sm font-medium"
          >
            New item
          </Link>
        )}
      </div>

      {canManage && <MenuGuestQr />}

      <form method="get" className="flex flex-wrap items-center gap-3 mb-5" role="search">
        <input
          type="search"
          name="q"
          defaultValue={query}
          placeholder="Search the menu by name"
          aria-label="Search the menu by name"
          className="w-full max-w-sm bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm"
        />
        <button type="submit" className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2 text-sm font-medium">
          Search
        </button>
        {query && (
          <Link href="/admin/pos/menu" className="text-sm text-cream/60 hover:text-cream">
            Clear
          </Link>
        )}
      </form>
      {query && (
        <p className="text-xs text-cream/50 mb-4">
          {items.length} {items.length === 1 ? "item" : "items"} matching &ldquo;{query}&rdquo; in all categories.
        </p>
      )}

      {tabs.length > 0 && !query && (
        <div className="flex flex-wrap gap-2 mb-6">
          {tabs.map((tab) => (
            <Link
              key={tab.category}
              href={`/admin/pos/menu?category=${encodeURIComponent(tab.category)}`}
              className={`text-sm rounded-full px-4 py-2 font-medium transition-colors ${
                tab.category === selectedCategory ? "bg-coral text-cream" : "bg-ink2 text-cream/60 hover:text-cream"
              }`}
            >
              {tab.category} <span className="opacity-60">{tab.count}</span>
            </Link>
          ))}
          {canManage && tabs.length > 1 && <MenuCategoryOrder categories={tabs.map((t) => t.category)} />}
        </div>
      )}

      {/* Department was backfilled to KITCHEN on every existing row when this
          column was added — drinks still need reassigning to BAR by hand, so
          it's shown here as its own badge (not folded into the category
          line) to make the leftover KITCHEN drinks easy to spot at a glance. */}
      <div className="space-y-4">
        {items.map((item) => (
          <div
            key={item.id}
            className="flex flex-wrap sm:flex-nowrap items-center gap-x-4 gap-y-2 bg-ink2/40 border border-cream/10 rounded-xl p-4"
          >
            <MenuThumb imagePath={item.imagePath} alt={item.name} variant="admin" className="w-14 h-14" sizes="56px" />
            <div className="flex-1 min-w-0">
              <p className="font-display text-lg">{item.name}</p>
              <p className="text-sm text-cream/60">
                {query && <span>{item.category} · </span>}
                {formatBaht(item.price)}
                {!canManage && !item.isAvailable && " · Sold out"}
              </p>
            </div>
            <span
              className={`text-xs rounded-full px-3 py-1 shrink-0 ${
                item.department === "BAR" ? "bg-sea/15 text-sea" : "bg-cream/10 text-cream/60"
              }`}
            >
              {MENU_DEPARTMENT_LABELS[item.department]}
            </span>
            {canManage && (
              <>
                <MenuAvailabilityButton itemId={item.id} name={item.name} isAvailable={item.isAvailable} />
                <Link href={`/admin/pos/menu/${item.id}/edit`} className="text-sm text-sea hover:text-coral transition-colors">
                  Edit
                </Link>
                <DeleteButton
                  url={`${ADMIN_API_URL}/menu/${item.id}`}
                  confirmText={`Delete "${item.name}"? This can't be undone.`}
                />
              </>
            )}
          </div>
        ))}
        {items.length === 0 && <p className="text-cream/50 text-sm">{query ? "No menu item matches this search." : "No menu items yet."}</p>}
      </div>
    </div>
  );
}
