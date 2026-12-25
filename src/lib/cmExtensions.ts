import {HighlightStyle, syntaxHighlighting} from '@codemirror/language';
import {RangeSetBuilder, type Extension} from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from '@codemirror/view';
import {tags as t} from '@lezer/highlight';
import type {EditorTheme, IndentStyle} from '../types/editor';

export function buildSyntaxTheme(theme: EditorTheme): Extension {
  if (theme === 'dark') {
    const style = HighlightStyle.define([
      {tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.modifier], color: '#ff7ab8', fontWeight: '500'},
      {tag: [t.definitionKeyword, t.moduleKeyword], color: '#ff7ab8'},
      {tag: [t.string, t.special(t.string), t.regexp], color: '#7ee29a'},
      {tag: [t.number, t.integer, t.float, t.bool, t.null, t.atom], color: '#f6b26b'},
      {tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: '#7d8797', fontStyle: 'italic'},
      {tag: [t.function(t.variableName), t.function(t.propertyName), t.labelName], color: '#79a8ff'},
      {tag: [t.typeName, t.className, t.namespace], color: '#c49cff'},
      {tag: [t.tagName], color: '#5fd3c7'},
      {tag: [t.attributeName, t.propertyName], color: '#f6b26b'},
      {tag: [t.variableName], color: '#9ed0ff'},
      {tag: [t.meta], color: '#d7a8ff'},
      {tag: [t.heading], color: '#79a8ff', fontWeight: '700'},
      {tag: [t.strong], fontWeight: '700'},
      {tag: [t.emphasis], fontStyle: 'italic'},
      {tag: [t.link, t.url], color: '#6cb6ff', textDecoration: 'underline'},
      {tag: [t.operator, t.punctuation], color: '#b8c2d2'},
      {tag: [t.invalid], color: '#ff7b72', textDecoration: 'underline'},
    ]);
    return syntaxHighlighting(style);
  }

  if (theme === 'sepia') {
    const style = HighlightStyle.define([
      {tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.modifier], color: '#9c2c4d', fontWeight: '600'},
      {tag: [t.string, t.special(t.string), t.regexp], color: '#2b6a3e'},
      {tag: [t.number, t.integer, t.float, t.bool, t.null, t.atom], color: '#9a4d09'},
      {tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: '#7d705c', fontStyle: 'italic'},
      {tag: [t.function(t.variableName), t.function(t.propertyName), t.labelName], color: '#23519e'},
      {tag: [t.typeName, t.className, t.namespace], color: '#663a8e'},
      {tag: [t.tagName], color: '#1b645c'},
      {tag: [t.attributeName, t.propertyName], color: '#8a5020'},
      {tag: [t.variableName], color: '#1b4f72'},
      {tag: [t.meta], color: '#663a8e'},
      {tag: [t.heading], color: '#6a3a12', fontWeight: '700'},
      {tag: [t.strong], fontWeight: '700'},
      {tag: [t.emphasis], fontStyle: 'italic'},
      {tag: [t.link, t.url], color: '#23519e', textDecoration: 'underline'},
      {tag: [t.operator, t.punctuation], color: '#5c4e3b'},
    ]);
    return syntaxHighlighting(style);
  }

  // Crisp Light Theme
  const style = HighlightStyle.define([
    {tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.modifier], color: '#b4236f', fontWeight: '500'},
    {tag: [t.definitionKeyword, t.moduleKeyword], color: '#b4236f'},
    {tag: [t.string, t.special(t.string), t.regexp], color: '#18753f'},
    {tag: [t.number, t.integer, t.float, t.bool, t.null, t.atom], color: '#b25000'},
    {tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: '#6e7781', fontStyle: 'italic'},
    {tag: [t.function(t.variableName), t.function(t.propertyName), t.labelName], color: '#2052c7'},
    {tag: [t.typeName, t.className, t.namespace], color: '#6f42c1'},
    {tag: [t.tagName], color: '#166660'},
    {tag: [t.attributeName, t.propertyName], color: '#9c4a00'},
    {tag: [t.variableName], color: '#0550ae'},
    {tag: [t.meta], color: '#6f42c1'},
    {tag: [t.heading], color: '#1d46b0', fontWeight: '700'},
    {tag: [t.strong], fontWeight: '700'},
    {tag: [t.emphasis], fontStyle: 'italic'},
    {tag: [t.link, t.url], color: '#2052c7', textDecoration: 'underline'},
    {tag: [t.operator, t.punctuation], color: '#3b434f'},
    {tag: [t.invalid], color: '#c62828', textDecoration: 'underline'},
  ]);
  return syntaxHighlighting(style);
}

class EolWidget extends WidgetType {
  constructor(private symbol: string) {
    super();
  }
  toDOM() {
    const span = document.createElement('span');
    span.className = 'fude-ws-eol';
    span.textContent = this.symbol;
    span.setAttribute('aria-hidden', 'true');
    return span;
  }
  ignoreEvent() {
    return true;
  }
}

