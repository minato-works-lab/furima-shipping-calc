# フリマ送料 最安シミュレーター 画面仕様・システム設計書

- **公開URL:** `https://minato-works-lab.github.io/furima-shipping-calc/`
- **公式ポータル:** [Minato Works](https://minato-works-lab.github.io/)（[プライバシーポリシー](https://minato-works-lab.github.io/privacy.html)）
- **連携ツール:** [フリマ利益・売価逆算シミュレーター](https://minato-works-lab.github.io/furima-profit-calc/) / [フリマ出品文・取引メッセージ作成](https://minato-works-lab.github.io/furima-template-maker/)
- **最終更新:** 2026年12月28日

---

## 1. 概要と目的

メルカリ・楽天ラクマ・Yahoo!フリマの3大フリマアプリに対応した、完全クライアントサイド動作の送料比較シミュレーター。出品前や梱包直前に「縦・横・厚さ・重さ」を入力するだけで、専用封筒・専用BOX代まで含めた実質最安の発送方法を瞬時に判定する。

---

## 2. ディレクトリ構成と責務

```text
furima-shipping-calc/
├── .gitignore
├── index.html                  # セマンティックHTML、メタ/OGP、JSON-LD、早見表、FAQ、PR、出典・免責
├── assets/
│   ├── css/styles.css          # 自己完結型レスポンシブCSS（PC 2カラム / SP 1カラム）
│   └── js/app.js               # 計算ロジック、節約アドバイス、空状態回復、UI制御、URLハンドオフ
├── data/
│   ├── shipping-rates.js       # 料金・プリセット定義（window.FURIMA_DATA）
│   └── affiliate-items.json    # 定番梱包グッズ情報
├── favicon.svg                 # SVGファビコン
├── og-image.png                # 1200×630px OGPカード画像
├── robots.txt                  # クローラー制御
├── sitemap.xml                 # サイトマップ
└── tests/
    ├── data-integrity.test.js  # スキーマ・料金・制約・SEO・リンク整合性テスト
    └── simulator.test.js       # 計算・境界値・節約アドバイス・UI/ストレージ統合テスト
```

---

## 3. データ設計（`data/shipping-rates.js`）

ローカルファイル直接参照（`file://`）と GitHub Pages（`https://`）の双方で CORS エラーなく動作するよう、IIFE により `Object.freeze` された `window.FURIMA_DATA` として公開している。

- **アプリ区分（`PLATFORMS`）:** `mercari`（メルカリ）、`rakuma`（楽天ラクマ）、`yahoo`（Yahoo!フリマ）、`common`（各社共通・非匿名中心）
- **配送メソッド（`METHODS`）：計76件（2026年12月28日公式確認済み）**
  - 各要素：`id`, `platform`, `carrier`, `name`, `fee`, `boxFee`, `boxNote`, `anon`, `track`, `maxL`, `maxW`, `maxH`, `maxSum`, `maxWeight`, `place`, `note`, `isEco`（任意）
  - 3社共通の `ゆうパケットポストmini` 補足は `内寸21.1×16.8cm・目安厚さ3cm・2kg以内（ポスト投函可）` に統一。
- **荷物プリセット（`PRESETS`）：6種**（`card`, `book`, `shirt`, `cosme`, `shoes`, `large`）
- **厚さクイック値（`THICKNESS_QUICK_VALUES`）：** `[1, 2, 3, 5, 7]` cm

---

## 4. コア計算・画面仕様（`assets/js/app.js`）

### 4.1 入力仕様・バリデーション

- **有効範囲:** 寸法（縦・横・厚さ）`0.1〜200` cm（小数第2位丸め）、重さ `1〜30,000` g（小数第1位丸め）。
- **厳格パース:** 空文字・指数表記（`e`/`E`）・`NaN`・`Infinity`・範囲外はすべて不正値として扱い、該当入力へ `aria-invalid="true"` と警告バナー（`role="alert"`）を表示し、コピーボタンを無効化する。
- **入力支援・詳細条件折りたたみ：** アプリ切替タブ、4サイズ入力（`inputmode="decimal"` / `"numeric"`、全角・カンマ正規化）、厚さワンタップ補助ボタン（`1cm / 2cm / 3cm / 5cm / 7cm`、高さ `44px`）、リセットボタン、`入力例` バッジ（編集・保存値復元で非表示、リセットで再表示）。`3辺合計` 帯・荷物プリセット6種・トグル4種は `<details id="advanced-options">`（「よくある荷物・詳細条件」、サマリー右 `計37.5cm・資材込・匿名`、末尾「条件を閉じる」）に格納する。

### 4.2 3辺降順回転による適合判定（`fitsMethod`）

入力された縦・横・厚さを降順ソート（`dims[0] >= dims[1] >= dims[2]`）することで、梱包の向きを気にせず入力できる。浮動小数点誤差を防ぐため `1e-6` の許容誤差を持たせて以下を判定する：
- `dims[0] <= maxL + 1e-6`
- `dims[1] <= maxW + 1e-6`
- `dims[2] <= maxH + 1e-6`
- `dims[0] + dims[1] + dims[2] <= maxSum + 1e-6`
- `weight <= maxWeight`

### 4.3 実質コスト比較と「あと少しで安くなる」節約アドバイス

- **実質コスト（`getEffectiveCost`）：** 「専用資材費込みで比較」ON 時は `fee + boxFee`、OFF 時は `fee` で比較・昇順ソートする。
- **節約アドバイス（`findSavingAdvices`）：** 現在のオプションに一致するがサイズ／重量オーバーで落選したメソッドのうち、現在の最安コストより安くなるものを探索する。
  - **厚さ超過：** 最小辺の超過が `1.0cm` 以内（他条件は上限内）
  - **重さ超過：** 重量の超過が `100g` 以内（他条件は上限内）
  - **3辺合計超過：** 3辺合計の超過が `5.0cm` 以内（他条件は上限内）
  - 最も節約額が大きい1件を最安おすすめカード直下に表示する。

### 4.4 空状態リカバリと第2弾ツールへのハンドオフ

- **空状態（`renderEmptyState`）：** 一致件数 0 件時、「匿名配送のみ」のワンタップ解除や「すべてのアプリで比較」への切替ボタン、または 200cm/30kg 超過時の大型配送案内を表示する。
- **一覧表示・同額最安・利益シミュレーター連携（`buildProfitCalcUrl`）：** 初期表示は上位 5件（`INITIAL_VISIBLE_COUNT = 5`）とし、6件目以降は `すべて表示（残り◯件）` で展開する。最安と同額の全カードに `同額最安` バッジとハイライトを付与し、2件目以降は `1位と同額` / `1位より◯円高い` と言葉で比較表示する。各カードの `利益計算 →` テキストリンク（タップ高さ `44px`）から `?shipping=<presetId>&box=<1|0>`（該当プリセット外は `?shipping=custom&customShipping=<totalCost>`）を付与して第2弾ツールへ引き継ぐ。

---

## 5. UI/UX・レスポンシブ設計

- **カラー＆トーン：** ライトグレー（`#f5f6f8`）＋白サーフェス（`#ffffff`）＋枠線（`#d1d5db` / `#9ca3af`）＋インディゴネイビー（`#1e3a5f`）＋等幅数字（`tabular-nums`）。ファビコン（`#1e3a5f`/`#ffffff`/`#93c5fd`）およびヘッダー `[M]`＋`Minato Works` ロゴリンクをポータル・姉妹ツールと統一し、タイトル（`<h1>`）は `#top` アンカー、ナビは `利益計算へ →`・`出品文作成へ →`・`全ツール一覧`（幅 `320px` 狭幅時のコンパクト表示対応）、フッターにも3ツール相互導線を配置する。結果一覧見出し直下には `実質送料が安い順` ＋ `送料2026/12/28確認` と `結果をコピー` ボタンを配置する。
- **PC（1024px以上）：** 左入力パネル（`380px` sticky、`padding-right: 24px`）＋右結果表示（節約アドバイス・左寄せ比較一覧）の2カラムワークスペース。寸法・重さ入力欄はフォーカス時に全選択する。
- **SP（1023px以下）：** ヘッダー非固定（`position: static`）により可視域を確保し、`375×635` 初回表示で1位金額まで収容。幅 `320px` 横溢れゼロ・主要操作 `44px` タップ領域を確保する。1位カード（`.is-cheapest`）を `IntersectionObserver` で直接監視し、1位カードが画面外に出たときだけ画面下部 **追従サマリーバー（`#mobile-sticky-bar`）**（サービス名＋状態／金額／`2位` または `同額`／位置に応じた `比較を見る ↑`・`↓`）を表示する。PRセクションは初期3件＋折りたたみ・アウトラインボタン構成、料金早見表は横スクロール＋1列目 `position: sticky; left: 0` 固定。
- **アクセシビリティ:** `:focus-visible` アウトライン、`aria-live="polite"`、`aria-pressed`、`aria-expanded`、`role="alert"`。

---

## 6. セキュリティ・計測・テスト

- **XSS / CSP 対策:** `innerHTML`・`eval`・`new Function` を一切使用せず、`createElement`＋`textContent` のみで DOM を構築。`<meta http-equiv="Content-Security-Policy">` で実行元・画像元・接続先・`frame-src`（`https://www.googletagmanager.com` のみ）を制限。
- **プライバシー:** `localStorage`（`furima_calc_prefs_v2`）は初期 OFF のオプトイン方式。OFF 切替時は即座に `removeItem` で削除し、PII は一切保存しない。
- **SEO・計測:** GSC 認証タグ、GTM/GA4（`GTM-KCWZ9M5N`、`<noscript>` 併用）、JSON-LD（`WebApplication` + `FAQPage`）、OGP、`sitemap.xml`、`robots.txt`。フッターに公式 X（`@minato_work_lab`）導線を掲載。
- **テスト実行:**
  ```bash
  node --test tests/*.test.js
  ```
  `data-integrity.test.js`（4件）および `simulator.test.js`（9件）の計13件がすべてパスすることを確認する。
