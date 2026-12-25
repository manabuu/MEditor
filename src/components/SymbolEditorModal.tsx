import React, {useState} from 'react';
import {ArrowDown, ArrowUp, Plus, RotateCcw, Trash2, X} from 'lucide-react';
import {
  DEFAULT_QUICK_MD_ITEMS,
  DEFAULT_QUICK_SYMBOLS,
  type QuickMdItem,
  type QuickMdKind,
} from '../types/editor';

interface SymbolEditorModalProps {
  symbols: string[];
  mdItems: QuickMdItem[];
  onSave: (nextSymbols: string[], nextMdItems: QuickMdItem[]) => void;
  onClose: () => void;
}

const KIND_LABELS: Record<QuickMdKind, string> = {
  insert: '挿入',
  wrap: '囲む',
  prefix: '行頭',
};

export const SymbolEditorModal: React.FC<SymbolEditorModalProps> = ({
  symbols,
  mdItems,
  onSave,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'sym' | 'md'>('sym');
  const [symList, setSymList] = useState<string[]>(() => [...symbols]);
  const [newSymbol, setNewSymbol] = useState('');

  const [mdList, setMdList] = useState<QuickMdItem[]>(() => mdItems.map((it) => ({...it})));
  const [mdLabel, setMdLabel] = useState('');
  const [mdKind, setMdKind] = useState<QuickMdKind>('insert');
  const [mdValue, setMdValue] = useState('');
  const [mdSuffix, setMdSuffix] = useState('');
  const [mdPlaceholder, setMdPlaceholder] = useState('');

  const handleAddSymbol = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSymbol || newSymbol.length === 0) return;
    setSymList((prev) => [...prev, newSymbol]);
    setNewSymbol('');
  };

  const handleAddMd = (e: React.FormEvent) => {
    e.preventDefault();
    const label = mdLabel.trim();
    if (!label || mdValue.length === 0) return;
    const item: QuickMdItem = {
      id: `md-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      kind: mdKind,
      value: mdValue,
      ...(mdKind === 'wrap'
        ? {
            suffix: mdSuffix,
            ...(mdPlaceholder.trim() ? {placeholder: mdPlaceholder.trim()} : {}),
          }
        : {}),
    };
    setMdList((prev) => [...prev, item]);
    setMdLabel('');
    setMdValue('');
    setMdSuffix('');
    setMdPlaceholder('');
  };

  const moveItem = <T,>(arr: T[], index: number, delta: -1 | 1): T[] => {
    const target = index + delta;
    if (target < 0 || target >= arr.length) return arr;
    const next = [...arr];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    return next;
  };

  const formatSymbolDisplay = (sym: string) => {
    if (sym === ' ') return '␣ (半角空白)';
    if (sym === '\u3000') return '□ (全角空白)';
    if (sym === '\t') return '→| (タブ)';
    return sym;
  };

  const formatMdSummary = (item: QuickMdItem) => {
    const v = item.value.replace(/\n/g, '↵');
    if (item.kind === 'wrap') {
      const s = (item.suffix ?? '').replace(/\n/g, '↵');
      return `${v}${item.placeholder || 'テキスト'}${s}`;
    }
    return v;
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 pt-safe pb-safe">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="クイック入力バーのカスタマイズ"
        className="relative flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-primary)',
        }}
      >
        {/* Header */}
        <div
          className="flex h-12 shrink-0 items-center justify-between border-b px-4"
          style={{borderColor: 'var(--border-subtle)'}}
        >
          <h2 className="text-sm font-semibold">クイック入力バーを編集</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-hover)]"
            style={{color: 'var(--text-secondary)'}}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab switch: 記号 / MD補助 */}
        <div className="shrink-0 px-4 pt-3">
          <div
            className="grid grid-cols-2 gap-1 rounded-lg p-1"
            style={{backgroundColor: 'var(--bg-chrome)'}}
          >
            {(
              [
                ['sym', `記号 (${symList.length})`],
                ['md', `MD補助 (${mdList.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className="h-8 cursor-pointer rounded-md text-xs font-medium transition-colors whitespace-nowrap"
                style={
                  activeTab === id
                    ? {
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-primary)',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
                      }
                    : {color: 'var(--text-secondary)'}
                }
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {activeTab === 'sym' ? (
          <>
            <form
              onSubmit={handleAddSymbol}
              className="flex shrink-0 items-center gap-2 border-b px-4 py-3"
              style={{borderColor: 'var(--border-subtle)'}}
            >
              <input
                type="text"
                value={newSymbol}
                onChange={(e) => setNewSymbol(e.target.value)}
                placeholder="追加する記号や文字列（例: ~, !=, //）"
                className="h-9 min-w-0 flex-1 rounded-lg border px-2.5 font-mono text-sm outline-none"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="submit"
                disabled={!newSymbol}
                className="flex h-9 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-3 text-xs font-semibold disabled:opacity-40"
                style={{backgroundColor: 'var(--accent)', color: 'var(--accent-text)'}}
              >
                <Plus className="h-4 w-4" />
                <span>追加</span>
              </button>
            </form>

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 thin-scrollbar">
              {symList.length === 0 ? (
                <p className="py-6 text-center text-xs" style={{color: 'var(--text-muted)'}}>
                  記号が登録されていません。上の入力欄から追加するか、初期設定に戻してください。
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {symList.map((sym, idx) => (
                    <li
                      key={`${idx}-${sym}`}
                      className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-canvas)',
                      }}
                    >
                      <span className="min-w-0 flex-1 truncate font-mono text-sm font-medium">
                        {formatSymbolDisplay(sym)}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => setSymList((prev) => moveItem(prev, idx, -1))}
                          aria-label={`${sym} を前へ移動`}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border hover:bg-[var(--bg-hover)] disabled:opacity-30"
                          style={{borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)'}}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === symList.length - 1}
                          onClick={() => setSymList((prev) => moveItem(prev, idx, 1))}
                          aria-label={`${sym} を後ろへ移動`}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border hover:bg-[var(--bg-hover)] disabled:opacity-30"
                          style={{borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)'}}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSymList((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label={`${sym} を削除`}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border hover:bg-[var(--danger-soft)]"
                          style={{borderColor: 'var(--border-subtle)', color: 'var(--danger)'}}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        ) : (
          <>
            <form
              onSubmit={handleAddMd}
              className="shrink-0 space-y-2 border-b px-4 py-3"
              style={{borderColor: 'var(--border-subtle)'}}
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={mdLabel}
                  onChange={(e) => setMdLabel(e.target.value)}
                  placeholder="ボタン名（例: H3, 注記）"
                  className="h-9 min-w-0 flex-1 rounded-lg border px-2.5 text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
                <select
                  value={mdKind}
                  onChange={(e) => setMdKind(e.target.value as QuickMdKind)}
                  className="h-9 shrink-0 rounded-lg border px-2 text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value="insert">挿入</option>
                  <option value="wrap">選択を囲む</option>
                  <option value="prefix">行頭に付ける</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={mdValue}
                onChange={(e) => setMdValue(e.target.value)}
                placeholder={
                  mdKind === 'prefix'
                    ? '行頭に付ける文字（例: ### ）'
                    : mdKind === 'wrap'
                      ? '前の文字（例: ==）'
                      : '挿入するテキスト（改行OK）'
                }
                className="w-full resize-none rounded-lg border px-2.5 py-1.5 font-mono text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              {mdKind === 'wrap' && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={mdSuffix}
                    onChange={(e) => setMdSuffix(e.target.value)}
                    placeholder="後ろの文字（例: ==）"
                    className="h-8 rounded-lg border px-2.5 font-mono text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <input
                    type="text"
                    value={mdPlaceholder}
                    onChange={(e) => setMdPlaceholder(e.target.value)}
                    placeholder="仮文字（任意）"
                    className="h-8 rounded-lg border px-2.5 text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={!mdLabel.trim() || mdValue.length === 0}
                className="flex h-9 w-full cursor-pointer items-center justify-center gap-1 rounded-lg px-3 text-xs font-semibold disabled:opacity-40"
                style={{backgroundColor: 'var(--accent)', color: 'var(--accent-text)'}}
              >
                <Plus className="h-4 w-4" />
                <span>MD補助に追加</span>
              </button>
            </form>

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 thin-scrollbar">
              {mdList.length === 0 ? (
                <p className="py-6 text-center text-xs" style={{color: 'var(--text-muted)'}}>
                  MD補助ボタンがありません。上のフォームから追加するか、初期設定に戻してください。
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {mdList.map((item, idx) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-canvas)',
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-semibold">{item.label}</span>
                          <span className="shrink-0 text-[10px]" style={{color: 'var(--text-muted)'}}>
                            [{KIND_LABELS[item.kind]}]
                          </span>
                        </div>
                        <div className="truncate font-mono text-[11px]" style={{color: 'var(--text-secondary)'}}>
                          {formatMdSummary(item)}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => setMdList((prev) => moveItem(prev, idx, -1))}
                          aria-label={`${item.label} を前へ移動`}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border hover:bg-[var(--bg-hover)] disabled:opacity-30"
                          style={{borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)'}}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === mdList.length - 1}
                          onClick={() => setMdList((prev) => moveItem(prev, idx, 1))}
                          aria-label={`${item.label} を後ろへ移動`}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border hover:bg-[var(--bg-hover)] disabled:opacity-30"
                          style={{borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)'}}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setMdList((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label={`${item.label} を削除`}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border hover:bg-[var(--danger-soft)]"
                          style={{borderColor: 'var(--border-subtle)', color: 'var(--danger)'}}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}

        {/* Footer actions */}
        <div
          className="flex shrink-0 items-center justify-between gap-2 border-t px-4 py-3"
          style={{borderColor: 'var(--border-subtle)'}}
        >
          <button
            type="button"
            onClick={() => {
              if (activeTab === 'sym') setSymList([...DEFAULT_QUICK_SYMBOLS]);
              else setMdList(DEFAULT_QUICK_MD_ITEMS.map((it) => ({...it})));
            }}
            className="flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
            style={{borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)'}}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>初期設定に戻す</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 cursor-pointer whitespace-nowrap rounded-lg border px-3 text-xs font-medium hover:bg-[var(--bg-hover)]"
              style={{borderColor: 'var(--border-subtle)'}}
            >
              キャンセル
            </button>
            <button
              type="button"
              onClick={() => {
                onSave(symList, mdList);
                onClose();
              }}
              className="h-9 cursor-pointer whitespace-nowrap rounded-lg px-4 text-xs font-semibold"
              style={{backgroundColor: 'var(--accent)', color: 'var(--accent-text)'}}
            >
              保存
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
