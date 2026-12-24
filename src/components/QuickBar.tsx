import React, {useState} from 'react';
import {
  ArrowRightToLine,
  Bold,
  CheckSquare,
  ClipboardPaste,
  Code,
  Copy,
  FileCode2,
  GitBranch,
  Heading1,
  Heading2,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Scissors,
  Strikethrough,
  Table,
  Undo2,
} from 'lucide-react';
import type {LanguageId} from '../types/editor';

interface QuickBarProps {
  language: LanguageId;
  canUndo: boolean;
  canRedo: boolean;
  readOnly: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onIndent: () => void;
  onDedent: () => void;
  onCut: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onInsertText: (text: string) => void;
  onWrapSelection: (prefix: string, suffix: string, placeholder?: string) => void;
  onPrefixLines: (prefix: string) => void;
}

const CODE_SYMBOLS = ['{', '}', '(', ')', '[', ']', '<', '>', ';', ':', '=', '"', "'", '`', '#', '/', '\\', '_', '-', '*', '&', '|', '=>', '->'];

export const QuickBar: React.FC<QuickBarProps> = ({
  language,
  canUndo,
  canRedo,
  readOnly,
  onUndo,
  onRedo,
  onIndent,
  onDedent,
  onCut,
  onCopy,
  onPaste,
  onInsertText,
  onWrapSelection,
  onPrefixLines,
}) => {
  const isMd = language === 'markdown';
  const [barTab, setBarTab] = useState<'md' | 'sym'>(isMd ? 'md' : 'sym');
  const activeTab = isMd ? barTab : 'sym';

  const btnBase =
    'flex h-9 min-w-[36px] shrink-0 cursor-pointer items-center justify-center rounded-md px-2 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)] active:scale-95 disabled:opacity-35 whitespace-nowrap';

  return (
    <div
      className="flex h-11 shrink-0 items-center gap-1 overflow-x-auto border-t px-2 no-scrollbar"
      style={{
        backgroundColor: 'var(--bg-chrome)',
        borderColor: 'var(--border-subtle)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Core edit controls */}
      <button type="button" onClick={onUndo} disabled={!canUndo} title="元に戻す" className={btnBase}>
        <Undo2 className="h-4 w-4" />
      </button>
      <button type="button" onClick={onRedo} disabled={!canRedo} title="やり直し" className={btnBase}>
        <Redo2 className="h-4 w-4" />
      </button>

      <div className="mx-0.5 h-5 w-px shrink-0" style={{backgroundColor: 'var(--border-strong)'}} />

      <button type="button" onClick={onCut} disabled={readOnly} title="切り取り" className={btnBase}>
        <Scissors className="h-4 w-4" />
      </button>
      <button type="button" onClick={onCopy} title="コピー" className={btnBase}>
        <Copy className="h-4 w-4" />
      </button>
      <button type="button" onClick={onPaste} disabled={readOnly} title="貼り付け" className={btnBase}>
        <ClipboardPaste className="h-4 w-4" />
      </button>

      <div className="mx-0.5 h-5 w-px shrink-0" style={{backgroundColor: 'var(--border-strong)'}} />

      <button type="button" onClick={onDedent} disabled={readOnly} title="インデント解除" className={btnBase}>
        <IndentDecrease className="h-4 w-4" />
      </button>
      <button type="button" onClick={onIndent} disabled={readOnly} title="インデント" className={btnBase}>
        <IndentIncrease className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => onInsertText('\t')}
        disabled={readOnly}
        title="タブ文字（\t）を挿入"
        className={`${btnBase} gap-1`}
      >
        <ArrowRightToLine className="h-3.5 w-3.5" />
        <span className="text-[11px]">Tab</span>
      </button>

      <div className="mx-0.5 h-5 w-px shrink-0" style={{backgroundColor: 'var(--border-strong)'}} />

      {/* Mode switcher for Markdown files */}
      {isMd && (
        <>
          <button
            type="button"
            onClick={() => setBarTab(barTab === 'md' ? 'sym' : 'md')}
            className="h-7 shrink-0 cursor-pointer whitespace-nowrap rounded border px-2 text-[11px] font-semibold transition-colors"
            style={{
              borderColor: 'var(--accent)',
              color: 'var(--accent)',
              backgroundColor: 'var(--accent-soft)',
            }}
          >
            {barTab === 'md' ? 'MD補助' : '記号'}
          </button>
          <div className="mx-0.5 h-5 w-px shrink-0" style={{backgroundColor: 'var(--border-strong)'}} />
        </>
      )}

      {activeTab === 'md' ? (
        <>
          <button type="button" disabled={readOnly} title="見出し1" onClick={() => onPrefixLines('# ')} className={btnBase}>
            <Heading1 className="h-4 w-4" />
          </button>
          <button type="button" disabled={readOnly} title="見出し2" onClick={() => onPrefixLines('## ')} className={btnBase}>
            <Heading2 className="h-4 w-4" />
          </button>
          <button type="button" disabled={readOnly} title="太字" onClick={() => onWrapSelection('**', '**', '太字')} className={btnBase}>
            <Bold className="h-4 w-4" />
          </button>
          <button type="button" disabled={readOnly} title="斜体" onClick={() => onWrapSelection('*', '*', '斜体')} className={btnBase}>
            <Italic className="h-4 w-4" />
          </button>
          <button type="button" disabled={readOnly} title="打ち消し線" onClick={() => onWrapSelection('~~', '~~', '取消')} className={btnBase}>
            <Strikethrough className="h-4 w-4" />
          </button>
          <button type="button" disabled={readOnly} title="インラインコード" onClick={() => onWrapSelection('`', '`', 'code')} className={btnBase}>
            <Code className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={readOnly}
            title="コードブロック"
            onClick={() => onInsertText('\n```javascript\n\n```\n')}
            className={btnBase}
          >
            <FileCode2 className="h-4 w-4" />
          </button>
          <button type="button" disabled={readOnly} title="箇条書き" onClick={() => onPrefixLines('- ')} className={btnBase}>
            <List className="h-4 w-4" />
          </button>
          <button type="button" disabled={readOnly} title="番号リスト" onClick={() => onPrefixLines('1. ')} className={btnBase}>
            <ListOrdered className="h-4 w-4" />
          </button>
          <button type="button" disabled={readOnly} title="タスク" onClick={() => onPrefixLines('- [ ] ')} className={btnBase}>
            <CheckSquare className="h-4 w-4" />
          </button>
          <button type="button" disabled={readOnly} title="引用" onClick={() => onPrefixLines('> ')} className={btnBase}>
            <Quote className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={readOnly}
            title="リンク"
            onClick={() => onWrapSelection('[', '](https://example.com)', 'リンク名')}
            className={btnBase}
          >
            <Link className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={readOnly}
            title="表を挿入"
            onClick={() =>
              onInsertText('\n| 項目 | 内容 |\n| --- | --- |\n| A | 説明 |\n| B | 説明 |\n')
            }
            className={btnBase}
          >
            <Table className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={readOnly}
            title="区切り線"
            onClick={() => onInsertText('\n---\n')}
            className={btnBase}
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={readOnly}
            title="Mermaid図を挿入"
            onClick={() =>
              onInsertText(
                '\n```mermaid\nflowchart TD\n    A[開始] --> B{条件}\n    B -->|Yes| C[処理]\n    B -->|No| D[終了]\n```\n'
              )
            }
            className={`${btnBase} gap-1`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            <span className="text-[11px]">Mermaid</span>
          </button>
        </>
      ) : (
        CODE_SYMBOLS.map((sym) => (
          <button
            key={sym}
            type="button"
            disabled={readOnly}
            onClick={() => onInsertText(sym)}
            className={`${btnBase} font-mono text-sm`}
          >
            {sym}
          </button>
        ))
      )}
    </div>
  );
};
