# 開発基点と固定プレビューの引き継ぎ

確認日：2026-12-06（JST）

## 開発基点

- CLASS作業ブランチ：`class-resource-booking-design`
- 凍結時のHEAD：`13654c9596ee708c82e478bb42586cf67e825ef3`
- このブランチに対する未マージPRは確認されていない。本番への反映もない。
- 凍結中はこのブランチを変更・削除しない。個人レッスンの公開募集・予約は未接続で、凍結時点では実際の申込テストができない。
- 共通開発ブランチ：`writers-pack-completion`
- 作成時のHEADは最新`main`と同一の`019b15b8b7a55c27a3816d216506dfe3d12c6abd`（同一ツリー）。このブランチをWRITERSとVIDEO MIXERの開発基点にする。
- 古い`feat/writers-package-maker`はPR #206でマージ済みの作業ブランチで、現行`main`と大きく分岐している。再利用・再マージしない。

## 固定プレビュー `preview.parari.app` の現在値

- Vercelプロジェクト：`gtp-parari`
- ドメインは検証済みのPreviewドメイン。
- Vercelのドメイン設定に記録されたGit Branch：`feat-class-appointment-menu-settings`
- そのブランチの現在HEAD：`d833b409efc8dd3ba9d9016e38f15aca7152c8ac`
- ただし、確認時点で`preview.parari.app`が実際に割り当てられているデプロイは`dpl_2fRhTuuGNs5HLBsG7LYsRxks7y9G`（READY）で、メタデータのブランチは`feat/class-preview-combined-20261205`、コミットは`0826dc6054a860db25d9dd6b8fe36992d0914cbb`。**ドメイン設定のブランチと、現行エイリアスのデプロイ元が一致していない。**
- `class-resource-booking-design`の最新プレビューは別のVercel一時URLにデプロイされ、固定URLには割り当てられていない。
- Vercelのアクセス保護バイパス設定が存在する。トークンや秘密値はこの文書やチャットに記録しない。ブラウザーの状態によってVercelログイン画面が出ないことがある。

## `preview.parari.app` を別ブランチへ切り替える手順

1. 対象ブランチをGitHubへpushし、VercelのPreviewデプロイが`READY`になるまで待つ。
2. Vercelで`gtp-parari`を開き、**Settings → Domains → `preview.parari.app` → Edit**を選ぶ。
3. 環境をPreviewにし、Git Branchに切り替え先（例：`writers-pack-completion`）を指定して保存する。
4. そのブランチにデプロイを作成する。Vercelの案内上、別ブランチへドメインを割り当てた場合、そのブランチの新しいデプロイが必要。
5. `preview.parari.app`のエイリアス先デプロイのコミットSHAとGitブランチを確認してから、利用者へ共有する。

設定変更前のドメイン設定値は`feat-class-appointment-menu-settings`。確認時点の表示内容へ戻す必要がある場合は、エイリアスを記録済みデプロイ`dpl_2fRhTuuGNs5HLBsG7LYsRxks7y9G`へ戻し、ドメイン設定も同じブランチ名へ戻す。切り替え時に本番ドメイン`www.parari.app`は変更しない。

Vercel公式手順：

- https://vercel.com/docs/domains/working-with-domains/assign-domain-to-a-git-branch
- https://vercel.com/docs/domains/working-with-domains/deploying-and-redirecting
