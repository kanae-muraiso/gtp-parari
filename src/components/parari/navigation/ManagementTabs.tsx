// src/components/parari/navigation/ManagementTabs.tsx
// 2026/09/15 JST
//
// STUDIO側メインメニュー。
// 設定はSTUDIOの仕事ではないため、共通ヘッダー側へ分離する。

"use client";

import useParariExperience from "@/components/parari/hooks/useParariExperience";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {useLectureExtension,useVideoMixerExtension} from "@/components/parari/settings/LectureExtensionOption";

import ParariTabs from "@/components/parari/navigation/ParariTabs";

export type ManagementTab =
  | "home"
  | "works"
  | "video"
  | "manage"
  | "sales"
  | "settings";

type ManagementTabsProps = {
  active: ManagementTab;
  embedded?: boolean;
};

type Item = {
  key: ManagementTab;
  label: string;
  href: string;
};

const HOME_ITEM: Item = {
  key: "home",
  label: "HOME",
  href: "/my/studio",
};

const WORKS_ITEM: Item = {
  key: "works",
  label: "作品",
  href: "/my/works",
};

const MANAGE_ITEM: Item = {
  key: "manage",
  label: "運営",
  href: "/my/manage",
};

const SALES_ITEM: Item = {
  key: "sales",
  label: "販売",
  href: "/my/sales",
};

export default function ManagementTabs({ active, embedded = false }: ManagementTabsProps) {
  const { studioEnabled } = useParariExperience();
  const {t}=usePreferredUiLocale("ja");
  const video=useVideoMixerExtension();
  const lecture=useLectureExtension();
  const localEnabled=(!video.loading&&video.enabled)||(!lecture.loading&&lecture.enabled);
  const items: Item[] = [];

  if (studioEnabled || active === "home") {
    items.push(HOME_ITEM);
  }

  if (studioEnabled || active === "works") {
    items.push({...WORKS_ITEM,label:t("studio.myWorks")});
  }

  // Keep explicit access to existing LOCAL works; only the general STUDIO entry is opt-in.
  if ((studioEnabled && localEnabled) || active === "video") items.push({key:"video",label:"My LOCAL",href:"/my/video-mixer"});

  if (studioEnabled || active === "manage") {
    items.push({...MANAGE_ITEM,label:t("studio.manage")});
  }

  items.push({...SALES_ITEM,label:t("studio.sales")});

  return <ParariTabs items={items} active={active} embedded={embedded} color="studio" />;
}
