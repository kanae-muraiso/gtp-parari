"use client";

import { useState, type ReactNode } from "react";
import { classCalendarToday } from "@/lib/classCalendar";
import { hasDuplicateClassDateRules, matchesClassDateRule, type ClassDateRule, type ClassScheduleRules } from "@/lib/classRecurrence";
import { defaultClassSlotSettings, type ClassSlotDefaults } from "@/lib/classProduct";
import type { SchoolClass } from "@/lib/classes";
import { ClassScheduleFields, ClassScheduleStaff } from "./ClassScheduleFields";
import { ClassDateRuleFields } from "./ClassDateRuleFields";

type SlotRow = {
  id: string;
  new: boolean;
  productId?: string;
  name: string;
  date: string;
  customDate?: boolean;
  time: string;
  duration: string;
  delivery: SchoolClass["delivery"];
  location: string;
  meetingUrl: string;
  feeOverride: string;
  useLegacy: boolean;
  rules: ClassScheduleRules;
};

const field = "block w-full min-w-0 rounded-lg border border-neutral-300 bg-white px-2 py-2";
const secondary = "w-fit rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm";
const newOverride = { rule: { kind: "nth", weekday: 5, ordinal: 3 } as ClassDateRule, location: "", fee: 0 };

function originalRule(cadence: SchoolClass["cadence"], day: string): ClassDateRule {
  const date = new Date(day + "T00:00:00Z");
  return cadence === "monthly" ? { kind: "date", date: date.getUTCDate() } : { kind: "weekly", weekday: date.getUTCDay() };
}

function standardFields(defaults: ClassSlotDefaults) {
  return { duration: String(defaults.duration), delivery: defaults.delivery,
    location: defaults.delivery === "online" ? "" : defaults.location, feeOverride: "" };
}

