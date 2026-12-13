"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./icons";

export function NavLinks({ items }: { items: { slug: string; label: string }[] }) {
  const path = usePathname();
  return (
    <ul className="flex gap-1 overflow-x-auto px-3 pb-3 md:block md:space-y-1 md:overflow-visible md:pb-0">
      {items.map((i) => {
        const on = path === `/${i.slug}` || path.startsWith(`/${i.slug}/`);
        return (
          <li key={i.slug} className="flex-none">
            <Link
              href={`/${i.slug}`}
              aria-current={on ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${on ? "bg-navy text-white shadow-[inset_3px_0_0_0_#2dd4bf]" : "text-mute hover:bg-white hover:text-navy"}`}
            >
              <Icon name={i.slug} size={18} />
              {i.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
