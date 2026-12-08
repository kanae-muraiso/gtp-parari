# PAGE 多言語出版 — Phase 1
2026-12-08 JST

## 目的
2026-12-08 00:00 JST 以降に新規作成された PAGE を、作者の言語に依存せず同じ作品 ID で10言語の表現を持てるようにする。それ以前に作成された作品は多言語化対象外とし、従来の編集・閲覧を維持する。
UI の言語と作品の原文・表示言語は別概念。EXTENSION ではなく PAGE の基本能力とする。ただし新規 PAGE も初期値は無効とし、作者が PAGEINFO で明示的に多言語化を有効にした作品だけを処理する。
この段階では AI 接続、自動翻訳、課金は追加しない。

## 既存境界
- 保存 SSOT が唯一の原文・構造の正本。翻訳で書き換えない。
- UI_LOCALES の10コードを共用する。既存の UI 言語選択の意味を変更しない。
- 翻訳データは別管理とし、表示用に認可された reader projection に適用する。
- 非公開、限定公開、販売、削除、期限、共同編集、所有者限定 LECTURE の権限を継承する。翻訳経路は別の公開経路にしない。
- PAGE の ID・画像・メディア・URL・構造・装飾・実行設定・正誤判定は翻訳によって変更しない。

## 今回実装する契約
pageContentLocale.ts: 原文言語（対象の新規作品で未指定の場合は null）、作成日時、翻訳用文法プロファイル、原文スナップショット SHA-256、翻訳対象フィールドの ID、言語別翻訳版、draft/published、完全性と選択の検証。
翻訳候補の revision、pageId、フィールド集合が一致しない場合は不採用。未完成、未公開、旧版は公開 Viewer に使わない。希望言語が利用不可なら原文を表示する。
この契約だけでは保存・表示・実際の翻訳はまだできない。

## 続く実装（未着手）
1. PAGE 固有の永続 ID を調査。単独 PAGE と BOOK PAGE_REF、内包 PAGE、WEBPAGE の参照関係を整理。既存データを破壊する移行は行わない。
2. 開発 DB に言語別版の保存領域を追加。原文言語は明示設定、既存作品に日本語などを推測で付与しない。書込・公開権限、RLS、原文 revision のサーバー照合、サイズ上限、楽観ロック、削除を設計する。
3. 明示的なパネル別翻訳対象リストを作成。プレーンテキストとリッチテキストを区別し、Markdown/ルビ/脚注/URL などの構造や保護トークンを検証する。QA の正答、ETTEXT の文字位置と音声同期、外部参照 FORM/APPLICATION/CALENDAR 等は個別に扱う。未対応の対象は原文として明示し、完全翻訳とは表示しない。
4. PAGEINFO の編集 UI に多言語化の ON/OFF（初期 OFF）、有効時だけ原文言語と翻訳状況を追加。Viewer の PAGE 本文言語切替は UI 言語切替と区別し、利用できる翻訳だけを選択可能にする。表示言語が未翻訳なら原文と明示。表示は既存 renderer を利用し、長文、CJK、欧文、TABLE、ボタン、ページ送りの再計算を検証。
5. 人工テスト用の翻訳データで往復と公開経路を検証。AI や外部 API はまだ不要。
6. 将来、外部 ChatGPT との翻訳データの受け渡し、差分翻訳、言語別メタデータ、SEO、EPUB へ進む。外部への原文送信は作者の操作に限定する。

## 受入条件
- 10言語のどれでも原文を指定できる。
- 原文と翻訳は同一作品 ID と権限を共有し、既存 SSOT とパネル構造を変更しない。
- 未翻訳、未公開、旧 revision を翻訳済みとして表示しない。
- 実際の編集・保存・公開 Viewer・新規作成で利用できる全パネル・モバイルを通過するまでは完成扱いにしない。