function firstMatchingDate(rules: ClassDateRule[], from: string) {
  const date = new Date(from + "T00:00:00Z");
  for (let offset = 0; offset < 366; offset++) {
    const day = date.toISOString().slice(0, 10);
    if (rules.some(rule => matchesClassDateRule(rule, day))) return day;
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return from;
}

function newRow(id: string, productId: string | undefined, defaults: ClassSlotDefaults): SlotRow {
  const today = classCalendarToday();
  return { id, productId, new: true, name: "", date: today, time: "", ...standardFields(defaults),
    meetingUrl: "", useLegacy: false,
    rules: { rules: [originalRule("weekly", today)], overrides: [] } };
}

export default function ClassSlotSettingsPanel({ item, additionalSlots, startId, productId, slotDefaults, basicFee, walkIn, busy, save, onDraftChange, onSaveError, renderTimetable, staff, facilities, courseName, capacity }: {
  facilities?: string[];
  courseName?: string;
  capacity?: number;
  staff?: {id:string;name:string}[];
  renderTimetable?: (select: (weekday: number, start: string, duration: number) => void, duration: number, rowId: string) => ReactNode;
  onDraftChange?: () => void;
  onSaveError?: () => void;
  item?: SchoolClass;
  additionalSlots: SchoolClass[];
  startId: string;
  productId?: string;
  slotDefaults?: ClassSlotDefaults;
  basicFee?: number;
  walkIn: boolean;
  busy: boolean;
  save: (slots: Omit<SlotRow, "useLegacy" | "customDate">[], onError: (message: string) => void) => Promise<boolean>;
}) {
  const [rows, setRows] = useState<SlotRow[]>(() => item
    ? [item, ...additionalSlots].map(item => ({
      id: item.id, new: false, name: item.name, date: item.starts_on, time: item.starts_at.slice(0, 5),
      duration: String(item.duration_minutes ?? 60), delivery: item.delivery, location: item.location ?? "",
      meetingUrl: item.meeting_url ?? "", feeOverride: item.fee_override_yen?.toString() ?? "",
      useLegacy: !item.schedule_rules?.rules.length,
      rules: {
        parentSlotId: item.schedule_rules?.parentSlotId,
        staffId: item.schedule_rules?.staffId,
        rules: item.schedule_rules?.rules.length ? item.schedule_rules.rules : [originalRule(item.cadence, item.starts_on)],
        overrides: item.schedule_rules?.overrides ?? [],
      },
    }))
    : [newRow(startId, productId, { ...(slotDefaults ?? defaultClassSlotSettings),
      location: slotDefaults?.location || (facilities?.length===1 ? facilities[0] : "") })]);
  const [saveError, setSaveError] = useState("");
  function patch(id: string, values: Partial<SlotRow>) {
    setSaveError("");
    setRows(current => current.map(row => row.id === id ? { ...row, ...values } : row));
  }

  function addFrequency() {
    onDraftChange?.();
    const first = rows[0];
    const id = crypto.randomUUID();
    const today = classCalendarToday();
    const rules = [{ ...first.rules.rules[0] }];
    setSaveError("");
    setRows(current => [...current, {
      ...first, ...(slotDefaults ? standardFields(slotDefaults) : {}), id, productId, new: true, useLegacy: false,
      date: firstMatchingDate(rules, first.date > today ? first.date : today), customDate: false,
      meetingUrl: !slotDefaults || slotDefaults.delivery === first.delivery ? first.meetingUrl : "",
      rules: { parentSlotId: first.id, staffId: first.rules.staffId, rules, overrides: [] },
    }]);
  }

  return <form className="grid gap-4 text-sm" onSubmit={event => {
    event.preventDefault();
    if (busy) return;
    if (rows.some(row => hasDuplicateClassDateRules(row.rules.rules))) {
      onSaveError?.();
      setSaveError("同じ行に同じ頻度が複数あります。頻度を変更してください。");
      return;
    }
    setSaveError("");
    void save(rows.map(({ useLegacy, customDate, ...slot }, index) => ({
      ...slot, name: index ? slot.rules.rules[0].name?.trim() || rows[0].name : slot.name,
      rules: useLegacy ? { ...slot.rules, rules: [] } : slot.rules,
    })), setSaveError).then(ok => {
      if (ok) setRows(current => current.map(row => ({ ...row, new: false })));
    });
  }}>
    <fieldset disabled={busy} className="grid min-w-0 gap-4">
      {courseName && <p className="text-sm text-neutral-600">所属コース　{courseName}</p>}
      <label className="grid w-full max-w-sm gap-1">クラス名
        <input className={field} required maxLength={120} value={rows[0].name} onChange={e => patch(rows[0].id, { name: e.target.value })} />
      </label>
      {rows.map((row, index) => {
        function setFrequencies(rules: ClassScheduleRules["rules"], datesChanged = true) {
          patch(row.id, { useLegacy: false, rules: { ...row.rules, rules },
            ...(row.new && !row.customDate && datesChanged ? { date: firstMatchingDate(rules, classCalendarToday()) } : {}),
          });
        }
        const standard = standardFields(slotDefaults ?? defaultClassSlotSettings);
        const usesTimetable = Boolean(renderTimetable && row.rules.rules.length === 1 && row.rules.rules[0].kind === "weekly");
        const customized = row.duration !== standard.duration || row.delivery !== standard.delivery ||
          (row.delivery !== "online" && row.location !== standard.location) ||
          row.feeOverride !== "" || row.rules.overrides.length > 0;
        return <ClassScheduleFields key={row.id} cadence={usesTimetable ? "毎週開催" : "繰り返し開催"}>
          {usesTimetable && <label className="grid max-w-xs gap-1">タイムテーブルの枠の長さ（分）
            <input className={field} type="number" min={5} max={480} required value={row.duration}
              onChange={e => patch(row.id, { duration: e.target.value })}/>
          </label>}
          {usesTimetable && Number(row.duration)>=5 && Number(row.duration)<=480 &&
            renderTimetable?.((weekday, start, duration) => {
              if (duration < 5 || duration > 480) {
                setSaveError("授業時間は8時間以内で選んでください。");
                return;
              }
              const rules = [{ ...row.rules.rules[0], kind: "weekly", weekday } as ClassDateRule];
              onDraftChange?.();
              patch(row.id, {
                time: start, duration: String(duration), useLegacy: false,
                rules: { ...row.rules, rules },
                ...(row.new ? { date: firstMatchingDate(rules, row.customDate ? row.date : classCalendarToday()) } : {}),
              });
            }, Number(row.duration), row.id)}
          {row.time && <p className="text-sm text-neutral-600">{row.time}開始 · {row.duration}分</p>}
          {row.rules.rules.map((rule, ruleIndex) => <div key={ruleIndex} className="flex flex-wrap items-end gap-2">
            <ClassDateRuleFields rule={rule} change={next => setFrequencies(row.rules.rules.map((value, i) =>
              i === ruleIndex ? { ...next, name: value.name } : value))} />
            {ruleIndex === 0 && <label>開始時刻
              <input className={field} type="time" required value={row.time} onChange={e => patch(row.id, { time: e.target.value })} />
            </label>}
            {row.rules.rules.length > 1 && <button type="button" className={secondary}
              onClick={() => setFrequencies(row.rules.rules.filter((_, i) => i !== ruleIndex))}>頻度を外す</button>}
            {ruleIndex === 0 && index > 0 && row.new && <button type="button" className={secondary} onClick={() => {
              setSaveError("");
              onDraftChange?.();
              setRows(current => current.filter(value => value.id !== row.id));
            }}>追加を取り消す</button>}
          </div>)}
          <ClassScheduleStaff staff={staff} value={row.rules.staffId}
            onChange={staffId => patch(row.id, { rules: { ...row.rules, staffId: staffId || undefined } })} />
          {!!facilities?.length && row.delivery!=="online" && <label className="grid max-w-sm gap-1">施設
            <select className={field} value={row.location} onChange={e=>patch(row.id,{location:e.target.value})}>
              <option value="">指定なし</option>
              {row.location&&!facilities.includes(row.location)&&<option value={row.location}>{row.location}</option>}
              {facilities.map(name=><option key={name}>{name}</option>)}
            </select>
          </label>}
          {row.delivery !== "online" && !facilities?.length && <label className="grid max-w-sm gap-1">場所
            <input className={field} maxLength={200} required={row.delivery === "hybrid"}
              value={row.location} onChange={event => patch(row.id, { location: event.target.value })} />
          </label>}
          {capacity !== undefined && <p>各回の定員　{capacity}人 <span className="text-neutral-600">（コースの設定）</span></p>}
          {row.delivery !== "onsite" && <label className="grid gap-1">授業の参加リンク
            <input className={field} type="url" required maxLength={2000} value={row.meetingUrl} onChange={e => patch(row.id, { meetingUrl: e.target.value })} />
          </label>}
          <details onInvalidCapture={event => { event.currentTarget.open = true; }}>
            <summary className="w-fit cursor-pointer font-medium">
              オプション{customized && <span className="ml-2 text-xs font-normal text-neutral-600">個別設定あり</span>}
            </summary>
            <div className="mt-3 grid items-end gap-3 sm:grid-cols-2">
              {row.rules.rules.map((rule, ruleIndex) => <label key={ruleIndex} className="grid gap-1">
                {row.rules.rules.length > 1 ? `頻度 ${ruleIndex + 1} の名前（任意）` : "頻度の名前（任意）"}
                <input className={field} maxLength={120} value={rule.name ?? ""} onChange={e => setFrequencies(
                  row.rules.rules.map((value, i) => i === ruleIndex ? { ...value, name: e.target.value } : value), false)} />
              </label>)}
              <label className="grid gap-1">初回日
                <input className={field} type="date" required value={row.date} onChange={e => {
                  const date = e.target.value;
                  patch(row.id, { date, customDate: true, ...(row.useLegacy && date ? {
                    rules: { ...row.rules, rules: [originalRule(row.rules.rules[0].kind === "weekly" ? "weekly" : "monthly", date)] },
                  } : {}) });
                }} />
              </label>
            </div>
            <div className="mt-3 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {!usesTimetable && <label className="grid gap-1">所要時間（分）
                <input className={field} type="number" min={5} max={480} required value={row.duration} onChange={e => patch(row.id, { duration: e.target.value })} />
              </label>}
              <label className="grid gap-1">方法
                <select className={field} value={row.delivery} onChange={e => patch(row.id, { delivery: e.target.value as SlotRow["delivery"] })}>
                  <option value="onsite">対面</option><option value="online">オンライン</option><option value="hybrid">対面とオンライン</option>
                </select>
              </label>
              {!!facilities?.length && <label className="grid gap-1">会場を直接入力
                <input className={field} maxLength={200} required={row.delivery === "hybrid"} disabled={row.delivery === "online"}
                  value={row.location} onChange={e => patch(row.id, { location: e.target.value })} />
              </label>}
              <label className="grid gap-1">{walkIn ? "参加費（円）" : "月謝（円）"}
                <input className={field} type="number" min={0} max={1000000} placeholder={basicFee === undefined ? "コースの基本料金" : String(basicFee)} value={row.feeOverride}
                  onChange={e => patch(row.id, { feeOverride: e.target.value })} />
              </label>
            </div>
            {slotDefaults && <button type="button" className="mt-2 text-sm underline"
              onClick={() => patch(row.id, standard)}>コースの標準設定を使う</button>}
            {walkIn && <details className="mt-3" onInvalidCapture={event => { event.currentTarget.open = true; }}>
              <summary className="cursor-pointer font-medium">特定の回だけ会場・費用を変更</summary>
              <div className="mt-2 grid gap-2">
                {row.rules.overrides.map((override, i) => {
                  function change(values: Partial<typeof override>) {
                    patch(row.id, { rules: { ...row.rules,
                      overrides: row.rules.overrides.map((value, index) => index === i ? { ...value, ...values } : value) } });
                  }
                  return <div className="flex flex-wrap items-end gap-2" key={i}>
                    <ClassDateRuleFields rule={override.rule} change={rule => change({ rule })} />
                    <label>会場<input className={field} required maxLength={200} value={override.location} onChange={e => change({ location: e.target.value })} /></label>
                    <label>費用（円）<input className={field} type="number" required min={0} max={1000000} value={override.fee} onChange={e => change({ fee: Number(e.target.value) })} /></label>
                    <button type="button" className={secondary} onClick={() => patch(row.id, { rules: { ...row.rules,
                      overrides: row.rules.overrides.filter((_, index) => index !== i) } })}>変更を削除</button>
                  </div>;
                })}
                {row.rules.overrides.length < 20 && <button type="button" className={secondary} onClick={() =>
                  patch(row.id, { rules: { ...row.rules, overrides: [...row.rules.overrides, newOverride] } })}>＋ 会場・費用の変更を追加</button>}
              </div>
            </details>}
          </details>
        </ClassScheduleFields>;
      })}
      {productId && rows.length < 40 && <button type="button" className={secondary} onClick={addFrequency}>＋ 時間枠を追加（最大40枠）</button>}
      {!productId && <p className="text-xs text-neutral-600">頻度ごとに日時や料金を設定するには、コースに登録したクラスを開いてください。</p>}
      {saveError && <p role="alert" className="text-red-700">{saveError}</p>}
      <button className="w-fit rounded-lg bg-neutral-900 px-4 py-2 font-semibold text-white">クラスを保存</button>
    </fieldset>
  </form>;
}
