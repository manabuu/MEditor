import React, {useEffect, useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import hljs from 'highlight.js';
import {Printer, X} from 'lucide-react';
import type {EditorDocument, PrintSettings} from '../types/editor';
import {getLanguageMeta} from '../lib/languages';
import {MarkdownPreview} from './MarkdownPreview';

interface PrintPreviewModalProps {
  doc: EditorDocument;
  printSettings: PrintSettings;
  onChange: (next: PrintSettings) => void;
  onClose: () => void;
}

const PAPER_MM: Record<PrintSettings['paperSize'], {w: number; h: number}> = {
  A4: {w: 210, h: 297},
  B5: {w: 182, h: 257},
  Letter: {w: 215.9, h: 279.4},
};

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function highlightCodeLines(code: string, hljsLang: string, colorSyntax: boolean): string[] {
  if (!colorSyntax || hljsLang === 'plaintext') {
    return code.split('\n').map(escapeHtml);
  }
  try {
    const highlighted = hljs.getLanguage(hljsLang)
      ? hljs.highlight(code, {language: hljsLang}).value
      : hljs.highlightAuto(code).value;
    // Preserve balanced spans across line splits cleanly
    const rawLines = highlighted.split('\n');
    const openStack: string[] = [];
    return rawLines.map((line) => {
      const prefix = openStack.join('');
      const tagRegex = /<\/?span[^>]*>/g;
      let match: RegExpExecArray | null;
      while ((match = tagRegex.exec(line)) !== null) {
        if (match[0].startsWith('</')) {
          openStack.pop();
        } else {
          openStack.push(match[0]);
        }
      }
      const suffix = '</span>'.repeat(openStack.length);
      return prefix + line + suffix;
    });
  } catch {
    return code.split('\n').map(escapeHtml);
  }
}

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  doc,
  printSettings,
  onChange,
  onClose,
}) => {
  const [portalEl, setPortalEl] = useState<HTMLDivElement | null>(null);
  const langMeta = getLanguageMeta(doc.language);
  const canRenderMode = doc.language === 'markdown';

  const paper = PAPER_MM[printSettings.paperSize];
  const pageWidthMm = printSettings.orientation === 'landscape' ? paper.h : paper.w;
  const pageHeightMm = printSettings.orientation === 'landscape' ? paper.w : paper.h;

  const lines = useMemo(
    () => highlightCodeLines(doc.content, langMeta.hljs, printSettings.colorSyntax),
    [doc.content, langMeta.hljs, printSettings.colorSyntax]
  );

  const dateLabel = useMemo(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }, []);

  // Estimated page count based on line height and wrap
  const estimatedPages = useMemo(() => {
    const printableHeightMm = pageHeightMm - 24 - (printSettings.showHeader ? 10 : 0);
    const lineHeightMm = printSettings.fontSizePt * 0.3528 * 1.55;
    const linesPerPage = Math.max(10, Math.floor(printableHeightMm / lineHeightMm));
    if (printSettings.mode === 'rendered' && canRenderMode) {
      return Math.max(1, Math.ceil(doc.content.length / 1800));
    }
    if (!printSettings.wrapLines) {
      return Math.max(1, Math.ceil(lines.length / linesPerPage));
    }
    const printableWidthMm = pageWidthMm - 24 - (printSettings.showLineNumbers ? 12 : 0);
    const charsPerLine = Math.max(
      24,
      Math.floor(printableWidthMm / (printSettings.fontSizePt * 0.21))
    );
    let visualLines = 0;
    for (const raw of doc.content.split('\n')) {
      const approxUnits = Array.from(raw).reduce(
        (acc, ch) => acc + (ch.charCodeAt(0) > 127 ? 1.85 : 1),
        0
      );
      visualLines += Math.max(1, Math.ceil(approxUnits / charsPerLine));
    }
    return Math.max(1, Math.ceil(visualLines / linesPerPage));
  }, [doc.content, lines.length, pageHeightMm, pageWidthMm, printSettings, canRenderMode]);

  // Mount portal container for @media print
  useEffect(() => {
    let el = document.getElementById('fude-print-portal') as HTMLDivElement | null;
    if (!el) {
      el = document.createElement('div');
      el.id = 'fude-print-portal';
      document.body.appendChild(el);
    }
    setPortalEl(el);

    const styleEl = document.createElement('style');
    styleEl.id = 'fude-print-page-rule';
    styleEl.textContent = `@media print { @page { size: ${printSettings.paperSize} ${printSettings.orientation}; margin: 12mm; } }`;
    document.head.appendChild(styleEl);

    return () => {
      styleEl.remove();
    };
  }, [printSettings.paperSize, printSettings.orientation]);

  const handlePrint = () => {
    const portal = document.getElementById('fude-print-portal');
    if (portal) {
      portal.className = printSettings.colorSyntax ? '' : 'print-mono';
      portal.style.setProperty('--print-size', `${printSettings.fontSizePt}pt`);
    }
    window.print();
  };

  const renderPaperBody = (forPrint: boolean) => (
    <div
      className="bg-white text-[#111111]"
      style={{
        fontSize: `${printSettings.fontSizePt}pt`,
        lineHeight: 1.55,
        fontFamily:
          printSettings.mode === 'rendered' && canRenderMode
            ? '"IBM Plex Sans JP", "Noto Sans JP", sans-serif'
            : '"JetBrains Mono", "BIZ UDGothic", ui-monospace, monospace',
      }}
    >
      {printSettings.showHeader && (
        <div className="print-header mb-3 flex items-center justify-between gap-4 border-b border-gray-300 pb-1.5 text-[8.5pt] text-gray-600">
          <span className="truncate font-semibold text-gray-900">{doc.name}</span>
          <span className="shrink-0 tabular-nums">
            {doc.encoding} · {doc.lineEnding} · {dateLabel}
          </span>
        </div>
      )}

      {printSettings.mode === 'rendered' && canRenderMode ? (
        <div className="md-preview !text-[#111111]" style={{fontSize: `${printSettings.fontSizePt + 0.5}pt`}}>
          <MarkdownPreview
            content={doc.content}
            theme="light"
            idPrefix={forPrint ? 'print-real' : 'print-prev'}
          />
        </div>
      ) : (
        <div className="w-full">
          {lines.map((lineHtml, idx) => (
            <div
              key={idx}
              className="print-line flex items-start"
              style={{
                whiteSpace: printSettings.wrapLines ? 'pre-wrap' : 'pre',
                wordBreak: printSettings.wrapLines ? 'break-word' : 'normal',
                overflowWrap: printSettings.wrapLines ? 'anywhere' : 'normal',
              }}
            >
              {printSettings.showLineNumbers && (
                <span
                  className="mr-3 inline-block shrink-0 select-none text-right tabular-nums text-gray-400"
                  style={{minWidth: `${Math.max(2, String(lines.length).length) * 0.68}em`}}
                >
                  {idx + 1}
                </span>
              )}
              <span
                className={`min-w-0 flex-1 ${printSettings.colorSyntax ? '' : 'text-[#111111]'}`}
                dangerouslySetInnerHTML={{__html: lineHtml || '&nbsp;'}}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex flex-col"
        style={{backgroundColor: 'var(--bg-canvas)'}}
        role="dialog"
        aria-modal="true"
        aria-label="印刷プレビュー"
      >
        {/* Top bar */}
        <div
          className="flex h-12 shrink-0 items-center justify-between gap-3 border-b px-3 sm:px-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="min-w-0 flex items-baseline gap-2.5">
            <h2 className="truncate text-sm font-semibold" style={{color: 'var(--text-primary)'}}>
              印刷プレビュー
            </h2>
            <span className="hidden shrink-0 text-xs tabular-nums sm:inline" style={{color: 'var(--text-muted)'}}>
              {doc.name} · {printSettings.paperSize} {printSettings.orientation === 'portrait' ? '縦' : '横'} · 約 {estimatedPages} ページ
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-text)',
              }}
            >
              <Printer className="h-4 w-4" />
              印刷する
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="閉じる"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)]"
              style={{color: 'var(--text-secondary)'}}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Settings toolbar */}
        <div
          className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b px-3 py-2 text-xs sm:px-4"
          style={{
            backgroundColor: 'var(--bg-chrome)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <label className="flex items-center gap-1.5">
            <span style={{color: 'var(--text-secondary)'}}>用紙</span>
            <select
              value={printSettings.paperSize}
              onChange={(e) =>
                onChange({...printSettings, paperSize: e.target.value as PrintSettings['paperSize']})
              }
              className="rounded border px-1.5 py-1 text-xs outline-none"
              style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
            >
              <option value="A4">A4</option>
              <option value="B5">B5</option>
              <option value="Letter">Letter</option>
            </select>
          </label>

          <label className="flex items-center gap-1.5">
            <span style={{color: 'var(--text-secondary)'}}>向き</span>
            <select
              value={printSettings.orientation}
              onChange={(e) =>
                onChange({
                  ...printSettings,
                  orientation: e.target.value as PrintSettings['orientation'],
                })
              }
              className="rounded border px-1.5 py-1 text-xs outline-none"
              style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
            >
              <option value="portrait">縦</option>
              <option value="landscape">横</option>
            </select>
          </label>

          {canRenderMode && (
            <label className="flex items-center gap-1.5">
              <span style={{color: 'var(--text-secondary)'}}>形式</span>
              <select
                value={printSettings.mode}
                onChange={(e) =>
                  onChange({...printSettings, mode: e.target.value as PrintSettings['mode']})
                }
                className="rounded border px-1.5 py-1 text-xs outline-none"
                style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)'}}
              >
                <option value="source">ソース</option>
                <option value="rendered">Markdown整形</option>
              </select>
            </label>
          )}

          <label className="flex items-center gap-1.5">
            <span style={{color: 'var(--text-secondary)'}}>文字</span>
            <input
              type="range"
              min={7}
              max={14}
              step={0.5}
              value={printSettings.fontSizePt}
              onChange={(e) => onChange({...printSettings, fontSizePt: parseFloat(e.target.value)})}
              className="w-20 accent-[var(--accent)]"
            />
            <span className="w-9 tabular-nums">{printSettings.fontSizePt}pt</span>
          </label>

          <label className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap">
            <input
              type="checkbox"
              checked={printSettings.wrapLines}
              onChange={(e) => onChange({...printSettings, wrapLines: e.target.checked})}
              className="accent-[var(--accent)]"
            />
            <span>右端で折り返し</span>
          </label>

          <label className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap">
            <input
              type="checkbox"
              checked={printSettings.showLineNumbers}
              onChange={(e) => onChange({...printSettings, showLineNumbers: e.target.checked})}
              className="accent-[var(--accent)]"
            />
            <span>行番号</span>
          </label>

          <label className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap">
            <input
              type="checkbox"
              checked={printSettings.colorSyntax}
              onChange={(e) => onChange({...printSettings, colorSyntax: e.target.checked})}
              className="accent-[var(--accent)]"
            />
            <span>カラー印刷</span>
          </label>

          <label className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap">
            <input
              type="checkbox"
              checked={printSettings.showHeader}
              onChange={(e) => onChange({...printSettings, showHeader: e.target.checked})}
              className="accent-[var(--accent)]"
            />
            <span>ヘッダー</span>
          </label>
        </div>

        {/* Paper preview canvas */}
        <div className="min-h-0 flex-1 overflow-auto p-4 thin-scrollbar sm:p-8">
          <div className="mx-auto flex flex-col items-center">
            <div
              className={`w-full rounded-sm border border-gray-300 bg-white shadow-lg ${
                printSettings.wrapLines ? 'overflow-hidden' : 'overflow-x-auto'
              }`}
              style={{
                maxWidth: `${pageWidthMm * 3.78}px`,
                minHeight: `${Math.min(pageHeightMm * 2.1, 640)}px`,
                padding: 'clamp(16px, 4.5vw, 44px)',
              }}
            >
              {renderPaperBody(false)}
            </div>
            <p className="mt-3 text-xs tabular-nums" style={{color: 'var(--text-muted)'}}>
              推定ページ数: 約 {estimatedPages} ページ（端末の印刷ダイアログでPDF保存またはプリンター出力が可能）
            </p>
          </div>
        </div>
      </div>

      {/* Hidden portal rendered strictly for @media print */}
      {portalEl && createPortal(renderPaperBody(true), portalEl)}
    </>
  );
};
