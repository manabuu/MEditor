import React, {useEffect, useMemo, useRef} from 'react';
import {marked, type Tokens} from 'marked';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js';
import mermaid from 'mermaid';
import type {EditorTheme} from '../types/editor';

interface MarkdownPreviewProps {
  content: string;
  theme: EditorTheme;
  className?: string;
  idPrefix?: string;
}

let mermaidInitializedTheme: string | null = null;

function ensureMermaidInit(theme: EditorTheme) {
  const mTheme = theme === 'dark' ? 'dark' : theme === 'sepia' ? 'neutral' : 'default';
  if (mermaidInitializedTheme !== mTheme) {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: mTheme,
      fontFamily: '"IBM Plex Sans JP", "Noto Sans JP", sans-serif',
    });
    mermaidInitializedTheme = mTheme;
  }
}

export function buildMarkdownHtml(content: string): string {
  const renderer = new marked.Renderer();

  renderer.code = ({text, lang}: Tokens.Code) => {
    const cleanLang = (lang || '').trim().toLowerCase();
    if (cleanLang === 'mermaid') {
      const encoded = encodeURIComponent(text);
      return `<div class="mermaid-block" data-mermaid="${encoded}"><pre class="text-xs opacity-70">Mermaid 図を描画中...</pre></div>`;
    }
    let highlighted = '';
    if (cleanLang && hljs.getLanguage(cleanLang)) {
      try {
        highlighted = hljs.highlight(text, {language: cleanLang}).value;
      } catch {
        highlighted = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      }
    } else {
      highlighted = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }
    return `<pre><code class="hljs language-${cleanLang || 'text'}">${highlighted}</code></pre>`;
  };

  const raw = marked.parse(content, {
    renderer,
    gfm: true,
    breaks: true,
  }) as string;

  return DOMPurify.sanitize(raw, {
    ADD_ATTR: ['data-mermaid', 'target', 'rel', 'type', 'checked', 'disabled'],
  });
}

export const MarkdownPreview: React.FC<MarkdownPreviewProps> = ({
  content,
  theme,
  className = '',
  idPrefix = 'md',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const html = useMemo(() => buildMarkdownHtml(content), [content]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    ensureMermaidInit(theme);

    let cancelled = false;
    const blocks = Array.from(el.querySelectorAll<HTMLElement>('.mermaid-block[data-mermaid]'));
    blocks.forEach(async (block, idx) => {
      const encoded = block.getAttribute('data-mermaid');
      if (!encoded) return;
      let code = '';
      try {
        code = decodeURIComponent(encoded);
      } catch {
        return;
      }
      if (!code.trim()) return;
      const renderId = `fude-mermaid-${idPrefix}-${idx}-${Math.random().toString(36).slice(2, 7)}`;
      try {
        const {svg} = await mermaid.render(renderId, code);
        if (!cancelled) {
          block.innerHTML = DOMPurify.sanitize(svg, {
            USE_PROFILES: {svg: true, svgFilters: true},
            ADD_TAGS: ['foreignObject'],
            ADD_ATTR: ['dominant-baseline', 'text-anchor', 'marker-end', 'marker-start'],
          });
        }
      } catch {
        if (!cancelled) {
          const escaped = code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
          block.innerHTML = `<div class="w-full text-left"><div class="mb-1 text-xs font-medium" style="color:var(--danger)">Mermaid 構文エラー</div><pre class="m-0 border-0 p-0 text-xs">${escaped}</pre></div>`;
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [html, theme, idPrefix]);

  return (
    <div
      ref={containerRef}
      className={`md-preview ${className}`}
      dangerouslySetInnerHTML={{__html: html}}
    />
  );
};
