import type {EditorDocument} from '../types/editor';

export const SAMPLES_VERSION = 4;

const WELCOME_MD = `# MEditor v1.0.0 へようこそ

Android端末での編集・閲覧・印刷を快適に行える、オフライン対応のテキスト＆コードエディタです。画面上部のタブで表示を切り替えられます。

- **編集**: エディタ単体で編集します
- **左右 / 上下**: 横向きでは左右分割、縦向きでは上下分割で表示します（もう一度押すとウィンドウを入れ替え。Markdown は編集＋プレビューでスクロール連動 ON/OFF 対応、その他のファイルは同じ文書を2画面で分割編集）
- **表示**（Markdown のみ）: プレビューのみを表示します。この状態で印刷ボタンを押すとプレビューが印刷されます

## 主な機能

- [x] Web・プログラム・スクリプト・設定ファイルなど **23種** のシンタックスハイライト
- [x] Android ファイラーの「このアプリで開く」・共有メニューから直接オープン＆上書き保存
- [x] 保存先フォルダ指定・新規保存・上書き保存（Storage Access Framework 対応、新規ファイルの初期改行は **CRLF**）
- [x] アプリ終了時のタブ・内容・カーソル・スクロール位置を自動復元（未入力の新規ファイルは除く）
- [x] 端末内のフォントファイル（\`.ttf\` / \`.otf\` / \`.woff\` / \`.woff2\`）の追加・削除（内部保存のため追加後は元ファイル削除可）
- [x] 範囲選択の背景色カスタマイズ、タブ/改行/スペース/ルーラ表示切替
- [x] 下部クイック入力バー（スペースの **インデント** ボタンと **タブ挿入 \`→|\`** ボタンを分離、**記号** と **MD補助** の追加・削除・並び替え対応）
- [x] Tabキーと自動インデントを分離（Tabキーは設定の「タブ / スペース」を厳守、Enter時はタブ/スペース維持・インデントのみ行の改行時は前行の空白を消去して次行へ引き継ぎ）
- [x] Markdown プレビュー（テーブル・タスクリスト・コードブロック・図描画）＆双方向スクロール連動（ON/OFF切替対応）
- [x] 印刷プレビュー・印刷（ライトモード出力・文字サイズ初期値 \`10.5pt\`・上下左右個別余白 \`20mm\`・行番号/ヘッダー初期値 OFF・前回設定を記憶）
- [x] UTF-8 / UTF-8 (BOM) / Shift_JIS / EUC-JP / UTF-16LE の自動判定・変換保存
- [x] 検索・置換（正規表現・大文字小文字区別・単語単位）、未保存タブの保存確認ダイアログ
- [x] 設定のエクスポート・インポート（JSON保存・復元）

## 図サンプル

\`\`\`mermaid
flowchart LR
    A[ファイラー / ファイルを開く] --> B{文字コード自動判定}
    B -->|UTF-8| C[エディタ編集]
    B -->|Shift_JIS| C
    C --> D[Markdown プレビュー]
    C --> E[印刷プレビュー]
    C --> F[上書き / 保存先を指定して保存]
\`\`\`

\`\`\`mermaid
sequenceDiagram
    participant U as ユーザー
    participant E as MEditor
    participant S as 端末ストレージ
    U->>E: Shift_JISファイルを開く
    E-->>U: 自動判定して文字化けなしで表示
    U->>E: 編集・印刷プレビュー確認
    E->>S: 選択中の文字コードで保存
\`\`\`

## 対応言語

| 分類 | 言語・主な拡張子 |
| --- | --- |
| Web制作系 | HTML (\`.html\`, \`.htm\`), CSS (\`.css\`, \`.scss\`), JavaScript (\`.js\`, \`.mjs\`, \`.cjs\`, \`.jsx\`), TypeScript (\`.ts\`, \`.mts\`, \`.tsx\`), PHP (\`.php\`, \`.phtml\`, \`.php5\`, \`.php8\`), XML / SVG (\`.xml\`, \`.svg\`, \`.xhtml\`), JSON (\`.json\`, \`.jsonc\`) |
| プログラミング | C (\`.c\`, \`.h\`), C++ (\`.cpp\`, \`.cc\`, \`.cxx\`, \`.hpp\`, \`.hh\`), C# (\`.cs\`), Java (\`.java\`), Python (\`.py\`, \`.pyw\`), Ruby (\`.rb\`, \`.rake\`), Perl (\`.pl\`, \`.pm\`), Visual Basic (\`.vb\`, \`.bas\`), VBScript (\`.vbs\`) |
| スクリプト・コマンド | Windowsバッチ (\`.bat\`, \`.cmd\`), PowerShell (\`.ps1\`, \`.psm1\`, \`.psd1\`), SQL (\`.sql\`) |
| 文書・設定 | Markdown (\`.md\`, \`.markdown\`, \`.mdx\` プレビュー対応), INI (\`.ini\`, \`.inf\`, \`.conf\`), TeX (\`.tex\`, \`.ltx\`, \`.sty\`, \`.cls\`), プレーンテキスト (\`.txt\`, \`.log\`, \`.csv\`, \`.cfg\`) |

> 設定・テーマ・フォント・インデント文字・記号/MD補助・スクロール連動は、右上の「設定・ツール」→ **表示・フォント** から変更できます。サンプルファイルの復元は **編集** タブの一番下、設定のエクスポート・インポートとバージョン確認は **プロパティ** タブの **アプリ情報** にあります。
`;

