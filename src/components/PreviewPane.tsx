import React from 'react';
import type {EditorTheme} from '../types/editor';
import {MarkdownPreview} from './MarkdownPreview';

interface PreviewPaneProps {
  docName: string;
  content: string;
  theme: EditorTheme;
}

export const PreviewPane: React.FC<PreviewPaneProps> = ({
  docName,
  content,
  theme,
}) => {
  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden"
      style={{backgroundColor: 'var(--bg-surface)'}}
    >
      <div
        className="flex h-8 shrink-0 items-center justify-between gap-2 border-b px-3 text-xs"
        style={{
          backgroundColor: 'var(--bg-chrome)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-secondary)',
        }}
      >
        <span className="truncate font-medium">Markdown プレビュー</span>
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
};
