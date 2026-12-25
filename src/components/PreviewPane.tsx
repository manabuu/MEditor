import React, {forwardRef, useImperativeHandle, useRef} from 'react';
import type {EditorTheme} from '../types/editor';
import {MarkdownPreview} from './MarkdownPreview';

export interface PreviewPaneHandle {
  setScrollRatio: (ratio: number) => void;
}

interface PreviewPaneProps {
  docName: string;
  content: string;
  theme: EditorTheme;
  onScrollRatio?: (ratio: number) => void;
}

export const PreviewPane = forwardRef<PreviewPaneHandle, PreviewPaneProps>(function PreviewPane(
  {docName, content, theme, onScrollRatio},
  ref
) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const ignoreSyncUntilRef = useRef<number>(0);

  useImperativeHandle(ref, () => ({
    setScrollRatio: (ratio: number) => {
      const el = scrollRef.current;
      if (!el) return;
      const maxScroll = el.scrollHeight - el.clientHeight;
      if (maxScroll <= 0) return;
      const clamped = Math.max(0, Math.min(1, ratio));
      ignoreSyncUntilRef.current = performance.now() + 80;
      el.scrollTop = clamped * maxScroll;
    },
  }));

  const handleScroll = () => {
    if (!onScrollRatio) return;
    if (performance.now() < ignoreSyncUntilRef.current) return;
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll <= 0) return;
    onScrollRatio(Math.max(0, Math.min(1, el.scrollTop / maxScroll)));
  };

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
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto px-5 py-4 thin-scrollbar sm:px-7"
      >
        <div className="mx-auto max-w-3xl">
          <MarkdownPreview content={content} theme={theme} idPrefix="split" />
        </div>
      </div>
    </div>
  );
});