const SAMPLE_PYTHON = `#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""MEditor サンプルスクリプト（Python）"""

from dataclasses import dataclass
from typing import List


@dataclass
class NoteItem:
    title: str
    encoding: str = "UTF-8"
    tags: List[str] | None = None


def summarize_notes(items: List[NoteItem]) -> str:
    # 折り返し表示および印刷プレビューの右端折り返し確認用の長いコメント行です。Androidの縦画面やA4縦印刷でも見切れず綺麗に折り返されます。
    lines = [f"- {item.title} ({item.encoding})" for item in items]
    return "\\n".join(lines)


if __name__ == "__main__":
    notes = [
        NoteItem("会議メモ", "Shift_JIS", ["仕事"]),
        NoteItem("設計ドキュメント", "UTF-8", ["開発", "Markdown"]),
    ]
    print("保存済みドキュメント一覧:")
    print(summarize_notes(notes))
`;

const SAMPLE_C = `#include <stdio.h>
#include <stdlib.h>

typedef struct {
    int id;
    const char *label;
} Task;

void print_tasks(const Task *tasks, size_t count) {
    for (size_t i = 0; i < count; i++) {
        printf("[%02d] %s\\n", tasks[i].id, tasks[i].label);
    }
}

int main(void) {
    const Task items[] = {
        {1, "シンタックスハイライト確認"},
        {2, "自動インデント確認"},
        {3, "Shift_JIS出力テスト"},
    };
    size_t n = sizeof(items) / sizeof(items[0]);
    print_tasks(items, n);
    return EXIT_SUCCESS;
}
`;

export function createStarterDocuments(): EditorDocument[] {
  const now = Date.now();
  return [
    {
      id: 'doc-welcome',
      name: 'welcome.md',
      content: WELCOME_MD,
      savedContent: WELCOME_MD,
      language: 'markdown',
      encoding: 'UTF-8',
      lineEnding: 'CRLF',
      updatedAt: now,
    },
    {
      id: 'doc-sample-py',
      name: 'sample.py',
      content: SAMPLE_PYTHON,
      savedContent: SAMPLE_PYTHON,
      language: 'python',
      encoding: 'UTF-8',
      lineEnding: 'CRLF',
      updatedAt: now,
    },
    {
      id: 'doc-main-c',
      name: 'main.c',
      content: SAMPLE_C,
      savedContent: SAMPLE_C,
      language: 'c',
      encoding: 'Shift_JIS',
      lineEnding: 'CRLF',
      updatedAt: now,
    },
  ];
}
