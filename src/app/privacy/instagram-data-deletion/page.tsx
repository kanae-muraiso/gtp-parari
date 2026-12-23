// src/app/privacy/instagram-data-deletion/page.tsx
// 2026-12-23 JST — PART: public instructions; owner-authenticated control only.
import {notFound} from "next/navigation";
import {instagramDataOrigin} from "@/lib/parari/instagram/releasePolicy";
import DeletionControls from "./DeletionControls";
export const dynamic="force-dynamic";
export default async function InstagramDataDeletionPage({searchParams}:{searchParams:Promise<{lang?:string}>}){
  if(!instagramDataOrigin())notFound();
  const ja=(await searchParams).lang!=="en",t=(jp:string,en:string)=>ja?jp:en;
  return <main lang={ja?"ja":"en"} className="min-h-screen bg-neutral-100 px-4 py-8 text-neutral-900">
    <article className="mx-auto max-w-3xl rounded-3xl bg-white p-6 sm:p-10 shadow-sm space-y-6 text-sm leading-7">
      <nav className="flex justify-between flex-wrap gap-3"><a className="underline" href={"/privacy?lang="+(ja?"ja":"en")}>{t("プライバシーポリシー","Privacy policy")}</a><a className="underline" href={"/privacy/instagram-data-deletion?lang="+(ja?"en":"ja")}>{ja?"English":"日本語"}</a></nav>
      <h1 className="text-2xl font-bold">{t("Instagram連携データの削除手順","Instagram data deletion instructions")}</h1>
      {process.env.VERCEL_ENV==="preview"&&<p className="text-neutral-500">{t("検証環境・公開前の確認用","Preview environment — pre-release review")}</p>}
      <p>{t("PARARIとInstagramの連携に関する保存データは、以下の手順で削除できます。通常の作品編集・保存には影響しません。","You can remove data stored for PARARI’s Instagram integration using the steps below. This does not affect normal work editing or storage.")}</p>
      <section className="space-y-2"><h2 className="text-lg font-bold">{t("1. PARARIから削除する","1. Delete data from PARARI")}</h2>
        <ol className="list-decimal pl-5 space-y-1">
          <li>{t("連携に使用したPARARIアカウントでログインします。","Sign in with the PARARI account used for the integration.")}</li>
          <li>{t("下の削除機能で削除対象を確認し、確定します。投稿処理中は完了後に再試行してください。","Review the scope in the deletion control below and confirm. If a post is being processed, try again after it finishes.")}</li>
          <li>{t("状況を更新して完了を確認します。投稿情報・認証情報・補助生成の利用制限情報は受付時に削除し、一時動画は定期処理で削除します。発行済みURLへの対策として通常4時間経過後に最終確認します。","Check status to confirm completion. Authorization, publishing records and server-render usage-limit records are removed at acceptance. Temporary media is swept periodically, with a final check normally after four hours to cover previously issued URLs.")}</li>
        </ol>
        <p>{t("PARARIのPAGE・BOOK・元の写真・アカウント、およびInstagramに投稿済みのリールは削除しません。","Your PARARI PAGEs, BOOKs, original photos and account, and Reels already published to Instagram, are not deleted.")}</p>
      </section>
      <DeletionControls ja={ja}/>
      <section className="space-y-2"><h2 className="text-lg font-bold">{t("2. Meta側の許可と投稿の管理","2. Manage Meta permissions and posts")}</h2>
        <p>{t("PARARIからの削除はMeta側の許可や公開済みリールの削除ではありません。MetaのFacebookビジネス統合設定でPARARI Reelへのアクセスを解除し、公開済みリールは必要に応じInstagramで削除してください。","Deletion in PARARI does not revoke Meta-side permission or remove published Reels. Remove PARARI Reel in Meta’s Facebook Business Integrations settings, and delete published Reels in Instagram if desired.")}</p>
        <a className="underline" href="https://www.facebook.com/settings?tab=business_tools">{t("Metaのビジネス統合設定","Meta Business Integrations settings")}</a>
      </section>
      <section className="space-y-2"><h2 className="text-lg font-bold">{t("3. ログインできない場合・お問い合わせ","3. If you cannot sign in or need help")}</h2>
        <p>{t("既存のプライバシーポリシーに記載された運営者の窓口に、Instagram連携データ削除の希望をお知らせください。本人確認後に対応します。パスワードやアクセストークンは送らないでください。","Contact the operator listed in the existing privacy policy to request deletion of Instagram integration data. We will verify your identity before handling the request. Do not send passwords or access tokens.")}</p>
        <p>{t("運営者：合同会社シーピーピー／連絡先：parari_at_cpp.co.jp","Operator: CPP (合同会社シーピーピー) / Contact: parari_at_cpp.co.jp")}</p>
        <p className="text-neutral-600">{t("この操作は稼働中の連携データを対象とし、バックアップにある複製を直ちに削除するものではありません。","This action applies to active integration records; it does not immediately delete copies in backups.")}</p>
      </section>
    </article>
  </main>;
}
