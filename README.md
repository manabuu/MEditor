# MEditor

Android端末での快適な編集・閲覧・印刷を想定して設計された、オフライン対応のテキスト＆コードエディタです。PWAとしてそのままホーム画面に追加できるほか、同梱の Capacitor 設定および GitHub Actions ワークフローを使って野良APK（`.apk`）としてビルド・インストールできます。

## 主な機能

- **表示・折り返し**
  - 長い行の画面端折り返し表示（ON / OFF 切替）
  - 表示フォント切替（JetBrains Mono / BIZ UDゴシック / システム等幅 / IBM Plex Sans JP / BIZ UD明朝 / 端末内の `.ttf`・`.otf`・`.woff`・`.woff2` フォントファイル追加対応）
  - フォントサイズ（10px〜28px）・行間・タブ幅の調整
  - 端末連動 / ライト / ダーク / セピア のテーマ対応（「設定・ツール」から変更可能）
  - 行番号・タブ記号（`→`）・改行記号（`¶` / `↵`）・半角/全角スペース（`·` / `□`）・ルーラ（桁目盛り）・80桁ガイド線・現在行ハイライトの表示切替
- **分割表示・プレビュー**
  - 上部タブで **編集 / 左右（縦向きでは上下） / 表示** を切替（`表示` タブは Markdown ファイルのみ表示）
  - 画面の向きに応じて **横向きは左右分割 / 縦向きは上下分割** へ自動切替（ドラッグで比率変更可能）
  - Markdown ファイルは編集＋ライブプレビュー（GFMテーブル・タスクリスト・コードハイライト・図描画対応）
  - その他のファイルは同じ文書を **2つのエディタで分割編集** 可能（検索・置換・テキスト変換・再読込も対応）
  - Markdown 入力補助バー（見出し・太字・斜体・取消線・コードブロック・リスト・タスク・引用・表・リンク・区切り線・図テンプレート）
- **編集・検索・テキスト整形**
  - 元に戻す / やり直し（タブごとに履歴保持）
  - 自動インデント（括弧・コロン・Markdownリストの継続補完）
  - 検索・置換（大文字/小文字区別・単語単位・正規表現・一致件数表示・全置換）
  - コピー・切り取り・貼り付け・全選択・インデント/解除
  - 下部クイック入力バー（Androidのソフトウェアキーボードで打ちにくい記号を1タップ入力）
  - テキスト変換（全角↔半角、大文字↔小文字、行ソート、重複行削除、末尾空白削除、JSON整形、現在日時挿入）
  - 指定行へジャンプ、文字数・単語数・行数・保存時バイト数のリアルタイム表示
- **ファイル・文字コード・保存**
  - マルチタブ編集・ドラッグ＆ドロップ読込・自動ローカルバックアップ
  - 文字コード自動判定・読込・変換保存・バイト列からの再読込（文字化け対策）
  - 上書き保存（File System Access API 対応ブラウザは直接上書き） / 名前を付けて保存
  - 改行コード判定・変換（`LF` / `CRLF` / `CR`）
- **印刷・印刷プレビュー**
  - 用紙サイズ（A4 / B5 / Letter）・縦横切替・フォントサイズ調整（`pt` 指定・実寸縮尺プレビュー対応）
  - 余白（上下左右を個別に指定）・行間・文字間隔・段組（1〜3段、段間の間隔指定対応）の調整
  - **長い行の右端折り返し印刷** ON / OFF
  - 行番号表示・カラー/モノクロ印刷・ヘッダー表示（ファイル名・文字コード・日時）
  - ダークモード使用時も印刷プレビュー・印刷結果はライトモード（白背景・濃色文字）で出力
  - Markdown ファイルの **表示** モード中に印刷ボタンを押すとプレビュー整形印刷モード（図・表込み）で開き、**編集** モード中はソース印刷モードで開きます（推定ページ数表示対応）
  - Android APK ではネイティブ印刷ダイアログ（`PrintManager`）経由で印刷
- **便利機能**
  - 読み取り専用モード（誤入力防止）
  - 画面スリープ防止（Wake Lock API 対応端末）

## 対応言語（シンタックスハイライト）

| 言語 | 主な拡張子 |
| --- | --- |
| プレーンテキスト | `.txt`, `.log`, `.csv`, `.ini`, `.cfg` |
| Markdown | `.md`, `.markdown`, `.mdx`（プレビュー対応） |
| C / C++ | `.c`, `.h`, `.cpp`, `.cc`, `.cxx`, `.hpp`, `.hh` |
| Java | `.java` |
| Python | `.py`, `.pyw` |
| HTML | `.html`, `.htm` |
| CSS | `.css`, `.scss` |
| JavaScript / TypeScript | `.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.mts`, `.tsx` |
| JSON | `.json`, `.jsonc` |
| XML / SVG | `.xml`, `.svg`, `.xhtml` |
| SQL | `.sql` |

## 対応文字コード

- `UTF-8`（BOMなし）
- `UTF-8`（BOM付き）
- `Shift_JIS`（CP932）
- `EUC-JP`
- `UTF-16 LE`（BOM付き）

## Android 端末へのインストール方法

### 方法1: PWA としてインストール（手軽・推奨）

1. Android の Chrome で公開URLを開く
2. ブラウザメニュー「⋮」→「ホーム画面に追加」をタップ

オフラインでも起動・編集が可能です。

### 方法2: 野良APK（`.apk`）としてビルド・インストール

#### GitHub Actions で自動ビルド & Releases 公開（PC不要）

1. `main` ブランチへ push する（または **Actions** タブから **Build Android APK** を実行）
2. ビルド成功後、リポジトリの **Releases**（`latest` または `v*` タグ）に **`MEditor.apk`** が自動公開されます（ステータスバー等の余白対応・ネイティブ印刷・アプリアイコン生成もワークフロー内で自動適用されます）
3. `MEditor.apk` を Android 端末でダウンロードして開くとインストールできます（初回は「提供元不明のアプリのインストールを許可」を有効化）

#### ローカル環境でビルド（Node.js 22+ / Java 21 / Android SDK）

```bash
npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
cd android && ./gradlew assembleDebug
```

出力先: `android/app/build/outputs/apk/debug/app-debug.apk`

## ローカル開発

```bash
npm install
npm run dev
```

ビルド確認・型チェック:

```bash
npm run build
npm run lint
```

## 主なショートカット（物理キーボード接続時）

| 操作 | ショートカット |
| --- | --- |
| 上書き保存 | `Ctrl` / `Cmd` + `S` |
| 検索・置換 | `Ctrl` / `Cmd` + `F` / `H` |
| 印刷プレビュー | `Ctrl` / `Cmd` + `P` |
| 元に戻す / やり直し | `Ctrl` / `Cmd` + `Z` / `Shift+Z`（`Y`） |
| インデント / 解除 | `Tab` / `Shift+Tab` |

## 技術構成

- React 19 + TypeScript + Vite 8 + Tailwind CSS v4
- CodeMirror 6（エディタ・シンタックスハイライト・検索/置換・折りたたみ）
- marked + DOMPurify + highlight.js + Mermaid（Markdown プレビュー・図描画）
- encoding-japanese（Shift_JIS / EUC-JP / UTF-8 相互変換・判定）
- vite-plugin-pwa（Service Worker・オフラインキャッシュ）
- Capacitor（Android APK パッケージング設定）
