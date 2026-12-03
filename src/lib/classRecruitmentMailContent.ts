import { renderBriefingMail, type BriefingDesign } from "./classBriefingWorkflow";
import { classEventKind, classEventLabels, classEventScheduleText, type ClassEventSettings } from "./classEvents";

const pendingLink = "（申込後に個別リンクを発行）";

export function registrationMailText(body: string, origin: string, audience: "adult" | "minor", token?: string | null, learner = false, name?: string | null) {
  const url = token ? new URL("/class-registration#" + token, origin).href : pendingLink;
  const heading = learner ? "保護者に入会手続きの案内をお送りしています。\nご本人の" : audience === "minor" ? "保護者の" : "本人の";
  return (name ? name + " 様\n\n" : "") + body + "\n\n" + heading + "PARARI登録・ログイン\n" + url;
}

export function briefingMailContent(input: {
  school: string; kind: string; startsAt: string; location?: string | null; duration?: number | null;
  channel?: string | null; meetingUrl?: string | null; confirmationText?: string | null; design?: BriefingDesign | null;
}, reminder = false) {
  const when = new Date(input.startsAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" });
  const { subject, body } = renderBriefingMail(input.design, reminder ? "reminder" : "briefing",
    { subject: input.kind + (reminder ? "の前日のお知らせ" : "の予約確認"), body: "" },
    { school: input.school, when, where: input.location ?? "" });
  const details = [
    `${input.school}の${input.kind}の日時は、${when}（日本時間）です。`,
    input.channel === "phone" && "予約日時に、教室からお電話します。",
    input.location && "集合場所 " + input.location,
    input.duration && "所要時間 " + input.duration + "分",
    input.meetingUrl && "オンライン参加リンク " + input.meetingUrl,
    input.confirmationText,
  ].filter(Boolean).join("\n");
  return { subject, text: [body, details].filter(Boolean).join("\n\n") };
}

export function enrollmentMailContent(input: {
  school: string; schoolId: string; origin: string; startsOn?: string | null; initialTime?: string | null;
  lesson?: { name: string; location?: string | null }; needsBooking: boolean;
  guides: { name: string; body: string }[];
}) {
  return {
    subject: input.school + "の入会確定・初回のご案内",
    text: [
      "入会が確定しました。", "参加開始日 " + (input.startsOn ?? "（入会確定時に設定）"),
      input.lesson?.name,
      input.startsOn && input.initialTime && !input.needsBooking && "初回 " + input.startsOn + " " + input.initialTime + "（日本時間）",
      input.lesson && "会場 " + (input.lesson.location || "教室にご確認ください"),
      input.needsBooking ? "受講者ページで参加する回を予約してください。" : input.lesson ? "所属クラスは回ごとの予約が不要です。初回の予定は受講者ページで確認できます。" : "参加するクラスと初回の予定は受講者ページでご確認ください。",
      ...input.guides.flatMap(guide => ["\n参加案内（" + guide.name + "）", guide.body + "\n"]),
      "受講者ページ " + new URL("/my/classes/" + input.schoolId, input.origin).href,
    ].filter(Boolean).join("\n"),
  };
}

export function memberEventMailContent(input: {
  event: ClassEventSettings; title: string; applicationId: string; origin: string; confirmedWithoutPayment: boolean;
}) {
  return {
    subject: classEventLabels[classEventKind(input.event)] + "申込受付 · " + input.title,
    text: [...classEventScheduleText(input.event),
      ...(input.confirmedWithoutPayment && input.event.participationGuide ? ["", "参加案内", input.event.participationGuide, ""] : []),
      new URL("/class-event/" + input.applicationId, input.origin).href].join("\n"),
  };
}


export function guestEventMailContent(input: {
  applicantName?: string; applicationTitle: string; entryStatus: string;
  schedule?: string[]; participationGuide?: string; statusUrl?: string;
}) {
  const statusUrl = input.statusUrl || pendingLink;
  const acceptedMessage =
    input.entryStatus === "confirmed"
      ? "お申し込みが確定しました。"
      : "お申し込みを受け付けました。現在、主催者の確認待ちです。";
  const subject = `【PARARI】${input.applicationTitle} 申込受付のお知らせ`;
  const text = [
    `${(input.applicantName || "（申込時に入力）")} 様`,
    "",
    `「${input.applicationTitle}」への${acceptedMessage}`,
    "",
    ...(input.schedule?.length ? ["開催日程", ...input.schedule, ""] : []),
    ...(input.participationGuide ? ["参加案内", input.participationGuide, ""] : []),
    "申込内容・現在の状況は、次の専用ページから確認できます。",
    "申込の取り下げ・キャンセルが可能な場合も、このページから手続きできます。",
    statusUrl,
    "",
    "このURLは申込者専用です。第三者へ共有しないでください。",
    "",
    "PARARI",
  ].join("\n");
  return { subject, text, acceptedMessage };
}
