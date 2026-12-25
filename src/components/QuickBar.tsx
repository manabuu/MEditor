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
import {
  DEFAULT_QUICK_MD_ITEMS,
  DEFAULT_QUICK_SYMBOLS,
  type LanguageId,
  type QuickMdItem,
} from '../types/editor';

interface QuickBarProps {
  language: LanguageId;
  symbols?: string[];
  mdItems?: QuickMdItem[];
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

function renderMdIcon(icon?: string): React.ReactNode {
  switch (icon) {
    case 'h1':
      return <Heading1 className="h-4 w-4" />;
    case 'h2':
      return <Heading2 className="h-4 w-4" />;
    case 'bold':
      return <Bold className="h-4 w-4" />;
    case 'italic':
      return <Italic className="h-4 w-4" />;
    case 'strike':
      return <Strikethrough className="h-4 w-4" />;
    case 'code':
      return <Code className="h-4 w-4" />;
    case 'codeblock':
      return <FileCode2 className="h-4 w-4" />;
    case 'ul':
      return <List className="h-4 w-4" />;
    case 'ol':
      return <ListOrdered className="h-4 w-4" />;
    case 'task':
      return <CheckSquare className="h-4 w-4" />;
    case 'quote':
      return <Quote className="h-4 w-4" />;
    case 'link':
      return <Link className="h-4 w-4" />;
    case 'table':
      return <Table className="h-4 w-4" />;
    case 'hr':
      return <Minus className="h-4 w-4" />;
    case 'mermaid':
      return (
        <>
          <GitBranch className="h-3.5 w-3.5" />
          <span className="text-[11px]">Mermaid</span>
        </>
      );
    default:
      return null;
  }
}

export const QuickBar: React.FC<QuickBarProps> = ({
  language,
  symbols = DEFAULT_QUICK_SYMBOLS,
  mdItems = DEFAULT_QUICK_MD_ITEMS,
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

  const handleMdClick = (item: QuickMdItem) => {
    if (item.kind === 'prefix') {
      onPrefixLines(item.value);
    } else if (item.kind === 'wrap') {
      onWrapSelection(item.value, item.suffix ?? '', item.placeholder ?? 'テキスト');
    } else {
      onInsertText(item.value);
    }
  };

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
      <button type="button" onClick={onIndent} disabled={readOnly} title="インデント（スペース）" className={btnBase}>
        <IndentIncrease className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => onInsertText('\t')}
        disabled={readOnly}
        title="タブ挿入"
        aria-label="タブ挿入"
        className={btnBase}
      >
        <ArrowRightToLine className="h-4 w-4" />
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

      {activeTab === 'md'
        ? mdItems.map((item) => {
            const iconNode = renderMdIcon(item.icon);
            return (
              <button
                key={item.id}
                type="button"
                disabled={readOnly}
                title={item.label}
                aria-label={item.label}
                onClick={() => handleMdClick(item)}
                className={iconNode ? `${btnBase} gap-1` : `${btnBase} px-2.5 text-[11px] font-medium`}
              >
                {iconNode ?? item.label}
              </button>
            );
          })
        : symbols.map((sym, idx) => (
            <button
              key={`${idx}-${sym}`}
              type="button"
              disabled={readOnly}
              onClick={() => onInsertText(sym)}
              title={sym === '\t' ? 'タブ挿入' : sym === ' ' ? '半角スペース' : sym}
              className={`${btnBase} font-mono text-sm`}
            >
              {sym === '\t' ? '→|' : sym === ' ' ? '␣' : sym}
            </button>
          ))}
    </div>
  );
};