const tabMark = Decoration.mark({class: 'fude-ws-tab'});
const spaceMark = Decoration.mark({class: 'fude-ws-space'});
const fwSpaceMark = Decoration.mark({class: 'fude-ws-fwspace'});

export function buildWhitespacePlugin(options: {
  showTabs: boolean;
  showSpaces: boolean;
  showNewlines: boolean;
  eolSymbol: string;
}): Extension {
  const {showTabs, showSpaces, showNewlines, eolSymbol} = options;
  if (!showTabs && !showSpaces && !showNewlines) return [];

  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = this.build(view);
      }
      update(update: ViewUpdate) {
        if (update.docChanged || update.viewportChanged) {
          this.decorations = this.build(update.view);
        }
      }
      build(view: EditorView): DecorationSet {
        const builder = new RangeSetBuilder<Decoration>();
        const doc = view.state.doc;

        for (const {from, to} of view.visibleRanges) {
          let line = doc.lineAt(from);
          while (true) {
            const lineStart = Math.max(line.from, from);
            const lineEnd = Math.min(line.to, to);

            if (showTabs || showSpaces) {
              const text = doc.sliceString(lineStart, lineEnd);
              for (let i = 0; i < text.length; i++) {
                const ch = text.charCodeAt(i);
                const pos = lineStart + i;
                if (showTabs && ch === 9) {
                  builder.add(pos, pos + 1, tabMark);
                } else if (showSpaces && ch === 32) {
                  builder.add(pos, pos + 1, spaceMark);
                } else if (showSpaces && ch === 0x3000) {
                  builder.add(pos, pos + 1, fwSpaceMark);
                }
              }
            }

            if (showNewlines && line.to <= to && line.number < doc.lines) {
              builder.add(
                line.to,
                line.to,
                Decoration.widget({
                  widget: new EolWidget(eolSymbol),
                  side: 1,
                })
              );
            }

            if (line.to >= to || line.number >= doc.lines) break;
            line = doc.line(line.number + 1);
          }
        }
        return builder.finish();
      }
    },
    {
      decorations: (v) => v.decorations,
    }
  );
}

export function detectUseTabIndent(
  view: EditorView,
  lineNumber: number,
  preferredStyle: IndentStyle
): boolean {
  const doc = view.state.doc;
  const currentText = doc.line(lineNumber).text;
  if (currentText.startsWith('\t')) return true;
  if (currentText.startsWith(' ')) return false;

  // Scan nearby lines (above first, then below) to match existing file indentation
  for (let ln = lineNumber - 1; ln >= Math.max(1, lineNumber - 40); ln--) {
    const t = doc.line(ln).text;
    if (t.startsWith('\t')) return true;
    if (t.startsWith('  ')) return false;
  }
  for (let ln = lineNumber + 1; ln <= Math.min(doc.lines, lineNumber + 40); ln++) {
    const t = doc.line(ln).text;
    if (t.startsWith('\t')) return true;
    if (t.startsWith('  ')) return false;
  }
  return preferredStyle === 'tab';
}

export function smartIndentMoreCommand(
  view: EditorView,
  tabSize: number,
  style: IndentStyle
): boolean {
  const {state} = view;
  const sel = state.selection.main;
  const startLine = state.doc.lineAt(sel.from);
  const endLine = state.doc.lineAt(sel.to);
  const unit = style === 'tab' ? '\t' : ' '.repeat(tabSize);

  if (sel.empty) {
    view.dispatch({
      changes: {from: sel.from, to: sel.to, insert: unit},
      selection: {anchor: sel.from + unit.length},
      userEvent: 'input',
    });
    return true;
  }

  const changes: Array<{from: number; to: number; insert: string}> = [];
  for (let ln = startLine.number; ln <= endLine.number; ln++) {
    const line = state.doc.line(ln);
    // Avoid indenting a trailing empty line of a selection
    if (ln > startLine.number && sel.to === line.from) break;
    changes.push({from: line.from, to: line.from, insert: unit});
  }
  view.dispatch({changes, userEvent: 'input.indent'});
  return true;
}

export function smartIndentLessCommand(view: EditorView, tabSize: number): boolean {
  const {state} = view;
  const sel = state.selection.main;
  const startLine = state.doc.lineAt(sel.from);
  const endLine = state.doc.lineAt(sel.to);
  const changes: Array<{from: number; to: number; insert: string}> = [];

  for (let ln = startLine.number; ln <= endLine.number; ln++) {
    const line = state.doc.line(ln);
    if (ln > startLine.number && sel.to === line.from) break;
    if (line.text.startsWith('\t')) {
      changes.push({from: line.from, to: line.from + 1, insert: ''});
    } else {
      let removeCount = 0;
      while (removeCount < tabSize && removeCount < line.text.length && line.text[removeCount] === ' ') {
        removeCount++;
      }
      if (removeCount > 0) {
        changes.push({from: line.from, to: line.from + removeCount, insert: ''});
      }
    }
  }
  if (changes.length === 0) return true;
  view.dispatch({changes, userEvent: 'delete.dedent'});
  return true;
}

