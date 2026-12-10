"use client";

import type { ReactNode } from "react";
import NotificationBell from "@/components/parari/notifications/NotificationBell";
import ReaderHistoryBackButton from "./navigation/ReaderHistoryBackButton";
import { ParticipationReturn } from "./navigation/ParticipationNav";
import { useParticipations } from "./navigation/ParticipationProvider";

type OwnerBarProps = {
  title?: string;
  quiet?: boolean;
  leftHref?: string;
  leftLabel?: string;
  hideLeftButton?: boolean;
  suppressParticipationReturn?:boolean;
  fixed?: boolean;
  actions?: ReactNode;
  /** Enabled only by PublicViewerShell; editor navigation remains unchanged. */
  readerNavigation?: boolean;
};

export function ParariOwnerTopBar({
  title = "管理モード",
  quiet = false,
  leftHref = "/my/works",
  leftLabel = "作品リストへ",
  hideLeftButton = false,
  suppressParticipationReturn=false,
  fixed = false,
  actions,
  readerNavigation = false,
}: OwnerBarProps) {
  const { origin } = useParticipations();
  const shouldShowLeftButton =
    !hideLeftButton && Boolean(leftHref) && Boolean(leftLabel);

  return (
    <div
      data-focus-owner-topbar={quiet?"":undefined}
      className={[
        fixed
          ? "fixed inset-x-0 top-0 z-[9999]"
          : "sticky top-0 z-[9999]",
        quiet ? "border-y border-neutral-200 bg-white px-4 py-2 text-neutral-500" : "border-b border-black bg-black px-4 py-2 text-white shadow-sm",
      ].join(" ")}
    >
      <div className={[
        "mx-auto flex max-w-6xl items-center justify-between gap-2",
        readerNavigation ? "flex-nowrap" : "flex-wrap",
      ].join(" ")}>
        {readerNavigation ? (
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <ReaderHistoryBackButton />
            {origin ? <ParticipationReturn dark /> : shouldShowLeftButton ? (
              <a
                href={leftHref}
                className="min-w-0 truncate rounded-lg border border-white/25 px-2 py-1 text-xs font-semibold hover:bg-white/10"
                title={leftLabel}
              >
                {leftLabel}
              </a>
            ) : null}
          </div>
        ) : origin&&!suppressParticipationReturn ? <ParticipationReturn dark={!quiet} /> : shouldShowLeftButton ? (
          <a
            href={leftHref}
            className={quiet?"px-2 py-1 text-sm text-neutral-500 hover:text-neutral-800":"rounded-lg border border-white/25 px-3 py-1 text-sm font-semibold hover:bg-white/10"}
          >
            {leftLabel}
          </a>
        ) : (
          <div />
        )}

        <div className={quiet?"hidden min-w-0 flex-1 text-center text-sm text-neutral-500 sm:block":"hidden min-w-0 flex-1 text-center text-sm font-semibold text-white/80 sm:block"}>
          {title}
        </div>

        <div className={[
          "flex items-center gap-2",
          readerNavigation ? "shrink-0 whitespace-nowrap" : "flex-wrap",
        ].join(" ")}>
          <NotificationBell dark={!quiet}/>
          {actions}
        </div>
      </div>
    </div>
  );
}

type TopBarButtonProps = {
  href?: string;
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  active?: boolean;
  quiet?: boolean;
};

export function ParariTopBarButton({
  href,
  children,
  onClick,
  disabled = false,
  active = false,
  quiet = false,
}: TopBarButtonProps) {
  const className = [
    quiet?"px-2 py-1 text-sm transition":"rounded-lg border px-3 py-1 text-sm font-semibold transition",
    quiet?"text-neutral-500 hover:text-neutral-800":active
      ? "border-white bg-white text-black"
      : "border-white/25 text-white hover:bg-white/10",
    disabled ? "cursor-not-allowed opacity-50" : "",
  ].join(" ");

  if (href) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={className}
    >
      {children}
    </button>
  );
}

type BrandTopBarProps = {
  title?: string;
  href?: string;
  actions?: ReactNode;
  /** Enabled only by PublicViewerShell; editor navigation remains unchanged. */
  readerNavigation?: boolean;
};

export function ParariBrandTopBar({
  title = "PARARI",
  href,
  actions,
  readerNavigation = false,
}: BrandTopBarProps) {
  return (
    <div className="sticky top-0 z-[9999] border-b border-black bg-black px-4 py-2 text-white shadow-sm">
      <div className={[
        "mx-auto flex max-w-6xl items-center justify-between gap-3",
        readerNavigation ? "flex-nowrap" : "flex-wrap",
      ].join(" ")}>
        {readerNavigation ? (
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <ReaderHistoryBackButton />
            <ParticipationReturn dark />
            {href ? (
              <a
                href={href}
                className="min-w-0 truncate text-sm font-bold tracking-[0.18em] text-white transition hover:text-white/80"
                title={title}
              >
                {title}
              </a>
            ) : (
              <div className="min-w-0 truncate text-sm font-bold tracking-[0.18em] text-white" title={title}>
                {title}
              </div>
            )}
          </div>
        ) : <>
        <ParticipationReturn dark />
        {href ? (
          <a
            href={href}
            className="text-sm font-bold tracking-[0.18em] text-white transition hover:text-white/80"
          >
            {title}
          </a>
        ) : (
          <div className="text-sm font-bold tracking-[0.18em] text-white">
            {title}
          </div>
        )}

        </>}

        <div className={[
          "flex items-center gap-2",
          readerNavigation ? "shrink-0 whitespace-nowrap" : "",
        ].join(" ")}>
          <NotificationBell dark/>
          {actions}
        </div>
      </div>
    </div>
  );
}
