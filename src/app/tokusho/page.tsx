// src/app/tokusho/page.tsx
// PARARI 特定商取引法に基づく表記 簡易ひな形
// 公開前に [ ] 内の情報と、実際の販売条件を必ず確認・修正してください。
// 免責条項等は、必要に応じて専門家の確認を受けてください。

import type { ReactNode } from "react";
import { WRITERS_B_MONTHLY_PRICE_JPY,getWritersBJapanPriceId } from "@/lib/billing/writersPricing";
import { videoSalesAvailability,videoPriceAmount,annualPlusAvailability } from "@/lib/billing/videoMixerPricing";
export const dynamic="force-dynamic";
const LAST_UPDATED = "2026年12月7日";

type RowProps = {
  label: string;
  children: ReactNode;
};

function Row({ label, children }: RowProps) {
  return (
    <div className="grid gap-2 border-b border-neutral-200 py-4 sm:grid-cols-[180px_minmax(0,1fr)]">
      <dt className="text-sm font-bold text-neutral-900">{label}</dt>
      <dd className="text-sm leading-7 text-neutral-700">{children}</dd>
    </div>
  );
}

export default async function TokushoPage({searchParams}:{searchParams:Promise<{lang?:string}>}) {
  const ja=(await searchParams).lang!=="en";
  const t=(jp:string,en:string)=>ja?jp:en;
  const japan=!!getWritersBJapanPriceId()&&!!process.env.STRIPE_SECRET_KEY;
  const video=videoSalesAvailability(process.env);
  const annual=annualPlusAvailability(process.env);
  return (
    <main lang={ja?"ja":"en"} className="min-h-screen bg-neutral-100 px-4 py-8 text-neutral-900">
      <article className="mx-auto w-full max-w-3xl rounded-3xl bg-white p-6 shadow-sm sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-[0.18em] text-neutral-400">
              COMMERCIAL TRANSACTIONS
            </p>

            <h1 className="mt-2 text-2xl font-bold">
              {t("特定商取引法に基づく表記","Sales and cancellation terms")}
            </h1>
          </div>

          <a
            href={ja?"/billing":"/my/video-mixer/settings"}
            className="rounded-full bg-neutral-100 px-4 py-2 text-xs font-semibold text-neutral-700 transition hover:bg-neutral-200"
          >
            {t("プランとお支払いへ戻る","Back to membership & billing")}
          </a>
        </div>

          {/*
          <p className="mt-6 rounded-2xl bg-amber-50 px-4 py-3 text-xs leading-6 text-amber-800">
            このページは簡易ひな形です。[ ] 内の情報と、返金・解約条件等を
            実際の運営内容に合わせて書き換えてください。
          </p>
          */}
          
          <div className="mt-4 flex justify-end"><a className="text-sm underline" href={ja?"/tokusho?lang=en":"/tokusho?lang=ja"}>{ja?"English":"日本語"}</a></div>
          <dl className="mt-6 border-t border-neutral-200">
            <Row label={t("販売事業者","Seller")}>{t("合同会社シーピーピー","CPP (合同会社シーピーピー)")}</Row>

            <Row label={t("運営責任者","Responsible representative")}>村磯鼎</Row>

            <Row label={t("所在地","Business address")}>{t("京都市中京区布袋屋町491-304","491-304 Hoteiyacho, Nakagyo-ku, Kyoto, Japan")}</Row>

            <Row label={t("お問い合わせ","Contact")}>
            parari_at_cpp.co.jp
            </Row>

          <Row label={t("販売価格","Price")}>
            {japan ? t("WRITERS B（PLUS）：月額"+WRITERS_B_MONTHLY_PRICE_JPY+"円。お申し込み画面に表示される料金をご確認ください。","WRITERS B (PLUS): JPY "+WRITERS_B_MONTHLY_PRICE_JPY+" per month. Please confirm the price shown at checkout.") : t("日本円での新規申込は準備中です。","New JPY subscriptions are not yet available.")}
            {video.mode==="live"&&video.usd&&t("海外向けPLUS：月額"+videoPriceAmount("usd")/100+"米ドル。","International PLUS: USD "+videoPriceAmount("usd")/100+" per month.")}
            {annual.jpy&&t("年払いPLUS：5,000円／年（一括払い）。","Annual PLUS: JPY 5,000 per year, billed in full.")}
            {annual.usd&&t("海外向け年払いPLUS：30米ドル／年（一括払い）。","International annual PLUS: USD 30 per year, billed in full.")}
            {t("既存契約の料金は契約時の条件に従います。VIDEO MIXERはPLUSに含まれ、専用の追加料金はありません。","Existing subscriptions follow the terms agreed at subscription. VIDEO MIXER is included in PLUS at no extra subscription charge.")}
          </Row>

          <Row label={t("販売価格以外の費用","Additional costs")}>
            {t("インターネット接続に必要な通信料金は、利用者の負担となります。また、カード会社等による為替換算手数料や海外事務手数料が発生する場合があります。","Users are responsible for internet connection costs. Card issuers may charge currency conversion or foreign transaction fees.")}
          </Row>

          <Row label={t("支払方法","Payment method")}>
            {t("クレジットカード決済（Stripe）","Credit card payment via Stripe.")}
          </Row>

          <Row label={t("支払時期","Payment timing")}>
            {t("新規契約時に初回の利用料金を決済し、その後は契約時に定めた自動更新日に決済されます。","The first subscription payment is charged upon enrollment. Subsequent payments are charged on the automatic renewal dates set at enrollment.")}
          </Row>

          <Row label={t("サービス提供時期","Service availability")}>
            {t("決済・契約状態の確認後、有効な契約期間中にご利用いただけます。","The service is available during the active subscription period after payment and subscription status are confirmed.")}
          </Row>

          <Row label={t("契約期間・自動更新","Subscription period and renewal")}>
            {t("契約期間は選択した月払いまたは年払いに応じて1か月または1年です。解約手続きを行わない限り、同じ期間ごとに自動更新されます。","The subscription period is one month or one year, as selected, and renews automatically for the same period unless canceled.")}
          </Row>

          <Row label={t("解約方法","How to cancel")}>
            {t("PARARIの「プランとお支払い」ページから請求管理画面を開き、Stripe Customer Portalで解約手続きを行います。解約手続き後の利用終了日は、請求管理画面に表示されます。","Open billing management in PARARI and cancel through the Stripe Customer Portal. The billing portal shows the date access ends after cancellation.")}
          </Row>

          <Row label={t("返金・キャンセル","Refunds and cancellations")}>
            {t("契約期間中は、請求管理画面からいつでも解約手続きを行うことができます。解約手続き後も、請求管理画面に表示される利用終了日まではPlusプランを利用できます。","You may cancel at any time during the subscription period through the billing portal. You retain PLUS access until the end date shown in the portal.")}
            <br />
            <br />
            {t("利用者の都合による解約について、すでに支払われた利用料金の日割り計算による返金、その他の返金は行いません。ただし、法令により返金が必要となる場合は、この限りではありません。","For cancellations at the user's request, fees already paid are not refunded on a prorated or other basis, except where a refund is required by law.")}
          </Row>

          <Row label={t("サービスの中断・免責","Service interruption and liability")}>
            {t("天災地変、通信回線の障害、クラウドサービス、決済事業者その他の第三者サービスの障害、定期または緊急の保守その他、当方の合理的な支配を超える事由により、本サービスの全部または一部が一時的に利用できなくなる場合があります。","All or part of the service may be temporarily unavailable because of natural disasters, network failures, cloud service or payment provider outages, other third-party service failures, planned or emergency maintenance, or other circumstances beyond our reasonable control.")}
            <br />
            <br />
            {t("当方の責めに帰すことのできない事由によって生じたサービスの中断について、当方は返金または損害賠償の責任を負いません。","We are not responsible for refunds or damages arising from service interruptions attributable to circumstances for which we are not responsible.")}
            <br />
            <br />
            {t("当方の軽過失により利用者に損害が生じた場合、当方の損害賠償責任は、当該損害が発生した月に利用者が当方へ支払った利用料金を上限とします。ただし、当方の故意または重大な過失による場合、利用者の生命または身体に生じた損害の場合、その他法令上この制限が認められない場合は、この限りではありません。","Where our ordinary negligence causes damage, our liability is limited to the fees paid by the user in the month the damage occurred. This limitation does not apply to intentional misconduct or gross negligence, harm to life or body, or other cases in which the limitation is not permitted by law.")}
          </Row>

          <Row label={t("動作環境","System requirements")}>
            {t("インターネットへ接続できる環境と、PARARIが対応する最新版のWebブラウザが必要です。","An internet connection and a current supported web browser are required.")}
          </Row>
        </dl>

        <p className="mt-8 text-xs leading-6 text-neutral-500">
          {ja?"最終更新："+LAST_UPDATED:"Last updated: December 7, 2026"}
        </p>
      </article>
    </main>
  );
}
