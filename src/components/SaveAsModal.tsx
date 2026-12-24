import React, {useState} from 'react';
import {Save, X} from 'lucide-react';
import type {FileEncoding, LineEnding} from '../types/editor';
import {ENCODING_OPTIONS, LINE_ENDING_OPTIONS} from '../lib/encoding';

interface SaveAsModalProps {
  initialName: string;
  initialEncoding: FileEncoding;
  initialLineEnding: LineEnding;
  onConfirm: (name: string, encoding: FileEncoding, eol: LineEnding) => void;
  onClose: () => void;
}

export const SaveAsModal: React.FC<SaveAsModalProps> = ({
  initialName,
  initialEncoding,
  initialLineEnding,
  onConfirm,
  onClose,
}) => {
  const [name, setName] = useState(initialName);
  const [encoding, setEncoding] = useState<FileEncoding>(initialEncoding);
  const [eol, setEol] = useState<LineEnding>(initialLineEnding);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 pt-safe pb-safe"
      role="dialog"
      aria-modal="true"
      aria-label="名前を付けて保存"
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const trimmed = name.trim() || 'untitled.txt';
          onConfirm(trimmed, encoding, eol);
        }}
        className="relative w-full max-w-sm rounded-2xl border p-5 shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-primary)',
        }}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold">名前を付けて保存</h2>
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

        <div className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium" style={{color: 'var(--text-secondary)'}}>
              ファイル名
            </label>
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-10 w-full rounded-lg border px-3 text-sm outline-none focus:border-[var(--accent)]"
              style={{backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)'}}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium" style={{color: 'var(--text-secondary)'}}>
                文字コード
              </label>
              <select
                value={encoding}
                onChange={(e) => setEncoding(e.target.value as FileEncoding)}
                className="h-10 w-full rounded-lg border px-2 text-xs outline-none"
                style={{backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)'}}
              >
                {ENCODING_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium" style={{color: 'var(--text-secondary)'}}>
                改行コード
              </label>
              <select
                value={eol}
                onChange={(e) => setEol(e.target.value as LineEnding)}
                className="h-10 w-full rounded-lg border px-2 text-xs outline-none"
                style={{backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)'}}
              >
                {LINE_ENDING_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 cursor-pointer rounded-lg border px-4 text-xs font-medium hover:bg-[var(--bg-hover)]"
            style={{borderColor: 'var(--border-subtle)'}}
          >
            キャンセル
          </button>
          <button
            type="submit"
            className="flex h-10 cursor-pointer items-center gap-1.5 rounded-lg px-4 text-xs font-semibold"
            style={{backgroundColor: 'var(--accent)', color: 'var(--accent-text)'}}
          >
            <Save className="h-3.5 w-3.5" />
            保存する
          </button>
        </div>
      </form>
    </div>
  );
};
