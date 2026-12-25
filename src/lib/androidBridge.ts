export interface AndroidOpenFileResult {
  ok: boolean;
  cancelled?: boolean;
  uri?: string;
  name?: string;
  base64?: string;
  text?: string;
  error?: string;
}

export interface AndroidSaveFileResult {
  ok: boolean;
  cancelled?: boolean;
  uri?: string;
  name?: string;
  error?: string;
}

interface AndroidClipboardInterface {
  readText: () => string;
  writeText: (text: string) => boolean;
}

interface AndroidFilesInterface {
  isAvailable: () => boolean;
  openFile: (callbackId: string) => void;
  saveNewFile: (callbackId: string, suggestedName: string, mimeType: string, base64Data: string) => void;
  writeFile: (uri: string, base64Data: string) => string;
  consumePendingOpenFiles?: () => string;
}

interface WindowWithAndroid extends Window {
  AndroidClipboard?: AndroidClipboardInterface;
  AndroidFiles?: AndroidFilesInterface;
  __meditorFilesCallback?: (callbackId: string, payload: unknown) => void;
}

const pendingCallbacks = new Map<string, (payload: unknown) => void>();
let callbackSeq = 0;

function ensureCallbackDispatcher() {
  if (typeof window === 'undefined') return;
  const w = window as WindowWithAndroid;
  if (!w.__meditorFilesCallback) {
    w.__meditorFilesCallback = (callbackId: string, payload: unknown) => {
      const resolve = pendingCallbacks.get(callbackId);
      if (resolve) {
        pendingCallbacks.delete(callbackId);
        resolve(payload);
      }
    };
  }
}

export function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function getMimeTypeForFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.txt') || lower.endsWith('.log')) return 'text/plain';
  // Use octet-stream for code/config extensions so Android SAF doesn't forcibly append ".txt"
  return 'application/octet-stream';
}

export function hasAndroidClipboard(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof (window as WindowWithAndroid).AndroidClipboard?.readText === 'function';
}

export function androidReadClipboard(): string | null {
  try {
    const bridge = (window as WindowWithAndroid).AndroidClipboard;
    if (!bridge || typeof bridge.readText !== 'function') return null;
    return bridge.readText();
  } catch {
    return null;
  }
}

export function androidWriteClipboard(text: string): boolean | null {
  try {
    const bridge = (window as WindowWithAndroid).AndroidClipboard;
    if (!bridge || typeof bridge.writeText !== 'function') return null;
    return bridge.writeText(text);
  } catch {
    return null;
  }
}

export function hasAndroidFiles(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = (window as WindowWithAndroid).AndroidFiles;
  return !!(bridge && typeof bridge.openFile === 'function' && bridge.isAvailable?.());
}

export function androidOpenFile(): Promise<AndroidOpenFileResult> {
  const bridge = (window as WindowWithAndroid).AndroidFiles;
  if (!bridge) return Promise.resolve({ok: false, error: 'Android file bridge unavailable'});
  ensureCallbackDispatcher();
  const id = `open_${++callbackSeq}_${Date.now()}`;
  return new Promise((resolve) => {
    pendingCallbacks.set(id, (payload) => {
      resolve((payload as AndroidOpenFileResult) ?? {ok: false, error: 'Empty response'});
    });
    try {
      bridge.openFile(id);
    } catch (err) {
      pendingCallbacks.delete(id);
      resolve({ok: false, error: err instanceof Error ? err.message : 'Failed to open picker'});
    }
  });
}

export function androidSaveNewFile(suggestedName: string, bytes: Uint8Array): Promise<AndroidSaveFileResult> {
  const bridge = (window as WindowWithAndroid).AndroidFiles;
  if (!bridge) return Promise.resolve({ok: false, error: 'Android file bridge unavailable'});
  ensureCallbackDispatcher();
  const id = `save_${++callbackSeq}_${Date.now()}`;
  const mime = getMimeTypeForFilename(suggestedName);
  const b64 = bytesToBase64(bytes);
  return new Promise((resolve) => {
    pendingCallbacks.set(id, (payload) => {
      resolve((payload as AndroidSaveFileResult) ?? {ok: false, error: 'Empty response'});
    });
    try {
      bridge.saveNewFile(id, suggestedName, mime, b64);
    } catch (err) {
      pendingCallbacks.delete(id);
      resolve({ok: false, error: err instanceof Error ? err.message : 'Failed to open save picker'});
    }
  });
}

export function androidWriteFile(uri: string, bytes: Uint8Array): AndroidSaveFileResult {
  const bridge = (window as WindowWithAndroid).AndroidFiles;
  if (!bridge) return {ok: false, error: 'Android file bridge unavailable'};
  try {
    const raw = bridge.writeFile(uri, bytesToBase64(bytes));
    return JSON.parse(raw) as AndroidSaveFileResult;
  } catch (err) {
    return {ok: false, error: err instanceof Error ? err.message : 'Write failed'};
  }
}

export function androidConsumePendingFiles(): AndroidOpenFileResult[] {
  if (typeof window === 'undefined') return [];
  const bridge = (window as WindowWithAndroid).AndroidFiles;
  if (!bridge || typeof bridge.consumePendingOpenFiles !== 'function') return [];
  try {
    const raw = bridge.consumePendingOpenFiles();
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as AndroidOpenFileResult[]) : [];
  } catch {
    return [];
  }
}

export function hexToSelectionRgba(hex: string, isDark: boolean): string {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const alpha = isDark ? 0.6 : 0.48;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
