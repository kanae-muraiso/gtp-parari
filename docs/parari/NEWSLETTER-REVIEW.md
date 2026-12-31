# NEWSLETTER v2.0 ｜ 画面確認・開発差分

2026年12月13日　[統合設計仕様書](NEWSLETTER.md)　／　[仕様 PR #390](https://github.com/kanae-muraiso/gtp-parari/pull/390)　／　[開発 PR #391](https://github.com/kanae-muraiso/gtp-parari/pull/391)

**最初に試すこと**　創刊号の誌面に一文書き、表紙を変え、購読者として読み直す。書いた人が、何を発行するのか途中で見失わずに済むかを確かめる。

## 画面見本

[newsletter-demo/index.html](newsletter-demo/index.html) と隣の画像3点を同じフォルダーに置いてブラウザで開く。GitHubのファイル表示ではHTMLは実行されない。スマホは1画面ずつ、PCは左の一覧から途中の画面へも移動できる。再読み込みで見本に戻る。試作には架空の原稿だけを使用する。

| 試す順番 | 画面で見るもの | 判断する点 |
| --- | --- | --- |
| 1 | 「質問に答えて作る」から顧客を選び、発行者と誌名を変更 | Q1で非公開を理解できるか。Q5まで色や写真に引っ張られないか |
| 2 | STANDARDを選び、Q6のBとDを比較 | 特集の位置と画像外の文字が、本文の開始位置にどう影響するか |
| 3 | 「書き始める」から巻頭記事の一文を変更 | 入力欄を探さず、読んでいる段落にそのまま書き始められるか |
| 4 | 「構成」で記事を上下に動かし、「デザイン」で線画と配色を変更 | 原稿を保ったまま目次と掲載順が連動するか |
| 5 | プレビューで未購読者と購読者を切替 | 一般誌は目次まで、顧客誌は招待外に何も見えない。編集に戻って原稿を確認できるか |

**試作の範囲**　3入口とQ1〜Q8の代表経路、表紙5型、線画3点、スタイル4種、見出し・本文・誌名・特集等の直接編集、記事追加と移動、読者表示。テンプレート入口は書店の完成例、白紙入口は設定を省略した編集例。有料は月額の見本だけ。両誌を選んだ場合は一般側の例。画面案は未承認。入力内容は一時保持のみ。実データの取得・保存、認証・権限検査、素材アップロード、全テンプレート、子パネル移動、実発行・決済は含まない。非公開表示の切替は製品のアクセス制御の検証には使えない。

### 製品画面での合格条件案

- 幅320〜430pxで横スクロールが不要。長い誌名と特集は折り返し、写真上の文字が読みにくい場合は帯または画像外へ切替できる。文字が切れる場合は発行前に指摘する。
- 「書く」で見える文字幅、改行位置、写真の比率、記事の順序を、同じ端末・文字設定のプレビューと比較する。固定メニューが入力行を覆わない。本文を選ぶ前にパネルの種別やSSOTの知識を要求しない。
- 見本の文字と未入力の案内は区別し、空の画像や空の記事はプレビューに余白を残さない。本文を選択したときにだけ、その位置の操作を示す。削除・入替の誤操作から戻れるようにする。
- 読者表示に編集用ラベルや追加ボタンを残さない。書棚用の小さい表紙でも誌名と号を判断できる。公開目次と会員向け目次は別々に点検する。

## 第1版からの変更

| 項目 | 旧仕様 | 今回の基準 |
| --- | --- | --- |
| 創刊 | デザインから開始 | 3入口。質問は読者から。構成、表紙、スタイルを分ける |
| 原稿 | HEADLINEから次の見出しまで | 新規ARTICLE内の範囲。既存の見出し原稿も読めるようにする |
| 設定 | 誌と号の項目が分散 | NEWSLETTERINFOとISSUEINFO。共通PROFILEを連携 |
| 公開 | 招待制でも表紙・目次が見える | 顧客向けは初期非公開。作成と募集開始を分ける |
| 次号 | 複製方法を毎回選択 | 直前の発行予定号から一操作。複数下書きと複数予約 |
| 料金 | FREEは独自の1誌枠、単一手数料案 | BOOK共通枠、FREE 10 PAGE、10%／5%、有料定期購読はPLUSから |

## 開発版の差分

調査対象は [main 018e8f3](https://github.com/kanae-muraiso/gtp-parari/tree/018e8f31414b7d9932813cf916ae231d6cfabdb7) と [開発版 f4ce484](https://github.com/kanae-muraiso/gtp-parari/tree/f4ce4845cb4783273092de5ed07dc9a8db89d712)。以下は開発版のソースと隔離テストによる判定。開発DBの適用状況や本番リリースを表す表ではない。実装済みは記載した狭い範囲、部分実装は不足あり、要修正は現行動作と合意が衝突、未実装は該当経路を確認できなかった項目を指す。

| 機能 | 判定 | コードで確認した点と残作業 | 検証 |
| --- | --- | --- | --- |
| 独立入口 | 実装済み | [新規作成](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/src/app/editor/new/page.tsx)から専用管理へ。旧HTMLメール出力は別経路で維持 | N17 |
| 創刊と募集 | 要修正 | [管理画面](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/src/app/my/newsletters/page.tsx)は誌名・発行者・線画等を入力後、作成と募集を同時に行う。非公開の作成・再開と明示的な募集操作に分ける | N01・18 |
| ウィザード・テンプレート | 未実装 | [8素材と初期原稿](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/src/lib/parari/newsletter/edition.ts)は存在。3入口、回答の保持、Q5の骨格、24例と三表示が必要 | N18・19 |
| 専用INFO | 未実装 | 原稿はBOOKとPAGEヘッダを生成。従来の保存内容を読めるまま専用設定2種と標準・上書きを導入 | N17・21 |
| 誌面に書く | 要修正 | [PanelEditor](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/src/components/parari/newsletter/PanelEditor.tsx)は入力欄と個別操作が主体。[PAGE執筆](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/src/app/writing/%5Bid%5D/page.tsx)と表示を共用し、設定は選択時だけにする | N20 |
| COVER・ARTICLE | 部分実装 | [表紙](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/src/components/parari/newsletter/Cover.tsx)の5型・文字設定、[誌面](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/src/components/parari/newsletter/EditionBody.tsx)、記事内の本文・画像・ボタン、並べ替えを再利用。デザイン継承範囲と挿入位置の案内を追加 | N05・06・20・21 |
| 掲載先の分離 | 実装済み | [原稿処理](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/src/lib/parari/newsletter/edition.ts)が一般・顧客別に記事を抽出。一般のみ発行後の顧客原稿保持を隔離テストで確認 | N05・06 |
| 非公開と招待 | 要修正 | [掲載設定](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/src/components/parari/newsletter/PublicationSettings.tsx)は顧客誌も表紙・目次公開と明記。[読取処理](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/supabase/migrations/20261212114828_newsletter_pair.sql)と[画像API](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/src/app/api/newsletters/route.ts)の両方で、存在を含め許可した範囲に制限する | N04・18 |
| 発行者・顧客台帳 | 部分実装 | [組織](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/src/app/my/organizations/page.tsx)の登録・紐付け、招待宛先、発行時の名義はある。共通PROFILE、住所等の選択保存、事業別台帳、CSVの確認が必要 | N08・14 |
| 最新号・購読・過去号 | 部分実装 | [閲覧画面](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/src/app/letters/%5Bbook%5D/Read.tsx)で固定URL、号指定、無料購読、解除、確認を扱う。会員登録後の自動復帰・購入後の閲覧権を追加 | N01〜04・07 |
| 書棚 | 部分実装 | [書棚](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/src/components/parari/newsletter/Shelf.tsx)で創刊準備中・NEW・TESTを表示。購入済み表示と誌別通知ベルを追加 | N01・09・22 |
| 下書きと予約 | 要修正 | [発行処理](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/supabase/migrations/20261212120106_newsletter_dispatch.sql)は共有下書きと誌単位の予約1件。号IDごとに下書き、版、予約、テストを識別し、予約中も別号を書けるようにする | N13・21 |
| テスト発行 | 部分実装 | [発行パネル](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/src/components/parari/newsletter/Dispatch.tsx)で指定会員の確認、差し替え・失効、再予約。任意／必須、警告と発行前の総合確認を追加 | N09・26 |
| 訂正・停止・取消 | 未実装 | 現行は発行後修正不可。60日間の版履歴、追記、購入者保護を実装 | N14・15 |
| 閲覧記録 | 部分実装 | 発行時の人数・閲覧・確認を保存。版別確認、記事到達・クリック、同意範囲、横断集計とCSVを追加 | N10・11・23 |
| 通知 | 部分実装 | [アプリ内通知](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/src/app/my/notifications/page.tsx)に号、TEST、失敗の導線あり。Web Push、日時分離、夜間保留、上限付き再通知は未接続 | N12・22 |
| SNS画像 | 未実装 | [旧紹介ページ用OGP](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/src/app/newsletter/opengraph-image.tsx)と各誌のCOVER出力を区別。公開可否、4比率、QR、告知文の確認が必要 | N26 |
| 販売・定期購読 | 未実装 | [既存販売](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/src/app/api/commerce/products/route.ts)では月謝はORGANIZER以上。[決済](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/src/app/api/commerce/checkout/route.ts)と手数料を共用し、誌・号と契約・セット・権利を接続 | N07・13・15・24 |
| FREEの10 PAGE・10号 | 実装済み | [BOOK](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/supabase/migrations/20261213050000_free_book_page_limit.sql)・[号](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/supabase/migrations/20261213050100_free_newsletter_issue_limit.sql)は別ガード。コードと隔離DBで確認。本番への適用は別途 | N16 |
| 冊数・人数制限 | 要修正 | 一般誌・顧客誌の所有者別一意制約、2誌目のPLUS判定、一律100人停止が残る。共通BOOK枠、無料人数のみ、猶予対応へ。既存ガードの単純削除で枠を回避させない | N16 |
| 多言語 | 未実装 | [従来の翻訳画面](https://github.com/kanae-muraiso/gtp-parari/blob/f4ce4845cb4783273092de5ed07dc9a8db89d712/src/app/writing/%5Bid%5D/translations/page.tsx)を参照。NEWSLETTER本文の後日追加と10言語の専用画面・通知は未接続 | N25 |

## 実装順序の提案

1. **創刊と執筆の画面を先に合わせる**。非公開の試作で3入口、Q1〜8、直接編集、構成、プレビューを通す。一般用・顧客用の見本を使い、実際に文章を1段落書き直す。見本で決める点は表紙の高さ、文字の重なり、記事の開始位置、編集メニューの出し方。
2. **保存と公開範囲を整える**。専用INFO、原稿の再読込、発行者、PROFILE、共通冊数、未公開・募集・発行を分離。匿名、未招待、招待済み、購読者、権限喪失後を別々に試す。ここまで公開情報のある実データで試さない。
3. **継続発行を通す**。構成の継承、複数の原稿、編集競合、確認版、予約、正式発行、履歴を接続。片方だけ発行しても他方の未発行原稿を保持。既存読者の書棚、解除、過去号の回帰確認。
4. **運営機能を接続する**。事業別台帳・同意と分析、通知設定、Web Push・再通知、販売と枠制限を順に実装。権限と料金の未決点は該当機能を公開する前に決定。
5. **言語と実地確認**。各段階でUI文言を辞書化。原文先行・後日翻訳と下表の通しテストを実施。開発用のデータとテスト決済を使う。

## 総合テスト計画

| 利用者 | 開始条件と操作 | 完了時に確認すること |
| --- | --- | --- |
| 個人ライター「PARARI開発日記」 | FREE、質問から週刊誌を作る。創刊前募集、一般公開、SNS、無料購読と別売特別号、11号目を試す | 非公開原稿が漏れず同じ書棚の表紙が更新。10号で追加を制限。特別号だけ購入後も閲覧でき、販売料率は10% |
| 英語教室 | PLUS、標準テンプレートから一般誌と招待制顧客誌を連携。体験案内は一般、宿題は顧客。確認・再通知・解除を試す | 2誌の目次、表紙、URL、通知を別アカウントで検証。外部に宿題を出さない。発行時の分母を維持し、確認後に再通知しない |
| CPP博士人材通信 | ORGANIZER、白紙から月額・年額を設定。セット販売、過去号、後日翻訳、定期解約を試す | 購入済みと期間付き開放を区別し5%を確認。原文・訳文・再送を通じ、二重請求や2冊目を作らない |

この3例に加え、PLUSで有料定期購読を開始でき、通常の月謝は対象外のままかを確認する。縦画面、拡大文字、長い誌名、写真なし、実機の日本語入力、低速回線での復帰、通知拒否を含める。

### 今回確認した範囲

開発版で `npm run test:book-page-limits`、`node scripts/test-newsletter-library.cjs`、`npm run test:newsletter-package` が成功。最後は従来のHTMLメール機能の回帰テスト。見本はChromiumで幅320・390・768・1280pxの横あふれ、基本経路と編集後の表示切替を確認。製品の実機操作、上の3例の通しテスト、本番DB・決済・通知の動作確認はまだ行っていない。
