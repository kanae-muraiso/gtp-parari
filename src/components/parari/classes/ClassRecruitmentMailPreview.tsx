import { useState } from "react";
import {
  briefingMailContent, enrollmentMailContent, guestEventMailContent, memberEventMailContent, registrationMailText,
} from "@/lib/classRecruitmentMailContent";
import { classEventScheduleText, type ClassEventSettings } from "@/lib/classEvents";
import type { BriefingDesign } from "@/lib/classBriefingWorkflow";

export type RecruitmentMailPreviewData = {
  school: string;
  schoolId: string;
  origin: string;
  booking?: {
    kind: string;
    confirmationText?: string | null;
    design?: BriefingDesign | null;
    slots: Array<{ id: string; startsAt: string; location?: string | null; duration?: number | null; channel?: string; meetingUrl?: string | null }>;
  };
  services: Record<string, {
    title: string;
    audience?: "adult" | "minor";
    event?: ClassEventSettings;
    eventId?: string;
    free?: boolean;
    guide?: string;
    lessons?: { name: string; location?: string | null; startsAt: string }[];
    needsBooking?: boolean;
  }>;
};

export default function ClassRecruitmentMailPreview({ data, serviceKey, kind, applicantName, bookingId }: {
  data?: RecruitmentMailPreviewData;
  serviceKey: string;
  kind: "booking" | "confirmation";
  applicantName?: string;
  bookingId?: string;
}) {
  const [selectedSlot,setSelectedSlot]=useState("");
  const [selectedLesson,setSelectedLesson]=useState("");
  const [startsOn,setStartsOn]=useState("");
  if (!data) return <p>メールの設定を読み込んでいます。</p>;
  const service = data.services[serviceKey];
  const audience = service?.audience ?? "adult";
  const recipientName = applicantName || "（申込時に入力）";
  if (kind === "booking") {
    const booking = data.booking;
    const slot = booking?.slots.find(item => item.id === (bookingId || selectedSlot)) ?? booking?.slots[0];
    if (!booking || !slot) return <p>予約枠を保存すると、日時と会場が入った予約確認メールを読めます。</p>;
    const mail = briefingMailContent({ school: data.school, ...booking, ...slot });
    return <div className="grid gap-2">
      {!bookingId && <label className="grid gap-1 text-sm">確認する予約枠
        <select className="rounded border p-2" value={slot.id} onChange={event => setSelectedSlot(event.target.value)}>
          {booking.slots.map(item => <option key={item.id} value={item.id}>
            {new Date(item.startsAt).toLocaleString("ja-JP", {timeZone:"Asia/Tokyo"})}{item.location ? " · " + item.location : ""}
          </option>)}
        </select>
      </label>}
      <MailContent title="説明会・体験の予約確認メール" subject={mail.subject}
        text={registrationMailText(mail.text, data.origin, audience, undefined, false, recipientName)} />
    </div>;
  }
  if (service?.event && service.eventId) {
    const event = service.event;
    const member = memberEventMailContent({ event, origin: data.origin, applicationId: service.eventId,
      title: service.title, confirmedWithoutPayment: !!service.free });
    const guest = guestEventMailContent({ applicantName, applicationTitle: service.title,
      entryStatus: service.free ? "confirmed" : "pending", schedule: classEventScheduleText(event),
      participationGuide: service.free ? event.participationGuide : undefined });
    return <div className="grid gap-3">
      {event.audience !== "members" && <MailContent title="ゲストの申込受付メール" subject={guest.subject} text={guest.text} />}
      <MailContent title="ログインして申し込んだ方への受付メール" subject={member.subject} text={member.text} />
    </div>;
  }
  if (!service) return <p>この工程の送信文面を確認できません。</p>;
  const lesson = selectedLesson ? service.lessons?.[Number(selectedLesson) - 1]
    : service.lessons?.length === 1 ? service.lessons[0] : undefined;
  const mail = enrollmentMailContent({ ...data, lesson, needsBooking: !!service.needsBooking,
    startsOn: startsOn || undefined, initialTime: lesson?.startsAt,
    guides: service.guide ? [{ name: service.title, body: service.guide }] : [] });
  return <div className="grid gap-2">
    {(service.lessons?.length ?? 0) > 1 && <label className="grid gap-1 text-sm">確認するクラス
      <select className="rounded border p-2" value={selectedLesson} onChange={event => setSelectedLesson(event.target.value)}>
        <option value="">未確定</option>
        {service.lessons?.map((item, index) => <option key={index} value={index+1}>{item.name} · {item.startsAt}</option>)}
      </select>
    </label>}
    <label className="grid gap-1 text-sm">確認用の参加開始日
      <input className="w-fit rounded border p-2" type="date" value={startsOn} onChange={event => setStartsOn(event.target.value)} />
    </label>
    <MailContent title="入会確定・初回案内メール" subject={mail.subject}
      text={registrationMailText(mail.text, data.origin, audience, undefined, false, recipientName)} />
  </div>;
}

function MailContent({ title, subject, text }: { title: string; subject: string; text: string }) {
  return <section className="grid gap-2 rounded-lg border border-neutral-200 bg-white p-3 text-sm">
    <h3 className="font-semibold">{title}</h3>
    <p className="font-medium">件名　{subject}</p>
    <p className="whitespace-pre-wrap break-words">{text}</p>
  </section>;
}
