import React, {forwardRef, useEffect, useImperativeHandle, useRef, useState} from 'react';
import {
  defaultKeymap,
  history,
  historyKeymap,
  redo,
  redoDepth,
  selectAll,
  undo,
  undoDepth,
} from '@codemirror/commands';
import {
  bracketMatching,
  foldGutter,
  foldKeymap,
  indentOnInput,
  indentUnit,
} from '@codemirror/language';
import {
  SearchQuery,
  findNext as cmFindNext,
  findPrevious as cmFindPrevious,
  getSearchQuery,
  highlightSelectionMatches,
  replaceAll as cmReplaceAll,
  replaceNext as cmReplaceNext,
  search,
  setSearchQuery,
} from '@codemirror/search';
import {Compartment, EditorState} from '@codemirror/state';
import {
  EditorView,
  drawSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import {closeBrackets, closeBracketsKeymap} from '@codemirror/autocomplete';
import type {
  CursorStats,
  DocViewState,
  EditorSettings,
  EditorTheme,
  FileEncoding,
  LanguageId,
  LineEnding,
} from '../types/editor';
import {FONT_OPTIONS} from '../types/editor';
import {getCodeMirrorLanguage} from '../lib/languages';
import {
  buildSyntaxTheme,
  buildWhitespacePlugin,
  smartEnterCommand,
  smartIndentLessCommand,
  smartIndentMoreCommand,
} from '../lib/cmExtensions';
import {getEncodedByteSize} from '../lib/encoding';
import {androidReadClipboard, androidWriteClipboard} from '../lib/androidBridge';

export interface FindOptions {
  caseSensitive: boolean;
  regexp: boolean;
  wholeWord: boolean;
}

export interface CodeEditorHandle {
  focus: () => void;
  undo: () => void;
  redo: () => void;
  insertText: (text: string) => void;
  wrapSelection: (prefix: string, suffix: string, placeholder?: string) => void;
  prefixLines: (prefix: string) => void;
  replaceSelection: (text: string) => void;
  getSelectedText: () => string;
  selectAll: () => void;
  indent: () => void;
  dedent: () => void;
  cut: () => Promise<boolean>;
  copy: () => Promise<boolean>;
  paste: () => Promise<boolean>;
  goToLine: (lineNumber: number) => void;
  updateSearch: (query: string, replacement: string, opts: FindOptions) => {total: number; current: number};
  clearSearch: () => void;
  findNext: () => {total: number; current: number};
  findPrev: () => {total: number; current: number};
  replaceCurrent: () => {total: number; current: number};
  replaceAll: () => number;
  resetHistoryForDoc: (docId: string, content: string) => void;
  getViewSnapshot: () => DocViewState;
  setScrollRatio: (ratio: number) => void;
}

interface CodeEditorProps {
  docId: string;
  content: string;
  language: LanguageId;
  encoding: FileEncoding;
  lineEnding: LineEnding;
  settings: EditorSettings;
  resolvedTheme: EditorTheme;
  onContentChange: (newContent: string) => void;
  onStatsChange: (stats: CursorStats) => void;
  onHistoryStateChange: (canUndo: boolean, canRedo: boolean) => void;
  onSaveShortcut: () => void;
  onOpenFindShortcut: () => void;
  onOpenPrintShortcut: () => void;
  onFocus?: () => void;
  fontFamily?: string;
  getInitialViewState?: (docId: string) => DocViewState | undefined;
  onViewStateChange?: (docId: string, state: DocViewState) => void;
  onScrollRatio?: (ratio: number) => void;
}

function countSearchMatches(view: EditorView): {total: number; current: number} {
  const q = getSearchQuery(view.state);
  if (!q || !q.search || !q.valid) return {total: 0, current: 0};
  const cursor = q.getCursor(view.state.doc);
  const sel = view.state.selection.main;
  let total = 0;
  let current = 0;
  while (true) {
    const next = cursor.next();
    if (next.done) break;
    total++;
    if (next.value.from === sel.from && next.value.to === sel.to) {
      current = total;
    }
    if (total >= 2000) break;
  }
  return {total, current};
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const asciiWords = trimmed.match(/[A-Za-z0-9_]+/g)?.length ?? 0;
  const cjkChars = trimmed.match(/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/g)?.length ?? 0;
  return asciiWords + cjkChars;
}

function readViewSnapshot(view: EditorView): DocViewState {
  const sel = view.state.selection.main;
  return {
    cursorFrom: sel.anchor,
    cursorTo: sel.head,
    scrollTop: Math.max(0, view.scrollDOM.scrollTop),
    scrollLeft: Math.max(0, view.scrollDOM.scrollLeft),
  };
}

function clampSelection(docLength: number, viewState?: DocViewState) {
  if (!viewState) return undefined;
  const anchor = Math.max(0, Math.min(viewState.cursorFrom, docLength));
  const head = Math.max(0, Math.min(viewState.cursorTo, docLength));
  return {anchor, head};
}

export const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(function CodeEditor(
  {
    docId,
    content,
    language,
    encoding,
    lineEnding,
    settings,
    resolvedTheme,
    onContentChange,
    onStatsChange,
    onHistoryStateChange,
    onSaveShortcut,
    onOpenFindShortcut,
    onOpenPrintShortcut,
    onFocus,
    fontFamily,
    getInitialViewState,
    onViewStateChange,
    onScrollRatio,
  },
  ref
) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const statesRef = useRef<Map<string, EditorState>>(new Map());
  const scrollPositionsRef = useRef<Map<string, {scrollTop: number; scrollLeft: number}>>(new Map());
  const currentDocIdRef = useRef<string>(docId);
  const lastContentRef = useRef<string>(content);
  const recentLocalContentsRef = useRef<string[]>([]);
  const suppressViewEmitUntilRef = useRef<number>(0);
  const ignoreSyncScrollUntilRef = useRef<number>(0);

  // Latest prop refs for callbacks
  const callbacksRef = useRef({
    onContentChange,
    onStatsChange,
    onHistoryStateChange,
    onSaveShortcut,
    onOpenFindShortcut,
    onOpenPrintShortcut,
    getInitialViewState,
    onViewStateChange,
    onScrollRatio,
    encoding,
    lineEnding,
    language,
    settings,
  });
  callbacksRef.current = {
    onContentChange,
    onStatsChange,
    onHistoryStateChange,
    onSaveShortcut,
    onOpenFindShortcut,
    onOpenPrintShortcut,
    getInitialViewState,
    onViewStateChange,
    onScrollRatio,
    encoding,
    lineEnding,
    language,
    settings,
  };

  // Compartments for smooth dynamic reconfiguration
  const compartments = useRef({
    language: new Compartment(),
    theme: new Compartment(),
    wrap: new Compartment(),
    lineNumbers: new Compartment(),
    whitespace: new Compartment(),
    activeLine: new Compartment(),
    readOnly: new Compartment(),
    tabSize: new Compartment(),
    autoIndent: new Compartment(),
    shortcuts: new Compartment(),
  }).current;

  // Ruler measurement state
  const [rulerScrollLeft, setRulerScrollLeft] = useState(0);
  const [charWidth, setCharWidth] = useState(8.4);
  const [gutterWidth, setGutterWidth] = useState(44);
  const [rulerViewportWidth, setRulerViewportWidth] = useState(800);

  const fontOption = FONT_OPTIONS.find((f) => f.id === settings.fontId) ?? FONT_OPTIONS[0];
  const effectiveFontFamily = fontFamily ?? fontOption.family;

  const emitStats = (view: EditorView) => {
    const state = view.state;
    const doc = state.doc;
    const sel = state.selection.main;
    const line = doc.lineAt(sel.head);
    const fullText = doc.toString();
    const {encoding: enc, lineEnding: eol, onStatsChange: notify, onHistoryStateChange: notifyHist} =
      callbacksRef.current;

    const bytes = fullText.length > 200_000 ? new Blob([fullText]).size : getEncodedByteSize(fullText, enc, eol);

    notify({
      line: line.number,
      col: sel.head - line.from + 1,
      totalLines: doc.lines,
      chars: fullText.length,
      charsNoSpace: fullText.replace(/\s/g, '').length,
      words: countWords(fullText),
      selectedChars: Math.abs(sel.to - sel.from),
      bytes,
    });
    notifyHist(undoDepth(state) > 0, redoDepth(state) > 0);
  };

  const buildShortcutsExtension = () =>
    keymap.of([
      {
        key: 'Mod-s',
        run: () => {
          callbacksRef.current.onSaveShortcut();
          return true;
        },
      },
      {
        key: 'Mod-f',
        run: () => {
          callbacksRef.current.onOpenFindShortcut();
          return true;
        },
      },
      {
        key: 'Mod-h',
        run: () => {
          callbacksRef.current.onOpenFindShortcut();
          return true;
        },
      },
      {
        key: 'Mod-p',
        run: () => {
          callbacksRef.current.onOpenPrintShortcut();
          return true;
        },
      },
      {
        key: 'Enter',
        run: (view) => {
          if (!callbacksRef.current.settings.autoIndent) return false;
          return smartEnterCommand(
            view,
            callbacksRef.current.language === 'markdown',
            callbacksRef.current.settings.tabSize,
            callbacksRef.current.settings.indentStyle
          );
        },
      },
      {
        key: 'Tab',
        run: (view) =>
          smartIndentMoreCommand(
            view,
            callbacksRef.current.settings.tabSize,
            callbacksRef.current.settings.indentStyle
          ),
        shift: (view) => smartIndentLessCommand(view, callbacksRef.current.settings.tabSize),
      },
    ]);

  const buildExtensions = (
    lang: LanguageId,
    theme: EditorTheme,
    cfg: EditorSettings,
    eol: LineEnding
  ) => [
    history(),
    drawSelection(),
    bracketMatching(),
    closeBrackets(),
    highlightSelectionMatches(),
    search({top: false}),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        const nextText = update.state.doc.toString();
        lastContentRef.current = nextText;
        recentLocalContentsRef.current.push(nextText);
        if (recentLocalContentsRef.current.length > 24) {
          recentLocalContentsRef.current.shift();
        }
        callbacksRef.current.onContentChange(nextText);
      }
      if (update.docChanged || update.selectionSet) {
        emitStats(update.view);
        if (performance.now() >= suppressViewEmitUntilRef.current) {
          callbacksRef.current.onViewStateChange?.(
            currentDocIdRef.current,
            readViewSnapshot(update.view)
          );
        }
      }
      if (update.geometryChanged) {
        const gutters = update.view.dom.querySelector('.cm-gutters') as HTMLElement | null;
        if (gutters) setGutterWidth(gutters.offsetWidth);
        setCharWidth(update.view.defaultCharacterWidth || 8.4);
        setRulerViewportWidth(update.view.scrollDOM.clientWidth || 800);
      }
    }),
    compartments.shortcuts.of(buildShortcutsExtension()),
    keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, ...foldKeymap]),
    compartments.language.of(getCodeMirrorLanguage(lang)),
    compartments.theme.of(buildSyntaxTheme(theme)),
    compartments.wrap.of(cfg.wordWrap ? EditorView.lineWrapping : []),
    compartments.lineNumbers.of(cfg.showLineNumbers ? [lineNumbers(), foldGutter()] : []),
    compartments.whitespace.of(
      buildWhitespacePlugin({
        showTabs: cfg.showTabs,
        showSpaces: cfg.showSpaces,
        showNewlines: cfg.showNewlines,
        eolSymbol: eol === 'CRLF' ? '↵' : eol === 'CR' ? '←' : '¶',
      })
    ),
    compartments.activeLine.of(
      cfg.highlightActiveLine ? [highlightActiveLine(), highlightActiveLineGutter()] : []
    ),
    compartments.readOnly.of([EditorState.readOnly.of(cfg.readOnly), EditorView.editable.of(!cfg.readOnly)]),
    compartments.tabSize.of([
      EditorState.tabSize.of(cfg.tabSize),
      indentUnit.of(cfg.indentStyle === 'tab' ? '\t' : ' '.repeat(cfg.tabSize)),
    ]),
    compartments.autoIndent.of(cfg.autoIndent ? indentOnInput() : []),
    EditorView.contentAttributes.of({
      spellcheck: 'false',
      autocapitalize: 'off',
      autocorrect: 'off',
    }),
  ];

  // Mount CodeMirror once
  useEffect(() => {
    if (!hostRef.current) return;
    const initialViewState = callbacksRef.current.getInitialViewState?.(docId);
    const state = EditorState.create({
      doc: content,
      selection: clampSelection(content.length, initialViewState),
      extensions: buildExtensions(language, resolvedTheme, settings, lineEnding),
    });
    statesRef.current.set(docId, state);
    if (initialViewState) {
      scrollPositionsRef.current.set(docId, {
        scrollTop: initialViewState.scrollTop,
        scrollLeft: initialViewState.scrollLeft,
      });
    }
    const view = new EditorView({
      state,
      parent: hostRef.current,
    });
    viewRef.current = view;

    const handleScroll = () => {
      const left = view.scrollDOM.scrollLeft;
      const top = view.scrollDOM.scrollTop;
      setRulerScrollLeft(left);
      if (performance.now() < suppressViewEmitUntilRef.current) return;
      scrollPositionsRef.current.set(currentDocIdRef.current, {scrollTop: top, scrollLeft: left});
      callbacksRef.current.onViewStateChange?.(currentDocIdRef.current, readViewSnapshot(view));
      if (
        callbacksRef.current.onScrollRatio &&
        performance.now() >= ignoreSyncScrollUntilRef.current
      ) {
        const maxScroll = view.scrollDOM.scrollHeight - view.scrollDOM.clientHeight;
        if (maxScroll > 0) {
          callbacksRef.current.onScrollRatio(Math.max(0, Math.min(1, top / maxScroll)));
        }
      }
    };
    view.scrollDOM.addEventListener('scroll', handleScroll, {passive: true});

    if (initialViewState && (initialViewState.scrollTop > 0 || initialViewState.scrollLeft > 0)) {
      suppressViewEmitUntilRef.current = performance.now() + 250;
    }

    // Initial ruler measure & scroll restoration
    requestAnimationFrame(() => {
      if (initialViewState && (initialViewState.scrollTop > 0 || initialViewState.scrollLeft > 0)) {
        view.scrollDOM.scrollTop = initialViewState.scrollTop;
        view.scrollDOM.scrollLeft = initialViewState.scrollLeft;
        setRulerScrollLeft(view.scrollDOM.scrollLeft);
      }
      const gutters = view.dom.querySelector('.cm-gutters') as HTMLElement | null;
      setGutterWidth(gutters ? gutters.offsetWidth : 0);
      setCharWidth(view.defaultCharacterWidth || 8.4);
      setRulerViewportWidth(view.scrollDOM.clientWidth || 800);
      emitStats(view);
    });

    const scrollCursorIfHidden = () => {
      const host = hostRef.current;
      if (!host) return;
      const activeEl = document.activeElement;
      if (!view.hasFocus && (!activeEl || !host.contains(activeEl))) return;
      const head = view.state.selection.main.head;
      const coords = view.coordsAtPos(head);
      const rect = view.scrollDOM.getBoundingClientRect();
      if (rect.height <= 0) return;
      if (!coords || coords.top < rect.top + 16 || coords.bottom > rect.bottom - 24) {
        view.dispatch({
          effects: EditorView.scrollIntoView(head, {y: 'center'}),
        });
      }
    };

    let imeScrollTimer: number | null = null;
    let imeScrollTimer2: number | null = null;
    const scheduleScrollToCursor = (delay = 0) => {
      if (imeScrollTimer) window.clearTimeout(imeScrollTimer);
      if (imeScrollTimer2) window.clearTimeout(imeScrollTimer2);
      imeScrollTimer = window.setTimeout(() => {
        requestAnimationFrame(scrollCursorIfHidden);
      }, delay);
      imeScrollTimer2 = window.setTimeout(() => {
        requestAnimationFrame(scrollCursorIfHidden);
      }, delay + 180);
    };

    let lastViewportH = window.visualViewport?.height ?? window.innerHeight;
    const onViewportResize = () => {
      const currentH = window.visualViewport?.height ?? window.innerHeight;
      if (currentH < lastViewportH - 40) {
        scheduleScrollToCursor(40);
      }
      lastViewportH = currentH;
    };
    const onAndroidImeChange = (ev: Event) => {
      const detail = (ev as CustomEvent<{imeHeight?: number}>).detail;
      if (detail && typeof detail.imeHeight === 'number' && detail.imeHeight > 0) {
        scheduleScrollToCursor(30);
      }
    };
    const onFocusIn = () => {
      scheduleScrollToCursor(260);
    };

    window.addEventListener('android-ime-change', onAndroidImeChange);
    window.addEventListener('resize', onViewportResize);
    window.visualViewport?.addEventListener('resize', onViewportResize);
    view.dom.addEventListener('focusin', onFocusIn);

    const resizeObs = new ResizeObserver(() => {
      const gutters = view.dom.querySelector('.cm-gutters') as HTMLElement | null;
      setGutterWidth(gutters ? gutters.offsetWidth : 0);
      setCharWidth(view.defaultCharacterWidth || 8.4);
      setRulerViewportWidth(view.scrollDOM.clientWidth || 800);
    });
    resizeObs.observe(hostRef.current);

    return () => {
      if (imeScrollTimer) window.clearTimeout(imeScrollTimer);
      if (imeScrollTimer2) window.clearTimeout(imeScrollTimer2);
      window.removeEventListener('android-ime-change', onAndroidImeChange);
      window.removeEventListener('resize', onViewportResize);
      window.visualViewport?.removeEventListener('resize', onViewportResize);
      view.dom.removeEventListener('focusin', onFocusIn);
      resizeObs.disconnect();
      view.scrollDOM.removeEventListener('scroll', handleScroll);
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch documents while keeping undo history per doc
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    if (docId !== currentDocIdRef.current) {
      const prevDocId = currentDocIdRef.current;
      statesRef.current.set(prevDocId, view.state);
      const prevSnap = readViewSnapshot(view);
      scrollPositionsRef.current.set(prevDocId, {
        scrollTop: prevSnap.scrollTop,
        scrollLeft: prevSnap.scrollLeft,
      });
      callbacksRef.current.onViewStateChange?.(prevDocId, prevSnap);
      currentDocIdRef.current = docId;

      const existing = statesRef.current.get(docId);
      const savedView = existing ? undefined : callbacksRef.current.getInitialViewState?.(docId);
      const restoreScroll = existing
        ? scrollPositionsRef.current.get(docId)
        : savedView
          ? {scrollTop: savedView.scrollTop, scrollLeft: savedView.scrollLeft}
          : undefined;
      const nextState = existing
        ? existing
        : EditorState.create({
            doc: content,
            selection: clampSelection(content.length, savedView),
            extensions: buildExtensions(language, resolvedTheme, settings, lineEnding),
          });
      lastContentRef.current = nextState.doc.toString();
      recentLocalContentsRef.current = [];
      suppressViewEmitUntilRef.current = performance.now() + 200;
      view.setState(nextState);

      // Re-apply latest settings/language to restored state
      view.dispatch({
        effects: [
          compartments.language.reconfigure(getCodeMirrorLanguage(language)),
          compartments.theme.reconfigure(buildSyntaxTheme(resolvedTheme)),
          compartments.wrap.reconfigure(settings.wordWrap ? EditorView.lineWrapping : []),
          compartments.lineNumbers.reconfigure(settings.showLineNumbers ? [lineNumbers(), foldGutter()] : []),
          compartments.whitespace.reconfigure(
            buildWhitespacePlugin({
              showTabs: settings.showTabs,
              showSpaces: settings.showSpaces,
              showNewlines: settings.showNewlines,
              eolSymbol: lineEnding === 'CRLF' ? '↵' : lineEnding === 'CR' ? '←' : '¶',
            })
          ),
          compartments.activeLine.reconfigure(
            settings.highlightActiveLine ? [highlightActiveLine(), highlightActiveLineGutter()] : []
          ),
          compartments.readOnly.reconfigure([
            EditorState.readOnly.of(settings.readOnly),
            EditorView.editable.of(!settings.readOnly),
          ]),
          compartments.tabSize.reconfigure([
            EditorState.tabSize.of(settings.tabSize),
            indentUnit.of(settings.indentStyle === 'tab' ? '\t' : ' '.repeat(settings.tabSize)),
          ]),
          compartments.autoIndent.reconfigure(settings.autoIndent ? indentOnInput() : []),
        ],
      });

      // Sync external content change if any
      if (nextState.doc.toString() !== content) {
        lastContentRef.current = content;
        view.dispatch({
          changes: {from: 0, to: view.state.doc.length, insert: content},
        });
      }

      requestAnimationFrame(() => {
        if (restoreScroll) {
          view.scrollDOM.scrollTop = restoreScroll.scrollTop;
          view.scrollDOM.scrollLeft = restoreScroll.scrollLeft;
        } else {
          view.scrollDOM.scrollTop = 0;
          view.scrollDOM.scrollLeft = 0;
        }
        setRulerScrollLeft(view.scrollDOM.scrollLeft);
        const gutters = view.dom.querySelector('.cm-gutters') as HTMLElement | null;
        setGutterWidth(gutters ? gutters.offsetWidth : 0);
        setCharWidth(view.defaultCharacterWidth || 8.4);
        emitStats(view);
      });
    } else if (content !== lastContentRef.current) {
      // Ignore delayed React state echoes of edits this pane already emitted (protects mobile IME)
      const echoIdx = recentLocalContentsRef.current.indexOf(content);
      if (echoIdx !== -1) {
        recentLocalContentsRef.current.splice(0, echoIdx + 1);
        return;
      }
      // Never replace the document mid-IME composition (Android Japanese input)
      if (view.composing) {
        return;
      }
      // External content update on the active document (e.g. reload encoding / text transform / other split pane)
      lastContentRef.current = content;
      recentLocalContentsRef.current = [];
      view.dispatch({
        changes: {from: 0, to: view.state.doc.length, insert: content},
      });
      emitStats(view);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId, content]);

  // Reconfigure dynamic options cleanly
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: [
        compartments.language.reconfigure(getCodeMirrorLanguage(language)),
        compartments.theme.reconfigure(buildSyntaxTheme(resolvedTheme)),
        compartments.wrap.reconfigure(settings.wordWrap ? EditorView.lineWrapping : []),
        compartments.lineNumbers.reconfigure(settings.showLineNumbers ? [lineNumbers(), foldGutter()] : []),
        compartments.whitespace.reconfigure(
          buildWhitespacePlugin({
            showTabs: settings.showTabs,
            showSpaces: settings.showSpaces,
            showNewlines: settings.showNewlines,
            eolSymbol: lineEnding === 'CRLF' ? '↵' : lineEnding === 'CR' ? '←' : '¶',
          })
        ),
        compartments.activeLine.reconfigure(
          settings.highlightActiveLine ? [highlightActiveLine(), highlightActiveLineGutter()] : []
        ),
        compartments.readOnly.reconfigure([
          EditorState.readOnly.of(settings.readOnly),
          EditorView.editable.of(!settings.readOnly),
        ]),
        compartments.tabSize.reconfigure([
          EditorState.tabSize.of(settings.tabSize),
          indentUnit.of(settings.indentStyle === 'tab' ? '\t' : ' '.repeat(settings.tabSize)),
        ]),
        compartments.autoIndent.reconfigure(settings.autoIndent ? indentOnInput() : []),
      ],
    });
    requestAnimationFrame(() => {
      const gutters = view.dom.querySelector('.cm-gutters') as HTMLElement | null;
      setGutterWidth(gutters ? gutters.offsetWidth : 0);
      setCharWidth(view.defaultCharacterWidth || 8.4);
      emitStats(view);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    language,
    lineEnding,
    encoding,
    resolvedTheme,
    settings.fontId,
    effectiveFontFamily,
    settings.fontSize,
    settings.lineHeight,
    settings.wordWrap,
    settings.showLineNumbers,
    settings.showTabs,
    settings.showNewlines,
    settings.showSpaces,
    settings.highlightActiveLine,
    settings.readOnly,
    settings.tabSize,
    settings.indentStyle,
    settings.autoIndent,
  ]);

  useImperativeHandle(ref, () => ({
    focus: () => viewRef.current?.focus(),
    undo: () => {
      if (!viewRef.current) return;
      undo(viewRef.current);
      viewRef.current.focus();
    },
    redo: () => {
      if (!viewRef.current) return;
      redo(viewRef.current);
      viewRef.current.focus();
    },
    insertText: (text: string) => {
      const view = viewRef.current;
      if (!view || settings.readOnly) return;
      const sel = view.state.selection.main;
      view.dispatch({
        changes: {from: sel.from, to: sel.to, insert: text},
        selection: {anchor: sel.from + text.length},
      });
      view.focus();
    },
    wrapSelection: (prefix: string, suffix: string, placeholder = 'テキスト') => {
      const view = viewRef.current;
      if (!view || settings.readOnly) return;
      const sel = view.state.selection.main;
      const selected = view.state.sliceDoc(sel.from, sel.to);
      const inner = selected || placeholder;
      const insert = `${prefix}${inner}${suffix}`;
      view.dispatch({
        changes: {from: sel.from, to: sel.to, insert},
        selection: {
          anchor: sel.from + prefix.length,
          head: sel.from + prefix.length + inner.length,
        },
      });
      view.focus();
    },
    prefixLines: (prefix: string) => {
      const view = viewRef.current;
      if (!view || settings.readOnly) return;
      const sel = view.state.selection.main;
      const startLine = view.state.doc.lineAt(sel.from);
      const endLine = view.state.doc.lineAt(sel.to);
      const changes: Array<{from: number; to: number; insert: string}> = [];
      for (let ln = startLine.number; ln <= endLine.number; ln++) {
        const line = view.state.doc.line(ln);
        changes.push({from: line.from, to: line.from, insert: prefix});
      }
      view.dispatch({changes});
      view.focus();
    },
    replaceSelection: (text: string) => {
      const view = viewRef.current;
      if (!view || settings.readOnly) return;
      const sel = view.state.selection.main;
      view.dispatch({
        changes: {from: sel.from, to: sel.to, insert: text},
        selection: {anchor: sel.from, head: sel.from + text.length},
      });
      view.focus();
    },
    getSelectedText: () => {
      const view = viewRef.current;
      if (!view) return '';
      const sel = view.state.selection.main;
      return view.state.sliceDoc(sel.from, sel.to);
    },
    selectAll: () => {
      const view = viewRef.current;
      if (!view) return;
      selectAll(view);
      view.focus();
    },
    indent: () => {
      if (!viewRef.current || settings.readOnly) return;
      smartIndentMoreCommand(viewRef.current, settings.tabSize, 'space');
      viewRef.current.focus();
    },
    dedent: () => {
      if (!viewRef.current || settings.readOnly) return;
      smartIndentLessCommand(viewRef.current, settings.tabSize);
      viewRef.current.focus();
    },
    copy: async () => {
      const view = viewRef.current;
      if (!view) return false;
      const sel = view.state.selection.main;
      const text = sel.empty ? view.state.doc.lineAt(sel.head).text : view.state.sliceDoc(sel.from, sel.to);
      const nativeOk = androidWriteClipboard(text);
      if (nativeOk !== null) return nativeOk;
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        return false;
      }
    },
    cut: async () => {
      const view = viewRef.current;
      if (!view || settings.readOnly) return false;
      const sel = view.state.selection.main;
      const from = sel.empty ? view.state.doc.lineAt(sel.head).from : sel.from;
      const to = sel.empty ? view.state.doc.lineAt(sel.head).to : sel.to;
      const text = view.state.sliceDoc(from, to);
      const nativeOk = androidWriteClipboard(text);
      if (nativeOk === true) {
        view.dispatch({changes: {from, to, insert: ''}});
        view.focus();
        return true;
      }
      if (nativeOk === false) return false;
      try {
        await navigator.clipboard.writeText(text);
        view.dispatch({changes: {from, to, insert: ''}});
        view.focus();
        return true;
      } catch {
        return false;
      }
    },
    paste: async () => {
      const view = viewRef.current;
      if (!view || settings.readOnly) return false;
      const nativeText = androidReadClipboard();
      if (nativeText !== null) {
        if (!nativeText) return false;
        const sel = view.state.selection.main;
        view.dispatch({
          changes: {from: sel.from, to: sel.to, insert: nativeText},
          selection: {anchor: sel.from + nativeText.length},
        });
        view.focus();
        return true;
      }
      try {
        const text = await navigator.clipboard.readText();
        if (!text) return false;
        const sel = view.state.selection.main;
        view.dispatch({
          changes: {from: sel.from, to: sel.to, insert: text},
          selection: {anchor: sel.from + text.length},
        });
        view.focus();
        return true;
      } catch {
        return false;
      }
    },
    goToLine: (lineNumber: number) => {
      const view = viewRef.current;
      if (!view) return;
      const clamped = Math.max(1, Math.min(lineNumber, view.state.doc.lines));
      const line = view.state.doc.line(clamped);
      view.dispatch({
        selection: {anchor: line.from},
        effects: EditorView.scrollIntoView(line.from, {y: 'center'}),
      });
      view.focus();
    },
    updateSearch: (query: string, replacement: string, opts: FindOptions) => {
      const view = viewRef.current;
      if (!view) return {total: 0, current: 0};
      const sq = new SearchQuery({
        search: query,
        replace: replacement,
        caseSensitive: opts.caseSensitive,
        regexp: opts.regexp,
        wholeWord: opts.wholeWord,
      });
      view.dispatch({effects: setSearchQuery.of(sq)});
      return countSearchMatches(view);
    },
    clearSearch: () => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({effects: setSearchQuery.of(new SearchQuery({search: ''}))});
    },
    findNext: () => {
      const view = viewRef.current;
      if (!view) return {total: 0, current: 0};
      cmFindNext(view);
      return countSearchMatches(view);
    },
    findPrev: () => {
      const view = viewRef.current;
      if (!view) return {total: 0, current: 0};
      cmFindPrevious(view);
      return countSearchMatches(view);
    },
    replaceCurrent: () => {
      const view = viewRef.current;
      if (!view || settings.readOnly) return {total: 0, current: 0};
      cmReplaceNext(view);
      return countSearchMatches(view);
    },
    replaceAll: () => {
      const view = viewRef.current;
      if (!view || settings.readOnly) return 0;
      const before = countSearchMatches(view).total;
      cmReplaceAll(view);
      return before;
    },
    resetHistoryForDoc: (targetDocId: string, newContent: string) => {
      statesRef.current.delete(targetDocId);
      if (targetDocId === currentDocIdRef.current && viewRef.current) {
        const fresh = EditorState.create({
          doc: newContent,
          extensions: buildExtensions(language, resolvedTheme, settings, lineEnding),
        });
        lastContentRef.current = newContent;
        recentLocalContentsRef.current = [];
        viewRef.current.setState(fresh);
        emitStats(viewRef.current);
      }
    },
    getViewSnapshot: () => {
      const view = viewRef.current;
      if (!view) return {cursorFrom: 0, cursorTo: 0, scrollTop: 0, scrollLeft: 0};
      return readViewSnapshot(view);
    },
    setScrollRatio: (ratio: number) => {
      const view = viewRef.current;
      if (!view) return;
      const el = view.scrollDOM;
      const maxScroll = el.scrollHeight - el.clientHeight;
      if (maxScroll <= 0) return;
      const clamped = Math.max(0, Math.min(1, ratio));
      ignoreSyncScrollUntilRef.current = performance.now() + 80;
      el.scrollTop = clamped * maxScroll;
    },
  }));

  // Compute ruler columns
  const effectiveCharW = Math.max(5.5, charWidth);
  const contentOffsetPx = (settings.showLineNumbers ? gutterWidth : 0) + 4;
  const maxVisibleCols = Math.max(
    80,
    Math.ceil((rulerViewportWidth + rulerScrollLeft + 200) / effectiveCharW)
  );
  const rulerCols: number[] = [];
  for (let c = 10; c <= Math.min(maxVisibleCols, 300); c += 10) {
    rulerCols.push(c);
  }

  return (
    <div
      onFocusCapture={() => onFocus?.()}
      className={`flex h-full w-full flex-col overflow-hidden ${settings.showColGuide ? 'fude-col-guide' : ''}`}
      style={
        {
          '--editor-font-family': effectiveFontFamily,
          '--editor-font-size': `${settings.fontSize}px`,
          '--editor-line-height': String(settings.lineHeight),
          '--guide-ch': String(settings.colGuideWidth),
        } as React.CSSProperties
      }
    >
      {settings.showRuler && (
        <div
          className="relative h-6 shrink-0 select-none overflow-hidden border-b text-[10px] tabular-nums"
          style={{
            backgroundColor: 'var(--editor-gutter-bg)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--editor-gutter-text)',
          }}
          aria-hidden="true"
        >
          <div
            className="relative h-full"
            style={{
              marginLeft: `${contentOffsetPx}px`,
              transform: `translateX(${-rulerScrollLeft}px)`,
            }}
          >
            {/* Minor tick marks every 5 columns */}
            {Array.from({length: Math.floor(Math.min(maxVisibleCols, 300) / 5)}, (_, idx) => {
              const col = (idx + 1) * 5;
              const isMajor = col % 10 === 0;
              return (
                <span
                  key={col}
                  className="absolute bottom-0 w-px"
                  style={{
                    left: `${col * effectiveCharW}px`,
                    height: isMajor ? '8px' : '4px',
                    backgroundColor: 'var(--border-strong)',
                  }}
                />
              );
            })}
            {/* Numbers every 10 columns */}
            {rulerCols.map((col) => (
              <span
                key={`lbl-${col}`}
                className="absolute top-0.5 -translate-x-1/2 font-mono text-[9.5px]"
                style={{left: `${col * effectiveCharW}px`}}
              >
                {col}
              </span>
            ))}
            {/* Column guide marker on ruler */}
            {settings.showColGuide && (
              <span
                className="absolute bottom-0 top-0 w-px"
                style={{
                  left: `${settings.colGuideWidth * effectiveCharW}px`,
                  backgroundColor: 'var(--accent)',
                  opacity: 0.55,
                }}
              />
            )}
          </div>
        </div>
      )}
      <div ref={hostRef} className="min-h-0 flex-1 overflow-hidden" />
    </div>
  );
});
