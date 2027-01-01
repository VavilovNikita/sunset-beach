import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import DishPhoto from "@/components/DishPhoto";
import { resolveImageUrl } from "@/lib/backend";
import { findDish, metaDescription } from "@/lib/menuDish";
import { groupGuestMenu, guestPhotoCredit } from "@/lib/menuPhoto";
import { formatBaht } from "@/lib/money";
import { loadPublicMenu } from "@/lib/publicMenu";
import { SHARE_IMAGE } from "@/lib/siteMeta";
import { SITE_URL } from "@/lib/siteUrl";

type Props = { params: Promise<{ id: string }> };

const GENERIC_DESCRIPTION = "The menu of L'Ananas Restaurant & Bar at The Sunset Beach Resort & Spa, Koh Samui.";

async function loadDish(id: string) {
  const items = await loadPublicMenu();
  return items === null ? null : { dish: findDish(groupGuestMenu(items), id) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params;
  const dish = (await loadDish(params.id))?.dish;
  if (!dish) return { title: "Menu - The Sunset Beach Resort & Spa", description: GENERIC_DESCRIPTION };
  const { item } = dish;
  const title = `${item.name} - Menu - The Sunset Beach Resort & Spa`;
  const description = metaDescription(item.description) ?? GENERIC_DESCRIPTION;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      // Absolute: a shared link is read from outside the site.
      images: item.imagePath ? [`${SITE_URL}${resolveImageUrl(item.imagePath)}`] : [SHARE_IMAGE],
    },
  };
}

export default async function GuestDishPage(props: Props) {
  const params = await props.params;
  const loaded = await loadDish(params.id);
  if (loaded === null) {
    return (
      <p className="mx-auto max-w-xl px-6 py-32 text-center text-cream/70" role="alert">
        The menu could not be loaded right now. Please try again in a moment, or ask our staff.
      </p>
    );
  }
  if (!loaded.dish) notFound();

  const { item, section, previous, next } = loaded.dish;
  const credit = guestPhotoCredit(item);

  return (
    <article className="mx-auto max-w-3xl px-4 pt-6 pb-16">
      <Link href={`/menu#${section.id}`} className="inline-flex items-center min-h-11 text-sm text-cream/70 hover:text-cream">
        &larr; Menu
      </Link>

      <div className="mt-2">
        <DishPhoto key={item.id} imagePath={item.imagePath} alt={item.name} />
        {credit && (
          <p className="mt-2 text-xs text-cream/40">
            {credit.href ? (
              <a href={credit.href} target="_blank" rel="nofollow noopener noreferrer" className="hover:text-cream/70 underline-offset-2 hover:underline">
                {credit.text}
              </a>
            ) : (
              credit.text
            )}
          </p>
        )}
      </div>

      <p className="eyebrow text-sea mt-8 mb-2">{section.category}</p>
      <h1 className="font-display italic text-4xl break-words">{item.name}</h1>
      <p className="mt-3 text-xl text-coral">{formatBaht(item.price)}</p>
      {item.description && <p className="mt-4 text-cream/75 leading-relaxed whitespace-pre-line break-words">{item.description}</p>}

      {(previous || next) && (
        <nav aria-label={`More in ${section.category}`} className="mt-10 grid grid-cols-2 gap-4 border-t border-cream/10 pt-4 text-sm">
          {previous ? (
            <Link href={`/menu/${previous.id}`} className="flex items-center min-h-11 text-cream/70 hover:text-cream">
              &larr; {previous.name}
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link href={`/menu/${next.id}`} className="flex items-center justify-end min-h-11 text-right text-cream/70 hover:text-cream">
              {next.name} &rarr;
            </Link>
          )}
        </nav>
      )}

      <p className="mt-10 text-center text-xs text-cream/45">Photos are for illustration; dishes may vary.</p>
    </article>
  );
}
