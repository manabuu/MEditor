import {
  APP_VERSION,
  DEFAULT_PRINT_SETTINGS,
  DEFAULT_SETTINGS,
  FONT_OPTIONS,
  type CustomFontMeta,
  type EditorSettings,
  type IndentStyle,
  type PrintSettings,
  type QuickMdItem,
  type QuickMdKind,
  type ThemePreference,
} from '../types/editor';

export interface SettingsBackupPayload {
  app: 'MEditor';
  formatVersion: 1;
  appVersion: string;
  exportedAt: string;
  settings: EditorSettings;
  printSettings: PrintSettings;
}

const VALID_THEMES = new Set<ThemePreference>(['system', 'light', 'dark', 'sepia']);
const VALID_MD_KINDS = new Set<QuickMdKind>(['insert', 'wrap', 'prefix']);
const VALID_PAPER_SIZES = new Set<PrintSettings['paperSize']>(['A4', 'B5', 'Letter']);
const VALID_ORIENTATIONS = new Set<PrintSettings['orientation']>(['portrait', 'landscape']);
const VALID_PRINT_MODES = new Set<PrintSettings['mode']>(['source', 'rendered']);
const VALID_COLUMNS = new Set<PrintSettings['columns']>([1, 2, 3]);

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function sanitizeQuickMdItem(item: unknown, index: number): QuickMdItem | null {
  if (!item || typeof item !== 'object') return null;
  const raw = item as Record<string, unknown>;
  const label = typeof raw.label === 'string' ? raw.label : '';
  const value = typeof raw.value === 'string' ? raw.value : '';
  const kind = typeof raw.kind === 'string' && VALID_MD_KINDS.has(raw.kind as QuickMdKind)
    ? (raw.kind as QuickMdKind)
    : null;
  if (!label || !kind) return null;
  const id = typeof raw.id === 'string' && raw.id ? raw.id : `md-custom-${Date.now()}-${index}`;
  const result: QuickMdItem = {id, label, kind, value};
  if (typeof raw.suffix === 'string') result.suffix = raw.suffix;
  if (typeof raw.placeholder === 'string') result.placeholder = raw.placeholder;
  if (typeof raw.icon === 'string' && raw.icon) result.icon = raw.icon;
  return result;
}

function isFontAvailable(fontId: string, customFonts: CustomFontMeta[], allowEditor = false): boolean {
  if (allowEditor && fontId === 'editor') return true;
  if (FONT_OPTIONS.some((f) => f.id === fontId)) return true;
  return customFonts.some((f) => f.id === fontId);
}

