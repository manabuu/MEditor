import React, {useEffect} from 'react';
import {AlertCircle} from 'lucide-react';

interface UnsavedChangesModalProps {
  fileName: string;
  onSave: () => void;
  onDiscard: () => void;
  onCancel: () => void;
}

export const UnsavedChangesModal: React.FC<UnsavedChangesModalProps> = ({
  fileName,
  onSave,
  onDiscard,
  onCancel,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 pt-safe pb-safe backdrop-blur-[1px]"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-labelledby="unsaved-modal-title"
    >
      <div
        className="w-full max-w-sm overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 px-5 pb-4 pt-5">
          <div
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
            style={{backgroundColor: 'var(--accent-soft)', color: 'var(--accent)'}}
            aria-hidden="true"
          >
            <AlertCircle className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="unsaved-modal-title" className="text-sm font-semibold">
              変更を保存しますか？
            </h2>
            <p className="mt-1.5 break-words text-xs leading-relaxed" style={{color: 'var(--text-secondary)'}}>
              「{fileName}」の変更内容を保存しますか？
            </p>
          </div>
        </div>

        <div
          className="flex flex-wrap items-center justify-end gap-2 border-t px-4 py-3"
          style={{backgroundColor: 'var(--bg-chrome)', borderColor: 'var(--border-subtle)'}}
        >
          <button
            type="button"
            onClick={onSave}
            autoFocus
            className="h-9 cursor-pointer whitespace-nowrap rounded-lg px-4 text-xs font-semibold transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-text)',
            }}
          >
            保存
          </button>
          <button
            type="button"
            onClick={onDiscard}
            className="h-9 cursor-pointer whitespace-nowrap rounded-lg border px-3.5 text-xs font-medium transition-colors hover:bg-[var(--danger-soft)]"
            style={{
              borderColor: 'var(--border-strong)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--danger)',
            }}
          >
            保存しない
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="h-9 cursor-pointer whitespace-nowrap rounded-lg border px-3.5 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
            }}
          >
            キャンセル
          </button>
        </div>
      </div>
    </div>
  );
};
