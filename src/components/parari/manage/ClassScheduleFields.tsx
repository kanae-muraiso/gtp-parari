import type { ReactNode } from "react";

const field = "block w-full min-w-0 rounded-lg border border-neutral-300 bg-white px-2 py-2";

export function ClassScheduleFields({ cadence, children }: {
  cadence: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="grid min-w-0 gap-3 rounded-lg border border-neutral-200 p-3">
      <legend className="px-1 font-semibold">開催日程</legend>
      <p className="text-sm text-neutral-600">{cadence} · 日本時間</p>
      {children}
    </fieldset>
  );
}

export function ClassScheduleStaff({ staff, value, onChange }: {
  staff?: { id: string; name: string }[];
  value?: string;
  onChange?: (value: string) => void;
}) {
  if (!staff) return null;
  return (
    <label className="grid max-w-sm gap-1">
      担当者
      <select className={field} name="staffId" {...(onChange
        ? { value: value ?? "", onChange: event => onChange(event.target.value) }
        : { defaultValue: value ?? "" })}>
        <option value="">未指定</option>
        {value && !staff.some(person => person.id === value) && (
          <option value={value}>登録から外れた担当者</option>
        )}
        {staff.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
      </select>
    </label>
  );
}
