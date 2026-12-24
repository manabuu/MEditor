import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import hljs from 'highlight.js';
import {Maximize2, Minimize2, Printer, RotateCcw, SlidersHorizontal, X} from 'lucide-react';
import {
  DEFAULT_PRINT_SETTINGS,
  FONT_OPTIONS,
  type CustomFontMeta,
  type EditorDocument,
  type PrintSettings,
} from '../types/editor';
import {getLanguageMeta} from '../lib/languages';
import {getCustomFontDataUrl, resolvePrintFontTarget} from '../lib/customFonts';
import {MarkdownPreview} from './MarkdownPreview';

declare global {
  interface Window {
    AndroidPrint?: {
      printHtml: (html: string, jobName: string, paperSize: string, orientation: string) => void;
    };
  }
}

interface PrintPreviewModalProps {
  doc: EditorDocument;
  printSettings: PrintSettings;
  editorFontId: string;
  customFonts: CustomFontMeta[];
  onChange: (next: PrintSettings) => void;
  onClose: () => void;
}

const PAPER_MM: Record<PrintSettings['paperSize'], {w: number; h: number}> = {
  A4: {w: 210, h: 297},
  B5: {w: 182, h: 257},
  Letter: {w: 215.9, h: 279.4},
};

const MM_TO_PX = 3.7795275591;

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

