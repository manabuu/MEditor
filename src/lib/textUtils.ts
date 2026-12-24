export function toHalfWidth(text: string): string {
  return text
    .replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, ' ');
}

export function toFullWidth(text: string): string {
  return text
    .replace(/[\x21-\x7e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0xfee0))
    .replace(/ /g, '\u3000');
}

export function sortLines(text: string, desc = false): string {
  const lines = text.split('\n');
  lines.sort((a, b) => a.localeCompare(b, 'ja'));
  if (desc) lines.reverse();
  return lines.join('\n');
}

export function deduplicateLines(text: string): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of text.split('\n')) {
    if (!seen.has(line)) {
      seen.add(line);
      out.push(line);
    }
  }
  return out.join('\n');
}

export function trimTrailingSpaces(text: string): string {
  return text
    .split('\n')
    .map((line) => line.replace(/[ \t\u3000]+$/g, ''))
    .join('\n');
}

export function formatJsonText(text: string, spaces = 2): {ok: true; result: string} | {ok: false; error: string} {
  try {
    const parsed = JSON.parse(text);
    return {ok: true, result: JSON.stringify(parsed, null, spaces)};
  } catch (err) {
    return {ok: false, error: err instanceof Error ? err.message : 'JSON形式が正しくありません'};
  }
}

export function getCurrentTimestamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
