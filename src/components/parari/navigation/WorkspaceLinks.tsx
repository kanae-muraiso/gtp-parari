"use client";

import Link from "next/link";
import { useRef } from "react";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
import {localizedHref} from "@/lib/parari/i18n/locale";

import LogoutButton from "./LogoutButton";
import NotificationBell from "@/components/parari/notifications/NotificationBell";

import useParariExperience from "@/components/parari/hooks/useParariExperience";
import useParariStaff from "@/components/parari/hooks/useParariStaff";
import { WORKSPACE_PALETTE } from "@/components/parari/navigation/workspacePalette";

type WorkspaceLinksProps = {
  area: "library" | "studio" | "settings" | "operations";
};

function menuLinkClass(active: boolean) {
  return [
    "block rounded-xl px-3 py-2.5 text-sm font-bold transition",
    active
      ? "bg-neutral-950 text-white"
      : "text-neutral-700 hover:bg-neutral-100",
  ].join(" ");
}

export default function WorkspaceLinks({ area }: WorkspaceLinksProps) {
  const { studioEnabled } = useParariExperience();
  const {t,locale}=usePreferredUiLocale("ja");
  const { isStaff } = useParariStaff();
  const accountMenu = useRef<HTMLDetailsElement>(null);

  const closeAccountMenu = () => {
    if (accountMenu.current) accountMenu.current.open = false;
  };

  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-3">
      <div className="flex shrink-0 items-center gap-2">
        <Link
          href={
            area === "library" && studioEnabled
              ? "/my/works"
              : area === "studio"
                ? "/mypage"
                : studioEnabled
                  ? "/my/works"
                  : "/mypage"
          }
          title={
            area === "library" && studioEnabled
              ? t("studio.toStudio")
              : area === "studio"
                ? t("studio.toLibrary")
                : studioEnabled
                  ? t("studio.toStudio")
                  : t("studio.toLibrary")
          }
          className={[
            "inline-flex items-center rounded-lg px-2 py-1.5 text-sm font-black tracking-[0.18em] transition",
            area === "library"
              ? WORKSPACE_PALETTE.library.logo
              : area === "studio"
                ? WORKSPACE_PALETTE.studio.logo
                : "text-neutral-950 hover:bg-neutral-100",
          ].join(" ")}
        >
          PARARI
        </Link>
        {(area === "library" || area === "studio") ? (
          <span className="text-[11px] font-semibold tracking-[0.12em] text-neutral-950">
            {area === "library" ? "LIBRARY" : "STUDIO"}
          </span>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
        <Link href="/editor/quick" className="shrink-0 rounded-lg bg-neutral-950 px-3 py-2 text-xs font-bold text-white transition hover:bg-neutral-800">{t("studio.quickWrite")}</Link>
        <Link href={localizedHref("/extension",locale)} className="shrink-0 rounded-lg px-2 py-1.5 text-xs font-bold tracking-wide text-neutral-700 hover:bg-white/70 hover:text-neutral-950">EXTENSIONS</Link>
        <PublicLocaleSelect locale={locale} inPlace/>
        <NotificationBell/>
        <div className="relative shrink-0">
          <details ref={accountMenu}>
            <summary className="cursor-pointer list-none rounded-full bg-white px-3 py-2 text-xs font-bold text-neutral-600 ring-1 ring-neutral-200 transition hover:bg-neutral-50">
              {t("local.account")} <span aria-hidden="true">▾</span>
            </summary>
            <div className="absolute right-0 top-full z-[10000] mt-2 w-44 rounded-2xl border border-neutral-200 bg-white p-2 shadow-xl">
              <Link
                href="/my/settings"
                onClick={closeAccountMenu}
                className={menuLinkClass(area === "settings")}
                aria-current={area === "settings" ? "page" : undefined}
              >
                {t("common.settings")}
              </Link>
              {isStaff && area !== "library" ? (
                <Link
                  href="/my/operations"
                  onClick={closeAccountMenu}
                  className={menuLinkClass(area === "operations")}
                  aria-current={area === "operations" ? "page" : undefined}
                >
                  OPERATIONS
                </Link>
              ) : null}
              <div className="mt-1 border-t border-neutral-100 pt-2">
                <LogoutButton />
              </div>
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}
