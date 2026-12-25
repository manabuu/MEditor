import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  FilePlus2,
  FolderOpen,
  Lock,
  Printer,
  Save,
  SaveAll,
  Search,
  Settings2,
  WrapText,
  X,
} from 'lucide-react';
import {
  DEFAULT_PRINT_SETTINGS,
  DEFAULT_SETTINGS,
  type CursorStats,
  type CustomFontMeta,
  type DocViewState,
  type EditorDocument,
  type EditorSettings,
  type EditorTheme,
  type FileEncoding,
  type LanguageId,
  type LineEnding,
  type PrintSettings,
  type SessionSnapshot,
  type ViewMode,
} from './types/editor';
import {createStarterDocuments, SAMPLES_VERSION} from './lib/samples';
import {
  addCustomFont,
  listCustomFonts,
  removeCustomFont,
  resolveFontFamily,
} from './lib/customFonts';
import {
  decodeBytes,
  detectEncoding,
  detectLineEnding,
  encodeString,
  formatBytes,
  normalizeLineEndings,
} from './lib/encoding';
import {detectLanguageFromFilename, getLanguageMeta} from './lib/languages';
import {
  deduplicateLines,
  formatJsonText,
  getCurrentTimestamp,
  sortLines,
  toFullWidth,
  toHalfWidth,
  trimTrailingSpaces,
} from './lib/textUtils';
import {usePWAInstall} from './lib/usePWAInstall';
import {
  androidConsumePendingFiles,
  androidOpenFile,
  androidSaveNewFile,
  androidWriteFile,
  base64ToBytes,
  hasAndroidFiles,
  hexToSelectionRgba,
} from './lib/androidBridge';
import {
  buildSettingsBackupJson,
  parseSettingsBackupJson,
  sanitizeEditorSettings,
  sanitizePrintSettings,
} from './lib/settingsTransfer';
import {CodeEditor, type CodeEditorHandle, type FindOptions} from './components/CodeEditor';
import {FindReplaceBar} from './components/FindReplaceBar';
import {QuickBar} from './components/QuickBar';
import {PreviewPane, type PreviewPaneHandle} from './components/PreviewPane';
import {PrintPreviewModal} from './components/PrintPreviewModal';
import {SettingsDrawer} from './components/SettingsDrawer';
import {SaveAsModal} from './components/SaveAsModal';
import {EncodingModal} from './components/EncodingModal';
import {UnsavedChangesModal} from './components/UnsavedChangesModal';

const STORAGE_DOCS_KEY = 'fudeedit.docs.v1';
const STORAGE_ACTIVE_KEY = 'fudeedit.active.v1';
const STORAGE_SESSION_KEY = 'fudeedit.session.v1';
const STORAGE_SETTINGS_KEY = 'fudeedit.settings.v1';
const STORAGE_PRINT_KEY = 'fudeedit.print.v2';
const STORAGE_SAMPLES_VERSION_KEY = 'fudeedit.samplesVersion.v1';

interface FileSystemWritable {
  write: (data: Blob | Uint8Array | string) => Promise<void>;
  close: () => Promise<void>;
}
interface FileHandleLike {
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<FileSystemWritable>;
}
interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

function isEmptyUntitledDoc(doc: EditorDocument): boolean {
  if (doc.content !== '' || doc.savedContent !== '') return false;
  if (doc.isUntitled === true) return true;
  if (doc.isUntitled === false) return false;
  return /^untitled(?:-\d+)?\.txt$/i.test(doc.name);
}

function createEmptyUntitledDoc(): EditorDocument {
  return {
    id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: 'untitled.txt',
    content: '',
    savedContent: '',
    language: 'plaintext',
    encoding: 'UTF-8',
    lineEnding: 'CRLF',
    updatedAt: Date.now(),
    isUntitled: true,
  };
}

function getDefaultViewMode(): ViewMode {
  if (typeof window === 'undefined') return 'split';
  return window.innerWidth >= 820 ? 'split' : 'editor';
}

function loadInitialSession(): SessionSnapshot {
  const fallback: SessionSnapshot = {
    viewMode: getDefaultViewMode(),
    splitRatio: 0.5,
    splitSwapped: false,
    docStates: {},
  };
  try {
    const raw = localStorage.getItem(STORAGE_SESSION_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SessionSnapshot>;
    const validViewMode: ViewMode =
      parsed.viewMode === 'editor' || parsed.viewMode === 'split' || parsed.viewMode === 'preview'
        ? parsed.viewMode
        : fallback.viewMode;
    const rawRatio = typeof parsed.splitRatio === 'number' ? parsed.splitRatio : fallback.splitRatio;
    const splitRatio = Math.max(0.22, Math.min(0.78, Number.isFinite(rawRatio) ? rawRatio : 0.5));
    const docStates: Record<string, DocViewState> = {};
    if (parsed.docStates && typeof parsed.docStates === 'object') {
      for (const [id, st] of Object.entries(parsed.docStates)) {
        if (
          st &&
          typeof st.cursorFrom === 'number' &&
          typeof st.cursorTo === 'number' &&
          typeof st.scrollTop === 'number' &&
          typeof st.scrollLeft === 'number'
        ) {
          docStates[id] = {
            cursorFrom: Math.max(0, Math.floor(st.cursorFrom)),
            cursorTo: Math.max(0, Math.floor(st.cursorTo)),
            scrollTop: Math.max(0, st.scrollTop),
            scrollLeft: Math.max(0, st.scrollLeft),
          };
        }
      }
    }
    const splitSwapped = parsed.splitSwapped === true;
    return {viewMode: validViewMode, splitRatio, splitSwapped, docStates};
  } catch {
    return fallback;
  }
}

function loadInitialAppState(): {
  docs: EditorDocument[];
  activeId: string;
  session: SessionSnapshot;
} {
  const session = loadInitialSession();
  let docs: EditorDocument[] | null = null;

  try {
    const raw = localStorage.getItem(STORAGE_DOCS_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        const savedVersion = Number(localStorage.getItem(STORAGE_SAMPLES_VERSION_KEY) ?? '1');
        const latestWelcome =
          savedVersion < SAMPLES_VERSION
            ? createStarterDocuments().find((d) => d.id === 'doc-welcome')
            : undefined;
        const normalized = (parsed as EditorDocument[]).map((d) =>
          latestWelcome && d.id === 'doc-welcome' && d.content === d.savedContent
            ? {
                ...d,
                content: latestWelcome.content,
                savedContent: latestWelcome.savedContent,
              }
            : d
        );
        const restorable = normalized.filter((d) => !isEmptyUntitledDoc(d));
        docs = restorable.length > 0 ? restorable : [createEmptyUntitledDoc()];
      }
    }
  } catch {
    // ignore storage errors
  }

  if (!docs) {
    docs = createStarterDocuments();
  }

  const savedActiveId = (() => {
    try {
      return localStorage.getItem(STORAGE_ACTIVE_KEY);
    } catch {
      return null;
    }
  })();
  const activeId =
    savedActiveId && docs.some((d) => d.id === savedActiveId) ? savedActiveId : docs[0].id;
  const activeDoc = docs.find((d) => d.id === activeId) ?? docs[0];
  const validViewMode: ViewMode =
    session.viewMode === 'preview' && activeDoc.language !== 'markdown'
      ? 'editor'
      : session.viewMode;

  const validIds = new Set(docs.map((d) => d.id));
  const prunedDocStates: Record<string, DocViewState> = {};
  for (const [id, st] of Object.entries(session.docStates)) {
    if (validIds.has(id)) prunedDocStates[id] = st;
  }

  return {
    docs,
    activeId,
    session: {
      ...session,
      viewMode: validViewMode,
      docStates: prunedDocStates,
    },
  };
}

