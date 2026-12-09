# PARARI PAGE SSOT 多言語出版仕様 v1.0（確定）
2026-12-09 JST

この仕様は PAGE の多言語出版に関する正本である。過去の設計経緯 docs/page-content-localization-phase1.md と矛盾する場合は本仕様を優先する。一般の PAGE/BOOK/WEB の SSOT 記法は変更しない。

## 1. 原則・対象
- 正本は作品の parari_books.content に保存された単一の SSOT。言語別作品、別翻訳テーブル、別の公開 URL を正本にしない。作品 ID、所有者、公開範囲、販売・期限・権限は共通。
- 2026-12-08 00:00 JST 以降の新規単独 PAGE のみ。PAGEINFO の multilingual は初期 OFF、ON 時に sourceLocale を作者が明示する。UI 言語とは独立。対象は ja/en/ko/zh-CN/zh-TW/es/pt-BR/de/fr/it。
- Writing/Editing は常に原文のみ。翻訳は作者専用翻訳管理で下書き保存、任意のプレビュー、明示公開する。Viewer は選択言語の表示のみを切り替える。
- 画像・リンク・動画・パネル構造・機能設定は原文を共有。翻訳は許可された文字列のみ。

## 2. 保存形式（必須）
原文 SSOT の直後に予約区切り LF + pageTranslationData: + LF を置く。次の行は pageTranslationState: に続く一行 JSON 索引。以後、索引の editions 順に各 values オブジェクトを一行 JSON で配置する。末尾に余分な改行を付けない。原文に含まれる末尾改行はそのまま保持する。

    [PAGE]
    title: Example
    multilingual: true
    sourceLocale: en

    [T]
    Example text.
    pageTranslationData:
    pageTranslationState: <index JSON>
    <edition 0 values JSON>
    <edition 1 values JSON>

上は構造説明であり、山括弧部分は実データではない。索引の型は version:2、sourceVersion（正の安全整数）、sourceDigest（原文 UTF-8 SHA-256、64桁小文字16進）、editions（最大18件）。各索引項目は locale, status（draft/published）, sourceVersion, sourceRevision, grammarVersion, rowVersion の6項目。各 values はフィールド ID から文字列への JSON オブジェクト。1言語につき下書き1件、公開版1件。旧版も保持するが有効とはみなさない。索引だけで言語別レコードを特定し、行境界を走査して選択した行だけを JSON デコードできる。
- 保存領域の上限は20 MiB、翻訳 values は1件1 MiB、索引は16 KiB以内。U+2028/U+2029 はエスケープ。予約行 pageTranslationData / pageTranslationState は原文の通常記法として使用しない。
- 旧形式（先頭 PAGEINFO 直後の pageTranslationState version:1 JSON）は移行時の読込互換用のみ。保存時は末尾形式に統一。形式変更だけでは原文版や翻訳の公開状態を変更しない。別テーブルの旧データは移行履歴であり正本ではない。

## 3. 原文版・公開の整合性
- sourceVersion は原文 SSOT の保存内容が変わるごとに単調増加する。変更前後のバイトが一致する保存と翻訳だけの保存は増やさない。A→B→A でも旧版が復活しない。現在の保守的規則では空白・装飾・設定の変更も版更新の対象。
- sourceRevision = SHA-256(grammarVersion + NUL + (sourceVersion が1なら空文字、その他なら10進版番号 + NUL) + 原文 UTF-8)。grammarVersion は現行 page-i18n-v2。文法が変われば翻訳版を再検証する。
- 翻訳交換用 JSON transport version は1。pageId, grammarVersion, sourceRevision, locale, status, values を保持する。フィールド ID は同一原文スナップショットに限り有効。
- 作者の公開操作は原文版、翻訳下書き rowVersion、フィールド集合、構文・改行・URL の検証を通す。作品行 revision による compare-and-swap で同時更新を検出。公開済み翻訳を新しい下書きで上書きしない。
- 原文編集は保存済みの翻訳状態を継承し、編集クライアントが送信する翻訳状態を正本として採用しない。DB の保存ガードでも翻訳領域消失、原文変更時の版据置、旧形式への巻き戻しを拒否する。原文版の不一致、OFF、未対応記法、下書きは閲覧に使用しない。
- 未対応記法（QA、MARKDOWN、ETTEXT、参照型・ローカル機能等）を含む PAGE は完全翻訳として公開しない。抽出規則の変更時は仕様と回帰テストを同時に更新する。

