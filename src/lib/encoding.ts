import Encoding, {type EncodingName} from 'encoding-japanese';
import type {FileEncoding, LineEnding} from '../types/editor';

export const ENCODING_OPTIONS: Array<{value: FileEncoding; label: string; short: string}> = [
  {value: 'UTF-8', label: 'UTF-8 (BOMなし)', short: 'UTF-8'},
  {value: 'UTF-8-BOM', label: 'UTF-8 (BOM付き)', short: 'UTF-8 BOM'},
  {value: 'Shift_JIS', label: 'Shift_JIS (CP932)', short: 'Shift_JIS'},
  {value: 'EUC-JP', label: 'EUC-JP', short: 'EUC-JP'},
  {value: 'UTF-16LE', label: 'UTF-16 LE (BOM付き)', short: 'UTF-16LE'},
];

export const LINE_ENDING_OPTIONS: Array<{value: LineEnding; label: string; escape: string}> = [
  {value: 'LF', label: 'LF (\\n)', escape: '\n'},
  {value: 'CRLF', label: 'CRLF (\\r\\n)', escape: '\r\n'},
  {value: 'CR', label: 'CR (\\r)', escape: '\r'},
];

function toEncodingLibName(enc: FileEncoding): EncodingName {
  switch (enc) {
    case 'UTF-8':
    case 'UTF-8-BOM':
      return 'UTF8';
    case 'Shift_JIS':
      return 'SJIS';
    case 'EUC-JP':
      return 'EUCJP';
    case 'UTF-16LE':
      return 'UTF16LE';
  }
}

export function detectEncoding(bytes: Uint8Array): FileEncoding {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return 'UTF-8-BOM';
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return 'UTF-16LE';
  }
  const detected = Encoding.detect(bytes);
  switch (detected) {
    case 'SJIS':
      return 'Shift_JIS';
    case 'EUCJP':
      return 'EUC-JP';
    case 'UTF16LE':
      return 'UTF-16LE';
    default:
      return 'UTF-8';
  }
}

export function detectLineEnding(text: string): LineEnding {
  if (text.includes('\r\n')) return 'CRLF';
  if (text.includes('\n')) return 'LF';
  if (text.includes('\r')) return 'CR';
  return 'CRLF';
}

export function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

export function applyLineEnding(text: string, eol: LineEnding): string {
  const normalized = normalizeLineEndings(text);
  if (eol === 'CRLF') return normalized.replace(/\n/g, '\r\n');
  if (eol === 'CR') return normalized.replace(/\n/g, '\r');
  return normalized;
}

export function decodeBytes(bytes: Uint8Array, encoding: FileEncoding): string {
  if (bytes.length === 0) return '';
  try {
    if (encoding === 'UTF-8-BOM') {
      const sliced =
        bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf
          ? bytes.subarray(3)
          : bytes;
      return new TextDecoder('utf-8', {fatal: false}).decode(sliced);
    }
    if (encoding === 'UTF-8') {
      return new TextDecoder('utf-8', {fatal: false}).decode(bytes);
    }
    if (encoding === 'UTF-16LE') {
      const sliced =
        bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe ? bytes.subarray(2) : bytes;
      return new TextDecoder('utf-16le', {fatal: false}).decode(sliced);
    }
    if (encoding === 'Shift_JIS') {
      try {
        return new TextDecoder('shift_jis', {fatal: false}).decode(bytes);
      } catch {
        const result = Encoding.convert(bytes, {to: 'UNICODE', from: 'SJIS', type: 'string'});
        return typeof result === 'string' ? result : '';
      }
    }
    if (encoding === 'EUC-JP') {
      try {
        return new TextDecoder('euc-jp', {fatal: false}).decode(bytes);
      } catch {
        const result = Encoding.convert(bytes, {to: 'UNICODE', from: 'EUCJP', type: 'string'});
        return typeof result === 'string' ? result : '';
      }
    }
  } catch {
    return new TextDecoder('utf-8', {fatal: false}).decode(bytes);
  }
  return '';
}

export function encodeString(text: string, encoding: FileEncoding, eol: LineEnding): Uint8Array {
  const withEol = applyLineEnding(text, eol);

  if (encoding === 'UTF-8') {
    return new TextEncoder().encode(withEol);
  }
  if (encoding === 'UTF-8-BOM') {
    const body = new TextEncoder().encode(withEol);
    const out = new Uint8Array(body.length + 3);
    out[0] = 0xef;
    out[1] = 0xbb;
    out[2] = 0xbf;
    out.set(body, 3);
    return out;
  }
  if (encoding === 'UTF-16LE') {
    const out = new Uint8Array(withEol.length * 2 + 2);
    out[0] = 0xff;
    out[1] = 0xfe;
    for (let i = 0; i < withEol.length; i++) {
      const code = withEol.charCodeAt(i);
      out[2 + i * 2] = code & 0xff;
      out[2 + i * 2 + 1] = (code >> 8) & 0xff;
    }
    return out;
  }

  const unicodeCodes = Encoding.stringToCode(withEol);
  const converted = Encoding.convert(unicodeCodes, {
    to: toEncodingLibName(encoding),
    from: 'UNICODE',
    type: 'array',
  });
  return new Uint8Array(Array.isArray(converted) ? converted : []);
}

export function getEncodedByteSize(text: string, encoding: FileEncoding, eol: LineEnding): number {
  return encodeString(text, encoding, eol).byteLength;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