function loadInitialSettings(): EditorSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (raw) {
      return sanitizeEditorSettings(JSON.parse(raw)).settings;
    }
  } catch {
    // ignore
  }
  return DEFAULT_SETTINGS;
}

function loadInitialPrintSettings(): PrintSettings {
  try {
    const raw = localStorage.getItem(STORAGE_PRINT_KEY);
    if (raw) {
      return sanitizePrintSettings(JSON.parse(raw)).printSettings;
    }
  } catch {
    // ignore
  }
  return DEFAULT_PRINT_SETTINGS;
}

function downloadBlob(bytes: Uint8Array, filename: string) {
  const safeCopy = new Uint8Array(bytes.byteLength);
  safeCopy.set(bytes);
  const blob = new Blob([safeCopy], {type: 'application/octet-stream'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export default function App() {
  const initialAppRef = useRef<ReturnType<typeof loadInitialAppState> | null>(null);
  if (!initialAppRef.current) {
    initialAppRef.current = loadInitialAppState();
  }
  const initialApp = initialAppRef.current;

  const [docs, setDocs] = useState<EditorDocument[]>(() => initialApp.docs);
  const [activeId, setActiveId] = useState<string>(() => initialApp.activeId);
  const [settings, setSettings] = useState<EditorSettings>(loadInitialSettings);
  const [printSettings, setPrintSettings] = useState<PrintSettings>(loadInitialPrintSettings);
  const [customFonts, setCustomFonts] = useState<CustomFontMeta[]>([]);
  const [systemDark, setSystemDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  // Orientation detection: landscape -> left/right split, portrait -> top/bottom split
  const [isLandscape, setIsLandscape] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.innerWidth >= window.innerHeight;
  });
  const [viewMode, setViewMode] = useState<ViewMode>(() => initialApp.session.viewMode);
  const [splitRatio, setSplitRatio] = useState<number>(() => initialApp.session.splitRatio);
  const [splitSwapped, setSplitSwapped] = useState<boolean>(() => initialApp.session.splitSwapped === true);

  // Editor state & modals
  const [showFind, setShowFind] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [findOpts, setFindOpts] = useState<FindOptions>({
    caseSensitive: false,
    regexp: false,
    wholeWord: false,
  });
  const [matchInfo, setMatchInfo] = useState({total: 0, current: 0});

  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showSaveAs, setShowSaveAs] = useState(false);
  const [showEncoding, setShowEncoding] = useState(false);
  const [showFileMenu, setShowFileMenu] = useState(false);
  const [pendingCloseDocId, setPendingCloseDocId] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [stats, setStats] = useState<CursorStats>({
    line: 1,
    col: 1,
    totalLines: 1,
    chars: 0,
    charsNoSpace: 0,
    words: 0,
    selectedChars: 0,
    bytes: 0,
  });
  const [toast, setToast] = useState<string | null>(null);

  const editorRef = useRef<CodeEditorHandle | null>(null);
  const secondaryEditorRef = useRef<CodeEditorHandle | null>(null);
  const previewPaneRef = useRef<PreviewPaneHandle | null>(null);
  const activePaneRef = useRef<'primary' | 'secondary'>('primary');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const settingsImportInputRef = useRef<HTMLInputElement | null>(null);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const tabNavRef = useRef<HTMLElement | null>(null);
  const tabRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const fileHandlesRef = useRef<Map<string, FileHandleLike>>(new Map());
  const rawBytesRef = useRef<Map<string, Uint8Array>>(new Map());
  const toastTimerRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const viewStatesRef = useRef<Record<string, DocViewState>>(initialApp.session.docStates);
  const docsRef = useRef<EditorDocument[]>(docs);
  const activeIdRef = useRef<string>(activeId);
  const viewModeRef = useRef<ViewMode>(viewMode);
  const splitRatioRef = useRef<number>(splitRatio);
  const splitSwappedRef = useRef<boolean>(splitSwapped);
  docsRef.current = docs;
  activeIdRef.current = activeId;
  viewModeRef.current = viewMode;
  splitRatioRef.current = splitRatio;
  splitSwappedRef.current = splitSwapped;

  const pwa = usePWAInstall();

  const activeDoc = useMemo(
    () => docs.find((d) => d.id === activeId) ?? docs[0],
    [docs, activeId]
  );
  const isMarkdownDoc = activeDoc.language === 'markdown';

  const getActiveEditor = useCallback(() => {
    if (
      activePaneRef.current === 'secondary' &&
      viewMode === 'split' &&
      !isMarkdownDoc &&
      secondaryEditorRef.current
    ) {
      return secondaryEditorRef.current;
    }
    return editorRef.current;
  }, [viewMode, isMarkdownDoc]);

  // If switching away from a Markdown file while in preview-only mode, switch back to editor mode
  useEffect(() => {
    if (!isMarkdownDoc && viewMode === 'preview') {
      setViewMode('editor');
    }
    if (isMarkdownDoc || viewMode !== 'split') {
      activePaneRef.current = 'primary';
    }
  }, [isMarkdownDoc, viewMode]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  // Load user-imported local font files (.ttf/.otf/.woff/.woff2) from IndexedDB
  useEffect(() => {
    let mounted = true;
    listCustomFonts()
      .then((list) => {
        if (mounted) setCustomFonts(list);
      })
      .catch(() => {
        // ignore IndexedDB errors
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleAddCustomFont = useCallback(
    async (file: File) => {
      try {
        const added = await addCustomFont(file);
        setCustomFonts((prev) => [...prev, added]);
        setSettings((prev) => ({...prev, fontId: added.id}));
        showToast(`フォント「${added.name}」を追加・適用しました`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'フォントの読み込みに失敗しました';
        showToast(msg);
      }
    },
    [showToast]
  );

  const handleRemoveCustomFont = useCallback(
    async (id: string) => {
      const target = customFonts.find((f) => f.id === id);
      try {
        await removeCustomFont(id);
        setCustomFonts((prev) => prev.filter((f) => f.id !== id));
        setSettings((prev) => (prev.fontId === id ? {...prev, fontId: 'jetbrains-mono'} : prev));
        setPrintSettings((prev) => (prev.fontId === id ? {...prev, fontId: 'editor'} : prev));
        if (target) showToast(`フォント「${target.name}」を削除しました`);
      } catch {
        showToast('フォントの削除に失敗しました');
      }
    },
    [customFonts, showToast]
  );

  const applyImportedSettingsText = useCallback(
    (text: string) => {
      const parsed = parseSettingsBackupJson(text, customFonts);
      if (!parsed.ok) {
        showToast(parsed.error);
        return;
      }
      setSettings(parsed.settings);
      if (parsed.printSettings) {
        setPrintSettings(parsed.printSettings);
      }
      showToast(
        parsed.fallbackFontUsed
          ? '設定をインポートしました（未導入フォントは標準に変更）'
          : '設定をインポートしました'
      );
    },
    [customFonts, showToast]
  );

  const handleExportSettings = useCallback(async () => {
    const json = buildSettingsBackupJson(settings, printSettings);
    const bytes = new TextEncoder().encode(json);
    const filename = 'meditor-settings.json';

    if (hasAndroidFiles()) {
      const res = await androidSaveNewFile(filename, bytes);
      if (res.cancelled) return;
      if (res.ok) {
        showToast('設定をエクスポートしました');
      } else {
        showToast(res.error ? `エクスポート失敗: ${res.error}` : '設定のエクスポートに失敗しました');
      }
      return;
    }

    const savePicker = (
      window as unknown as {
        showSaveFilePicker?: (opts?: unknown) => Promise<FileHandleLike>;
      }
    ).showSaveFilePicker;

    if (typeof savePicker === 'function') {
      try {
        const handle = await savePicker({suggestedName: filename});
        const writable = await handle.createWritable();
        await writable.write(bytes);
        await writable.close();
        showToast('設定をエクスポートしました');
        return;
      } catch (err) {
        if ((err as {name?: string})?.name === 'AbortError') return;
      }
    }

    downloadBlob(bytes, filename);
    showToast('設定をエクスポートしました');
  }, [settings, printSettings, showToast]);

  const handleImportSettings = useCallback(async () => {
    if (hasAndroidFiles()) {
      const res = await androidOpenFile();
      if (res.cancelled) return;
      if (res.ok && res.base64 !== undefined) {
        const bytes = base64ToBytes(res.base64);
        const text = new TextDecoder('utf-8').decode(bytes);
        applyImportedSettingsText(text);
        return;
      }
      showToast(res.error ? `インポート失敗: ${res.error}` : '設定ファイルの読み込みに失敗しました');
      return;
    }
    settingsImportInputRef.current?.click();
  }, [applyImportedSettingsText, showToast]);

  const handleSettingsFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      applyImportedSettingsText(text);
    } catch {
      showToast('設定ファイルの読み込みに失敗しました');
    }
  };

  const editorFontFamily = useMemo(
    () => resolveFontFamily(settings.fontId, customFonts),
    [settings.fontId, customFonts]
  );

  const openPrintPreview = useCallback(() => {
    if (isMarkdownDoc) {
      const nextMode = viewMode === 'preview' ? 'rendered' : viewMode === 'editor' ? 'source' : printSettings.mode;
      if (nextMode !== printSettings.mode) {
        setPrintSettings((prev) => ({...prev, mode: nextMode}));
      }
    }
    setShowPrintPreview(true);
  }, [isMarkdownDoc, viewMode, printSettings.mode]);

  // Listen to OS dark mode changes in real time
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme: EditorTheme =
    settings.theme === 'system' ? (systemDark ? 'dark' : 'light') : settings.theme;

  // Apply theme class to document.documentElement and sync browser / Android system bars
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'sepia');
    if (resolvedTheme === 'dark') root.classList.add('dark');
    if (resolvedTheme === 'sepia') root.classList.add('sepia');

    const bgHex =
      resolvedTheme === 'dark' ? '#14181f' : resolvedTheme === 'sepia' ? '#ebe3d3' : '#ffffff';
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
      m.setAttribute('content', bgHex);
    });
    const androidSys = (
      window as unknown as {
        AndroidSystem?: {setTheme: (isDark: boolean, bgHex: string) => void};
      }
    ).AndroidSystem;
    if (androidSys && typeof androidSys.setTheme === 'function') {
      try {
        androidSys.setTheme(resolvedTheme === 'dark', bgHex);
      } catch {
        // ignore
      }
    }
  }, [resolvedTheme]);

  // Apply custom selection background color (or restore theme default)
  useEffect(() => {
    const root = document.documentElement;
    if (settings.selectionColor) {
      root.style.setProperty(
        '--editor-selection',
        hexToSelectionRgba(settings.selectionColor, resolvedTheme === 'dark')
      );
    } else {
      root.style.removeProperty('--editor-selection');
    }
  }, [settings.selectionColor, resolvedTheme]);

  // Ensure the active tab (including its right-side close button) is fully visible when switching
  useEffect(() => {
    const nav = tabNavRef.current;
    const tabEl = tabRefs.current.get(activeId);
    if (!nav || !tabEl) return;
    const navRect = nav.getBoundingClientRect();
    const tabRect = tabEl.getBoundingClientRect();
    const margin = 8;
    if (tabRect.right + margin > navRect.right) {
      nav.scrollBy({left: tabRect.right + margin - navRect.right, behavior: 'smooth'});
    } else if (tabRect.left - margin < navRect.left) {
      nav.scrollBy({left: tabRect.left - margin - navRect.left, behavior: 'smooth'});
    }
  }, [activeId, docs.length]);

  const getInitialViewState = useCallback((docId: string) => viewStatesRef.current[docId], []);

  const handleViewStateChange = useCallback((docId: string, state: DocViewState) => {
    viewStatesRef.current[docId] = state;
  }, []);

  const persistSessionNow = useCallback(() => {
    const currentActiveId = activeIdRef.current;
    if (currentActiveId && editorRef.current) {
      viewStatesRef.current[currentActiveId] = editorRef.current.getViewSnapshot();
    }

    const docsToSave = docsRef.current.filter((d) => !isEmptyUntitledDoc(d));
    const activeToSave = docsToSave.some((d) => d.id === currentActiveId)
      ? currentActiveId
      : docsToSave[0]?.id ?? '';

    const validIds = new Set(docsToSave.map((d) => d.id));
    const prunedDocStates: Record<string, DocViewState> = {};
    for (const [id, st] of Object.entries(viewStatesRef.current)) {
      if (validIds.has(id)) prunedDocStates[id] = st;
    }

    try {
      localStorage.setItem(STORAGE_DOCS_KEY, JSON.stringify(docsToSave));
      localStorage.setItem(STORAGE_ACTIVE_KEY, activeToSave);
      localStorage.setItem(STORAGE_SAMPLES_VERSION_KEY, String(SAMPLES_VERSION));
      const snapshot: SessionSnapshot = {
        viewMode: viewModeRef.current,
        splitRatio: splitRatioRef.current,
        splitSwapped: splitSwappedRef.current,
        docStates: prunedDocStates,
      };
      localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(snapshot));
    } catch {
      // quota exceeded fallback
    }
  }, []);

  // Persist docs & session state cleanly in localStorage (debounced + immediate flush on exit)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      persistSessionNow();
    }, 300);
    return () => window.clearTimeout(timer);
  }, [docs, activeId, viewMode, splitRatio, splitSwapped, persistSessionNow]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') persistSessionNow();
    };
    window.addEventListener('pagehide', persistSessionNow);
    window.addEventListener('beforeunload', persistSessionNow);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', persistSessionNow);
      window.removeEventListener('beforeunload', persistSessionNow);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [persistSessionNow]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PRINT_KEY, JSON.stringify(printSettings));
    } catch {
      // ignore
    }
  }, [printSettings]);

  // Track orientation changes in real time (ignore soft keyboard height shrink while typing)
  useEffect(() => {
    let lastWidth = window.innerWidth;
    const updateOrientation = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const activeEl = document.activeElement as HTMLElement | null;
      const isEditing =
        !!activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.isContentEditable);
      // When the soft keyboard opens on a portrait phone, height drops while width stays constant.
      if (isEditing && Math.abs(w - lastWidth) < 40) {
        return;
      }
      lastWidth = w;
      setIsLandscape(w >= h);
    };
    const onOrientationChange = () => {
      window.setTimeout(() => {
        lastWidth = window.innerWidth;
        setIsLandscape(window.innerWidth >= window.innerHeight);
      }, 80);
    };
    updateOrientation();
    window.addEventListener('resize', updateOrientation);
    window.addEventListener('orientationchange', onOrientationChange);
    return () => {
      window.removeEventListener('resize', updateOrientation);
      window.removeEventListener('orientationchange', onOrientationChange);
    };
  }, []);

  // Close file menu when clicking outside
  useEffect(() => {
    if (!showFileMenu) return;
    const onClick = () => setShowFileMenu(false);
    window.addEventListener('click', onClick);
    return () => window.removeEventListener('click', onClick);
  }, [showFileMenu]);

  // Screen Wake Lock support
  const wakeLockSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  useEffect(() => {
    let active = true;
    const syncWakeLock = async () => {
      if (!wakeLockSupported) return;
      try {
        if (settings.keepAwake && !wakeLockRef.current) {
          const sentinel = await (
            navigator as unknown as {wakeLock: {request: (type: 'screen') => Promise<WakeLockSentinelLike>}}
          ).wakeLock.request('screen');
          if (active) wakeLockRef.current = sentinel;
          else await sentinel.release();
        } else if (!settings.keepAwake && wakeLockRef.current) {
          await wakeLockRef.current.release();
          wakeLockRef.current = null;
        }
      } catch {
        // user gesture or visibility denied
      }
    };
    syncWakeLock();
    return () => {
      active = false;
    };
  }, [settings.keepAwake, wakeLockSupported]);

  // Sync search bar query into CodeMirror
  useEffect(() => {
    if (!showFind) return;
    const primaryInfo = editorRef.current?.updateSearch(findQuery, replaceQuery, findOpts);
    const secondaryInfo = secondaryEditorRef.current?.updateSearch(
      findQuery,
      replaceQuery,
      findOpts
    );
    const info =
      activePaneRef.current === 'secondary' && secondaryInfo ? secondaryInfo : primaryInfo;
    if (info) setMatchInfo(info);
  }, [showFind, findQuery, replaceQuery, findOpts, activeId, viewMode]);

  const updateActiveDoc = useCallback(
    (patch: Partial<EditorDocument>) => {
      setDocs((prev) =>
        prev.map((d) => (d.id === activeId ? {...d, ...patch, updatedAt: Date.now()} : d))
      );
    },
    [activeId]
  );

  const handleUpdateSettings = useCallback((patch: Partial<EditorSettings>) => {
    setSettings((prev) => ({...prev, ...patch}));
  }, []);

  // Open file helpers
  const loadFileBytesIntoTab = useCallback(
    (name: string, bytes: Uint8Array, handle?: FileHandleLike, fileUri?: string) => {
      const detectedEnc = detectEncoding(bytes);
      const rawText = decodeBytes(bytes, detectedEnc);
      const detectedEol = detectLineEnding(rawText);
      const normalized = normalizeLineEndings(rawText);
      const lang = detectLanguageFromFilename(name);
      const newId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newDoc: EditorDocument = {
        id: newId,
        name,
        content: normalized,
        savedContent: normalized,
        language: lang,
        encoding: detectedEnc,
        lineEnding: detectedEol,
        updatedAt: Date.now(),
        isUntitled: false,
        ...(fileUri ? {fileUri} : {}),
      };
      rawBytesRef.current.set(newId, bytes);
      if (handle) fileHandlesRef.current.set(newId, handle);
      setDocs((prev) => [...prev, newDoc]);
      setActiveId(newId);
      if (lang === 'markdown' && window.innerWidth >= 820) {
        setViewMode('split');
      }
      showToast(`「${name}」を開きました (${detectedEnc} / ${detectedEol})`);
    },
    [showToast]
  );

  // Open files passed from Android file managers ("Open with MEditor" / Share)
  useEffect(() => {
    const drainIncoming = () => {
      const items = androidConsumePendingFiles();
      for (const item of items) {
        if (!item.ok) {
          if (item.error) showToast(`外部ファイルを開けませんでした: ${item.error}`);
          continue;
        }
        if (item.uri) {
          const existing = docsRef.current.find((d) => d.fileUri === item.uri);
          if (existing) {
            setActiveId(existing.id);
            showToast(`「${existing.name}」を表示しました`);
            continue;
          }
        }
        if (item.base64 !== undefined) {
          const bytes = base64ToBytes(item.base64);
          loadFileBytesIntoTab(item.name || 'untitled.txt', bytes, undefined, item.uri);
        } else if (item.text !== undefined) {
          const newId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const normalized = normalizeLineEndings(item.text);
          const name = item.name || 'shared.txt';
          const newDoc: EditorDocument = {
            id: newId,
            name,
            content: normalized,
            savedContent: normalized,
            language: detectLanguageFromFilename(name),
            encoding: 'UTF-8',
            lineEnding: 'CRLF',
            updatedAt: Date.now(),
            isUntitled: true,
          };
          setDocs((prev) => [...prev, newDoc]);
          setActiveId(newId);
          showToast(`共有テキストを「${name}」で開きました`);
        }
      }
    };

    drainIncoming();
    const retryTimer = window.setTimeout(drainIncoming, 400);
    window.addEventListener('android-open-intent', drainIncoming);
    return () => {
      window.clearTimeout(retryTimer);
      window.removeEventListener('android-open-intent', drainIncoming);
    };
  }, [loadFileBytesIntoTab, showToast]);

  const handleOpenFile = useCallback(async () => {
    setShowFileMenu(false);

    if (hasAndroidFiles()) {
      const res = await androidOpenFile();
      if (res.cancelled) return;
      if (res.ok && res.base64 !== undefined) {
        const bytes = base64ToBytes(res.base64);
        loadFileBytesIntoTab(res.name || 'untitled.txt', bytes, undefined, res.uri);
        return;
      }
      showToast(res.error ? `ファイルを開けませんでした: ${res.error}` : 'ファイルを開けませんでした');
      return;
    }

    const picker = (
      window as unknown as {
        showOpenFilePicker?: (opts?: unknown) => Promise<FileHandleLike[]>;
      }
    ).showOpenFilePicker;

    if (typeof picker === 'function') {
      try {
        const [handle] = await picker({multiple: false});
        if (!handle) return;
        const file = await handle.getFile();
        const buf = await file.arrayBuffer();
        loadFileBytesIntoTab(file.name, new Uint8Array(buf), handle);
        return;
      } catch (err) {
        if ((err as {name?: string})?.name === 'AbortError') return;
        // fallback to input
      }
    }
    fileInputRef.current?.click();
  }, [loadFileBytesIntoTab, showToast]);

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    loadFileBytesIntoTab(file.name, new Uint8Array(buf));
    e.target.value = '';
  };

  // Drag & Drop open
  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    loadFileBytesIntoTab(file.name, new Uint8Array(buf));
  };

  // New file tab
  const handleNewFile = useCallback(() => {
    setShowFileMenu(false);
    const count = docs.length + 1;
    const newId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newDoc: EditorDocument = {
      id: newId,
      name: `untitled-${count}.txt`,
      content: '',
      savedContent: '',
      language: 'plaintext',
      encoding: 'UTF-8',
      lineEnding: 'CRLF',
      updatedAt: Date.now(),
      isUntitled: true,
    };
    setDocs((prev) => [...prev, newDoc]);
    setActiveId(newId);
    showToast('新規ファイルを作成しました');
  }, [docs.length, showToast]);

  // Restore closed starter sample documents (preserves existing edits)
  const handleRestoreSamples = useCallback(() => {
    setShowFileMenu(false);
    const starters = createStarterDocuments();
    const existingIds = new Set(docs.map((d) => d.id));
    const missing = starters.filter((s) => !existingIds.has(s.id));
    if (missing.length === 0) {
      showToast('サンプルファイルはすべて開いています');
      return;
    }
    setDocs((prev) => [...prev, ...missing]);
    setActiveId(missing[0].id);
    showToast(`サンプルを復元しました: ${missing.map((m) => m.name).join(', ')}`);
  }, [docs, showToast]);

  const updateDocById = useCallback((id: string, patch: Partial<EditorDocument>) => {
    setDocs((prev) =>
      prev.map((d) => (d.id === id ? {...d, ...patch, updatedAt: Date.now()} : d))
    );
  }, []);

  const closeDocById = useCallback(
    (id: string) => {
      fileHandlesRef.current.delete(id);
      rawBytesRef.current.delete(id);
      delete viewStatesRef.current[id];
      if (docs.length === 1) {
        const fresh = createEmptyUntitledDoc();
        setDocs([fresh]);
        setActiveId(fresh.id);
        return;
      }
      const idx = docs.findIndex((d) => d.id === id);
      const nextDocs = docs.filter((d) => d.id !== id);
      setDocs(nextDocs);
      if (id === activeId && nextDocs.length > 0) {
        setActiveId(nextDocs[Math.max(0, idx - 1)].id);
      }
    },
    [activeId, docs]
  );

  // Close tab (uses in-app Notepad-style dialog instead of window.confirm)
  const handleCloseTab = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const target = docs.find((d) => d.id === id);
    if (!target) return;
    if (target.content !== target.savedContent) {
      setPendingCloseDocId(id);
      return;
    }
    closeDocById(id);
  };

  // Save a specific document (returns false if user cancelled the OS save picker)
  const saveDoc = useCallback(
    async (doc: EditorDocument): Promise<boolean> => {
      const bytes = encodeString(doc.content, doc.encoding, doc.lineEnding);

      // Android native Storage Access Framework save (direct overwrite if fileUri exists, else picker)
      if (hasAndroidFiles()) {
        if (doc.fileUri) {
          const writeRes = androidWriteFile(doc.fileUri, bytes);
          if (writeRes.ok) {
            rawBytesRef.current.set(doc.id, bytes);
            updateDocById(doc.id, {savedContent: doc.content, isUntitled: false});
            showToast(`「${doc.name}」を上書き保存しました (${doc.encoding})`);
            return true;
          }
        }
        const saveRes = await androidSaveNewFile(doc.name, bytes);
        if (saveRes.cancelled) return false;
        if (saveRes.ok && saveRes.uri) {
          const savedName = saveRes.name || doc.name;
          rawBytesRef.current.set(doc.id, bytes);
          updateDocById(doc.id, {
            name: savedName,
            language: detectLanguageFromFilename(savedName),
            savedContent: doc.content,
            isUntitled: false,
            fileUri: saveRes.uri,
          });
          showToast(`「${savedName}」を保存しました (${doc.encoding})`);
          return true;
        }
        showToast(saveRes.error ? `保存に失敗しました: ${saveRes.error}` : '保存に失敗しました');
        return false;
      }

      const handle = fileHandlesRef.current.get(doc.id);

      if (handle) {
        try {
          const writable = await handle.createWritable();
          await writable.write(bytes);
          await writable.close();
          rawBytesRef.current.set(doc.id, bytes);
          updateDocById(doc.id, {savedContent: doc.content, isUntitled: false});
          showToast(`「${doc.name}」を上書き保存しました (${doc.encoding})`);
          return true;
        } catch {
          // permission denied or cancelled -> fall through to Save As picker/download
        }
      }

      const savePicker = (
        window as unknown as {
          showSaveFilePicker?: (opts?: unknown) => Promise<FileHandleLike>;
        }
      ).showSaveFilePicker;

      if (typeof savePicker === 'function') {
        try {
          const newHandle = await savePicker({suggestedName: doc.name});
          const writable = await newHandle.createWritable();
          await writable.write(bytes);
          await writable.close();
          fileHandlesRef.current.set(doc.id, newHandle);
          rawBytesRef.current.set(doc.id, bytes);
          const nextLang = detectLanguageFromFilename(newHandle.name);
          updateDocById(doc.id, {
            name: newHandle.name,
            language: nextLang,
            savedContent: doc.content,
            isUntitled: false,
          });
          showToast(`「${newHandle.name}」を保存しました (${doc.encoding})`);
          return true;
        } catch (err) {
          if ((err as {name?: string})?.name === 'AbortError') return false;
        }
      }

      // Fallback: direct encoded download
      downloadBlob(bytes, doc.name);
      rawBytesRef.current.set(doc.id, bytes);
      updateDocById(doc.id, {savedContent: doc.content, isUntitled: false});
      showToast(`「${doc.name}」を保存しました (${doc.encoding})`);
      return true;
    },
    [showToast, updateDocById]
  );

  // Save (Overwrite) active document
  const handleSaveOverwrite = useCallback(async () => {
    setShowFileMenu(false);
    await saveDoc(activeDoc);
  }, [activeDoc, saveDoc]);

  const pendingCloseDoc = useMemo(
    () => (pendingCloseDocId ? docs.find((d) => d.id === pendingCloseDocId) ?? null : null),
    [docs, pendingCloseDocId]
  );

  // Save As confirm
  const handleSaveAsConfirm = async (
    name: string,
    encoding: FileEncoding,
    eol: LineEnding
  ) => {
    setShowSaveAs(false);
    const bytes = encodeString(activeDoc.content, encoding, eol);
    const nextLang = detectLanguageFromFilename(name);

    if (hasAndroidFiles()) {
      const saveRes = await androidSaveNewFile(name, bytes);
      if (saveRes.cancelled) return;
      if (saveRes.ok && saveRes.uri) {
        const savedName = saveRes.name || name;
        rawBytesRef.current.set(activeDoc.id, bytes);
        updateActiveDoc({
          name: savedName,
          encoding,
          lineEnding: eol,
          language: detectLanguageFromFilename(savedName),
          savedContent: activeDoc.content,
          isUntitled: false,
          fileUri: saveRes.uri,
        });
        showToast(`「${savedName}」を保存しました (${encoding})`);
        return;
      }
      showToast(saveRes.error ? `保存に失敗しました: ${saveRes.error}` : '保存に失敗しました');
      return;
    }

    const savePicker = (
      window as unknown as {
        showSaveFilePicker?: (opts?: unknown) => Promise<FileHandleLike>;
      }
    ).showSaveFilePicker;

    if (typeof savePicker === 'function') {
      try {
        const handle = await savePicker({suggestedName: name});
        const writable = await handle.createWritable();
        await writable.write(bytes);
        await writable.close();
        fileHandlesRef.current.set(activeDoc.id, handle);
        rawBytesRef.current.set(activeDoc.id, bytes);
        updateActiveDoc({
          name: handle.name,
          encoding,
          lineEnding: eol,
          language: detectLanguageFromFilename(handle.name),
          savedContent: activeDoc.content,
          isUntitled: false,
        });
        showToast(`「${handle.name}」を保存しました (${encoding})`);
        return;
      } catch (err) {
        if ((err as {name?: string})?.name === 'AbortError') return;
      }
    }

    downloadBlob(bytes, name);
    rawBytesRef.current.set(activeDoc.id, bytes);
    updateActiveDoc({
      name,
      encoding,
      lineEnding: eol,
      language: nextLang,
      savedContent: activeDoc.content,
      isUntitled: false,
    });
    showToast(`「${name}」を保存しました (${encoding})`);
  };

  // Switch encoding (convert or reload raw bytes)
  const handleSelectEncoding = (enc: FileEncoding, mode: 'convert' | 'reload') => {
    if (mode === 'reload') {
      const raw = rawBytesRef.current.get(activeDoc.id);
      if (raw) {
        const decoded = normalizeLineEndings(decodeBytes(raw, enc));
        updateActiveDoc({encoding: enc, content: decoded, savedContent: decoded});
        editorRef.current?.resetHistoryForDoc(activeDoc.id, decoded);
        secondaryEditorRef.current?.resetHistoryForDoc(activeDoc.id, decoded);
        showToast(`${enc} で再読込しました`);
        return;
      }
    }
    updateActiveDoc({encoding: enc});
    showToast(`保存文字コードを ${enc} に変更しました`);
  };

  // Text transformation utility runner
  const handleTextAction = (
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
  ) => {
    if (settings.readOnly) return;
    if (action === 'insertTimestamp') {
      getActiveEditor()?.insertText(getCurrentTimestamp());
      showToast('現在日時を挿入しました');
      return;
    }

    const selected = getActiveEditor()?.getSelectedText() ?? '';
    const useSelection = selected.length > 0;
    const source = useSelection ? selected : activeDoc.content;

    let result = source;
    switch (action) {
      case 'toHalfWidth':
        result = toHalfWidth(source);
        break;
      case 'toFullWidth':
        result = toFullWidth(source);
        break;
      case 'toUpper':
        result = source.toUpperCase();
        break;
      case 'toLower':
        result = source.toLowerCase();
        break;
      case 'sortAsc':
        result = sortLines(source, false);
        break;
      case 'sortDesc':
        result = sortLines(source, true);
        break;
      case 'dedupe':
        result = deduplicateLines(source);
        break;
      case 'trimTrailing':
        result = trimTrailingSpaces(source);
        break;
      case 'formatJson': {
        const formatted = formatJsonText(source, settings.tabSize);
        if (!formatted.ok) {
          showToast(`JSON整形エラー: ${formatted.error}`);
          return;
        }
        result = formatted.result;
        break;
      }
    }

    if (useSelection) {
      getActiveEditor()?.replaceSelection(result);
    } else {
      updateActiveDoc({content: result});
    }
    showToast('テキスト変換を適用しました');
  };

  // Draggable split divider handler (supports touch & mouse, horizontal & vertical!)
  const handleSplitDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();

    const onMove = (ev: PointerEvent) => {
      if (isLandscape) {
        const next = (ev.clientX - rect.left) / Math.max(1, rect.width);
        setSplitRatio(Math.max(0.22, Math.min(0.78, next)));
      } else {
        const next = (ev.clientY - rect.top) / Math.max(1, rect.height);
        setSplitRatio(Math.max(0.22, Math.min(0.78, next)));
      }
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const isDirty = activeDoc.content !== activeDoc.savedContent;
  const langMeta = getLanguageMeta(activeDoc.language);

  const iconBtnClass =
    'flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)]';

  return (
    <div
      className="relative flex h-dvh w-full flex-col overflow-hidden pt-safe pb-safe"
      style={{backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)'}}
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDraggingFile) setIsDraggingFile(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFile(false);
      }}
      onDrop={handleDrop}
    >
      {/* Hidden file input fallback */}
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={handleFileInputChange}
      />
      <input
        ref={settingsImportInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleSettingsFileChange}
      />

      {/* Compact single-row Top App Bar */}
      <header
        className="flex h-12 shrink-0 items-center justify-between gap-2 border-b px-2.5 sm:px-3.5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Zone 1: Wordmark + desktop file buttons */}
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex shrink-0 items-center gap-2">
            <img
              src="/icon.svg"
              alt="MEditor"
              className="h-6 w-6 rounded-md object-cover"
              referrerPolicy="no-referrer"
            />
            <span className="hidden whitespace-nowrap text-sm font-bold tracking-tight sm:inline">
              MEditor
            </span>
          </div>

          {/* Mobile compact File menu */}
          <div className="relative md:hidden">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowFileMenu((v) => !v);
              }}
              className="flex h-8 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border px-2.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
              style={{borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)'}}
            >
              ファイル
            </button>
            {showFileMenu && (
              <div
                className="absolute left-0 top-10 z-40 w-48 overflow-hidden rounded-xl border py-1 shadow-xl"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={handleNewFile}
                  className="flex h-10 w-full cursor-pointer items-center gap-2.5 px-3 text-left text-xs hover:bg-[var(--bg-hover)]"
                >
                  <FilePlus2 className="h-4 w-4" />
                  新規作成
                </button>
                <button
                  type="button"
                  onClick={handleOpenFile}
                  className="flex h-10 w-full cursor-pointer items-center gap-2.5 px-3 text-left text-xs hover:bg-[var(--bg-hover)]"
                >
                  <FolderOpen className="h-4 w-4" />
                  ファイルを開く
                </button>
                <button
                  type="button"
                  onClick={handleSaveOverwrite}
                  className="flex h-10 w-full cursor-pointer items-center gap-2.5 px-3 text-left text-xs hover:bg-[var(--bg-hover)]"
                >
                  <Save className="h-4 w-4" />
                  上書き保存
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFileMenu(false);
                    setShowSaveAs(true);
                  }}
                  className="flex h-10 w-full cursor-pointer items-center gap-2.5 px-3 text-left text-xs hover:bg-[var(--bg-hover)]"
                >
                  <SaveAll className="h-4 w-4" />
                  名前を付けて保存
                </button>
              </div>
            )}
          </div>

          {/* Desktop direct file buttons */}
          <div className="hidden items-center gap-1 md:flex">
            <button
              type="button"
              onClick={handleNewFile}
              title="新規作成"
              className={iconBtnClass}
              style={{color: 'var(--text-secondary)'}}
            >
              <FilePlus2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleOpenFile}
              title="ファイルを開く"
              className={iconBtnClass}
              style={{color: 'var(--text-secondary)'}}
            >
              <FolderOpen className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleSaveOverwrite}
              title="上書き保存 (Ctrl+S)"
              className={iconBtnClass}
              style={{color: isDirty ? 'var(--accent)' : 'var(--text-secondary)'}}
            >
              <Save className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowSaveAs(true)}
              title="名前を付けて保存"
              className={iconBtnClass}
              style={{color: 'var(--text-secondary)'}}
            >
              <SaveAll className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Zone 2: View mode segmented switch (表示 only shown for Markdown; split adapts to orientation) */}
        <div
          className="flex shrink-0 items-center rounded-lg p-0.5"
          style={{backgroundColor: 'var(--bg-chrome)'}}
          role="tablist"
          aria-label="表示モード"
        >
          {(
            isMarkdownDoc
              ? ([
                  ['editor', '編集'],
                  ['split', isLandscape ? '左右' : '上下'],
                  ['preview', '表示'],
                ] as Array<[ViewMode, string]>)
              : ([
                  ['editor', '編集'],
                  ['split', isLandscape ? '左右' : '上下'],
                ] as Array<[ViewMode, string]>)
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              role="tab"
              aria-selected={viewMode === mode}
              title={
                mode === 'split' && viewMode === 'split'
                  ? isLandscape
                    ? 'もう一度押すと左右を入れ替え'
                    : 'もう一度押すと上下を入れ替え'
                  : undefined
              }
              onClick={() => {
                if (mode === 'split' && viewMode === 'split') {
                  setSplitSwapped((v) => !v);
                  showToast(isLandscape ? '左右のウィンドウを入れ替えました' : '上下のウィンドウを入れ替えました');
                } else {
                  setViewMode(mode);
                }
              }}
              className="h-7 cursor-pointer whitespace-nowrap rounded-md px-2.5 text-xs font-medium transition-colors"
              style={
                viewMode === mode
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

        {/* Zone 3: Essential actions */}
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <button
            type="button"
            title="検索・置換 (Ctrl+F)"
            onClick={() => setShowFind((v) => !v)}
            className={iconBtnClass}
            style={{
              color: showFind ? 'var(--accent)' : 'var(--text-secondary)',
              backgroundColor: showFind ? 'var(--accent-soft)' : undefined,
            }}
          >
            <Search className="h-4 w-4" />
          </button>

          <button
            type="button"
            title="印刷プレビュー (Ctrl+P)"
            onClick={() => openPrintPreview()}
            className={iconBtnClass}
            style={{color: 'var(--text-secondary)'}}
          >
            <Printer className="h-4 w-4" />
          </button>

          <button
            type="button"
            title="設定・ツール"
            onClick={() => setShowSettings(true)}
            className={iconBtnClass}
            style={{color: 'var(--text-secondary)'}}
          >
            <Settings2 className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* File tab bar */}
      <nav
        ref={tabNavRef}
        className="flex h-9 shrink-0 items-end overflow-x-auto border-b px-1 no-scrollbar"
        style={{
          backgroundColor: 'var(--bg-chrome)',
          borderColor: 'var(--border-subtle)',
        }}
        aria-label="開いているファイル"
      >
        {docs.map((d) => {
          const active = d.id === activeDoc.id;
          const dirty = d.content !== d.savedContent;
          return (
            <div
              key={d.id}
              ref={(el) => {
                if (el) tabRefs.current.set(d.id, el);
                else tabRefs.current.delete(d.id);
              }}
              onClick={() => setActiveId(d.id)}
              role="tab"
              aria-selected={active}
              className={`group flex h-8 max-w-[200px] shrink-0 cursor-pointer items-center gap-1.5 border-x border-t px-2.5 text-xs transition-colors ${
                active ? 'rounded-t-md font-semibold' : 'border-transparent opacity-75 hover:opacity-100'
              }`}
              style={
                active
                  ? {
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }
                  : {color: 'var(--text-secondary)'}
              }
            >
              <span className="truncate whitespace-nowrap">
                {dirty ? `* ${d.name}` : d.name}
              </span>
              <button
                type="button"
                aria-label={`${d.name}を閉じる`}
                onClick={(e) => handleCloseTab(d.id, e)}
                className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded opacity-60 hover:bg-[var(--bg-hover)] hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          );
        })}
        <button
          type="button"
          onClick={handleNewFile}
          title="新規タブ"
          className="ml-1 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-[var(--bg-hover)]"
          style={{color: 'var(--text-secondary)'}}
        >
          <FilePlus2 className="h-3.5 w-3.5" />
        </button>
      </nav>

      {/* Collapsible Find & Replace Bar */}
      {showFind && (
        <FindReplaceBar
          query={findQuery}
          replacement={replaceQuery}
          options={findOpts}
          matchInfo={matchInfo}
          readOnly={settings.readOnly}
          onQueryChange={setFindQuery}
          onReplacementChange={setReplaceQuery}
          onOptionsChange={setFindOpts}
          onFindNext={() => {
            const info = getActiveEditor()?.findNext();
            if (info) setMatchInfo(info);
          }}
          onFindPrev={() => {
            const info = getActiveEditor()?.findPrev();
            if (info) setMatchInfo(info);
          }}
          onReplaceOne={() => {
            const info = getActiveEditor()?.replaceCurrent();
            if (info) setMatchInfo(info);
          }}
          onReplaceAll={() => {
            const count = getActiveEditor()?.replaceAll() ?? 0;
            setMatchInfo({total: 0, current: 0});
            showToast(`${count} 件を置換しました`);
          }}
          onClose={() => {
            setShowFind(false);
            editorRef.current?.clearSearch();
            secondaryEditorRef.current?.clearSearch();
            getActiveEditor()?.focus();
          }}
        />
      )}

      {/* Main workspace (Auto Landscape LR Split / Portrait TB Split) */}
      <main
        ref={splitContainerRef}
        className={`relative flex min-h-0 flex-1 overflow-hidden ${
          isLandscape ? 'flex-row' : 'flex-col'
        }`}
      >
        {/* Primary Editor Pane */}
        {viewMode !== 'preview' && (
          <section
            className={`min-h-0 min-w-0 overflow-hidden ${
              viewMode === 'split' ? (splitSwapped ? 'order-3 flex-1' : 'order-1') : ''
            }`}
            style={
              viewMode === 'split'
                ? splitSwapped
                  ? undefined
                  : isLandscape
                    ? {width: `${splitRatio * 100}%`, height: '100%'}
                    : {height: `${splitRatio * 100}%`, width: '100%'}
                : {width: '100%', height: '100%'}
            }
          >
            <CodeEditor
              ref={editorRef}
              docId={activeDoc.id}
              content={activeDoc.content}
              language={activeDoc.language}
              encoding={activeDoc.encoding}
              lineEnding={activeDoc.lineEnding}
              settings={settings}
              resolvedTheme={resolvedTheme}
              fontFamily={editorFontFamily}
              onFocus={() => {
                activePaneRef.current = 'primary';
              }}
              getInitialViewState={getInitialViewState}
              onViewStateChange={handleViewStateChange}
              onScrollRatio={
                viewMode === 'split' && isMarkdownDoc && settings.syncMarkdownScroll
                  ? (ratio) => previewPaneRef.current?.setScrollRatio(ratio)
                  : undefined
              }
              onContentChange={(nextText) => updateActiveDoc({content: nextText})}
              onStatsChange={setStats}
              onHistoryStateChange={(u, r) => {
                setCanUndo(u);
                setCanRedo(r);
              }}
              onSaveShortcut={handleSaveOverwrite}
              onOpenFindShortcut={() => setShowFind(true)}
              onOpenPrintShortcut={() => openPrintPreview()}
            />
          </section>
        )}

        {/* Draggable Split Handle */}
        {viewMode === 'split' && (
          <div
            onPointerDown={handleSplitDragStart}
            role="separator"
            aria-orientation={isLandscape ? 'vertical' : 'horizontal'}
            aria-label="分割サイズを調整"
            className={`order-2 group z-10 flex shrink-0 touch-none items-center justify-center transition-colors hover:bg-[var(--accent-soft)] ${
              isLandscape
                ? 'h-full w-2.5 cursor-col-resize border-x'
                : 'h-2.5 w-full cursor-row-resize border-y'
            }`}
            style={{
              backgroundColor: 'var(--bg-chrome)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <span
              className={`rounded-full transition-colors group-hover:bg-[var(--accent)] ${
                isLandscape ? 'h-8 w-1' : 'h-1 w-8'
              }`}
              style={{backgroundColor: 'var(--border-strong)'}}
            />
          </div>
        )}

        {/* Secondary Pane: Markdown preview for .md, independent second editor pane for all other files */}
        {viewMode !== 'editor' && (
          <section
            className={`min-h-0 min-w-0 overflow-hidden ${
              viewMode === 'split' && splitSwapped ? 'order-1' : 'order-3 flex-1'
            }`}
            style={
              viewMode === 'split' && splitSwapped
                ? isLandscape
                  ? {width: `${splitRatio * 100}%`, height: '100%'}
                  : {height: `${splitRatio * 100}%`, width: '100%'}
                : undefined
            }
          >
            {isMarkdownDoc ? (
              <PreviewPane
                ref={previewPaneRef}
                docName={activeDoc.name}
                content={activeDoc.content}
                theme={resolvedTheme}
                onScrollRatio={
                  viewMode === 'split' && settings.syncMarkdownScroll
                    ? (ratio) => editorRef.current?.setScrollRatio(ratio)
                    : undefined
                }
              />
            ) : (
              <CodeEditor
                ref={secondaryEditorRef}
                docId={activeDoc.id}
                content={activeDoc.content}
                language={activeDoc.language}
                encoding={activeDoc.encoding}
                lineEnding={activeDoc.lineEnding}
                settings={settings}
                resolvedTheme={resolvedTheme}
                fontFamily={editorFontFamily}
                onFocus={() => {
                  activePaneRef.current = 'secondary';
                }}
                onContentChange={(nextText) => updateActiveDoc({content: nextText})}
                onStatsChange={setStats}
                onHistoryStateChange={(u, r) => {
                  setCanUndo(u);
                  setCanRedo(r);
                }}
                onSaveShortcut={handleSaveOverwrite}
                onOpenFindShortcut={() => setShowFind(true)}
                onOpenPrintShortcut={() => openPrintPreview()}
              />
            )}
          </section>
        )}
      </main>

      {/* Android thumb-friendly quick bar */}
      {settings.showQuickBar && viewMode !== 'preview' && (
        <QuickBar
          language={activeDoc.language}
          symbols={settings.quickSymbols}
          mdItems={settings.quickMdItems}
          canUndo={canUndo}
          canRedo={canRedo}
          readOnly={settings.readOnly}
          onUndo={() => getActiveEditor()?.undo()}
          onRedo={() => getActiveEditor()?.redo()}
          onIndent={() => getActiveEditor()?.indent()}
          onDedent={() => getActiveEditor()?.dedent()}
          onCut={async () => {
            const ok = await getActiveEditor()?.cut();
            showToast(ok ? '切り取りました' : '端末の長押しメニューで切り取ってください');
          }}
          onCopy={async () => {
            const ok = await getActiveEditor()?.copy();
            showToast(ok ? 'コピーしました' : '端末の長押しメニューでコピーしてください');
          }}
          onPaste={async () => {
            const ok = await getActiveEditor()?.paste();
            showToast(ok ? '貼り付けました' : 'クリップボードを読み取れませんでした');
          }}
          onInsertText={(text) => getActiveEditor()?.insertText(text)}
          onWrapSelection={(p, s, ph) => getActiveEditor()?.wrapSelection(p, s, ph)}
          onPrefixLines={(p) => getActiveEditor()?.prefixLines(p)}
        />
      )}

      {/* Clean unboxed typographic Status Bar (Zero-pill discipline) */}
      <footer
        className="flex h-7 shrink-0 items-center justify-between gap-2 overflow-x-auto border-t px-2.5 text-[11px] tabular-nums no-scrollbar sm:px-3"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-secondary)',
        }}
      >
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="cursor-pointer whitespace-nowrap hover:underline"
            title="行へジャンプ / プロパティ"
          >
            L:{stats.line} C:{stats.col}
          </button>
          {stats.selectedChars > 0 && (
            <>
              <span aria-hidden="true" style={{color: 'var(--border-strong)'}}>·</span>
              <span className="whitespace-nowrap">選択 {stats.selectedChars}</span>
            </>
          )}
          <span aria-hidden="true" className="hidden sm:inline" style={{color: 'var(--border-strong)'}}>·</span>
          <span className="hidden whitespace-nowrap sm:inline">
            {stats.chars.toLocaleString()}文字
          </span>
          <span aria-hidden="true" className="hidden md:inline" style={{color: 'var(--border-strong)'}}>·</span>
          <span className="hidden whitespace-nowrap md:inline">
            {formatBytes(stats.bytes)}
          </span>
          {settings.readOnly && (
            <>
              <span aria-hidden="true" style={{color: 'var(--border-strong)'}}>·</span>
              <span className="flex items-center gap-1 whitespace-nowrap font-medium" style={{color: 'var(--accent)'}}>
                <Lock className="h-3 w-3" />
                読取専用
              </span>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => handleUpdateSettings({wordWrap: !settings.wordWrap})}
            className="flex cursor-pointer items-center gap-1 whitespace-nowrap hover:underline"
            style={{color: settings.wordWrap ? 'var(--accent)' : 'var(--text-muted)'}}
            title="画面端での折り返し切替"
          >
            <WrapText className="h-3 w-3" />
            <span>{settings.wordWrap ? '折り返し' : '横スクロール'}</span>
          </button>
          <span aria-hidden="true" style={{color: 'var(--border-strong)'}}>·</span>
          <button
            type="button"
            onClick={() => setShowEncoding(true)}
            className="cursor-pointer whitespace-nowrap font-medium hover:underline"
            style={{color: 'var(--text-primary)'}}
            title="文字コード変更・再読込"
          >
            {activeDoc.encoding}
          </button>
          <span aria-hidden="true" style={{color: 'var(--border-strong)'}}>·</span>
          <button
            type="button"
            onClick={() => setShowEncoding(true)}
            className="cursor-pointer whitespace-nowrap hover:underline"
            title="改行コード変更"
          >
            {activeDoc.lineEnding}
          </button>
          <span aria-hidden="true" style={{color: 'var(--border-strong)'}}>·</span>
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="cursor-pointer whitespace-nowrap hover:underline"
            title="言語を変更"
          >
            {langMeta.label}
          </button>
        </div>
      </footer>

      {/* Drag & drop overlay */}
      {isDraggingFile && (
        <div
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center border-2 border-dashed bg-black/25 backdrop-blur-xs"
          style={{borderColor: 'var(--accent)'}}
        >
          <div
            className="rounded-xl border px-6 py-4 text-sm font-semibold shadow-xl"
            style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--accent)'}}
          >
            ファイルをドロップして開く
          </div>
        </div>
      )}

      {/* Offline notification */}
      {!pwa.isOnline && (
        <div className="fixed bottom-20 left-3 z-40 rounded-lg border px-3 py-1.5 text-xs font-medium shadow-md"
          style={{backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)'}}
        >
          オフライン動作中（端末キャッシュを使用）
        </div>
      )}

      {/* Transient toast */}
      {toast && (
        <div
          className="pointer-events-none fixed bottom-20 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-medium shadow-lg"
          style={{
            backgroundColor: 'var(--text-primary)',
            color: 'var(--bg-surface)',
            borderColor: 'transparent',
          }}
        >
          {toast}
        </div>
      )}

      {/* Modals & Drawers */}
      {showPrintPreview && (
        <PrintPreviewModal
          doc={activeDoc}
          printSettings={printSettings}
          editorFontId={settings.fontId}
          customFonts={customFonts}
          onChange={setPrintSettings}
          onClose={() => setShowPrintPreview(false)}
        />
      )}

      {showSettings && (
        <SettingsDrawer
          settings={settings}
          doc={activeDoc}
          stats={stats}
          wakeLockSupported={wakeLockSupported}
          onUpdateSettings={handleUpdateSettings}
          onLanguageChange={(lang: LanguageId) => updateActiveDoc({language: lang})}
          onGoToLine={(ln) => getActiveEditor()?.goToLine(ln)}
          onTextAction={handleTextAction}
          onRestoreSamples={handleRestoreSamples}
          customFonts={customFonts}
          onAddCustomFont={handleAddCustomFont}
          onRemoveCustomFont={handleRemoveCustomFont}
          onExportSettings={handleExportSettings}
          onImportSettings={handleImportSettings}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showSaveAs && (
        <SaveAsModal
          initialName={activeDoc.name}
          initialEncoding={activeDoc.encoding}
          initialLineEnding={activeDoc.lineEnding}
          onConfirm={handleSaveAsConfirm}
          onClose={() => setShowSaveAs(false)}
        />
      )}

      {showEncoding && (
        <EncodingModal
          currentEncoding={activeDoc.encoding}
          currentLineEnding={activeDoc.lineEnding}
          hasRawBytes={rawBytesRef.current.has(activeDoc.id)}
          onSelectEncoding={handleSelectEncoding}
          onSelectLineEnding={(eol) => {
            updateActiveDoc({lineEnding: eol});
            showToast(`改行コードを ${eol} に変更しました`);
          }}
          onClose={() => setShowEncoding(false)}
        />
      )}

      {pendingCloseDoc && (
        <UnsavedChangesModal
          fileName={pendingCloseDoc.name}
          onSave={async () => {
            const target = pendingCloseDoc;
            setPendingCloseDocId(null);
            const saved = await saveDoc(target);
            if (saved) {
              closeDocById(target.id);
            }
          }}
          onDiscard={() => {
            const targetId = pendingCloseDoc.id;
            setPendingCloseDocId(null);
            closeDocById(targetId);
          }}
          onCancel={() => setPendingCloseDocId(null)}
        />
      )}
    </div>
  );
}
