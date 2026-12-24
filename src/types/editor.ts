export type LanguageId =
  | 'plaintext'
  | 'markdown'
  | 'html'
  | 'css'
  | 'javascript'
  | 'typescript'
  | 'php'
  | 'xml'
  | 'json'
  | 'c'
  | 'cpp'
  | 'csharp'
  | 'java'
  | 'python'
  | 'ruby'
  | 'perl'
  | 'vb'
  | 'vbscript'
  | 'batch'
  | 'powershell'
  | 'sql'
  | 'ini'
  | 'tex';

export type FileEncoding = 'UTF-8' | 'UTF-8-BOM' | 'Shift_JIS' | 'EUC-JP' | 'UTF-16LE';

export type LineEnding = 'LF' | 'CRLF' | 'CR';

export type EditorTheme = 'light' | 'dark' | 'sepia';

export type ThemePreference = 'system' | EditorTheme;

export type ViewMode = 'editor' | 'split' | 'preview';

export interface FontOption {
  id: string;
  label: string;
  family: string;
  kind: 'mono' | 'sans' | 'serif';
}

export interface CustomFontMeta {
  id: string;
  name: string;
  fileName: string;
  cssFamily: string;
  mimeType: string;
  format: 'truetype' | 'opentype' | 'woff' | 'woff2';
  addedAt: number;
}

export const FONT_OPTIONS: FontOption[] = [
  {
    id: 'jetbrains-mono',
    label: 'JetBrains Mono + BIZ UDゴシック',
    family: '"JetBrains Mono", "BIZ UDGothic", ui-monospace, monospace',
    kind: 'mono',
  },
  {
    id: 'biz-udgothic',
    label: 'BIZ UDゴシック（等幅）',
    family: '"BIZ UDGothic", "JetBrains Mono", ui-monospace, monospace',
    kind: 'mono',
  },
  {
    id: 'system-mono',
    label: 'システム等幅',
    family: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
    kind: 'mono',
  },
  {
    id: 'ibm-plex-jp',
    label: 'IBM Plex Sans JP（ゴシック）',
    family: '"IBM Plex Sans JP", "Noto Sans JP", system-ui, sans-serif',
    kind: 'sans',
  },
  {
    id: 'biz-udmincho',
    label: 'BIZ UD明朝（セリフ）',
    family: '"BIZ UDMincho", "Hiragino Mincho ProN", "Yu Mincho", serif',
    kind: 'serif',
  },
];

export interface EditorSettings {
  theme: ThemePreference;
  fontId: string;
  fontSize: number;
  lineHeight: number;
  tabSize: number;
  wordWrap: boolean;
  showLineNumbers: boolean;
  showTabs: boolean;
  showNewlines: boolean;
  showSpaces: boolean;
  showRuler: boolean;
  showColGuide: boolean;
  colGuideWidth: number;
  autoIndent: boolean;
  highlightActiveLine: boolean;
  showQuickBar: boolean;
  readOnly: boolean;
  keepAwake: boolean;
  selectionColor: string;
}

export interface EditorDocument {
  id: string;
  name: string;
  content: string;
  savedContent: string;
  language: LanguageId;
  encoding: FileEncoding;
  lineEnding: LineEnding;
  updatedAt: number;
  isUntitled?: boolean;
  fileUri?: string;
}

export interface DocViewState {
  cursorFrom: number;
  cursorTo: number;
  scrollTop: number;
  scrollLeft: number;
}

export interface SessionSnapshot {
  viewMode: ViewMode;
  splitRatio: number;
  docStates: Record<string, DocViewState>;
}

export interface PrintSettings {
  paperSize: 'A4' | 'B5' | 'Letter';
  orientation: 'portrait' | 'landscape';
  wrapLines: boolean;
  showLineNumbers: boolean;
  colorSyntax: boolean;
  showHeader: boolean;
  fontSizePt: number;
  fontId: string;
  mode: 'source' | 'rendered';
  marginTopMm: number;
  marginRightMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  lineHeight: number;
  letterSpacingEm: number;
  columns: 1 | 2 | 3;
  columnGapMm: number;
}

export interface CursorStats {
  line: number;
  col: number;
  totalLines: number;
  chars: number;
  charsNoSpace: number;
  words: number;
  selectedChars: number;
  bytes: number;
}

export const DEFAULT_SETTINGS: EditorSettings = {
  theme: 'system',
  fontId: 'jetbrains-mono',
  fontSize: 14,
  lineHeight: 1.6,
  tabSize: 4,
  wordWrap: true,
  showLineNumbers: true,
  showTabs: false,
  showNewlines: false,
  showSpaces: false,
  showRuler: true,
  showColGuide: false,
  colGuideWidth: 80,
  autoIndent: true,
  highlightActiveLine: true,
  showQuickBar: true,
  readOnly: false,
  keepAwake: false,
  selectionColor: '',
};

export const DEFAULT_PRINT_SETTINGS: PrintSettings = {
  paperSize: 'A4',
  orientation: 'portrait',
  wrapLines: true,
  showLineNumbers: false,
  colorSyntax: true,
  showHeader: false,
  fontSizePt: 10.5,
  fontId: 'editor',
  mode: 'source',
  marginTopMm: 20,
  marginRightMm: 20,
  marginBottomMm: 20,
  marginLeftMm: 20,
  lineHeight: 1.55,
  letterSpacingEm: 0,
  columns: 1,
  columnGapMm: 8,
};
