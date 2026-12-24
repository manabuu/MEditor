import type {Extension} from '@codemirror/state';
import {StreamLanguage} from '@codemirror/language';
import {cpp} from '@codemirror/lang-cpp';
import {css} from '@codemirror/lang-css';
import {html} from '@codemirror/lang-html';
import {java} from '@codemirror/lang-java';
import {javascript} from '@codemirror/lang-javascript';
import {json} from '@codemirror/lang-json';
import {markdown} from '@codemirror/lang-markdown';
import {php} from '@codemirror/lang-php';
import {python} from '@codemirror/lang-python';
import {sql} from '@codemirror/lang-sql';
import {xml} from '@codemirror/lang-xml';
import {csharp} from '@codemirror/legacy-modes/mode/clike';
import {perl} from '@codemirror/legacy-modes/mode/perl';
import {powerShell} from '@codemirror/legacy-modes/mode/powershell';
import {ruby} from '@codemirror/legacy-modes/mode/ruby';
import {stex} from '@codemirror/legacy-modes/mode/stex';
import {vb} from '@codemirror/legacy-modes/mode/vb';
import {vbScript} from '@codemirror/legacy-modes/mode/vbscript';
import type {LanguageId} from '../types/editor';

export interface LanguageMeta {
  id: LanguageId;
  label: string;
  extensions: string[];
  hljs: string;
  supportsPreview?: boolean;
}

