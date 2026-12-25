import React, {useRef, useState} from 'react';
import {
  Clock,
  Download,
  Lock,
  RotateCcw,
  Sparkles,
  SunMoon,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  APP_VERSION,
  FONT_OPTIONS,
  type CursorStats,
  type CustomFontMeta,
  type EditorDocument,
  type EditorSettings,
  type LanguageId,
  type ThemePreference,
} from '../types/editor';
import {LANGUAGES} from '../lib/languages';
import {formatBytes} from '../lib/encoding';
import {SymbolEditorModal} from './SymbolEditorModal';

interface SettingsDrawerProps {
  settings: EditorSettings;
  doc: EditorDocument;
  stats: CursorStats;
  wakeLockSupported: boolean;
  onUpdateSettings: (patch: Partial<EditorSettings>) => void;
  onLanguageChange: (lang: LanguageId) => void;
  onGoToLine: (line: number) => void;
  onTextAction: (
    action:
      | 'toHalfWidth'
      | 'toFullWidth'
      | 'toUpper'
      | 'toLower'
      | 'sortAsc'
      | 'sortDesc'
      | 'dedupe'
      | 'trimTrailing'
      | 'formatJson'
      | 'insertTimestamp'
  ) => void;
  onRestoreSamples: () => void;
  customFonts: CustomFontMeta[];
  onAddCustomFont: (file: File) => Promise<void>;
  onRemoveCustomFont: (id: string) => void;
  onExportSettings: () => void;
  onImportSettings: () => void;
  onClose: () => void;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  settings,
  doc,
  stats,
  wakeLockSupported,
  onUpdateSettings,
  onLanguageChange,
  onGoToLine,
  onTextAction,
  onRestoreSamples,
  customFonts,
  onAddCustomFont,
  onRemoveCustomFont,
  onExportSettings,
  onImportSettings,
  onClose,
}) => {
  const [lineInput, setLineInput] = useState(String(stats.line));
  const [tab, setTab] = useState<'view' | 'tools' | 'info'>('view');
  const [addingFont, setAddingFont] = useState(false);
  const [showSymbolEditor, setShowSymbolEditor] = useState(false);
  const fontInputRef = useRef<HTMLInputElement | null>(null);

  const toggleRow = (label: string, checked: boolean, onChange: (v: boolean) => void, note?: string) => (
    <label className="flex min-h-[42px] cursor-pointer items-center justify-between gap-3 py-1.5">
      <span className="min-w-0">
        <span className="block text-sm" style={{color: 'var(--text-primary)'}}>
          {label}
        </span>
        {note && (
          <span className="block text-[11px]" style={{color: 'var(--text-muted)'}}>
            {note}
          </span>
        )}
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 shrink-0 cursor-pointer accent-[var(--accent)]"
      />
    </label>
  );

  const actionBtn =
    'flex min-h-[40px] cursor-pointer items-center justify-center rounded-lg border px-2.5 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 pt-safe pb-safe sm:items-stretch sm:justify-end">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <aside
        className="relative flex max-h-[88dvh] w-full flex-col rounded-t-2xl border shadow-2xl sm:h-full sm:max-h-full sm:max-w-sm sm:rounded-none sm:border-y-0 sm:border-r-0"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-primary)',
        }}
        role="dialog"
        aria-modal="true"
        aria-label="設定・ツール"
      >
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 sm:hidden">
          <div className="h-1 w-10 rounded-full" style={{backgroundColor: 'var(--border-strong)'}} />
        </div>

        {/* Header */}
        <div
          className="flex h-12 shrink-0 items-center justify-between border-b px-4"
          style={{borderColor: 'var(--border-subtle)'}}
        >
          <h2 className="text-sm font-semibold">設定・ツール</h2>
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

        {/* Segmented tabs */}
        <div className="shrink-0 px-4 pt-3">
          <div
            className="grid grid-cols-3 gap-1 rounded-lg p-1"
            style={{backgroundColor: 'var(--bg-chrome)'}}
          >
            {(
              [
                ['view', '表示・フォント'],
                ['tools', '編集'],
                ['info', 'プロパティ'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className="h-8 cursor-pointer rounded-md text-xs font-medium transition-colors whitespace-nowrap"
                style={
                  tab === id
                    ? {backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)', boxShadow: '0 1px 2px rgba(0,0,0,0.08)'}
                    : {color: 'var(--text-secondary)'}
                }
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 thin-scrollbar">
          {tab === 'view' && (
            <div className="space-y-5">
              {/* Theme */}
              <section>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                  <SunMoon className="h-3.5 w-3.5" />
                  <span>テーマ</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      ['system', '端末連動'],
                      ['light', 'ライト'],
                      ['dark', 'ダーク'],
                      ['sepia', 'セピア'],
                    ] as Array<[ThemePreference, string]>
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onUpdateSettings({theme: val})}
                      className="h-9 cursor-pointer whitespace-nowrap rounded-lg border px-1 text-xs font-medium transition-colors"
                      style={{
                        borderColor: settings.theme === val ? 'var(--accent)' : 'var(--border-subtle)',
                        backgroundColor: settings.theme === val ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                        color: settings.theme === val ? 'var(--accent)' : 'var(--text-primary)',
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="mt-3 pt-3 border-t" style={{borderColor: 'var(--border-subtle)'}}>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                      範囲選択の背景色
                    </span>
                    {settings.selectionColor && (
                      <button
                        type="button"
                        onClick={() => onUpdateSettings({selectionColor: ''})}
                        className="cursor-pointer text-[11px] hover:underline"
                        style={{color: 'var(--accent)'}}
                      >
                        標準に戻す
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      {color: '#3b82f6', label: 'ブルー'},
                      {color: '#f59e0b', label: 'イエロー'},
                      {color: '#10b981', label: 'グリーン'},
                      {color: '#ec4899', label: 'ピンク'},
                      {color: '#8b5cf6', label: 'パープル'},
                      {color: '#ef4444', label: 'レッド'},
                    ].map((preset) => {
                      const active = settings.selectionColor.toLowerCase() === preset.color;
                      return (
                        <button
                          key={preset.color}
                          type="button"
                          title={preset.label}
                          aria-label={`選択色を${preset.label}にする`}
                          onClick={() => onUpdateSettings({selectionColor: preset.color})}
                          className="h-7 w-7 cursor-pointer rounded-full border-2 transition-transform active:scale-95"
                          style={{
                            backgroundColor: preset.color,
                            borderColor: active ? 'var(--text-primary)' : 'transparent',
                            boxShadow: active ? '0 0 0 2px var(--bg-surface) inset' : 'none',
                          }}
                        />
                      );
                    })}
                    <label
                      className="flex h-7 cursor-pointer items-center gap-1.5 rounded-full border px-2 text-[11px]"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-canvas)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <input
                        type="color"
                        value={settings.selectionColor || '#3b82f6'}
                        onChange={(e) => onUpdateSettings({selectionColor: e.target.value})}
                        className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                        aria-label="カスタム選択色"
                      />
                      <span>自由選択</span>
                    </label>
                  </div>
                </div>
              </section>

              {/* Font & Size */}
              <section className="space-y-3 border-t pt-4" style={{borderColor: 'var(--border-subtle)'}}>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                    表示フォント
                  </label>
                  <select
                    value={settings.fontId}
                    onChange={(e) => onUpdateSettings({fontId: e.target.value})}
                    className="h-10 w-full rounded-lg border px-2.5 text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <optgroup label="標準フォント">
                      {FONT_OPTIONS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </optgroup>
                    {customFonts.length > 0 && (
                      <optgroup label="端末から追加したフォント">
                        {customFonts.map((cf) => (
                          <option key={cf.id} value={cf.id}>
                            {cf.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>

                  <input
                    ref={fontInputRef}
                    type="file"
                    accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setAddingFont(true);
                      try {
                        await onAddCustomFont(file);
                      } finally {
                        setAddingFont(false);
                      }
                    }}
                  />
                  <button
                    type="button"
                    disabled={addingFont}
                    onClick={() => fontInputRef.current?.click()}
                    className="mt-2 flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-canvas)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{addingFont ? '読み込み中...' : '端末のフォントファイルを追加 (.ttf 等)'}</span>
                  </button>

                  {customFonts.length > 0 && (
                    <div className="mt-2.5 space-y-1.5">
                      <div className="text-[11px] font-medium" style={{color: 'var(--text-muted)'}}>
                        追加済みフォント（{customFonts.length} 件）
                      </div>
                      <ul className="space-y-1">
                        {customFonts.map((cf) => (
                          <li
                            key={cf.id}
                            className="flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              backgroundColor: 'var(--bg-canvas)',
                            }}
                          >
                            <div className="min-w-0 flex-1">
                              <div
                                className="truncate font-medium"
                                style={{fontFamily: `"${cf.cssFamily}", sans-serif`}}
                              >
                                {cf.name}
                              </div>
                              <div className="truncate text-[10px]" style={{color: 'var(--text-muted)'}}>
                                {cf.fileName}
                              </div>
                            </div>
                            <button
                              type="button"
                              aria-label={`${cf.name} を削除`}
                              onClick={() => onRemoveCustomFont(cf.id)}
                              className="flex h-7 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded border px-2 text-[11px] font-medium transition-colors hover:bg-[var(--danger-soft)]"
                              style={{
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--danger)',
                              }}
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>削除</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-semibold" style={{color: 'var(--text-secondary)'}}>
                      フォントサイズ
                    </span>
                    <span className="font-mono tabular-nums">{settings.fontSize}px</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({fontSize: Math.max(10, settings.fontSize - 1)})}
                      className="h-9 w-9 shrink-0 cursor-pointer rounded-lg border text-sm font-semibold hover:bg-[var(--bg-hover)]"
                      style={{borderColor: 'var(--border-subtle)'}}
                    >
                      -
                    </button>
                    <input
                      type="range"
                      min={10}
                      max={28}
                      step={1}
                      value={settings.fontSize}
                      onChange={(e) => onUpdateSettings({fontSize: parseInt(e.target.value, 10)})}
                      className="min-w-0 flex-1 accent-[var(--accent)]"
                    />
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({fontSize: Math.min(28, settings.fontSize + 1)})}
                      className="h-9 w-9 shrink-0 cursor-pointer rounded-lg border text-sm font-semibold hover:bg-[var(--bg-hover)]"
                      style={{borderColor: 'var(--border-subtle)'}}
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                      行間
                    </label>
                    <select
                      value={settings.lineHeight}
                      onChange={(e) => onUpdateSettings({lineHeight: parseFloat(e.target.value)})}
                      className="h-9 w-full rounded-lg border px-2 text-xs outline-none"
                      style={{backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)'}}
                    >
                      <option value={1.3}>狭い (1.3)</option>
                      <option value={1.5}>標準 (1.5)</option>
                      <option value={1.6}>やや広め (1.6)</option>
                      <option value={1.8}>広め (1.8)</option>
                      <option value={2.0}>ゆったり (2.0)</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                      タブ幅
                    </label>
                    <select
                      value={settings.tabSize}
                      onChange={(e) => onUpdateSettings({tabSize: parseInt(e.target.value, 10)})}
                      className="h-9 w-full rounded-lg border px-2 text-xs outline-none"
                      style={{backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)'}}
                    >
                      <option value={2}>2スペース</option>
                      <option value={4}>4スペース</option>
                      <option value={8}>8スペース</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                    インデント文字（Tabキー）
                  </label>
                  <select
                    value={settings.indentStyle}
                    onChange={(e) =>
                      onUpdateSettings({indentStyle: e.target.value === 'space' ? 'space' : 'tab'})
                    }
                    className="h-9 w-full rounded-lg border px-2 text-xs outline-none"
                    style={{backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)'}}
                  >
                    <option value="tab">タブ</option>
                    <option value="space">スペース</option>
                  </select>
                </div>
              </section>

              {/* Display Toggles */}
              <section className="border-t pt-3" style={{borderColor: 'var(--border-subtle)'}}>
                <h3 className="mb-1 text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                  表示オプション
                </h3>
                <div className="divide-y" style={{borderColor: 'var(--border-subtle)'}}>
                  {toggleRow('長い行を折り返す', settings.wordWrap, (v) => onUpdateSettings({wordWrap: v}))}
                  {toggleRow('行番号を表示', settings.showLineNumbers, (v) => onUpdateSettings({showLineNumbers: v}))}
                  {toggleRow('ルーラ（桁目盛り）を表示', settings.showRuler, (v) => onUpdateSettings({showRuler: v}))}
                  {toggleRow('タブ記号（→）を表示', settings.showTabs, (v) => onUpdateSettings({showTabs: v}))}
                  {toggleRow('改行記号（¶ / ↵）を表示', settings.showNewlines, (v) => onUpdateSettings({showNewlines: v}))}
                  {toggleRow('スペース（· / □）を表示', settings.showSpaces, (v) => onUpdateSettings({showSpaces: v}), '半角は「·」、全角は「□」')}
                  {toggleRow('80桁ガイド線を表示', settings.showColGuide, (v) => onUpdateSettings({showColGuide: v}))}
                  {toggleRow('現在行を強調表示', settings.highlightActiveLine, (v) => onUpdateSettings({highlightActiveLine: v}))}
                  {toggleRow('下部クイック入力バー', settings.showQuickBar, (v) => onUpdateSettings({showQuickBar: v}))}
                  <div className="py-2">
                    <button
                      type="button"
                      onClick={() => setShowSymbolEditor(true)}
                      className="flex h-9 w-full cursor-pointer items-center justify-center rounded-lg border px-3 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-canvas)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      クイック入力バーの記号・MD補助を編集
                    </button>
                  </div>
                  {toggleRow('自動インデント', settings.autoIndent, (v) => onUpdateSettings({autoIndent: v}), '括弧・リストの改行を補完（タブ/スペース維持）')}
                  {toggleRow('マークダウンのスクロール連動', settings.syncMarkdownScroll, (v) => onUpdateSettings({syncMarkdownScroll: v}), '左右・上下表示でプレビューと同期')}
                </div>
              </section>
            </div>
          )}

          {tab === 'tools' && (
            <div className="space-y-5">
              {/* Language override */}
              <section>
                <label className="mb-1.5 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                  シンタックス言語
                </label>
                <select
                  value={doc.language}
                  onChange={(e) => onLanguageChange(e.target.value as LanguageId)}
                  className="h-10 w-full rounded-lg border px-2.5 text-sm outline-none"
                  style={{backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)'}}
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label} ({l.extensions.map((e) => `.${e}`).join(', ')})
                    </option>
                  ))}
                </select>
              </section>

              {/* Go to line */}
              <section className="border-t pt-4" style={{borderColor: 'var(--border-subtle)'}}>
                <label className="mb-1.5 block text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                  指定行へジャンプ（全 {stats.totalLines} 行）
                </label>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const n = parseInt(lineInput, 10);
                    if (Number.isFinite(n) && n >= 1) {
                      onGoToLine(n);
                      onClose();
                    }
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="number"
                    min={1}
                    max={stats.totalLines}
                    value={lineInput}
                    onChange={(e) => setLineInput(e.target.value)}
                    className="h-10 min-w-0 flex-1 rounded-lg border px-3 text-sm tabular-nums outline-none"
                    style={{backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)'}}
                  />
                  <button
                    type="submit"
                    className="h-10 shrink-0 cursor-pointer rounded-lg px-4 text-xs font-semibold"
                    style={{backgroundColor: 'var(--accent)', color: 'var(--accent-text)'}}
                  >
                    移動
                  </button>
                </form>
              </section>

              {/* Text utilities */}
              <section className="border-t pt-4" style={{borderColor: 'var(--border-subtle)'}}>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>テキスト変換（選択範囲 or 全文）</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={settings.readOnly}
                    onClick={() => onTextAction('toHalfWidth')}
                    className={actionBtn}
                    style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)'}}
                  >
                    全角 → 半角
                  </button>
                  <button
                    type="button"
                    disabled={settings.readOnly}
                    onClick={() => onTextAction('toFullWidth')}
                    className={actionBtn}
                    style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)'}}
                  >
                    半角 → 全角
                  </button>
                  <button
                    type="button"
                    disabled={settings.readOnly}
                    onClick={() => onTextAction('toUpper')}
                    className={actionBtn}
                    style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)'}}
                  >
                    大文字へ変換
                  </button>
                  <button
                    type="button"
                    disabled={settings.readOnly}
                    onClick={() => onTextAction('toLower')}
                    className={actionBtn}
                    style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)'}}
                  >
                    小文字へ変換
                  </button>
                  <button
                    type="button"
                    disabled={settings.readOnly}
                    onClick={() => onTextAction('sortAsc')}
                    className={actionBtn}
                    style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)'}}
                  >
                    行ソート (昇順)
                  </button>
                  <button
                    type="button"
                    disabled={settings.readOnly}
                    onClick={() => onTextAction('sortDesc')}
                    className={actionBtn}
                    style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)'}}
                  >
                    行ソート (降順)
                  </button>
                  <button
                    type="button"
                    disabled={settings.readOnly}
                    onClick={() => onTextAction('dedupe')}
                    className={actionBtn}
                    style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)'}}
                  >
                    重複行を削除
                  </button>
                  <button
                    type="button"
                    disabled={settings.readOnly}
                    onClick={() => onTextAction('trimTrailing')}
                    className={actionBtn}
                    style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)'}}
                  >
                    末尾空白を削除
                  </button>
                  <button
                    type="button"
                    disabled={settings.readOnly}
                    onClick={() => onTextAction('formatJson')}
                    className={actionBtn}
                    style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)'}}
                  >
                    JSON 整形
                  </button>
                  <button
                    type="button"
                    disabled={settings.readOnly}
                    onClick={() => onTextAction('insertTimestamp')}
                    className={`${actionBtn} gap-1`}
                    style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)'}}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    日時挿入
                  </button>
                </div>
              </section>

              {/* Safety toggles */}
              <section className="border-t pt-3" style={{borderColor: 'var(--border-subtle)'}}>
                <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                  <Lock className="h-3.5 w-3.5" />
                  <span>閲覧・端末設定</span>
                </div>
                {toggleRow('読み取り専用モード', settings.readOnly, (v) => onUpdateSettings({readOnly: v}), '誤タップによる編集を防止')}
                {wakeLockSupported &&
                  toggleRow('画面のスリープを防ぐ', settings.keepAwake, (v) => onUpdateSettings({keepAwake: v}), 'コード閲覧中に画面を維持')}
              </section>

              {/* Starter samples recovery */}
              <section className="border-t pt-4" style={{borderColor: 'var(--border-subtle)'}}>
                <button
                  type="button"
                  onClick={() => {
                    onRestoreSamples();
                    onClose();
                  }}
                  className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
                  style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)'}}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>サンプルファイルを復元</span>
                </button>
              </section>
            </div>
          )}

          {tab === 'info' && (
            <div className="space-y-5">
              {/* Document stats & properties */}
              <section>
                <h3 className="mb-2 text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                  ファイル情報
                </h3>
                <dl
                  className="divide-y rounded-lg border text-sm"
                  style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)'}}
                >
                  {[
                    ['ファイル名', doc.name],
                    ['文字コード', doc.encoding],
                    ['改行コード', doc.lineEnding],
                    ['総行数', `${stats.totalLines.toLocaleString()} 行`],
                    ['文字数', `${stats.chars.toLocaleString()} 文字`],
                    ['文字数（空白除く）', `${stats.charsNoSpace.toLocaleString()} 文字`],
                    ['単語数（概算）', `${stats.words.toLocaleString()} 語`],
                    ['バイト数（保存時）', formatBytes(stats.bytes)],
                  ].map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between gap-2 px-3 py-2">
                      <dt className="text-xs" style={{color: 'var(--text-secondary)'}}>
                        {k}
                      </dt>
                      <dd className="truncate font-mono text-xs font-medium tabular-nums">{v}</dd>
                    </div>
                  ))}
                </dl>
              </section>

              {/* App info & settings backup */}
              <section className="space-y-3 border-t pt-4" style={{borderColor: 'var(--border-subtle)'}}>
                <h3 className="text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                  アプリ情報
                </h3>
                <dl
                  className="divide-y rounded-lg border text-sm"
                  style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)'}}
                >
                  <div className="flex items-center justify-between gap-2 px-3 py-2">
                    <dt className="text-xs" style={{color: 'var(--text-secondary)'}}>
                      アプリバージョン
                    </dt>
                    <dd className="truncate font-mono text-xs font-medium tabular-nums">{`v${APP_VERSION}`}</dd>
                  </div>
                </dl>

                <div className="pt-1">
                  <div className="mb-1 text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                    設定のエクスポート・インポート
                  </div>
                  <p className="mb-2.5 text-[11px]" style={{color: 'var(--text-muted)'}}>
                    表示・フォント・記号/MD補助・印刷設定をJSONファイルで保存・復元します
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={onExportSettings}
                      className={`${actionBtn} gap-1.5`}
                      style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)'}}
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>エクスポート</span>
                    </button>
                    <button
                      type="button"
                      onClick={onImportSettings}
                      className={`${actionBtn} gap-1.5`}
                      style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)'}}
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>インポート</span>
                    </button>
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>
      </aside>
      {showSymbolEditor && (
        <SymbolEditorModal
          symbols={settings.quickSymbols}
          mdItems={settings.quickMdItems}
          onSave={(nextSymbols, nextMdItems) =>
            onUpdateSettings({quickSymbols: nextSymbols, quickMdItems: nextMdItems})
          }
          onClose={() => setShowSymbolEditor(false)}
        />
      )}
    </div>
  );
};