export function sanitizeEditorSettings(
  raw: unknown,
  customFonts?: CustomFontMeta[]
): {settings: EditorSettings; fallbackFontUsed: boolean} {
  if (!raw || typeof raw !== 'object') {
    return {settings: DEFAULT_SETTINGS, fallbackFontUsed: false};
  }
  const p = raw as Record<string, unknown>;
  const theme: ThemePreference =
    typeof p.theme === 'string' && VALID_THEMES.has(p.theme as ThemePreference)
      ? (p.theme as ThemePreference)
      : DEFAULT_SETTINGS.theme;

  let fontId = typeof p.fontId === 'string' && p.fontId ? p.fontId : DEFAULT_SETTINGS.fontId;
  let fallbackFontUsed = false;
  if (customFonts && !isFontAvailable(fontId, customFonts, false)) {
    fontId = DEFAULT_SETTINGS.fontId;
    fallbackFontUsed = true;
  }

  const indentStyle: IndentStyle = p.indentStyle === 'space' ? 'space' : 'tab';
  const selectionColor =
    typeof p.selectionColor === 'string' &&
    (p.selectionColor === '' || /^#[0-9a-fA-F]{6}$/.test(p.selectionColor.trim()))
      ? p.selectionColor.trim()
      : DEFAULT_SETTINGS.selectionColor;

  const quickSymbols = Array.isArray(p.quickSymbols)
    ? p.quickSymbols.filter((s): s is string => typeof s === 'string' && s.length > 0)
    : DEFAULT_SETTINGS.quickSymbols;

  const quickMdItems = Array.isArray(p.quickMdItems)
    ? p.quickMdItems
        .map((item, idx) => sanitizeQuickMdItem(item, idx))
        .filter((item): item is QuickMdItem => item !== null)
    : DEFAULT_SETTINGS.quickMdItems;

  return {
    settings: {
      theme,
      fontId,
      fontSize: Math.round(clampNumber(p.fontSize, 10, 28, DEFAULT_SETTINGS.fontSize)),
      lineHeight: clampNumber(p.lineHeight, 1.0, 3.0, DEFAULT_SETTINGS.lineHeight),
      tabSize: Math.round(clampNumber(p.tabSize, 1, 16, DEFAULT_SETTINGS.tabSize)),
      indentStyle,
      wordWrap: typeof p.wordWrap === 'boolean' ? p.wordWrap : DEFAULT_SETTINGS.wordWrap,
      showLineNumbers:
        typeof p.showLineNumbers === 'boolean' ? p.showLineNumbers : DEFAULT_SETTINGS.showLineNumbers,
      showTabs: typeof p.showTabs === 'boolean' ? p.showTabs : DEFAULT_SETTINGS.showTabs,
      showNewlines: typeof p.showNewlines === 'boolean' ? p.showNewlines : DEFAULT_SETTINGS.showNewlines,
      showSpaces: typeof p.showSpaces === 'boolean' ? p.showSpaces : DEFAULT_SETTINGS.showSpaces,
      showRuler: typeof p.showRuler === 'boolean' ? p.showRuler : DEFAULT_SETTINGS.showRuler,
      showColGuide: typeof p.showColGuide === 'boolean' ? p.showColGuide : DEFAULT_SETTINGS.showColGuide,
      colGuideWidth: Math.round(
        clampNumber(p.colGuideWidth, 20, 240, DEFAULT_SETTINGS.colGuideWidth)
      ),
      autoIndent: typeof p.autoIndent === 'boolean' ? p.autoIndent : DEFAULT_SETTINGS.autoIndent,
      highlightActiveLine:
        typeof p.highlightActiveLine === 'boolean'
          ? p.highlightActiveLine
          : DEFAULT_SETTINGS.highlightActiveLine,
      showQuickBar: typeof p.showQuickBar === 'boolean' ? p.showQuickBar : DEFAULT_SETTINGS.showQuickBar,
      syncMarkdownScroll:
        typeof p.syncMarkdownScroll === 'boolean'
          ? p.syncMarkdownScroll
          : DEFAULT_SETTINGS.syncMarkdownScroll,
      readOnly: typeof p.readOnly === 'boolean' ? p.readOnly : DEFAULT_SETTINGS.readOnly,
      keepAwake: typeof p.keepAwake === 'boolean' ? p.keepAwake : DEFAULT_SETTINGS.keepAwake,
      selectionColor,
      quickSymbols,
      quickMdItems,
    },
    fallbackFontUsed,
  };
}

export function sanitizePrintSettings(
  raw: unknown,
  customFonts?: CustomFontMeta[]
): {printSettings: PrintSettings; fallbackFontUsed: boolean} {
  if (!raw || typeof raw !== 'object') {
    return {printSettings: DEFAULT_PRINT_SETTINGS, fallbackFontUsed: false};
  }
  const p = raw as Record<string, unknown>;
  const legacy = typeof p.marginMm === 'number' && Number.isFinite(p.marginMm) ? p.marginMm : undefined;

  let fontId = typeof p.fontId === 'string' && p.fontId ? p.fontId : DEFAULT_PRINT_SETTINGS.fontId;
  let fallbackFontUsed = false;
  if (customFonts && !isFontAvailable(fontId, customFonts, true)) {
    fontId = DEFAULT_PRINT_SETTINGS.fontId;
    fallbackFontUsed = true;
  }

  return {
    printSettings: {
      paperSize:
        typeof p.paperSize === 'string' && VALID_PAPER_SIZES.has(p.paperSize as PrintSettings['paperSize'])
          ? (p.paperSize as PrintSettings['paperSize'])
          : DEFAULT_PRINT_SETTINGS.paperSize,
      orientation:
        typeof p.orientation === 'string' &&
        VALID_ORIENTATIONS.has(p.orientation as PrintSettings['orientation'])
          ? (p.orientation as PrintSettings['orientation'])
          : DEFAULT_PRINT_SETTINGS.orientation,
      wrapLines: typeof p.wrapLines === 'boolean' ? p.wrapLines : DEFAULT_PRINT_SETTINGS.wrapLines,
      showLineNumbers:
        typeof p.showLineNumbers === 'boolean'
          ? p.showLineNumbers
          : DEFAULT_PRINT_SETTINGS.showLineNumbers,
      colorSyntax:
        typeof p.colorSyntax === 'boolean' ? p.colorSyntax : DEFAULT_PRINT_SETTINGS.colorSyntax,
      showHeader: typeof p.showHeader === 'boolean' ? p.showHeader : DEFAULT_PRINT_SETTINGS.showHeader,
      fontSizePt: clampNumber(p.fontSizePt, 5, 36, DEFAULT_PRINT_SETTINGS.fontSizePt),
      fontId,
      mode:
        typeof p.mode === 'string' && VALID_PRINT_MODES.has(p.mode as PrintSettings['mode'])
          ? (p.mode as PrintSettings['mode'])
          : DEFAULT_PRINT_SETTINGS.mode,
      marginTopMm: clampNumber(
        p.marginTopMm ?? legacy,
        0,
        60,
        DEFAULT_PRINT_SETTINGS.marginTopMm
      ),
      marginRightMm: clampNumber(
        p.marginRightMm ?? legacy,
        0,
        60,
        DEFAULT_PRINT_SETTINGS.marginRightMm
      ),
      marginBottomMm: clampNumber(
        p.marginBottomMm ?? legacy,
        0,
        60,
        DEFAULT_PRINT_SETTINGS.marginBottomMm
      ),
      marginLeftMm: clampNumber(
        p.marginLeftMm ?? legacy,
        0,
        60,
        DEFAULT_PRINT_SETTINGS.marginLeftMm
      ),
      lineHeight: clampNumber(p.lineHeight, 1.0, 3.0, DEFAULT_PRINT_SETTINGS.lineHeight),
      letterSpacingEm: clampNumber(
        p.letterSpacingEm,
        -0.1,
        0.5,
        DEFAULT_PRINT_SETTINGS.letterSpacingEm
      ),
      columns:
        typeof p.columns === 'number' && VALID_COLUMNS.has(p.columns as PrintSettings['columns'])
          ? (p.columns as PrintSettings['columns'])
          : DEFAULT_PRINT_SETTINGS.columns,
      columnGapMm: clampNumber(p.columnGapMm, 0, 40, DEFAULT_PRINT_SETTINGS.columnGapMm),
    },
    fallbackFontUsed,
  };
}

export function buildSettingsBackupJson(
  settings: EditorSettings,
  printSettings: PrintSettings
): string {
  const payload: SettingsBackupPayload = {
    app: 'MEditor',
    formatVersion: 1,
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    settings,
    printSettings,
  };
  return JSON.stringify(payload, null, 2);
}

export interface ParsedSettingsBackup {
  ok: true;
  settings: EditorSettings;
  printSettings?: PrintSettings;
  fallbackFontUsed: boolean;
}

export function parseSettingsBackupJson(
  text: string,
  customFonts: CustomFontMeta[]
): ParsedSettingsBackup | {ok: false; error: string} {
  let parsed: unknown;
  try {
    const cleaned = text.replace(/^\uFEFF/, '');
    parsed = JSON.parse(cleaned);
  } catch {
    return {ok: false, error: 'JSONファイルの形式が正しくありません'};
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {ok: false, error: '設定ファイルの形式が正しくありません'};
  }

  const obj = parsed as Record<string, unknown>;

  if (obj.settings && typeof obj.settings === 'object' && !Array.isArray(obj.settings)) {
    const sRes = sanitizeEditorSettings(obj.settings, customFonts);
    const pRes =
      obj.printSettings && typeof obj.printSettings === 'object' && !Array.isArray(obj.printSettings)
        ? sanitizePrintSettings(obj.printSettings, customFonts)
        : undefined;
    return {
      ok: true,
      settings: sRes.settings,
      printSettings: pRes?.printSettings,
      fallbackFontUsed: sRes.fallbackFontUsed || !!pRes?.fallbackFontUsed,
    };
  }

  // Allow plain EditorSettings JSON object if it contains recognized keys
  const recognizedKeys = ['theme', 'fontId', 'fontSize', 'indentStyle', 'quickSymbols', 'quickMdItems'];
  if (recognizedKeys.some((k) => k in obj)) {
    const sRes = sanitizeEditorSettings(obj, customFonts);
    return {
      ok: true,
      settings: sRes.settings,
      fallbackFontUsed: sRes.fallbackFontUsed,
    };
  }

  return {ok: false, error: 'MEditorの設定データが見つかりませんでした'};
}