## 2026-12-08 追記 — 言語情報の抽出
pageTranslationFields.ts に全登録パネルの分類と単独 PAGE の表示データからの抽出処理を追加。
原文の正本を解析する既存 compileReaderView を再利用し、SSOT の全文翻訳は行わない。
- PAGE: title/subtitle。T: プレーン行・単純見出し。装飾構文を含む行は保留。
- NOTICE/LIST/ACCORDION: 構造化された見出しと rich inline の文章。LINKS/MENU/BUTTON: ラベルのみ。
- TABLE: caption/セル。IMAGE: caption。VIDEO/AUDIO/YOUTUBE/INSTAGRAM: title/caption、AUDIO の文字起こし。
- FORTUNE: 作者設定の title。TOC: 本文から生成。CAROUSEL: 子パネルを再帰処理。
- QA: 正答文字列の比較と整序判定があるため、判定を固定 ID に切り離すまで保留。
- MARKDOWN/ETTEXT: 構文・文字位置・音声同期に対応するまで保留。
- FORM/APPLICATION/CALENDAR/MEMBERSHIP: 参照先を別途翻訳。LECTURE/VIDEO_MIXER: ローカル機能、個人データを抽出しない。
- BOOK/CHAPTER/WEB: コンテナ側は別途実装。
抽出 ID はスナップショット内の位置であり、原文 revision と組み合わせる。抽出保留があるページは完全翻訳として公開しない。現段階では翻訳版を表示へ適用する処理も未実装。
URL・メール・装飾の保留判定は保守的な暫定ルールであり、全記法の厳密なトークン化を代替するものではない。

## 対象範囲と SSOT 文法管理 — 2026-12-08 方針確定
- 作成日時の下限は 2026-12-08 00:00 JST (= 2026-12-07T15:00:00Z)。サーバーで信頼できる DB created_at を取得し判定する。updated_at、閲覧時刻、クライアント申告値は使わない。時刻欠損・不明なら対象外。
- 旧作品の編集や再保存で対象に変更しない。旧作品を複製・インポートして新規作成する場合は新規文法の検証・正規化を経た場合のみ対象とする。旧作品一括移行、旧記法の翻訳対応は不要。
- 作成日時は対象範囲を決めるもの。実際の抽出は文法の適合確認も必要。12/8 の新規作品でも文法が混在していれば、翻訳可能と誤表示しない。必要なら対象日の作品だけを検証し、新規文法へ正規化する。
- PAGE_TRANSLATION_GRAMMAR は翻訳抽出規則の版（初版 page-i18n-v1）であり、既存の SSOT 全体が新仕様へ移行済みという意味ではない。manifest の transport version、SSOT の文法版、原文 revision は別の概念とする。
- 新規 SSOT の文法を追加・変更するときは、仕様書と翻訳可能なフィールド・機能用フィールドの分類を同時に更新し、文法版を変更する必要性を判定する。異なる版の翻訳データを黙って適用しない。
- パネルタグ、属性、ID、URL、配置、機能の値は非翻訳。リッチテキストの構文と自然言語を構造化して扱い、対象の新規文法で抽出・復元・動作維持の回帰テストを必須化する。
- 新規作品の保存時の文法版確定、永続化、認可済み経路への対象判定組込は未実装。今回の変更は翻訳契約の日時/文法版検証と単体テストまで。

## PAGEINFO の選択制 — 2026-12-08 方針
- 作品ごとの設定であり、アカウント設定・UI 言語・会員プラン・EXTENSION とは独立する。
- 作成日時条件と新規文法の適合条件を満たす PAGEINFO にだけ「多言語対応」切替を設置する。初期 OFF。未設定も OFF とする。
- ON のときだけ原文言語を明示設定し、翻訳対象言語の管理・翻訳データの出力と取込を利用できる。全10言語の翻訳を強制しない。
- 閲覧者の本文言語切替は ON かつ公開済みの有効な翻訳版が存在する場合だけ表示する。原文の閲覧は常に維持する。
- OFF に戻すと翻訳版の公開・選択・新規翻訳処理を停止する。保存済み翻訳は消さず、再度 ON にした際に revision・文法版・公開条件を再検証する。
- 設定は保存済みの認可された PAGEINFO からサーバーで取得する。クライアントからの自己申告で有効化しない。旧作品には切替を提供しない。
- 今回は isPageLocalizationEnabled と翻訳 manifest の opt-in 検証、回帰テストを実装。PAGEINFO の実際の UI、設定の保存形式・読込、公開 Reader への組込は未実装。

