// src/components/parari/settings/SettingsTabs.tsx
// 2026/09/15 JST
//
// 共通設定は基本設定 / プラン。
// 公開プロフィールは STUDIO を使う人にだけ表示する。

"use client";

import useParariExperience from "@/components/parari/hooks/useParariExperience";
import {useUiLanguage} from "./UiLanguage";
import ParariTabs from "@/components/parari/navigation/ParariTabs";

export type SettingsTab =
  | "basic"
  | "public"
  | "plan";

type SettingsTabsProps = {
  active: SettingsTab;
};

type Item = {
  key: SettingsTab;
  label: string;
  href: string;
};

const BASIC_ITEM: Item = {
  key: "basic",
  label: "基本設定",
  href: "/my/profile?returnTo=/my/settings",
};

const PUBLIC_ITEM: Item = {
  key: "public",
  label: "公開プロフィール",
  href: "/my/profile/public",
};

const PLAN_ITEM: Item = {
  key: "plan",
  label: "プラン",
  href: "/billing",
};

export default function SettingsTabs({ active }: SettingsTabsProps) {
  const { studioEnabled } = useParariExperience();
  const {t}=useUiLanguage();
  const items: Item[] = [{...BASIC_ITEM,label:t("基本設定","Basic settings")}];

  if (studioEnabled || active === "public") {
    items.push({...PUBLIC_ITEM,label:t("公開プロフィール","Public profile")});
  }

  items.push({...PLAN_ITEM,label:t("プラン","Plan")});

  return <ParariTabs items={items} active={active} />;
}
