import type { Metadata } from "next";
import Link from "next/link";
import MenuThumb from "@/components/MenuThumb";
import { formatBaht } from "@/lib/money";
import { groupGuestMenu, guestPhotoCredit } from "@/lib/menuPhoto";
import { SHARE_IMAGE } from "@/lib/siteMeta";
import { loadPublicMenu } from "@/lib/publicMenu";

export const metadata: Metadata = {
  title: "Menu - The Sunset Beach Resort & Spa",
  description: "The menu of L'Ananas Restaurant & Bar at The Sunset Beach Resort & Spa, Koh Samui.",
  openGraph: {
    title: "Menu - The Sunset Beach Resort & Spa",
    description: "The menu of L'Ananas Restaurant & Bar at The Sunset Beach Resort & Spa, Koh Samui.",
    type: "website",
    images: [SHARE_IMAGE],
  },
};

export default async function GuestMenuPage() {
  const items = await loadPublicMenu();
  const sections = items ? groupGuestMenu(items) : [];

  return (
    <>
      <section className="pt-12 pb-8 text-center px-6">
        <p className="eyebrow text-sea mb-2">L&rsquo;Ananas Restaurant &amp; Bar</p>
        <h1 className="font-display italic text-4xl">Menu</h1>
      </section>

      {items === null ? (
        <p className="mx-auto max-w-xl px-6 py-16 text-center text-cream/70" role="alert">
          The menu could not be loaded right now. Please try again in a moment, or ask our staff.
        </p>
      ) : sections.length === 0 ? (
        <p className="mx-auto max-w-xl px-6 py-16 text-center text-cream/70">
          There is nothing on the menu at the moment. Please ask our staff.
        </p>
      ) : (
        <>
          <nav aria-label="Menu categories" className="sticky top-20 z-30 bg-ink/95 backdrop-blur border-b border-cream/10">
            <ul className="mx-auto max-w-3xl px-4 py-3 flex gap-2 overflow-x-auto">
              {sections.map((s) => (
                <li key={s.id} className="shrink-0">
                  <a
                    href={`#${s.id}`}
                    className="block rounded-full bg-ink2 hover:bg-ink3 transition-colors px-4 py-2 text-sm text-cream/80 whitespace-nowrap"
                  >
                    {s.category}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="mx-auto max-w-3xl px-4 pb-16">
            {sections.map((section) => (
              <section key={section.id} id={section.id} className="scroll-mt-40 pt-10">
                <h2 className="font-display italic text-2xl mb-4">{section.category}</h2>
                <ul className="divide-y divide-cream/10">
                  {section.items.map((item) => {
                    const credit = guestPhotoCredit(item);
                    return (
                      <li key={item.id} className="py-2">
                        <Link
                          href={`/menu/${item.id}`}
                          className="group -mx-2 flex gap-4 rounded-xl p-2 transition-colors hover:bg-ink2 focus-visible:bg-ink2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sea"
                        >
                          <MenuThumb imagePath={item.imagePath} alt={item.name} className="w-24 h-24 sm:w-28 sm:h-28" sizes="112px" />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-baseline justify-between gap-3">
                              <h3 className="font-display text-lg leading-snug">{item.name}</h3>
                              <p className="text-coral shrink-0">{formatBaht(item.price)}</p>
                            </div>
                            {item.description && <p className="mt-1 text-sm text-cream/65 leading-relaxed">{item.description}</p>}
                          </div>
                          <span aria-hidden="true" className="self-center shrink-0 text-xl text-cream/35 group-hover:text-cream/80">
                            &rsaquo;
                          </span>
                        </Link>
                        {/* Outside the row's link: the credit is a link of its own. */}
                        {credit && (
                          <p className="mt-1 text-[10px] leading-tight text-cream/40">
                            {credit.href ? (
                              <a href={credit.href} target="_blank" rel="nofollow noopener noreferrer" className="hover:text-cream/70 underline-offset-2 hover:underline">
                                {credit.text}
                              </a>
                            ) : (
                              credit.text
                            )}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
            <p className="mt-12 text-center text-xs text-cream/45">Photos are for illustration; dishes may vary.</p>
          </div>
        </>
      )}
    </>
  );
}
