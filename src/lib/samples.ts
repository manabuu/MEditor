import type {EditorDocument} from '../types/editor';

export const SAMPLES_VERSION = 2;

const WELCOME_MD = `# MEditor へようこそ

Android端末での編集・閲覧・印刷を快適に行えるテキスト＆コードエディタです。画面上部のタブで表示を切り替えられます。

- **編集**: エディタ単体で編集します
- **左右 / 上下**: 横向きでは左右分割、縦向きでは上下分割で表示します（Markdown は編集＋プレビュー、その他のファイルは同じ文書を2画面で分割編集）
- **表示**（Markdown のみ）: プレビューのみを表示します。この状態で印刷ボタンを押すとプレビューが印刷されます

## 主な機能

- [x] 長い行の画面端折り返し・折り返し印刷プレビュー
- [x] C / C++ / Java / Python / HTML / CSS / JavaScript / TypeScript / JSON / SQL / XML のシンタックスハイライト
- [x] Markdown プレビュー（テーブル・コードブロック・図描画）＆入力補助バー
- [x] UTF-8 / UTF-8 (BOM) / Shift_JIS / EUC-JP / UTF-16LE の読込・変換保存
- [x] テーマ設定（端末連動・ライト・ダーク・セピア）※「設定・ツール」から変更
- [x] 行番号・タブ・改行・スペース・ルーラ・桁ガイドの表示切替
- [x] 自動インデント、検索・置換（正規表現・大文字小文字区別）

## 図サンプル

\`\`\`mermaid
flowchart LR
    A[ファイルを開く] --> B{文字コード自動判定}
    B -->|UTF-8| C[エディタ編集]
    B -->|Shift_JIS| C
    C --> D[Markdown プレビュー]
    C --> E[印刷プレビュー]
    C --> F[上書き / 名前を付けて保存]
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

## 対応言語の簡易一覧

| 言語 | 拡張子 | ハイライト | プレビュー |
| --- | --- | --- | --- |
| C / C++ | \`.c\`, \`.h\`, \`.cpp\` | 対応 | - |
| Java | \`.java\` | 対応 | - |
| Python | \`.py\` | 対応 | - |
| HTML | \`.html\`, \`.htm\` | 対応 | - |
| CSS | \`.css\` | 対応 | - |
| JavaScript / TS | \`.js\`, \`.ts\` | 対応 | - |
| Markdown | \`.md\` | 対応 | 対応 |

> 長い行の折り返しテスト用: 画面幅を超えるとても長いテキスト行でも「折り返し」をオンにすると右端で自動的に折り返され、印刷プレビューや実際の印刷でも見切れずに紙面へ美しく収まります。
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
      lineEnding: 'LF',
      updatedAt: now,
    },
    {
      id: 'doc-sample-py',
      name: 'sample.py',
      content: SAMPLE_PYTHON,
      savedContent: SAMPLE_PYTHON,
      language: 'python',
      encoding: 'UTF-8',
      lineEnding: 'LF',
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