function buildStandalonePrintHtml(
  bodyHtml: string,
  title: string,
  settings: PrintSettings,
  fontFamilyCss: string,
  embeddedFontFaceCss: string
): string {
  const colorCss = settings.colorSyntax
    ? `
      .hljs-keyword, .hljs-selector-tag, .hljs-title.class_ { color: #b4236f; }
      .hljs-string, .hljs-regexp, .hljs-addition { color: #1a7a42; }
      .hljs-number, .hljs-literal, .hljs-symbol, .hljs-attr { color: #b25000; }
      .hljs-comment, .hljs-quote { color: #6e7781; font-style: italic; }
      .hljs-title.function_, .hljs-function, .hljs-section { color: #2052c7; }
      .hljs-type, .hljs-built_in, .hljs-variable { color: #6f42c1; }
      .hljs-tag, .hljs-name { color: #176963; }
    `
    : `* { color: #111111 !important; background: transparent !important; }`;

  const columnsCss =
    settings.columns > 1
      ? `
      column-count: ${settings.columns};
      column-gap: ${settings.columnGapMm}mm;
      column-rule: 0.5pt solid #cccccc;
      `
      : '';

  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="UTF-8" />
<meta name="color-scheme" content="light" />
<title>${escapeHtml(title)}</title>
<style>
  ${embeddedFontFaceCss}
  @page {
    size: ${settings.paperSize} ${settings.orientation};
    margin: ${settings.marginTopMm}mm ${settings.marginRightMm}mm ${settings.marginBottomMm}mm ${settings.marginLeftMm}mm;
  }
  * { box-sizing: border-box; }
  html, body {
    color-scheme: light;
    margin: 0;
    padding: 0;
    background: #ffffff;
    color: #111111;
    font-size: ${settings.fontSizePt}pt;
    line-height: ${settings.lineHeight};
    letter-spacing: ${settings.letterSpacingEm}em;
    font-family: ${fontFamilyCss};
  }
  .print-header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 12pt;
    border-bottom: 0.75pt solid #888888;
    padding-bottom: 4pt;
    margin-bottom: 9pt;
    font-size: 8.5pt;
    line-height: 1.4;
    letter-spacing: 0;
    color: #444444;
    column-span: all;
  }
  .print-body {
    ${columnsCss}
  }
  .print-line {
    display: flex;
    align-items: flex-start;
    break-inside: avoid;
    page-break-inside: avoid;
    white-space: ${settings.wrapLines ? 'pre-wrap' : 'pre'};
    word-break: ${settings.wrapLines ? 'break-word' : 'normal'};
    overflow-wrap: ${settings.wrapLines ? 'anywhere' : 'normal'};
  }
  .print-ln {
    flex-shrink: 0;
    text-align: right;
    color: #888888;
    margin-right: 10pt;
    user-select: none;
    letter-spacing: 0;
    font-variant-numeric: tabular-nums;
  }
  .print-code {
    flex: 1;
    min-width: 0;
  }
  .md-preview {
    color: #111111;
    line-height: ${settings.lineHeight};
    letter-spacing: ${settings.letterSpacingEm}em;
  }
  .md-preview h1, .md-preview h2, .md-preview h3, .md-preview h4 { break-after: avoid; page-break-after: avoid; }
  .md-preview h1 { font-size: 1.65em; border-bottom: 0.75pt solid #cccccc; padding-bottom: 3pt; margin: 0.5em 0 0.45em; }
  .md-preview h2 { font-size: 1.35em; border-bottom: 0.75pt solid #dddddd; padding-bottom: 2pt; margin: 1.1em 0 0.4em; }
  .md-preview h3 { font-size: 1.12em; margin: 1em 0 0.35em; }
  .md-preview p { margin: 0.55em 0; }
  .md-preview ul, .md-preview ol { margin: 0.5em 0; padding-left: 1.5em; }
  .md-preview li { margin: 0.2em 0; }
  .md-preview li input[type="checkbox"] { margin-right: 4pt; }
  .md-preview pre { background: #f4f5f7; border: 0.75pt solid #dddddd; border-radius: 4pt; padding: 8pt; white-space: ${settings.wrapLines ? 'pre-wrap' : 'pre'}; overflow-wrap: anywhere; break-inside: avoid; page-break-inside: avoid; }
  .md-preview code { background: #f4f5f7; padding: 1pt 3pt; border-radius: 2pt; font-family: ui-monospace, monospace; font-size: 0.9em; color: #111111; }
  .md-preview pre code { background: transparent; padding: 0; }
  .md-preview blockquote { margin: 0.8em 0; padding: 6pt 10pt; background: #f7f7f7; border: 0.75pt solid #dddddd; border-radius: 4pt; color: #333333; break-inside: avoid; page-break-inside: avoid; }
  .md-preview table { width: 100%; border-collapse: collapse; margin: 0.8em 0; font-size: 0.92em; display: table !important; }
  .md-preview tr { break-inside: avoid; page-break-inside: avoid; }
  .md-preview th, .md-preview td { border: 0.75pt solid #cccccc; padding: 4pt 6pt; text-align: left; }
  .md-preview th { background: #f2f2f2; }
  .md-preview hr { border: 0; border-top: 0.75pt solid #cccccc; margin: 12pt 0; }
  .md-preview img { max-width: 100%; height: auto; break-inside: avoid; }
  .mermaid-block { margin: 0.8em 0; padding: 8pt; background: #ffffff; border: 0.75pt solid #dddddd; border-radius: 4pt; text-align: center; break-inside: avoid; page-break-inside: avoid; }
  .mermaid-block svg { max-width: 100%; height: auto; display: inline-block; }
  ${colorCss}
</style>
</head>
<body>${bodyHtml}</body>
</html>`;
}

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  doc,
  printSettings,
  editorFontId,
  customFonts,
  onChange,
  onClose,
}) => {
  const [portalEl, setPortalEl] = useState<HTMLDivElement | null>(null);
  const [fitToWidth, setFitToWidth] = useState(true);
  const [showLayoutPanel, setShowLayoutPanel] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(360);
  const [paperHeightPx, setPaperHeightPx] = useState(1123);
  const [printNotice, setPrintNotice] = useState<string | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const paperRef = useRef<HTMLDivElement | null>(null);

  const langMeta = getLanguageMeta(doc.language);
  const canRenderMode = doc.language === 'markdown';
  const isRenderedMd = printSettings.mode === 'rendered' && canRenderMode;
  const printFontTarget = useMemo(
    () => resolvePrintFontTarget(printSettings.fontId, editorFontId, customFonts, isRenderedMd),
    [printSettings.fontId, editorFontId, customFonts, isRenderedMd]
  );

  const paper = PAPER_MM[printSettings.paperSize];
  const pageWidthMm = printSettings.orientation === 'landscape' ? paper.h : paper.w;
  const pageHeightMm = printSettings.orientation === 'landscape' ? paper.w : paper.h;

  // Real paper pixel dimensions at 96dpi (so preview matches actual printed A4/B5/Letter wraps!)
  const paperWidthPx = Math.round(pageWidthMm * MM_TO_PX);
  const paperMinHeightPx = Math.round(pageHeightMm * MM_TO_PX);
  const paperMarginTopPx = Math.round(printSettings.marginTopMm * MM_TO_PX);
  const paperMarginRightPx = Math.round(printSettings.marginRightMm * MM_TO_PX);
  const paperMarginBottomPx = Math.round(printSettings.marginBottomMm * MM_TO_PX);
  const paperMarginLeftPx = Math.round(printSettings.marginLeftMm * MM_TO_PX);

  const lines = useMemo(
    () => highlightCodeLines(doc.content, langMeta.hljs, printSettings.colorSyntax),
    [doc.content, langMeta.hljs, printSettings.colorSyntax]
  );

  const dateLabel = useMemo(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }, []);

  // Measure preview viewport to compute true-to-scale fit ratio
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const measure = () => {
      const style = getComputedStyle(el);
      const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      setViewportWidth(Math.max(200, el.clientWidth - padX));
    };
    measure();
    const obs = new ResizeObserver(measure);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Measure actual rendered paper height so the scaled wrapper reserves exact scroll height
  useEffect(() => {
    const el = paperRef.current;
    if (!el) return;
    const measure = () => setPaperHeightPx(el.scrollHeight || paperMinHeightPx);
    measure();
    const obs = new ResizeObserver(measure);
    obs.observe(el);
    return () => obs.disconnect();
  }, [paperMinHeightPx, lines, printSettings]);

  const scale = fitToWidth ? Math.min(1, viewportWidth / paperWidthPx) : 1;

  // Estimated page count based on margin, line height, letter spacing, wrap, and column count
  const estimatedPages = useMemo(() => {
    const printableHeightMm = Math.max(
      20,
      pageHeightMm -
        (printSettings.marginTopMm + printSettings.marginBottomMm) -
        (printSettings.showHeader ? 10 : 0)
    );
    const lineHeightMm = printSettings.fontSizePt * 0.3528 * printSettings.lineHeight;
    const linesPerColumn = Math.max(6, Math.floor(printableHeightMm / lineHeightMm));
    const linesPerPage = linesPerColumn * printSettings.columns;

    if (printSettings.mode === 'rendered' && canRenderMode) {
      return Math.max(1, Math.ceil(paperHeightPx / Math.max(1, paperMinHeightPx)));
    }
    if (!printSettings.wrapLines) {
      return Math.max(1, Math.ceil(lines.length / linesPerPage));
    }
    const totalInnerWidthMm = Math.max(
      30,
      pageWidthMm - (printSettings.marginLeftMm + printSettings.marginRightMm)
    );
    const totalGapMm = (printSettings.columns - 1) * printSettings.columnGapMm;
    const singleColWidthMm = Math.max(
      20,
      (totalInnerWidthMm - totalGapMm) / printSettings.columns - (printSettings.showLineNumbers ? 12 : 0)
    );
    const charStepMm = Math.max(0.8, printSettings.fontSizePt * (0.21 + printSettings.letterSpacingEm * 0.35));
    const charsPerLine = Math.max(8, Math.floor(singleColWidthMm / charStepMm));
    let visualLines = 0;
    for (const raw of doc.content.split('\n')) {
      const approxUnits = Array.from(raw).reduce(
        (acc, ch) => acc + (ch.charCodeAt(0) > 127 ? 1.85 : 1),
        0
      );
      visualLines += Math.max(1, Math.ceil(approxUnits / charsPerLine));
    }
    return Math.max(1, Math.ceil(visualLines / linesPerPage));
  }, [doc.content, lines.length, pageHeightMm, pageWidthMm, printSettings, canRenderMode, paperHeightPx, paperMinHeightPx]);

  // Mount portal container for @media print
  useEffect(() => {
    let el = document.getElementById('fude-print-portal') as HTMLDivElement | null;
    if (!el) {
      el = document.createElement('div');
      el.id = 'fude-print-portal';
      document.body.appendChild(el);
    }
    el.className = `print-light-scope ${printSettings.colorSyntax ? '' : 'print-mono'}`.trim();
    setPortalEl(el);

    const styleEl = document.createElement('style');
    styleEl.id = 'fude-print-page-rule';
    styleEl.textContent = `@media print { @page { size: ${printSettings.paperSize} ${printSettings.orientation}; margin: ${printSettings.marginTopMm}mm ${printSettings.marginRightMm}mm ${printSettings.marginBottomMm}mm ${printSettings.marginLeftMm}mm; } }`;
    document.head.appendChild(styleEl);

    return () => {
      styleEl.remove();
    };
  }, [
    printSettings.paperSize,
    printSettings.orientation,
    printSettings.marginTopMm,
    printSettings.marginRightMm,
    printSettings.marginBottomMm,
    printSettings.marginLeftMm,
    printSettings.colorSyntax,
  ]);

  const handlePrint = async () => {
    // 1. Native Android Capacitor PrintManager bridge (fixes window.print() being a no-op in Android WebView!)
    if (window.AndroidPrint && typeof window.AndroidPrint.printHtml === 'function') {
      const renderedNode = paperRef.current;
      const bodyHtml = renderedNode ? renderedNode.innerHTML : '';
      let embeddedFontFaceCss = '';
      if (printFontTarget.customMeta) {
        try {
          const dataUrl = await getCustomFontDataUrl(printFontTarget.customMeta);
          if (dataUrl) {
            embeddedFontFaceCss = `@font-face { font-family: "${printFontTarget.customMeta.cssFamily}"; src: url("${dataUrl}") format("${printFontTarget.customMeta.format}"); font-display: block; }`;
          }
        } catch {
          // fallback to system font if reading fails
        }
      }
      const fullHtml = buildStandalonePrintHtml(
        bodyHtml,
        doc.name,
        printSettings,
        printFontTarget.family,
        embeddedFontFaceCss
      );
      try {
        window.AndroidPrint.printHtml(
          fullHtml,
          doc.name,
          printSettings.paperSize,
          printSettings.orientation
        );
        return;
      } catch {
        // fall through to window.print
      }
    }

    // 2. Standard Browser / PWA printing
    const portal = document.getElementById('fude-print-portal');
    if (portal) {
      portal.className = `print-light-scope ${printSettings.colorSyntax ? '' : 'print-mono'}`.trim();
      portal.style.setProperty('--print-size', `${printSettings.fontSizePt}pt`);
      portal.style.setProperty('--print-font', printFontTarget.family);
    }

    try {
      window.print();
      const ua = navigator.userAgent.toLowerCase();
      if (ua.includes('; wv') || ua.includes('capacitor')) {
        setPrintNotice(
          'お使いの古いAPK版では印刷機能が未接続です。最新APKへ更新してください。'
        );
      }
    } catch {
      setPrintNotice('この環境では印刷ダイアログを開けませんでした。');
    }
  };

  const renderPaperBody = (forPrint: boolean) => {
    const bodyStyle: React.CSSProperties =
      printSettings.columns > 1
        ? {
            columnCount: printSettings.columns,
            columnGap: `${printSettings.columnGapMm}mm`,
            columnRule: '0.75px solid #d1d5db',
          }
        : {};

    return (
      <div
        className={`print-light-scope bg-white text-[#111111] ${printSettings.colorSyntax ? '' : 'print-mono'}`}
        style={{
          fontSize: `${printSettings.fontSizePt}pt`,
          lineHeight: printSettings.lineHeight,
          letterSpacing: `${printSettings.letterSpacingEm}em`,
          fontFamily: printFontTarget.family,
        }}
      >
        {printSettings.showHeader && (
          <div
            className="print-header mb-3 flex items-center justify-between gap-4 border-b border-gray-300 pb-1.5 text-[8.5pt] text-gray-600"
            style={{letterSpacing: 0, lineHeight: 1.4, columnSpan: 'all'}}
          >
            <span className="truncate font-semibold text-gray-900">{doc.name}</span>
            <span className="shrink-0 tabular-nums">
              {doc.encoding} · {doc.lineEnding} · {dateLabel}
            </span>
          </div>
        )}

        <div className="print-body w-full" style={bodyStyle}>
          {printSettings.mode === 'rendered' && canRenderMode ? (
            <div
              className="md-preview !text-[#111111]"
              style={{
                fontSize: `${printSettings.fontSizePt + 0.5}pt`,
                lineHeight: printSettings.lineHeight,
                letterSpacing: `${printSettings.letterSpacingEm}em`,
              }}
            >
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
                      className="print-ln mr-3 inline-block shrink-0 select-none text-right tabular-nums text-gray-400"
                      style={{
                        minWidth: `${Math.max(2, String(lines.length).length) * 0.68}em`,
                        letterSpacing: 0,
                      }}
                    >
                      {idx + 1}
                    </span>
                  )}
                  <span
                    className={`print-code min-w-0 flex-1 ${printSettings.colorSyntax ? '' : 'text-[#111111]'}`}
                    dangerouslySetInnerHTML={{__html: lineHtml || '&nbsp;'}}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  const resetLayoutDefaults = () => {
    onChange({
      ...printSettings,
      marginTopMm: DEFAULT_PRINT_SETTINGS.marginTopMm,
      marginRightMm: DEFAULT_PRINT_SETTINGS.marginRightMm,
      marginBottomMm: DEFAULT_PRINT_SETTINGS.marginBottomMm,
      marginLeftMm: DEFAULT_PRINT_SETTINGS.marginLeftMm,
      fontId: DEFAULT_PRINT_SETTINGS.fontId,
      lineHeight: DEFAULT_PRINT_SETTINGS.lineHeight,
      letterSpacingEm: DEFAULT_PRINT_SETTINGS.letterSpacingEm,
      columns: DEFAULT_PRINT_SETTINGS.columns,
      columnGapMm: DEFAULT_PRINT_SETTINGS.columnGapMm,
    });
  };

  const clampMargin = (raw: string): number => {
    const n = parseInt(raw, 10);
    if (Number.isNaN(n)) return 0;
    return Math.max(0, Math.min(40, n));
  };

  const marginSummary =
    printSettings.marginTopMm === printSettings.marginRightMm &&
    printSettings.marginRightMm === printSettings.marginBottomMm &&
    printSettings.marginBottomMm === printSettings.marginLeftMm
      ? `余白 ${printSettings.marginTopMm}mm`
      : `余白 上${printSettings.marginTopMm}/下${printSettings.marginBottomMm}/左${printSettings.marginLeftMm}/右${printSettings.marginRightMm}mm`;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex flex-col pt-safe pb-safe"
        style={{backgroundColor: 'var(--bg-canvas)'}}
        role="dialog"
        aria-modal="true"
        aria-label="印刷プレビュー"
      >
        {/* Top bar */}
        <div
          className="flex h-12 shrink-0 items-center justify-between gap-2 border-b px-3 sm:px-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="min-w-0 flex items-baseline gap-2">
            <h2 className="truncate text-sm font-semibold" style={{color: 'var(--text-primary)'}}>
              印刷プレビュー
            </h2>
            <span className="hidden shrink-0 text-xs tabular-nums sm:inline" style={{color: 'var(--text-muted)'}}>
              {doc.name} · {printSettings.paperSize} {printSettings.orientation === 'portrait' ? '縦' : '横'} · 約 {estimatedPages} ページ
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFitToWidth((v) => !v)}
              title={fitToWidth ? '等倍表示に切替' : '全体表示に切替'}
              className="flex h-9 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-primary)',
              }}
            >
              {fitToWidth ? <Maximize2 className="h-3.5 w-3.5" /> : <Minimize2 className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{fitToWidth ? '等倍' : '全体'}</span>
            </button>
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
          className="flex shrink-0 flex-wrap items-center gap-x-3.5 gap-y-2 border-b px-3 py-2 text-xs sm:px-4"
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
            <div
              className="flex shrink-0 items-center rounded-md border p-0.5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
              role="tablist"
              aria-label="印刷内容の形式"
            >
              {(
                [
                  ['rendered', 'Markdownプレビュー'],
                  ['source', 'ソースコード'],
                ] as const
              ).map(([m, lbl]) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={printSettings.mode === m}
                  onClick={() => onChange({...printSettings, mode: m})}
                  className="cursor-pointer whitespace-nowrap rounded px-2 py-1 text-xs font-medium transition-colors"
                  style={
                    printSettings.mode === m
                      ? {backgroundColor: 'var(--accent)', color: 'var(--accent-text)'}
                      : {color: 'var(--text-secondary)'}
                  }
                >
                  {lbl}
                </button>
              ))}
            </div>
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

          {!(canRenderMode && printSettings.mode === 'rendered') && (
            <label className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap">
              <input
                type="checkbox"
                checked={printSettings.showLineNumbers}
                onChange={(e) => onChange({...printSettings, showLineNumbers: e.target.checked})}
                className="accent-[var(--accent)]"
              />
              <span>行番号</span>
            </label>
          )}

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

          <button
            type="button"
            onClick={() => setShowLayoutPanel((v) => !v)}
            className="flex h-7 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-xs font-medium transition-colors"
            style={
              showLayoutPanel
                ? {
                    borderColor: 'var(--accent)',
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                  }
                : {
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }
            }
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>余白・行間・段組</span>
          </button>
        </div>

        {/* Collapsible detailed layout controls: margin, line-height, letter-spacing, columns & gap */}
        {showLayoutPanel && (
          <div
            className="grid shrink-0 grid-cols-1 gap-3 border-b px-3 py-3 text-xs sm:grid-cols-2 sm:px-4 lg:grid-cols-5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            {/* Print font */}
            <label className="flex flex-col gap-1 sm:col-span-2 lg:col-span-5">
              <span style={{color: 'var(--text-secondary)'}}>印刷フォント</span>
              <select
                value={printSettings.fontId}
                onChange={(e) => onChange({...printSettings, fontId: e.target.value})}
                className="h-8 w-full rounded border px-2 text-xs outline-none sm:max-w-sm"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="editor">エディタと同じフォント</option>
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
            </label>

            {/* Margin (independent Top / Bottom / Left / Right in mm) */}
            <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-1">
              <span style={{color: 'var(--text-secondary)'}}>余白 (mm)</span>
              <div className="grid grid-cols-4 gap-1.5 lg:grid-cols-2">
                {(
                  [
                    ['marginTopMm', '上'],
                    ['marginBottomMm', '下'],
                    ['marginLeftMm', '左'],
                    ['marginRightMm', '右'],
                  ] as const
                ).map(([key, lbl]) => (
                  <label
                    key={key}
                    className="flex h-8 items-center gap-1 rounded border px-1.5"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-canvas)',
                    }}
                  >
                    <span className="shrink-0 text-[11px]" style={{color: 'var(--text-muted)'}}>
                      {lbl}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      step={1}
                      inputMode="numeric"
                      value={printSettings[key]}
                      onChange={(e) =>
                        onChange({...printSettings, [key]: clampMargin(e.target.value)})
                      }
                      className="min-w-0 flex-1 bg-transparent text-right font-mono text-xs tabular-nums outline-none"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Line height */}
            <label className="flex flex-col gap-1">
              <span className="flex items-center justify-between">
                <span style={{color: 'var(--text-secondary)'}}>行間</span>
                <span className="font-mono tabular-nums">{printSettings.lineHeight.toFixed(2)}</span>
              </span>
              <input
                type="range"
                min={1.0}
                max={2.5}
                step={0.05}
                value={printSettings.lineHeight}
                onChange={(e) =>
                  onChange({...printSettings, lineHeight: parseFloat(e.target.value)})
                }
                className="w-full accent-[var(--accent)]"
              />
            </label>

            {/* Letter spacing */}
            <label className="flex flex-col gap-1">
              <span className="flex items-center justify-between">
                <span style={{color: 'var(--text-secondary)'}}>文字間隔</span>
                <span className="font-mono tabular-nums">
                  {printSettings.letterSpacingEm >= 0 ? '+' : ''}
                  {printSettings.letterSpacingEm.toFixed(2)}em
                </span>
              </span>
              <input
                type="range"
                min={-0.05}
                max={0.3}
                step={0.01}
                value={printSettings.letterSpacingEm}
                onChange={(e) =>
                  onChange({...printSettings, letterSpacingEm: parseFloat(e.target.value)})
                }
                className="w-full accent-[var(--accent)]"
              />
            </label>

            {/* Columns */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span style={{color: 'var(--text-secondary)'}}>段組</span>
                <button
                  type="button"
                  onClick={resetLayoutDefaults}
                  className="flex cursor-pointer items-center gap-0.5 text-[11px] hover:underline"
                  style={{color: 'var(--text-muted)'}}
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>リセット</span>
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {([1, 2, 3] as const).map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => onChange({...printSettings, columns: col})}
                    className="h-7 cursor-pointer rounded border text-xs font-medium transition-colors"
                    style={
                      printSettings.columns === col
                        ? {
                            borderColor: 'var(--accent)',
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--accent)',
                          }
                        : {
                            borderColor: 'var(--border-subtle)',
                            backgroundColor: 'var(--bg-canvas)',
                            color: 'var(--text-primary)',
                          }
                    }
                  >
                    {col}段
                  </button>
                ))}
              </div>
            </div>

            {/* Column gap */}
            <label
              className={`flex flex-col gap-1 transition-opacity ${
                printSettings.columns > 1 ? 'opacity-100' : 'opacity-45'
              }`}
            >
              <span className="flex items-center justify-between">
                <span style={{color: 'var(--text-secondary)'}}>段間の間隔</span>
                <span className="font-mono tabular-nums">{printSettings.columnGapMm}mm</span>
              </span>
              <input
                type="range"
                min={2}
                max={20}
                step={1}
                disabled={printSettings.columns === 1}
                value={printSettings.columnGapMm}
                onChange={(e) =>
                  onChange({...printSettings, columnGapMm: parseInt(e.target.value, 10)})
                }
                className="w-full accent-[var(--accent)] disabled:cursor-not-allowed"
              />
            </label>
          </div>
        )}

        {printNotice && (
          <div
            className="shrink-0 border-b px-4 py-2 text-xs"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            {printNotice}
          </div>
        )}

        {/* True-to-scale paper preview canvas (paper always forced to light mode) */}
        <div
          ref={canvasRef}
          className="min-h-0 flex-1 overflow-auto p-3 thin-scrollbar sm:p-6"
        >
          <div className="mx-auto flex flex-col items-center">
            <div
              className="relative"
              style={{
                width: `${Math.round(paperWidthPx * scale)}px`,
                height: `${Math.round(Math.max(paperHeightPx, paperMinHeightPx) * scale)}px`,
              }}
            >
              <div
                ref={paperRef}
                className={`print-light-scope rounded-sm border border-gray-300 bg-white shadow-lg ${
                  printSettings.wrapLines ? 'overflow-hidden' : 'overflow-x-auto'
                }`}
                style={{
                  width: `${paperWidthPx}px`,
                  minHeight: `${paperMinHeightPx}px`,
                  padding: `${paperMarginTopPx}px ${paperMarginRightPx}px ${paperMarginBottomPx}px ${paperMarginLeftPx}px`,
                  transform: `scale(${scale})`,
                  transformOrigin: 'top left',
                }}
              >
                {renderPaperBody(false)}
              </div>
            </div>

            <p className="mt-3 max-w-lg text-center text-xs leading-relaxed tabular-nums" style={{color: 'var(--text-muted)'}}>
              {printSettings.paperSize}（{printSettings.orientation === 'portrait' ? '縦' : '横'}）実寸比率で縮小表示（{Math.round(scale * 100)}%）· 推定 約 {estimatedPages} ページ
              <br />
              実際の印刷ではライトモード（白背景）・指定サイズ（<strong>{printSettings.fontSizePt}pt</strong> / {marginSummary} / {printSettings.columns}段）で印刷されます。
            </p>
          </div>
        </div>
      </div>

      {/* Hidden portal rendered strictly for @media print */}
      {portalEl && createPortal(renderPaperBody(true), portalEl)}
    </>
  );
};
