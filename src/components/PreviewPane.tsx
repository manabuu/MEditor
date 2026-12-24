import React from 'react';
import {Printer} from 'lucide-react';
import type {EditorTheme, LanguageId} from '../types/editor';
import {MarkdownPreview} from './MarkdownPreview';
import {getLanguageMeta} from '../lib/languages';

interface PreviewPaneProps {
  docName: string;
  content: string;
  language: LanguageId;
  theme: EditorTheme;
  onOpenPrintPreview: () => void;
}

export const PreviewPane: React.FC<PreviewPaneProps> = ({
  docName,
  content,
  language,
  theme,
  onOpenPrintPreview,
}) => {
  if (language === 'markdown') {
    return (
      <div
        className="flex h-full w-full flex-col overflow-hidden"
        style={{backgroundColor: 'var(--bg-surface)'}}
      >
        <div
          className="flex h-8 shrink-0 items-center justify-between border-b px-3 text-xs"
          style={{
            backgroundColor: 'var(--bg-chrome)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <span className="truncate font-medium">Markdown プレビュー（Mermaid対応）</span>
          <span className="shrink-0 truncate text-[11px]" style={{color: 'var(--text-muted)'}}>
            {docName}
          </span>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 thin-scrollbar sm:px-7">
          <div className="mx-auto max-w-3xl">
            <MarkdownPreview content={content} theme={theme} idPrefix="split" />
          </div>
        </div>
      </div>
    );
  }

  if (language === 'html') {
    return (
      <div
        className="flex h-full w-full flex-col overflow-hidden"
        style={{backgroundColor: 'var(--bg-surface)'}}
      >
        <div
          className="flex h-8 shrink-0 items-center justify-between border-b px-3 text-xs"
          style={{
            backgroundColor: 'var(--bg-chrome)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <span className="truncate font-medium">HTML ライブプレビュー（サンドボックス）</span>
          <span className="shrink-0 truncate text-[11px]" style={{color: 'var(--text-muted)'}}>
            {docName}
          </span>
        </div>
        <iframe
          title={`HTML プレビュー - ${docName}`}
          srcDoc={content}
          sandbox="allow-scripts"
          className="min-h-0 w-full flex-1 bg-white"
        />
      </div>
    );
  }

  const meta = getLanguageMeta(language);
  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center p-6 text-center"
      style={{backgroundColor: 'var(--bg-canvas)', color: 'var(--text-secondary)'}}
    >
      <p className="text-sm font-semibold" style={{color: 'var(--text-primary)'}}>
        {meta.label} ファイルはライブプレビュー対象外です
      </p>
      <p className="mt-1.5 max-w-sm text-xs leading-relaxed" style={{color: 'var(--text-muted)'}}>
        Markdown（.md）と HTML（.html）はリアルタイムプレビューに対応しています。ソースコードの印刷レイアウトは印刷プレビューで確認できます。
      </p>
      <button
        type="button"
        onClick={onOpenPrintPreview}
        className="mt-4 flex cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium transition-colors"
        style={{
          backgroundColor: 'var(--accent)',
          color: 'var(--accent-text)',
        }}
      >
        <Printer className="h-3.5 w-3.5" />
        印刷プレビューを開く
      </button>
    </div>
  );
};
