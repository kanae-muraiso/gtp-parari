# PARARI 多言語化基本仕様 v1.0
制定: 2026-12-07 JST / 初期実装: EXTENSIONS

## 1. 原則
- UIの翻訳は作品のSSOTから独立した表示処理。作品本文、構造タグ、保存形式、Lexical、Parser、Viewer、EPUBの意味を変えない。作品言語の保存方式の変更は別途承認する。
- 翻訳辞書がUI文言の正本。製品名 PARARI、PAGE、BOOK、STUDIO、LIBRARY、My LOCAL、VIDEO MIXER 等は固定。ユーザー入力は翻訳辞書に入れない。作品を自動翻訳しない。
- 権限、料金、課金の実際の通貨、契約は既存のサーバー正本に従う。表示言語を変えても既存契約の通貨・料金は変えない。

## 2. 対応言語
ja、en、ko、zh-CN（簡体字）、zh-TW（繁体字）、es、pt-BR（ブラジル）。初期優先は日英、韓中西、ポルトガル語の順。ブラウザの地域変種を正規化（zh-Hant/HK→zh-TW、zh-Hans/SG→zh-CN、pt-PT→pt-BR）。未対応は英語。

## 3. 正本とAPI
- src/lib/parari/i18n/locale.ts: 言語一覧・正規化・優先順位・既存画面への言語投影。
- src/lib/parari/i18n/messages/en.ts: メッセージキーの基準。言語別ファイルに同じキーを登録。translate(locale, key)で英語にフォールバック。
- src/lib/parari/i18n/server.ts: サーバーでリクエストごとに言語を解決。
- src/components/parari/settings/PreferredUiLocale.tsx: クライアントで辞書を使用。選択をcookieに記録、旧設定をja/enに投影。
- UiLanguage.tsx: 既存t(ja,en)はそのまま動作。従来の明示的日英スイッチは共通設定に反映。旧画面のプログラムによるsetUiLanguageは従来の互換設定だけを更新し、7言語の選択を上書きしない。
- 新規画面は t("common.save") 等の名前付きキーを利用し、動的文はロケールに応じたフォーマットを使う。将来変数補間・複数形が必要なら型付きメッセージAPIを共通拡張する。HTMLの埋め込みや文字列連結で翻訳文を組み立てない。

## 4. 優先順位と保持
1. 明示的URLのlang（このページの表示）
2. 明示的に選択した言語cookie parari_ui_locale（1年、Path=/、SameSite=Lax、HTTPSでSecure）
3. ブラウザのAccept-Language／navigator.languages（q値を考慮）
4. 英語
クライアントのみの旧利用者には既存localStorage parari:ui-languageを互換入力として使用。新しい言語選択はcookieが優先。旧画面は従来どおりja/enのみで動き、未移行の公開ページへのリンクは英語（日本語選択は日本語）。旧画面の表示言語を製品販売ページの通貨入力として無条件に渡さない。将来、販売ページの移行時にja→JPY、他→USDという現行方針をサーバー側と統合し、明示的にテストする。

## 5. 表示・翻訳品質
- 日付・数値・通貨はIntlを使い、請求通貨は契約の値を優先。通貨の小数単位を維持。
- ページごとに翻訳可能言語を宣言。未移行のリンク先は英語で表示される旨を明示。翻訳済みページはmain langを正しく付与。ブランドOGP画像は共通でよい。
- 翻訳語の長さ、折返し、モバイル、キーボード、アクセシビリティを検証。法的説明と課金同意の翻訳は別途確認。
- 翻訳辞書の欠落、未対応ロケール、英語フォールバック、旧API互換、公開ページの言語別HTTP確認をテストする。

## 6. 段階的移行
1. この仕様、共通基盤、EXTENSIONS（7言語）。
2. トップ、VIDEO MIXER、LECTURE、WRITERS、料金表と販売条件。
3. ログイン・登録・決済導線、My LOCALとツール操作画面。
4. LIBRARY、Viewer、STUDIO、管理画面。
5. CLASSは凍結解除後。既存作品の翻訳は別プロジェクト。
各段階でテスト・プレビューを確認してリリース。新規パネルは辞書キー方式を採用する。今回の段階では製品販売画面・認証・決済・DB・作品SSOTを変更しない。
