// src/app/privacy/page.tsx
// PARARI プライバシーポリシー簡易ひな形
// 公開前に [ ] 内の情報を実際の内容へ書き換えてください。

import {instagramDataOrigin} from "@/lib/parari/instagram/releasePolicy";

const LAST_UPDATED = "2026年12月14日";

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold text-neutral-950">{title}</h2>
      <div className="space-y-3 text-sm leading-7 text-neutral-700">
        {children}
      </div>
    </section>
  );
}

export default async function PrivacyPage({searchParams}:{searchParams:Promise<{lang?:string}>}) {
  const ja=(await searchParams).lang!=="en";
  const t=(jp:string,en:string)=>ja?jp:en;
  return (
    <main lang={ja?"ja":"en"} className="min-h-screen bg-neutral-100 px-4 py-8 text-neutral-900">
      <article className="mx-auto w-full max-w-3xl rounded-3xl bg-white p-6 shadow-sm sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-[0.18em] text-neutral-400">
              PRIVACY POLICY
            </p>
            <h1 className="mt-2 text-2xl font-bold">
              {t("プライバシーポリシー","Privacy policy")}
            </h1>
          </div>

          <a
            href={ja?"/":"/video-mixer?lang=en"}
            className="rounded-full bg-neutral-100 px-4 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-200"
          >
            {t("PARARIへ戻る","Back to PARARI")}
          </a>
        </div>

        <div className="mt-4 flex justify-end"><a className="text-sm underline" href={ja?"/privacy?lang=en":"/privacy?lang=ja"}>{ja?"English":"日本語"}</a></div>
        <p className="mt-6 text-sm leading-7 text-neutral-700">{t("合同会社シーピーピー（以下「運営者」といいます。）は、PARARI（以下「本サービス」といいます。）における利用者情報を、以下の方針に基づいて取り扱います。","CPP (合同会社シーピーピー, the operator) handles user information in PARARI (the service) in accordance with this policy.")}</p>

        <div className="mt-8 space-y-8">
          <Section title={t("1. 取得する情報","1. Information collected")}>
            <p>{t("運営者は、本サービスの提供にあたり、次の情報を取得することがあります。","The operator may collect the following information to provide the service.")}</p>
            <ul className="list-disc space-y-2 pl-5">
              <li>{t("メールアドレス、ユーザー名、表示名などの登録情報","Account information such as email address, username and display name.")}</li>
              <li>{t("利用者が作成・保存・公開する作品、プロフィールその他の入力情報","Works created, saved or published by users, profiles and other information entered by users.")}</li>
              <li>{t("契約プラン、決済状況、Stripe Customer IDなどの請求管理情報","Billing information such as subscription plan, payment status and Stripe Customer ID.")}</li>
              <li>{t("IPアドレス、ブラウザ情報、アクセス日時、Cookieなどの利用情報","Usage information such as IP address, browser information, access times and cookies.")}</li>
              <li>{t("お問い合わせの際に提供される情報","Information provided when contacting us.")}</li>
            </ul>
            <p>{t("クレジットカード番号等の決済情報はStripeが管理し、PARARIはカード番号を保存しません。","Payment information such as card numbers is managed by Stripe. PARARI does not store card numbers.")}</p>
          </Section>

          <Section title={t("2. 利用目的","2. Purposes of use")}>
            <ul className="list-disc space-y-2 pl-5">
              <li>{t("本サービスの提供、本人確認、ログイン機能の提供のため","Provide the service, verify identity and enable sign-in.")}</li>
              <li>{t("作品の保存、公開、共有その他の機能を提供するため","Provide saving, publishing, sharing and other work-related features.")}</li>
              <li>{t("料金の請求、契約状況の確認、解約等の請求管理のため","Manage billing, subscription status and cancellations.")}</li>
              <li>{t("お問い合わせへの対応、重要なお知らせの送信のため","Respond to inquiries and send important notices.")}</li>
              <li>{t("不正利用の防止、障害対応、安全性の確保のため","Prevent abuse, respond to incidents and maintain security.")}</li>
              <li>{t("サービスの改善および利用状況の分析のため","Improve the service and analyze usage.")}</li>
            </ul>
          </Section>

          <Section title={t("3. 外部サービスの利用","3. Third-party services")}>
            <p>{t("本サービスでは、認証・データ保存、決済、ホスティング等のために、Supabase、Stripe、Vercelその他の外部サービスを利用することがあります。これらの事業者に必要な範囲で情報が送信・保存される場合があります。","The service may use Supabase, Stripe, Vercel and other providers for authentication, data storage, payments and hosting. Information may be transmitted to and stored by these providers as necessary.")}</p>
          </Section>

          {instagramDataOrigin()&&<Section title={process.env.VERCEL_ENV==="preview"?t("Instagram連携（検証環境・公開前の案）","Instagram integration (preview, pre-release draft)"):t("Instagram連携","Instagram integration")}>
            <p>{t("Instagram連携を選択した場合、Metaが許可したプロアカウントのID、ユーザー名、許可範囲、認証情報、有効期限、関連する接続状態を取得し、投稿先の確認、利用者が明示的に指示したリール投稿、投稿結果の表示と安全管理のために利用します。認証トークンはサーバー側で暗号化して保存し、ブラウザには返しません。","If you choose Instagram integration, PARARI obtains the authorized professional account ID, username, permission scopes, authorization credentials, expiry and connection state from Meta to confirm the destination, perform user-requested Reel publishing, display results and securely maintain the connection. Access tokens are encrypted at rest on the server and not returned to the browser.")}</p>
            <p>{t("投稿を確定した場合に限り、写真から生成した動画、確認済みのキャプション及び投稿に必要な情報をMetaへ送信します。作品の原本や写真の元のEXIF・GPSを転送する仕組みではありません。動画は非公開専用領域に一時保存し、期限付きURLで提供し、投稿完了・失敗・期限切れ等の後に削除を行います。Supabase（認証・データ保存）とVercel（ホスティング・サーバー処理）を利用します。Metaから得た連携情報を広告や販売、無関係な分析には使用しません。","Only after you confirm publication, PARARI sends the generated video, approved caption and necessary publishing information to Meta. It does not transfer the original work or original photo EXIF/GPS metadata. Generated video is temporarily stored privately, delivered via a time-limited URL and removed after completion, failure or expiry. Supabase provides authentication and storage; Vercel provides hosting and server processing. Meta integration data is not used for advertising, resale or unrelated analytics.")}</p>
            <p>{t("期限切れの認証情報は定期的に消去します。投稿履歴（投稿先、状態、キャプション、投稿ID・リンク等）は結果確認のため保存し、連携データの削除手続で消去できます。PARARIの接続解除はMeta側の許可を取り消す操作とは異なります。削除要求の受付時に連携情報・投稿履歴を消去し、一時動画について期限付きURL失効後まで再確認します。この削除手続は稼働中の連携データを対象とし、バックアップにある複製を直ちに削除するものではありません。","Expired authorization credentials are periodically removed. Publishing records (destination, status, captions, post IDs and links) are retained to check results and can be erased through the integration data deletion procedure. Disconnecting in PARARI is distinct from revoking Meta authorization. On acceptance of a deletion request, connection and posting records are removed, and temporary media is rechecked after signed URLs expire. This procedure applies to active integration records; it does not immediately delete copies in backups.")}</p>
            <p><a className="underline font-semibold" href={"/privacy/instagram-data-deletion?lang="+(ja?"ja":"en")}>{t("Instagram連携データの削除手順","Instagram data deletion instructions")}</a></p>
          </Section>}
          <Section title={t("アクセス解析","Analytics")}>
            <p>{t("公開ページでは、同意した利用者に限りGoogle Analyticsを利用する場合があります。アクセス元、閲覧状況、端末等の利用情報をサービス改善に用います。非公開作品や編集内容を計測対象にせず、広告用の設定は無効にします。公開ページの計測設定から同意を変更できます。","On public pages, we may use Google Analytics only with consent to understand traffic sources, usage and device information. Private works and editing content are excluded, advertising settings are disabled, and consent may be changed in the analytics settings on public pages.")}</p>
            <p><a className="underline" href="https://policies.google.com/technologies/partner-sites">{t("Googleによるデータの利用について","How Google uses data")}</a></p>
          </Section>
          <Section title={t("4. 第三者提供","4. Disclosure to third parties")}>
            <p>{t("運営者は、法令に基づく場合、本人の同意がある場合、または本サービスの提供に必要な業務委託先へ提供する場合を除き、個人情報を第三者へ提供しません。","The operator does not disclose personal information to third parties except as required by law, with the user's consent, or to contractors necessary to provide the service.")}</p>
          </Section>

          <Section title={t("5. 情報の管理","5. Information security")}>
            <p>{t("運営者は、取得した情報の漏えい、滅失、改ざん、不正アクセス等を防止するため、必要かつ適切な安全管理措置を講じます。","The operator takes necessary and appropriate security measures to prevent leakage, loss, alteration and unauthorized access to collected information.")}</p>
          </Section>

          <Section title={t("6. 開示・訂正・削除等","6. Access, correction and deletion")}>
            <p>{t("利用者本人から、保有個人データの開示、訂正、利用停止、削除等の請求があった場合、本人確認を行ったうえで、法令に従って対応します。","Requests from users for access, correction, suspension of use or deletion of retained personal data will be handled in accordance with applicable law after identity verification.")}</p>
          </Section>

          <Section title={t("7. Cookie等","7. Cookies and similar technologies")}>
            <p>{t("本サービスは、ログイン状態の維持、利便性の向上、利用状況の把握等のために、Cookieまたはこれに類する技術を利用することがあります。","The service may use cookies and similar technologies to maintain sessions, improve usability and understand usage.")}</p>
          </Section>

          <Section title={t("8. 本ポリシーの変更","8. Changes to this policy")}>
            <p>{t("運営者は、法令や本サービスの内容の変更等に応じて、本ポリシーを改定することがあります。重要な変更がある場合は、本サービス上でお知らせします。","The operator may revise this policy in response to changes in laws or the service. Important changes will be announced within the service.")}</p>
          </Section>

          <Section title={t("9. お問い合わせ","9. Contact")}>
            <p>{t("運営者名：合同会社シーピーピー","Operator: CPP (合同会社シーピーピー)")}</p>
            <p>{t("連絡先：parari_at_cpp.co.jp","Contact: parari_at_cpp.co.jp")}</p>
          </Section>
        </div>

        <p className="mt-10 border-t border-neutral-200 pt-5 text-xs text-neutral-500">
          {ja?"制定・最終更新："+LAST_UPDATED:"Established / last updated: December 14, 2026"}
        </p>
      </article>
    </main>
  );
}

