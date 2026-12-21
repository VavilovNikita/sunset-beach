// Pure helpers for one dish's page on the guest menu.

import type { groupGuestMenu } from "@/lib/menuPhoto";

type Section = ReturnType<typeof groupGuestMenu>[number];
type Item = Section["items"][number];

type Dish = {
  item: Item;
  section: Section;
  previous: Item | null;
  next: Item | null;
};

// The dish with its category section (for the way back) and its neighbours there, in the order of the list. No
// wrapping round: the first dish of a category has no previous one. null = not on the guest menu.
export function findDish(sections: Section[], id: string): Dish | null {
  for (const section of sections) {
    const at = section.items.findIndex((i) => i.id === id);
    if (at !== -1) {
      return {
        item: section.items[at],
        section,
        previous: section.items[at - 1] ?? null,
        next: section.items[at + 1] ?? null,
      };
    }
  }
  return null;
}

const META_LENGTH = 160;

// A dish's description as a page's meta description: one line, at most 160 characters, cut between words where the
// text has them. null when there is no description.
export function metaDescription(description: string | null | undefined): string | null {
  const text = (description ?? "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  const chars = Array.from(text);
  if (chars.length <= META_LENGTH) return text;
  const head = chars.slice(0, META_LENGTH).join("");
  const space = head.lastIndexOf(" ");
  // A very early space (Thai and Chinese text has few) would throw most of the text away.
  const cut = space > META_LENGTH / 2 ? head.slice(0, space) : chars.slice(0, META_LENGTH - 1).join("");
  return `${cut.replace(/[\s.,;:-]+$/, "")}…`;
}
