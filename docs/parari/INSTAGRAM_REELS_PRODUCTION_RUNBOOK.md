# PARARI Reel — 本番公開準備（未公開・審査待ち）
更新: 2026-12-23 (HST)

## 現状と固定する基準
- 写真旅行記は PR #461 で main に統合済み。確認時 main / 本番 deployment は `bbdd3b8253bd470483cf7e0660f0fedbf21224f9`、READY。
- Instagram 審査用 PR #462 は draft。審査用ブランチ `feature/instagram-reels-20261222` の `2784a7a6ab888e987fc20e1bf34b7e256b685e53` は main に対して ahead 11 / behind 0、Vercel READY。Meta 審査用 URL・専用ログイン・試験データ・設定を変更しない。固定 preview.parari.app も変更しない。
- この準備ブランチは上記審査済み実装から派生。main の進行を毎回再確認し、後発の変更を取り込んでから改めて CI を通す。
- SSOT は PAGE/BOOK に保存される既存記法だけ。リールは写真から生成した派生物。原本、PANEL/IMAGE URL、公開範囲、既存画像 Storage、課金、一般動画アップロードに変更を加えない。

## 実装済みの本番向け安全境界（このブランチ、本番未配備）
- 新しい server-only releasePolicy は production の正規ホストと DB を固定検証し、検証DBと交差しない。公開 UI フラグに加え、production 専用の明示的な解放フラグを必要とする。接続・callback・投稿 API はこの共通設定に依存する。
- 本番のデータ削除／プライバシー表示は別のライフサイクルフラグ。最初の公開時に有効にし、投稿機能の停止・認証情報の失効時も維持する。削除中の再接続ブロックは検証・本番共通。既存の暗号化、確認、同時実行防止、SSOTの公開投影は維持。
- 審査用のパスワード認証ページは既存の preview / 審査ブランチ / dev DB / host / 利用者 / 期限の全条件を維持。本番の通常認証にパスワード検証を追加しない。
- サーバー側補助エンコーダは引き続き検証環境のみ。本番の実機対応範囲と実測コストを確認し、必要なら上限・同時実行制限を別途承認する。一般動画アップロードは対象外。

## 本番への移行前チェック（実行禁止：運営者による別途承認まで）
### 1. Meta
- CPP, LLC. の事業者認証の完了を確認。App Review 申請には別途明示了承。Instagram 基本情報取得および投稿権限の必要な審査・アクセスレベルを実際の Meta 管理画面で確認し、必要な公開設定を確認するまでアプリを一般公開しない。
- 本番 OAuth callback の候補は `https://parari.app/api/instagram/oauth/callback`。Meta に設定する場合は既存の審査用 callback を削除しない。プライバシー、データ削除 URL の本番化は、実際の本番 URL が HTTPS で動作し、削除が機能することを確認してから。別環境の接続テストを再実施する際は投稿先・内容・件数を個別に承認する。

### 2. DB / Storage
- 対象の取り違え禁止：検証 parari-dev と本番 gtp は別プロジェクト。既存の審査ユーザー、暗号化済み接続、ジョブ、画像、一時動画、認証情報は移送しない。
- 読み取り専用の `instagram-production-preflight.sql` を実行し、専用テーブル／関数／バケット未存在、既存Storageポリシーのスコープ、必要拡張を再確認。2026-12-23 の確認では検証DBに5テーブル＋3関数＋プライベートMP4バケット、本番には全て未設置。本番の Storage ポリシーは既存バケットごとに限定。本番には pgcrypto / supabase_vault は存在するが、pg_cron / pg_net は未設置だった。
- 本番移行を承認後、検証で動作した下記 DDL を本番用としてレビュー・生成し、空の専用スキーマであることを確認してから順番に適用する。ファイル名に preview が入る現状の SQL を無確認で本番実行しない。
  1. instagram-preview-connection.sql
  2. instagram-preview-reel-jobs.sql
  3. instagram-preview-unified-login.sql
  4. instagram-preview-publish.sql
  5. instagram-preview-render.sql (本番エンコーダは OFF でも削除RPCの参照先として必要)
  6. instagram-preview-data-deletion.sql
