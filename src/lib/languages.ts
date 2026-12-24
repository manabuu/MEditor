import type {Extension} from '@codemirror/state';
import {cpp} from '@codemirror/lang-cpp';
import {css} from '@codemirror/lang-css';
import {html} from '@codemirror/lang-html';
import {java} from '@codemirror/lang-java';
import {javascript} from '@codemirror/lang-javascript';
import {json} from '@codemirror/lang-json';
import {markdown} from '@codemirror/lang-markdown';
import {python} from '@codemirror/lang-python';
import {sql} from '@codemirror/lang-sql';
import {xml} from '@codemirror/lang-xml';
import type {LanguageId} from '../types/editor';

export interface LanguageMeta {
  id: LanguageId;
  label: string;
  extensions: string[];
  hljs: string;
  supportsPreview?: boolean;
}

export const LANGUAGES: LanguageMeta[] = [
  {id: 'plaintext', label: 'プレーンテキスト', extensions: ['txt', 'log', 'csv', 'ini', 'cfg'], hljs: 'plaintext'},
  {id: 'markdown', label: 'Markdown', extensions: ['md', 'markdown', 'mdx'], hljs: 'markdown', supportsPreview: true},
  {id: 'c', label: 'C', extensions: ['c', 'h'], hljs: 'c'},
  {id: 'cpp', label: 'C++', extensions: ['cpp', 'cc', 'cxx', 'hpp', 'hh'], hljs: 'cpp'},
  {id: 'java', label: 'Java', extensions: ['java'], hljs: 'java'},
  {id: 'python', label: 'Python', extensions: ['py', 'pyw'], hljs: 'python'},
  {id: 'html', label: 'HTML', extensions: ['html', 'htm'], hljs: 'xml', supportsPreview: true},
  {id: 'css', label: 'CSS', extensions: ['css', 'scss'], hljs: 'css'},
  {id: 'javascript', label: 'JavaScript', extensions: ['js', 'mjs', 'cjs', 'jsx'], hljs: 'javascript'},
  {id: 'typescript', label: 'TypeScript', extensions: ['ts', 'mts', 'tsx'], hljs: 'typescript'},
  {id: 'json', label: 'JSON', extensions: ['json', 'jsonc'], hljs: 'json'},
  {id: 'xml', label: 'XML / SVG', extensions: ['xml', 'svg', 'xhtml'], hljs: 'xml'},
  {id: 'sql', label: 'SQL', extensions: ['sql'], hljs: 'sql'},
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
    case 'c':
    case 'cpp':
      return cpp();
    case 'java':
      return java();
    case 'python':
      return python();
    case 'html':
      return html();
    case 'css':
      return css();
    case 'javascript':
      return javascript({jsx: true});
    case 'typescript':
      return javascript({jsx: true, typescript: true});
    case 'json':
      return json();
    case 'markdown':
      return markdown();
    case 'xml':
      return xml();
    case 'sql':
      return sql();
    default:
      return [];
  }
}

export function supportsPreview(id: LanguageId): boolean {
  return id === 'markdown' || id === 'html';
}