## 4. 表示とパフォーマンス
- 公開 API は元作品の認可完了後に表示データを生成する。原文は常に表示可能。未翻訳または無効な希望言語は原文にフォールバックする。
- 原文パネル列から翻訳領域を切り離す。末尾索引で現行 published の言語を列挙し、原文表示時は翻訳 values をデコードしない。翻訳表示は選択した一言語のみを検証・適用。既存の認可済み reader projection を再利用する。全言語の表示データを生成しない。
- 共有 API は正本、索引、下書き、旧版を返さない。本文言語選択は公開された現行翻訳がある場合のみ、既存 Viewer ツールバーの同じ行に表示する。
- 通常の作品 URL の初期表示は作者が PAGEINFO で設定する。既定は原文。3方式は原文言語（original）、閲覧者の利用言語（visitor）、作者が指定する言語（10言語コード）。任意の索引フィールド openingLanguage として同じ SSOT 末尾に保存し、原文バイト・sourceDigest・sourceVersion・sourceRevision・翻訳データを変更しない。未設定の既存作品は original。作品保存 API の所有者・revision 条件で更新する。
- 明示的な contentLang が最優先。通常URLでは作者の openingLanguage に従う。visitor 方式だけ viewer が渡す visitorLang を使用する。指定言語の有効な公開翻訳がなければ原文にフォールバックする。別作品へ選択状態を引き継がない。原文をメニュー先頭に置き、UI 言語で原文（Original 等）と明記する。本文言語切替は作品 ID と保存 SSOT を変更しない。
- 多言語非対応作品の通常処理を重くしない。DB からの SSOT 取得容量は言語数に応じて増える。全体の応答時間の実測は別途行う。

## 5. 管理者用 SSOT
既存の内部管理者判定を通った所有者の画面のみ、SSOT（正本）を表示する。開いた時だけ保存済みの content と作品 revision を取得。読み取り専用、再読み込み、コピー。原文の直接編集は別欄で従来の保存経路を使う。正本表示の内容をエディタの入力や自動保存対象にしない。閲覧 API に管理者用の正本を送信しない。

## 6. 実装・検証の参照
- src/lib/parari/i18n/pageTranslationSsot.ts: 形式、分離、索引、言語レコード。
- src/lib/parari/i18n/pageTranslationSource.ts: 原文版・保存時整合性。
- src/lib/parari/i18n/pageTranslationFields.ts: 抽出・適用。
- src/app/api/works/page-translations/route.ts: 作者専用翻訳管理。
- src/app/api/works/share-read/route.ts: 認可済み選択言語の表示。
- src/components/parari/writing/CanonicalSsotInspector.tsx: 正本確認。
- supabase/migrations/20261208150648_page_translation_ssot_guard.sql、20261209020253_indexed_page_translation_footer.sql、20261209020538_indexed_translation_service_decoder_access.sql: DB 保護。
- scripts/test-page-translation-fields.cjs、scripts/test-work-share-access.cjs: 形式、版、アクセス、表示、管理者 UI 回帰テスト。

