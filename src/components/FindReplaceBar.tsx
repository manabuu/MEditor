import React, {useEffect, useRef} from 'react';
import {ChevronDown, ChevronUp, Replace, ReplaceAll, X} from 'lucide-react';
import type {FindOptions} from './CodeEditor';

interface FindReplaceBarProps {
  query: string;
  replacement: string;
  options: FindOptions;
  matchInfo: {total: number; current: number};
  readOnly: boolean;
  onQueryChange: (q: string) => void;
  onReplacementChange: (r: string) => void;
  onOptionsChange: (opts: FindOptions) => void;
  onFindNext: () => void;
  onFindPrev: () => void;
  onReplaceOne: () => void;
  onReplaceAll: () => void;
  onClose: () => void;
}

export const FindReplaceBar: React.FC<FindReplaceBarProps> = ({
  query,
  replacement,
  options,
  matchInfo,
  readOnly,
  onQueryChange,
  onReplacementChange,
  onOptionsChange,
  onFindNext,
  onFindPrev,
  onReplaceOne,
  onReplaceAll,
  onClose,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const toggleBtnClass = (active: boolean) =>
    `min-h-[32px] min-w-[32px] rounded px-1.5 text-xs font-mono font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
      active
        ? 'bg-[var(--accent)] text-[var(--accent-text)]'
        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
    }`;

  return (
    <div
      className="shrink-0 border-b px-2.5 py-2 sm:px-3"
      style={{
        backgroundColor: 'var(--bg-chrome)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2">
        {/* Search row */}
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <div
            className="flex min-w-0 flex-1 items-center rounded-md border px-2"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (e.shiftKey) onFindPrev();
                  else onFindNext();
                } else if (e.key === 'Escape') {
                  onClose();
                }
              }}
              placeholder="検索..."
              className="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none"
              style={{color: 'var(--text-primary)'}}
            />
            {query && (
              <span
                className="ml-1 shrink-0 text-[11px] tabular-nums"
                style={{color: matchInfo.total === 0 ? 'var(--danger)' : 'var(--text-muted)'}}
              >
                {matchInfo.total === 0 ? '0件' : `${matchInfo.current || 1}/${matchInfo.total}`}
              </span>
            )}
          </div>

          <button
            type="button"
            title="大文字・小文字を区別"
            onClick={() => onOptionsChange({...options, caseSensitive: !options.caseSensitive})}
            className={toggleBtnClass(options.caseSensitive)}
          >
            Aa
          </button>
          <button
            type="button"
            title="単語単位"
            onClick={() => onOptionsChange({...options, wholeWord: !options.wholeWord})}
            className={toggleBtnClass(options.wholeWord)}
          >
            \b
          </button>
          <button
            type="button"
            title="正規表現"
            onClick={() => onOptionsChange({...options, regexp: !options.regexp})}
            className={toggleBtnClass(options.regexp)}
          >
            .*
          </button>
          <button
            type="button"
            title="前を検索 (Shift+Enter)"
            onClick={onFindPrev}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded transition-colors hover:bg-[var(--bg-hover)]"
            style={{color: 'var(--text-secondary)'}}
          >
            <ChevronUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="次を検索 (Enter)"
            onClick={onFindNext}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded transition-colors hover:bg-[var(--bg-hover)]"
            style={{color: 'var(--text-secondary)'}}
          >
            <ChevronDown className="h-4 w-4" />
          </button>
        </div>

        {/* Replace row */}
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <div
            className="flex min-w-0 flex-1 items-center rounded-md border px-2"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <input
              type="text"
              value={replacement}
              onChange={(e) => onReplacementChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !readOnly) {
                  e.preventDefault();
                  onReplaceOne();
                } else if (e.key === 'Escape') {
                  onClose();
                }
              }}
              placeholder="置換..."
              disabled={readOnly}
              className="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none disabled:opacity-50"
              style={{color: 'var(--text-primary)'}}
            />
          </div>
          <button
            type="button"
            disabled={readOnly || !query}
            onClick={onReplaceOne}
            title="置換"
            className="flex h-8 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded border px-2 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-40"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <Replace className="h-3.5 w-3.5" />
            <span className="hidden xs:inline">置換</span>
          </button>
          <button
            type="button"
            disabled={readOnly || !query}
            onClick={onReplaceAll}
            title="すべて置換"
            className="flex h-8 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded border px-2 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-40"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <ReplaceAll className="h-3.5 w-3.5" />
            <span>全置換</span>
          </button>
          <button
            type="button"
            title="閉じる (Esc)"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded transition-colors hover:bg-[var(--bg-hover)]"
            style={{color: 'var(--text-secondary)'}}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