/**
 * Smart Enter for Markdown lists & blockquotes plus literal tab/space auto-indent preservation.
 */
export function smartEnterCommand(
  view: EditorView,
  isMarkdown: boolean,
  tabSize: number,
  preferredStyle: IndentStyle = 'tab'
): boolean {
  const {state} = view;
  const sel = state.selection.main;
  const line = state.doc.lineAt(sel.from);
  const before = line.text.slice(0, sel.from - line.from);
  const indentMatch = /^([ \t]*)/.exec(before);
  const baseIndent = indentMatch ? indentMatch[1] : '';

  if (sel.empty && isMarkdown) {
    // Task list continuation
    const taskMatch = /^([ \t]*)([-*+]) \[([ xX])\] (.*)$/.exec(before);
    if (taskMatch) {
      if (taskMatch[4].trim() === '' && sel.head === line.to) {
        view.dispatch({changes: {from: line.from, to: line.to, insert: ''}});
        return true;
      }
      const insert = `\n${taskMatch[1]}${taskMatch[2]} [ ] `;
      view.dispatch({changes: {from: sel.from, to: sel.to, insert}, selection: {anchor: sel.from + insert.length}});
      return true;
    }
    // Bullet list
    const bulletMatch = /^([ \t]*)([-*+]) (.*)$/.exec(before);
    if (bulletMatch) {
      if (bulletMatch[3].trim() === '' && sel.head === line.to) {
        view.dispatch({changes: {from: line.from, to: line.to, insert: ''}});
        return true;
      }
      const insert = `\n${bulletMatch[1]}${bulletMatch[2]} `;
      view.dispatch({changes: {from: sel.from, to: sel.to, insert}, selection: {anchor: sel.from + insert.length}});
      return true;
    }
    // Numbered list
    const numMatch = /^([ \t]*)(\d+)\. (.*)$/.exec(before);
    if (numMatch) {
      if (numMatch[3].trim() === '' && sel.head === line.to) {
        view.dispatch({changes: {from: line.from, to: line.to, insert: ''}});
        return true;
      }
      const nextNum = parseInt(numMatch[2], 10) + 1;
      const insert = `\n${numMatch[1]}${nextNum}. `;
      view.dispatch({changes: {from: sel.from, to: sel.to, insert}, selection: {anchor: sel.from + insert.length}});
      return true;
    }
    // Blockquote
    const quoteMatch = /^([ \t]*> )(.*)$/.exec(before);
    if (quoteMatch) {
      if (quoteMatch[2].trim() === '' && sel.head === line.to) {
        view.dispatch({changes: {from: line.from, to: line.to, insert: ''}});
        return true;
      }
      const insert = `\n${quoteMatch[1]}`;
      view.dispatch({changes: {from: sel.from, to: sel.to, insert}, selection: {anchor: sel.from + insert.length}});
      return true;
    }
  }

  // Code extra indent after {, :, (, [
  const trimmed = before.trimEnd();
  if (sel.empty && (trimmed.endsWith('{') || trimmed.endsWith(':') || trimmed.endsWith('(') || trimmed.endsWith('['))) {
    const useTabIndent = detectUseTabIndent(view, line.number, preferredStyle);
    const unit = useTabIndent ? '\t' : ' '.repeat(tabSize);
    const after = line.text.slice(sel.head - line.from);
    if (
      (trimmed.endsWith('{') && after.startsWith('}')) ||
      (trimmed.endsWith('(') && after.startsWith(')')) ||
      (trimmed.endsWith('[') && after.startsWith(']'))
    ) {
      const insert = `\n${baseIndent}${unit}\n${baseIndent}`;
      view.dispatch({
        changes: {from: sel.from, to: sel.to, insert},
        selection: {anchor: sel.from + 1 + baseIndent.length + unit.length},
      });
      return true;
    }
    const insert = `\n${baseIndent}${unit}`;
    view.dispatch({
      changes: {from: sel.from, to: sel.to, insert},
      selection: {anchor: sel.from + insert.length},
    });
    return true;
  }

  // On an indent-only line, clear the whitespace on the current line and carry it verbatim to the next line
  if (sel.empty && before.length > 0 && /^[ \t]+$/.test(line.text)) {
    const insert = `\n${baseIndent}`;
    view.dispatch({
      changes: {from: line.from, to: sel.to, insert},
      selection: {anchor: line.from + insert.length},
      scrollIntoView: true,
      userEvent: 'input',
    });
    return true;
  }

  // Always preserve exact leading tabs/spaces verbatim instead of letting CodeMirror convert to indentUnit spaces
  const insert = `\n${baseIndent}`;
  view.dispatch({
    changes: {from: sel.from, to: sel.to, insert},
    selection: {anchor: sel.from + insert.length},
    scrollIntoView: true,
    userEvent: 'input',
  });
  return true;
}