## 将来の AI 連携方針 — 2026-12-08
翻訳コアは AI ベンダーに依存させない。初期はファイルの出力・取込で成立させ、後から同じデータ契約に MCP アダプターを追加する。PARARI 自身から LLM API を呼ぶことを必須としない。
- OpenAI の現行プラグインはスキル（指示）と MCP サーバー（外部ツール）を組み合わせられる。構想名 PARARI ASSISTANT。翻訳は利用者の ChatGPT 側で実施し、PARARI は認可・抽出・検証・保存に専念する。ChatGPT 利用枠・プラン・審査やサーバー費用は別途確認する。
- MVP: 作者が PAGEINFO で ON にした PAGE から翻訳対象言語を選び、バージョン付き翻訳用 JSON を出力。AI には不透明なフィールド ID と自然言語・必要な文脈・保護トークンのみ渡す。SSOT の命令・内部属性・秘匿情報・認証情報は渡さない。翻訳 JSON を取り込んで下書き保存し、作者が確認して公開する。
- 将来の MCP ツール案（名前は暫定）: list_my_translatable_pages（必要なら）, get_page_translation_manifest(page_id, target_locales), validate_page_translation(page_id, source_revision, locale, values), save_page_translation_draft(page_id, source_revision, locale, values)。公開・原文変更・削除は MCP に公開しない。公開は PARARI の作者確認画面から。
- OAuth 2.1 / PKCE を前提にした本人認証、発行元・audience・期限・scope の確認と作品別権限を毎回サーバーで確認する。本人の明示同意、読み取りと下書き書き込みの最小権限、原文 revision と grammarVersion、フィールド集合・保護トークン・サイズ上限を検証。原文変更との競合は拒否し再取得を要求する。連携解除・監査ログ（本文や秘密を不用意に保存しない）・レート制限も設計する。
- PAGE の文章はモデルに対する命令ではなく翻訳対象データとして扱う。URL だけで非公開本文へのアクセスを許可しない。外部送信前に対象と用途を作者へ明示し、翻訳は下書きだけを更新する。
- 公開プラグインの MCP 接続は現行 OpenAI 仕様では安定した公開 HTTPS の Streamable HTTP エンドポイント、ドメイン確認、提出・審査が必要。開発環境で私用の接続を検証した後に公開を検討する。MCP の追加を予定する場合は公開用パッケージ初回提出から MCP を含める（現行仕様では skills-only の公開済みプラグインへの MCP 追加非対応）。
- 今回は連携設計の記録のみ。MCP サーバー・OAuth・プラグイン登録・AI API 接続は未実装。実装時に最新公式仕様を再確認する。

参考（2026-12-08確認）:
- https://developers.openai.com/plugins/concepts/plugins
- https://developers.openai.com/plugins/build/auth
- https://developers.openai.com/plugins/build/mcp-server
- https://developers.openai.com/plugins/deploy/submission
- https://help.openai.com/ja-jp/articles/20001519-custom-gpt-retirement-and-migration-faq

## PAGEINFO UI 接続 — 2026-12-08
- 通常の単独 PAGE の Writing/Editing ルートで DB created_at を取得し、対象日以降の作品だけ設定を表示する。BOOK 内包 PAGE、WEB、カード内、VIDEO MIXER は今回の UI 対象外。
- PAGEINFO の既存保存経路で multilingual: true/false と sourceLocale: (10言語コード、未指定は空欄) を保持する。原文言語は作者が選択し、UI 言語から推測しない。切替初期値は OFF。ON でのみ原文言語を表示。翻訳保存・公開は未実装と10言語で表示する。
- これは編集設定の接続のみ。認可済みサーバーでの文法適合・対象判定、翻訳データ格納・取得・検証、Viewer 切替、他の編集経路、実機保存復元テストは残る。設定の存在だけでは完全翻訳とみなさない。