## 7. 手入力翻訳（2026-12-09）
- 作者専用の翻訳管理画面では「自分で翻訳」を初期表示する。原文は変更できない参照欄、訳文は抽出対象フィールドごとの入力欄とし、狭い画面では上下に配置する。
- 「AIで翻訳」は従来の外部AI向けJSONのコピー・貼り付けを提供する。現行の原文版・言語・フィールド集合に一致するJSONは手入力画面へ切り替えて編集できる。無効なJSONは破棄せずエラーを表示する。
- 手入力・AI入力は同一の下書きデータを共有する。全項目入力後に既存の保存API、任意のプレビュー、明示公開を使用する。未入力項目がある訳文はサーバーへ保存しない。未保存の変更は言語変更・再読込・ページ離脱時に保護する。
- 保存形式・原文バージョン・公開の整合性・閲覧処理・DBスキーマは変更しない。UIは10言語対応。

## 8. 9言語一括翻訳（2026-12-09）
- 原文以外の9言語を自動選択し、原文フィールドを一度だけ含む翻訳依頼JSONを生成する。外部AIには9言語をそれぞれ原文から翻訳させ、回答は共通の pageId / grammarVersion / sourceRevision と言語別 values オブジェクトを持つ一つの JSON とする。
- 9言語一括取込は作者本人が認可済みの同一作品・同一 revision に対して実行する。全言語・全フィールド・構文・サイズ・版の検証を通過した場合だけ、単一の作品行 CAS 更新で9件の下書きを保存する。既存の下書き更新は事前確認し、公開済み翻訳には触れない。
- 取込後は任意で言語別に手入力・プレビューを行い、個別または一括公開を利用する。AIの出力上限や長文の場合は従来の1言語方式へ戻る。取込リクエスト上限は4,000,000バイト、各言語の既存上限は維持。保存形式・DBスキーマ・Viewerには変更なし。

## 9. 公開操作（2026-12-09）
- 下書きプレビューは任意。保存済みの現行下書きについて、未保存変更がなく、作者が公開を明示確認した場合はプレビューなしで公開できる。
- 一括公開は、現行原文に一致する保存済み下書きのうち未公開または公開版と異なる言語だけを対象とする。対象言語を表示し、作者の確認を得る。既に同じ内容で公開されている版、旧版、未入力の訳文を公開しない。
- サーバーは所有者・作品 revision・原文 revision・対象言語集合・全フィールド・文法を再検証し、単一の作品行 CAS で全対象を公開する。途中失敗では全件未変更。保存済み下書き・原文・アクセス範囲を維持する。プレビューを省略しても検証を省略しない。翻訳の意味や品質の確認は作者の判断に委ねる。
- 保存形式、Viewer、DBスキーマは変更しない。

## 10. MULTILINGUAL EXTENSION
- 無料の会員別執筆UI設定（parari_extension_multilingual）。初期OFF。設定または紹介ページから有効化する。新規会員は既存ログイン・登録・復帰導線を利用し、課金・決済は不要。
- 有効時に新規作成のMULTILINGUALテンプレートおよび対象PAGEのPAGEINFO多言語設定を表示する。テンプレートは多言語ON、原文言語は作者が明示する。
- OFFは執筆UIの非表示のみ。既存のSSOT、公開版、読者の言語切替、認可、料金プランを変更しない。翻訳管理の直URL/APIは従来どおり作者の認証と権限に従う。UI設定は認可や課金の境界に使用しない。
- 紹介ページは /multilingual。マニュアルは https://www.parari.app/p/3e41f84f-ac18-427c-809b-ec44c900f399 の言語別表示へリンクする。

## 11. 変更管理
本仕様は単独 PAGE 多言語化の確定仕様とする。保存形式や原文版の意味を変更するときは移行・互換性・権限・性能・回帰テストを明示し、別の設計変更として扱う。今後の AI 連携、翻訳管理 UI の改善、BOOK/WEB への拡張はこの正本原則を変更しない。
開発用 DB と固定プレビューで検証する。本番反映は別途明示指示が必要。実機の管理者表示、複製・エクスポート・共同編集等の全経路、実環境の性能測定はリリース前の確認項目として区別する。