const iniMode = StreamLanguage.define({
  startState: () => ({inValue: false}),
  token(stream, state) {
    if (stream.sol()) {
      state.inValue = false;
      stream.eatSpace();
      if (stream.match(/^[;#].*/)) {
        return 'comment';
      }
      if (stream.match(/^\[[^\]]*\]/)) {
        return 'labelName';
      }
    }
    if (stream.eatSpace()) return null;
    if (!state.inValue) {
      if (stream.match(/^[;#].*/)) {
        return 'comment';
      }
      if (stream.match(/^[^=:\r\n]+/)) {
        return 'attributeName';
      }
      if (stream.eat(/[=:]/)) {
        state.inValue = true;
        return 'operator';
      }
    }
    if (stream.match(/^"(?:[^"\\]|\\.)*"/) || stream.match(/^'(?:[^'\\]|\\.)*'/)) {
      return 'string';
    }
    if (stream.match(/^(?:true|false|yes|no|on|off)\b/i)) {
      return 'atom';
    }
    if (stream.match(/^-?\d+(?:\.\d+)?\b/)) {
      return 'number';
    }
    if (stream.match(/[;#].*/)) {
      return 'comment';
    }
    stream.next();
    return null;
  },
});

const BATCH_KEYWORDS = new Set([
  'if', 'else', 'for', 'in', 'do', 'goto', 'call', 'set', 'setlocal', 'endlocal',
  'exit', 'pause', 'echo', 'exist', 'defined', 'not', 'errorlevel', 'equ', 'neq',
  'lss', 'leq', 'gtr', 'geq', 'cd', 'chdir', 'dir', 'copy', 'xcopy', 'robocopy',
  'move', 'del', 'erase', 'ren', 'rename', 'md', 'mkdir', 'rd', 'rmdir', 'type',
  'start', 'pushd', 'popd', 'shift', 'cls', 'color', 'title', 'chcp', 'find',
  'findstr', 'sort', 'more', 'choice', 'timeout', 'ping', 'assoc', 'ftype', 'where',
]);

const batchMode = StreamLanguage.define({
  token(stream) {
    if (stream.sol()) {
      stream.eatSpace();
      if (stream.match(/^::.*/)) return 'comment';
      if (stream.match(/^rem(?:\s|$).*/i)) return 'comment';
      if (stream.match(/^:[A-Za-z0-9_.-]+/)) return 'labelName';
    }
    if (stream.eatSpace()) return null;
    if (stream.match(/^@/)) return 'meta';
    if (stream.match(/^"(?:[^"\\]|\\.)*"/)) return 'string';
    if (stream.match(/^%(?:~[fdpnxsatz$]*(?:[A-Za-z0-9_]+:)?[A-Za-z0-9_]|%[A-Za-z]|[A-Za-z0-9_]+%|\*|[0-9])/)) {
      return 'variableName';
    }
    if (stream.match(/^![A-Za-z0-9_]+!/)) return 'variableName';
    if (stream.match(/^\/[A-Za-z0-9?:_-]+/)) return 'attributeName';
    if (stream.match(/^[&|<>()=+,;]+/)) return 'operator';
    if (stream.match(/^\d+\b/)) return 'number';
    if (stream.match(/^[A-Za-z_][A-Za-z0-9_.-]*/)) {
      const word = stream.current().toLowerCase();
      if (word === 'rem') {
        stream.skipToEnd();
        return 'comment';
      }
      if (BATCH_KEYWORDS.has(word)) return 'keyword';
      return null;
    }
    stream.next();
    return null;
  },
});

export const LANGUAGES: LanguageMeta[] = [
  {id: 'plaintext', label: 'プレーンテキスト', extensions: ['txt', 'log', 'csv', 'cfg'], hljs: 'plaintext'},
  {id: 'markdown', label: 'Markdown', extensions: ['md', 'markdown', 'mdx'], hljs: 'markdown', supportsPreview: true},
  // Web
  {id: 'html', label: 'HTML', extensions: ['html', 'htm'], hljs: 'xml'},
  {id: 'css', label: 'CSS', extensions: ['css', 'scss'], hljs: 'css'},
  {id: 'javascript', label: 'JavaScript', extensions: ['js', 'mjs', 'cjs', 'jsx'], hljs: 'javascript'},
  {id: 'typescript', label: 'TypeScript', extensions: ['ts', 'mts', 'tsx'], hljs: 'typescript'},
  {id: 'php', label: 'PHP', extensions: ['php', 'phtml', 'php5', 'php8'], hljs: 'php'},
  {id: 'xml', label: 'XML / SVG', extensions: ['xml', 'svg', 'xhtml'], hljs: 'xml'},
  {id: 'json', label: 'JSON', extensions: ['json', 'jsonc'], hljs: 'json'},
  // Programming
  {id: 'c', label: 'C', extensions: ['c', 'h'], hljs: 'c'},
  {id: 'cpp', label: 'C++', extensions: ['cpp', 'cc', 'cxx', 'hpp', 'hh'], hljs: 'cpp'},
  {id: 'csharp', label: 'C#', extensions: ['cs'], hljs: 'csharp'},
  {id: 'java', label: 'Java', extensions: ['java'], hljs: 'java'},
  {id: 'python', label: 'Python', extensions: ['py', 'pyw'], hljs: 'python'},
  {id: 'ruby', label: 'Ruby', extensions: ['rb', 'rake'], hljs: 'ruby'},
  {id: 'perl', label: 'Perl', extensions: ['pl', 'pm'], hljs: 'perl'},
  {id: 'vb', label: 'Visual Basic', extensions: ['vb', 'bas'], hljs: 'vbnet'},
  {id: 'vbscript', label: 'VBScript', extensions: ['vbs'], hljs: 'vbscript'},
  // Script & Command
  {id: 'batch', label: 'Windowsバッチ', extensions: ['bat', 'cmd'], hljs: 'dos'},
  {id: 'powershell', label: 'PowerShell', extensions: ['ps1', 'psm1', 'psd1'], hljs: 'powershell'},
  {id: 'sql', label: 'SQL', extensions: ['sql'], hljs: 'sql'},
  // Document & Config
  {id: 'ini', label: 'INIファイル', extensions: ['ini', 'inf', 'conf'], hljs: 'ini'},
  {id: 'tex', label: 'TeX', extensions: ['tex', 'ltx', 'sty', 'cls'], hljs: 'latex'},
];

export function getLanguageMeta(id: LanguageId): LanguageMeta {
  return LANGUAGES.find((l) => l.id === id) ?? LANGUAGES[0];
}

export function detectLanguageFromFilename(filename: string): LanguageId {
  const dot = filename.lastIndexOf('.');
  if (dot < 0) return 'plaintext';
  const ext = filename.slice(dot + 1).toLowerCase();
  const found = LANGUAGES.find((l) => l.extensions.includes(ext));
  return found ? found.id : 'plaintext';
}

export function getCodeMirrorLanguage(id: LanguageId): Extension {
  switch (id) {
    case 'markdown':
      return markdown();
    case 'html':
      return html();
    case 'css':
      return css();
    case 'javascript':
      return javascript({jsx: true});
    case 'typescript':
      return javascript({jsx: true, typescript: true});
    case 'php':
      return php();
    case 'xml':
      return xml();
    case 'json':
      return json();
    case 'c':
    case 'cpp':
      return cpp();
    case 'csharp':
      return StreamLanguage.define(csharp);
    case 'java':
      return java();
    case 'python':
      return python();
    case 'ruby':
      return StreamLanguage.define(ruby);
    case 'perl':
      return StreamLanguage.define(perl);
    case 'vb':
      return StreamLanguage.define(vb);
    case 'vbscript':
      return StreamLanguage.define(vbScript);
    case 'batch':
      return batchMode;
    case 'powershell':
      return StreamLanguage.define(powerShell);
    case 'sql':
      return sql();
    case 'ini':
      return iniMode;
    case 'tex':
      return StreamLanguage.define(stex);
    default:
      return [];
  }
}

export function supportsPreview(id: LanguageId): boolean {
  return id === 'markdown' || id === 'html';
}