## 翻訳データ保存基盤 — 2026-12-08
- 開発 Supabase parari-dev に migration 20261208114415_page_content_translation_storage を適用し、同一 SQL をリポジトリへ記録。本番 gtp は未変更。
- parari_page_translations は作品 ID・翻訳言語・draft/published の組を主キーとする。公開済み翻訳を新規下書きで上書きしない。原文言語、原文 SHA-256、文法版、翻訳フィールド、行版、時刻を保持。原文の物理削除時のみ FK により関連行を削除する。OFF 時は消さない。
- RLS 有効、anon/authenticated/PUBLIC の直接権限を剥奪し service_role に限定。開発 DB で権限と空テーブルを確認。実テーブル構造を複製した一時テーブルで、下書き・公開の共存と重複、同一言語、不正 revision、非 object の拒否を検証した。作品行や本番データは変更していない。
- pageTranslationStorage.ts は下書きへの変換と保存行からの復元、原文言語・revision・文法版・全フィールド・サイズ（1 MiB）の検証を担当する。保存用 SQL/API 呼び出しはまだ接続しない。DB の JSON サイズ上限が最終判定。
- 次工程: サーバーで正本から manifest を発行、権限と opt-in を再確認、文法対応と保護トークンの検証を完成させる。原文 revision と row_version の競合制御、下書き書込 API と明示的公開操作をトランザクションで実装する。Viewer は元作品へのアクセス権を確認した後のみ公開版を利用する。
- 翻訳の実データ保存・復元の E2E、RLS の利用者実セッション試験、公開 API、固定プレビュー、本番反映は未完了。

## 作者専用の翻訳データ交換 API
- GET /api/works/page-translations?pageId=UUID は Bearer token を Supabase Auth で検証し、本人所有の未削除 PAGE だけを対象とする。保存済み created_at / PAGEINFO multilingual / sourceLocale / SSOT から manifest を生成。単独 PAGE、10言語、明示 opt-in、対象日、原文版の条件を満たす場合のみ利用可能。
- locale を指定した GET は該当言語の下書き、rowVersion、旧版フラグを返す。旧版本文は返さない。未対応フィールドは deferred として通知する。
- POST は {edition, expectedRowVersion} を受け、下書きのみ保存。新規は expectedRowVersion:null、更新は既存 row_version を条件に更新し、競合は 409。リクエストサイズを制限。原文・文法版・言語・フィールド集合を検証し、現段階では装飾構文の混入や未対応フィールドを持つ作品の保存を拒否する。
- 書込直前に所有者と原文版を再取得する。ただし同時更新との原子的なロックは未実装であり、競合時に古い下書きが残る可能性がある。旧版は読込時に拒否する。公開機能を実装する際は作品行のロックと公開操作の原子性を必須とする。
- 今回は API と回帰テストのコード追加まで。ブラウザ編集 UI への接続、実セッションでの保存・取得 E2E、翻訳の適用と公開は未実装。プラグインや外部AIは未接続。

## 翻訳済み表示への復元 — 2026-12-08
- pageTranslationFields.ts の抽出処理と表示適用処理を同じ明示的フィールド走査に統合。原文の認可済み CompiledReaderView を複製し、対象文字列のみ置換する。SSOT を再生成・再解析せず、保存原文を変更しない。
- 原文スナップショットから作った manifest と抽出フィールド集合を照合。未対応フィールド・旧版・不正な文字列・新たな装飾/URL・改行の変更を拒否。本文の見出し記号、改行、境界空白、パネル枠・機能データ、表の行列を保持する。PAGE タイトルは読書ツールバーにも同期。
- 作者専用 GET /api/works/page-translations?pageId=UUID&locale=en&preview=1 で、保存済み現行下書きから安全な表示データを返す。POST も同じ適用検証を通過させる。公開 Reader には未接続、下書きの公開はしない。
- 9 翻訳言語の合成テキストによる既存 Viewer の SSR テストを追加。画像・リンク・色/幅・見出し・表の数値・太字・原文不変・不正入力拒否を確認するテスト。実機レスポンシブ、全記法、実セッション保存/取得は未検証。
- TEXT の文中リンク・ルビ・注釈・装飾、特殊 QA/MARKDOWN/ETTEXT 等は引き続き保留。完全翻訳と偽って公開しない。次に安全な文法分離、作者 UI と公開版のトランザクション、Viewer 切替へ進む。
