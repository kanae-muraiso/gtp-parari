// apps/tools/parari/src/components/parari/panels/button/ButtonPanelRenderer.tsx
// 2026-07-05 JST - BUTTON public renderer / align対応

import type { PanelRendererProps } from "../panelDefinitionTypes";
import {normalizeButtonWidth,type ButtonPanelData,type ButtonAlign} from "./parseButtonPanel";
import {buttonDesignClasses,buttonDesignStyle} from "./buttonDesign";
import {safeButtonUrl} from "./buttonLink";
import {normalizeButtonIcon} from "./buttonIcon";
import {ButtonIcon} from "./ButtonIcon";
import {registrationLink} from "@/lib/parari/workSubscriptions/links";
import {accessButtonTarget} from "@/lib/parari/workAccess/buttonReadLink";
import {AccessButtonLink} from "@/components/parari/workSubscriptions/AccessButtonLink";
import {JoinButtonLink} from "@/components/parari/workSubscriptions/JoinButtonLink";

export const BUTTON_VARIANT_CLASSES: Record<string, string> = {
  primary: "bg-blue-600 parari-tone-bg-blue-600 text-white hover:bg-blue-700 parari-tone-hover-bg-blue-700",
  blue: "bg-blue-600 parari-tone-bg-blue-600 text-white hover:bg-blue-700 parari-tone-hover-bg-blue-700",
  dark: "bg-neutral-900 parari-tone-bg-neutral-900 text-white hover:bg-neutral-700 parari-tone-hover-bg-neutral-700",
  black: "bg-neutral-900 parari-tone-bg-neutral-900 text-white hover:bg-neutral-700 parari-tone-hover-bg-neutral-700",
  green: "bg-emerald-600 parari-tone-bg-emerald-600 text-white hover:bg-emerald-700 parari-tone-hover-bg-emerald-700",
  red: "bg-rose-600 parari-tone-bg-rose-600 text-white hover:bg-rose-700 parari-tone-hover-bg-rose-700",
  rose: "bg-rose-600 parari-tone-bg-rose-600 text-white hover:bg-rose-700 parari-tone-hover-bg-rose-700",
  amber: "bg-amber-500 parari-tone-bg-amber-500 text-white hover:bg-amber-600 parari-tone-hover-bg-amber-600",
  yellow: "bg-amber-500 parari-tone-bg-amber-500 text-white hover:bg-amber-600 parari-tone-hover-bg-amber-600",
  outline:
    "border border-neutral-300 parari-tone-border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-50 parari-tone-hover-bg-neutral-50",
  light:
    "border border-neutral-200 parari-tone-border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 parari-tone-hover-bg-neutral-50",
};

export function buttonWidthClass(width:unknown):string {
  switch(normalizeButtonWidth(width)) {case "25":return "w-1/4";case "50":return "w-1/2";case "75":return "w-3/4";case "100":return "w-full";default:return "w-fit";}
}
export function ButtonPanelRenderer({
  data,interactiveReader,
}: PanelRendererProps<ButtonPanelData>) {
  const label = data.label.trim();
  const url = safeButtonUrl(data.url);
  const variant = String(data.variant ?? "dark").trim().toLowerCase();
  const align = normalizeButtonAlign(data.align);

  if (!label && !url) {
    return null;
  }

  const justifyClass = getButtonAlignClass(align);
  const buttonClass =
    BUTTON_VARIANT_CLASSES[variant] ?? BUTTON_VARIANT_CLASSES.dark;

  const widthClass=buttonWidthClass(data.width);
  const icon=normalizeButtonIcon(data.icon);
  const renderBody = (text:string) => (
    <span
      className={[
        "inline-flex w-full max-w-full items-center justify-center break-words text-center",
        "font-bold shadow-sm transition",
        buttonDesignClasses(data.design),
        buttonClass,
        ...(icon?["gap-2"]:[]),
      ].join(" ")}
      style={buttonDesignStyle(data.design)}
    >
      {icon?<>{data.iconPosition!=="right"&&<ButtonIcon name={icon}/>}<span className="min-w-0 break-words [overflow-wrap:anywhere]">{text}</span>{data.iconPosition==="right"&&<ButtonIcon name={icon}/>}</>:text}
    </span>
  );

  const body=renderBody(label||url||"");
  return (
    <div className={["my-4 flex w-full", justifyClass].join(" ")}>
      {url&&interactiveReader&&accessButtonTarget(url)?<AccessButtonLink href={url} label={label} target={data.target==="same"?"_self":"_blank"} className={"block max-w-full "+widthClass}>{renderBody}</AccessButtonLink>:url&&registrationLink(url)?<JoinButtonLink href={url} className={"block max-w-full "+widthClass}>{body}</JoinButtonLink>:url ? (
        <a href={url} target={data.target==="same"?"_self":"_blank"} rel="noreferrer" className={"block max-w-full "+widthClass}>
          {body}
        </a>
      ) : (
        <div className={"max-w-full "+widthClass}>{body}</div>
      )}
    </div>
  );
}

function normalizeButtonAlign(value: unknown): ButtonAlign {
  if (value === "center" || value === "right") {
    return value;
  }

  return "left";
}

function getButtonAlignClass(align: ButtonAlign): string {
  if (align === "center") {
    return "justify-center";
  }

  if (align === "right") {
    return "justify-end";
  }

  return "justify-start";
}