- RLS ENABLE、anon/authenticated に SELECT/INSERT/UPDATE/DELETE/EXECUTE なし、service_role のみ。バケットは非公開、MP4のみ、25 MiB。Storage の既存バケットやポリシーを変更しない。Vault トリガー用秘密値は本番 DB 内で独立生成し、値を取得・出力・Git に保存しない。
- 本番の pg_cron / pg_net 有効化は別途承認と現在の仕様確認。cleanup Edge Function を本番専用設定で配備し、専用トリガーのみ認証されること、10分ごとの監視と HTTP失敗時の通知/再試行を確認してから投稿許可。検証の schedule SQL は本番プロジェクト・ジョブ名に合わせてレビューする。運用規模でジョブ/フォルダの上限、ページング、重複実行、期限切れURL後の再掃除、滞留の監視を評価する。
- 署名付きアップロードURLは発行後2時間有効。削除マーカーは4時間後の最終再確認まで再接続を止める。実際の検証用オブジェクトで期限越えの再アップロード対策、対象所有者だけの削除、別所有者と既存画像の不変を検証 (https://supabase.com/docs/reference/javascript/storage-from-createsigneduploadurl)。

### 3. Vercel 設定（値ではなくキー名のみ）
- 現在確認できた Instagram 関連環境変数は審査用 preview ブランチ限定。本番設定をまだ変更しない。公開フラグとサーバー専用フラグは初期 OFF。
- `NEXT_PUBLIC_PARARI_REELS_ENABLED`: UI/ローカル用エクスポート。
- `PARARI_INSTAGRAM_PRODUCTION_DATA_ENABLED`: 正規本番ホストにおけるプライバシー・連携データ削除を許可。最初の公開後は投稿停止時も ON のまま。
- `PARARI_INSTAGRAM_PRODUCTION_ENABLED`, `PARARI_INSTAGRAM_CONNECT_ENABLED`, `PARARI_INSTAGRAM_PUBLISH_ENABLED`: 本番の接続・投稿は対応する条件が満たされるまで OFF。Meta 権限・DB・cleanup 健全性確認後にだけ ON。
- サーバーのみ: `PARARI_INSTAGRAM_APP_ID`, `PARARI_INSTAGRAM_CONFIG_ID`, `PARARI_INSTAGRAM_API_VERSION`, `PARARI_INSTAGRAM_REDIRECT_URI`, `PARARI_INSTAGRAM_APP_SECRET`, `PARARI_INSTAGRAM_TOKEN_ENCRYPTION_KEY`。本番用の暗号化鍵は独立生成。Secret 値はチャットや GitHub に出さず、承認があるまで本番に登録しない。
- `PARARI_META_REVIEW_CONFIG` は審査用ブランチだけ。production に登録しない。
- `PARARI_INSTAGRAM_SERVER_RENDER_ENABLED` は本番では使えない。実機・費用判断と別実装が先。
- Vercel公開変数はビルドに組み込まれるため、フラグ変更後は対象デプロイの再ビルド/検証が必要。環境分離は https://vercel.com/docs/deployments/environments を参照。

### 4. 本番公開の残作業（未完了）
- プライバシー文面（JA/EN）と削除案内について、バックアップ保管・復元時の削除反映、法令に伴う例外、問い合わせ手順、投稿履歴の保持期限を運営者が確認し、実際の方針を確定する。自動削除は稼働DB/一時動画の範囲であることを明示する。通常のアカウント削除に統合データの掃除が漏れないことも確認する。
- API 応答が消失し `uncertain` を残した場合、二重投稿せず手動照合するサポート手順と解除の安全なワークフローを確立する。公開開始時は低い利用枠/負荷から始め、専用APIのレート制限・ログ・異常時停止を確認する。
- PC/Mac (Chrome/Safari)、iPhone/Androidで本当に写真選択・生成・認可・投稿まで動くか実機検証。サーバー補助は費用と一般動画アップロード延期の決定を尊重し、承認なしに本番有効化しない。
- 本番 config で未認可者、別所有者、限定/販売作品、失効、接続変更、二重クリック、アップロード中断、投稿結果不明、削除、10言語UI、通常PAGE/BOOK/BOOK出力/PDF/既存ログインの回帰を検証。CI 全項目と Vercel build READY を必須とする。実投稿は合意した専用テストのみ。
- 一般公開の直前、審査結果と新しい main を照合し、最終ユーザー承認を得てから統合/公開する。検証用専用アカウントや投稿権限は本番に移さない。

## 緊急停止・ロールバック
- まず投稿・接続・UIの各フラグを停止し、対応する production build を反映。削除／クリーンアップのフラグとDBは残す。処理中の外部投稿は自動再試行せず結果を照合。データ削除不可能な状態を作らない。
- 直前の READY 本番 deployment と main commit を記録する。コードを戻す場合も、既に Meta データを受け付けていれば、削除機能を持つ停止版を維持する。テーブルやバケットを即削除しない。データの保持・掃除状況を確認して個別に承認を受ける。
- 審査用 URL と固定プレビューを切り替えない。

## この準備段階の確認
- 本番と審査用デプロイの READY / Git SHA、GitHub の差分、専用 DB/Storage のメタデータ、RLS／直接アクセス権限、本番環境変数の対象（値を表示しない）を確認。
- 取得した審査用 commit のソースに対するローカルの `test:photo-reel-plan` 全10スクリプトおよび `test-instagram-server-render.mjs` に成功。実 Meta 呼び出し、実投稿、実データ削除ではなく synthetic/mock テストであり、全体型チェック/ビルド・実機回帰は別途必要。
