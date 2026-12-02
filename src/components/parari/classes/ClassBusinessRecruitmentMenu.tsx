import Link from "next/link";
import type { ClassBusinessFrontLink } from "@/lib/classBusinessFront";

export function recruitmentMenuItems(links: ClassBusinessFrontLink[]) {
  const items = new Map<string, string>();
  for (const link of links) {
    if (link.href && !items.has(link.href)) items.set(link.href, link.title);
    for (const intake of link.course?.intakes ?? []) {
      if (!items.has(intake.href)) items.set(intake.href, intake.title);
    }
  }
  return Array.from(items, ([href, title]) => ({ href, title }));
}

export default function ClassBusinessRecruitmentMenu({ name, items }: {
  name: string;
  items: ReturnType<typeof recruitmentMenuItems>;
}) {
  return <article className="mx-auto w-full max-w-xl">
    <h1 className="mb-8 break-words text-3xl font-bold tracking-tight text-neutral-950 sm:text-4xl">{name}</h1>
    <ul aria-label="募集メニュー" className="divide-y divide-neutral-200 rounded-2xl border border-neutral-200 bg-white">
      {items.map(({ href, title }) => <li key={href}>
        <Link href={href} className="flex min-h-14 items-center justify-between gap-4 px-4 py-3 text-base font-medium text-neutral-900 hover:bg-neutral-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px]">
          <span className="min-w-0 break-words">{title}</span>
          <span aria-hidden="true" className="shrink-0 text-neutral-500">›</span>
        </Link>
      </li>)}
    </ul>
  </article>;
}
