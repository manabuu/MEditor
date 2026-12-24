import React from 'react';
import {RefreshCw, X} from 'lucide-react';
import type {FileEncoding, LineEnding} from '../types/editor';
import {ENCODING_OPTIONS, LINE_ENDING_OPTIONS} from '../lib/encoding';

interface EncodingModalProps {
  currentEncoding: FileEncoding;
  currentLineEnding: LineEnding;
  hasRawBytes: boolean;
  onSelectEncoding: (enc: FileEncoding, mode: 'convert' | 'reload') => void;
  onSelectLineEnding: (eol: LineEnding) => void;
  onClose: () => void;
}

export const EncodingModal: React.FC<EncodingModalProps> = ({
  currentEncoding,
  currentLineEnding,
  hasRawBytes,
  onSelectEncoding,
  onSelectLineEnding,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 pt-safe pb-safe"
      role="dialog"
      aria-modal="true"
      aria-label="文字コードと改行コードの設定"
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div
        className="relative w-full max-w-sm rounded-2xl border p-5 shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-primary)',
        }}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">文字コード・改行コード</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-hover)]"
            style={{color: 'var(--text-secondary)'}}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          <section>
            <p className="mb-1.5 text-xs font-medium" style={{color: 'var(--text-secondary)'}}>
              保存時の文字コードを選択{hasRawBytes ? '（再読込も可）' : ''}
            </p>
            <div className="divide-y rounded-lg border" style={{borderColor: 'var(--border-subtle)'}}>
              {ENCODING_OPTIONS.map((opt) => {
                const active = opt.value === currentEncoding;
                return (
                  <div
                    key={opt.value}
                    className="flex min-h-[42px] items-center justify-between gap-2 px-3 py-1.5"
                    style={{backgroundColor: active ? 'var(--accent-soft)' : 'transparent'}}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectEncoding(opt.value, 'convert');
                        onClose();
                      }}
                      className="flex-1 cursor-pointer text-left text-xs font-medium"
                      style={{color: active ? 'var(--accent)' : 'var(--text-primary)'}}
                    >
                      {opt.label}
                    </button>
                    {hasRawBytes && (
                      <button
                        type="button"
                        title="この文字コードで元のバイト列から再読込"
                        onClick={() => {
                          onSelectEncoding(opt.value, 'reload');
                          onClose();
                        }}
                        className="flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded border px-2 text-[11px] font-medium hover:bg-[var(--bg-hover)]"
                        style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)'}}
                      >
                        <RefreshCw className="h-3 w-3" />
                        再読込
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section>
            <p className="mb-1.5 text-xs font-medium" style={{color: 'var(--text-secondary)'}}>
              改行コード
            </p>
            <div className="grid grid-cols-3 gap-2">
              {LINE_ENDING_OPTIONS.map((opt) => {
                const active = opt.value === currentLineEnding;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onSelectLineEnding(opt.value);
                      onClose();
                    }}
                    className="h-9 cursor-pointer rounded-lg border text-xs font-medium transition-colors"
                    style={{
                      borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                      color: active ? 'var(--accent)' : 'var(--text-primary)',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
