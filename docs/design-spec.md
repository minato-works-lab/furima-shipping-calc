# フリマ送料 最安シミュレーター 画面仕様・システム設計書

- **公開URL:** `https://minato-works-lab.github.io/furima-shipping-calc/`
- **公式ポータル:** [Minato Works](https://minato-works-lab.github.io/)（[プライバシーポリシー](https://minato-works-lab.github.io/privacy.html)）
- **連携ツール:** [フリマ利益・売価逆算シミュレーター](https://minato-works-lab.github.io/furima-profit-calc/)
- **最終更新:** 2026年12月8日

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
- **配送メソッド（`METHODS`）：計76件（2026年12月3日公式確認済み）**
  - 各要素：`id`, `platform`, `carrier`, `name`, `fee`, `boxFee`, `boxNote`, `anon`, `track`, `maxL`, `maxW`, `maxH`, `maxSum`, `maxWeight`, `place`, `note`, `isEco`（任意）
- **荷物プリセット（`PRESETS`）：6種**（`card`, `book`, `shirt`, `cosme`, `shoes`, `large`）
- **厚さクイック値（`THICKNESS_QUICK_VALUES`）：** `[1, 2, 3, 5, 7]` cm

---

## 4. コア計算・画面仕様（`assets/js/app.js`）

### 4.1 入力仕様・バリデーション

- **有効範囲:** 寸法（縦・横・厚さ）`0.1〜200` cm（小数第2位丸め）、重さ `1〜30,000` g（小数第1位丸め）。
- **厳格パース:** 空文字・指数表記（`e`/`E`）・`NaN`・`Infinity`・範囲外はすべて不正値として扱い、該当入力へ `aria-invalid="true"` と警告バナー（`role="alert"`）を表示し、コピーボタンを無効化する。
- **入力支援:** アプリ切替タブ、荷物プリセット6種、厚さワンタップ補助ボタン（`1cm / 2cm / 3cm / 5cm / 7cm`）、リセットボタン。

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
- **利益シミュレーター連携（`buildProfitCalcUrl`）：** 最安おすすめカード内の「この送料で利益計算 →」リンクおよび比較一覧カード内の控えめな「利益計算 →」テキストリンクから、`?shipping=<presetId>&box=<1|0>`（該当プリセット外は `?shipping=custom&customShipping=<totalCost>`）を付与して第2弾ツールへ発送方法および資材費込み設定を引き継ぐ。

---

## 5. UI/UX・レスポンシブ設計

- **カラー＆トーン:** ライトグレー（`#f5f6f8`）＋白サーフェス（`#ffffff`）＋1px罫線（`#dfe3e8`）＋インディゴネイビー（`#1e3a5f`）＋等幅数字（`tabular-nums`）。ファビコン（`#1e3a5f`/`#ffffff`/`#93c5fd`）およびヘッダー `[M]`＋`Minato Works` ロゴリンクをポータル・姉妹ツールと統一し、タイトル（`<h1>`）は `#top` へのアンカーとしてHTML5非ネスト構造を維持する。
- **PC（1024px以上）：** 左入力パネル（`390px` sticky）＋右結果表示（最安カード・節約アドバイス・比較一覧）の2カラムワークスペース。寸法・重さ入力欄はフォーカス時に全選択する。
- **SP（375px前後）：** 1カラム縦積み、画面下部スティッキーサマリーバー（`#mobile-sticky-bar`）、タップ領域 36〜44px 以上確保、横スクロールゼロ。料金早見表は横スクロール＋1列目 `position: sticky; left: 0` 固定。
- **アクセシビリティ:** `:focus-visible` アウトライン、`aria-live="polite"`、`aria-pressed`、`aria-expanded`、`role="alert"`。

---

## 6. セキュリティ・計測・テスト

- **XSS / CSP 対策:** `innerHTML`・`eval`・`new Function` を一切使用せず、`createElement`＋`textContent` のみで DOM を構築。`<meta http-equiv="Content-Security-Policy">` で実行元・画像元・接続先・`frame-src`（`https://www.googletagmanager.com` のみ）を制限。
- **プライバシー:** `localStorage`（`furima_calc_prefs_v2`）は初期 OFF のオプトイン方式。OFF 切替時は即座に `removeItem` で削除し、PII は一切保存しない。
- **SEO・計測:** GSC 認証タグ、GTM/GA4（`GTM-TTFPQK7Z`、`<noscript>` 併用）、JSON-LD（`WebApplication` + `FAQPage`）、OGP、`sitemap.xml`、`robots.txt`。フッターに公式 X（`@minato_work_lab`）導線を掲載。
- **テスト実行:**
  ```bash
  node --test tests/*.test.js
  ```
  `data-integrity.test.js`（4件）および `simulator.test.js`（8件）の計12件がすべてパスすることを確認する。
