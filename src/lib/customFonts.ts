import {FONT_OPTIONS, type CustomFontMeta} from '../types/editor';

interface StoredFontRecord extends CustomFontMeta {
  buffer: ArrayBuffer;
}

const DB_NAME = 'meditor-fonts';
const DB_VERSION = 1;
const STORE_NAME = 'fonts';

const loadedFaceMap = new Map<string, FontFace>();
const dataUrlCache = new Map<string, string>();
const bufferCache = new Map<string, ArrayBuffer>();

function openFontDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, {keyPath: 'id'});
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

function detectFontFormat(fileName: string): {
  mimeType: string;
  format: CustomFontMeta['format'];
} | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.ttf')) return {mimeType: 'font/ttf', format: 'truetype'};
  if (lower.endsWith('.otf')) return {mimeType: 'font/otf', format: 'opentype'};
  if (lower.endsWith('.woff2')) return {mimeType: 'font/woff2', format: 'woff2'};
  if (lower.endsWith('.woff')) return {mimeType: 'font/woff', format: 'woff'};
  return null;
}

function sanitizeDisplayName(fileName: string): string {
  return fileName.replace(/\.(ttf|otf|woff2?)$/i, '').trim() || fileName;
}

async function registerFontFace(record: StoredFontRecord): Promise<void> {
  if (typeof FontFace === 'undefined' || !document.fonts) return;
  if (loadedFaceMap.has(record.id)) return;
  const copy = record.buffer.slice(0);
  const face = new FontFace(record.cssFamily, copy);
  await face.load();
  document.fonts.add(face);
  loadedFaceMap.set(record.id, face);
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export async function listCustomFonts(): Promise<CustomFontMeta[]> {
  if (typeof indexedDB === 'undefined') return [];
  const db = await openFontDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = async () => {
      const records = (req.result as StoredFontRecord[]) ?? [];
      records.sort((a, b) => a.addedAt - b.addedAt);
      const metas: CustomFontMeta[] = [];
      for (const rec of records) {
        bufferCache.set(rec.id, rec.buffer);
        try {
          await registerFontFace(rec);
        } catch {
          // keep metadata even if browser refuses to load a malformed font
        }
        metas.push({
          id: rec.id,
          name: rec.name,
          fileName: rec.fileName,
          cssFamily: rec.cssFamily,
          mimeType: rec.mimeType,
          format: rec.format,
          addedAt: rec.addedAt,
        });
      }
      resolve(metas);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to load fonts'));
  });
}

export async function addCustomFont(file: File): Promise<CustomFontMeta> {
  const fmt = detectFontFormat(file.name);
  if (!fmt) {
    throw new Error('対応していない形式です（.ttf / .otf / .woff / .woff2 を選択してください）');
  }
  const buffer = await file.arrayBuffer();
  const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const cssFamily = `MEditorCustom_${id.replace(/[^a-zA-Z0-9_]/g, '_')}`;
  const record: StoredFontRecord = {
    id,
    name: sanitizeDisplayName(file.name),
    fileName: file.name,
    cssFamily,
    mimeType: fmt.mimeType,
    format: fmt.format,
    addedAt: Date.now(),
    buffer,
  };

  // Validate font loads in browser before storing
  await registerFontFace(record);

  const db = await openFontDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save font'));
  });

  bufferCache.set(record.id, buffer);
  return {
    id: record.id,
    name: record.name,
    fileName: record.fileName,
    cssFamily: record.cssFamily,
    mimeType: record.mimeType,
    format: record.format,
    addedAt: record.addedAt,
  };
}

export async function removeCustomFont(id: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await openFontDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete font'));
  });
  const face = loadedFaceMap.get(id);
  if (face && typeof document !== 'undefined' && document.fonts) {
    try {
      document.fonts.delete(face);
    } catch {
      // ignore
    }
    loadedFaceMap.delete(id);
  }
  bufferCache.delete(id);
  dataUrlCache.delete(id);
}

export async function getCustomFontDataUrl(meta: CustomFontMeta): Promise<string | null> {
  const cached = dataUrlCache.get(meta.id);
  if (cached) return cached;

  let buf = bufferCache.get(meta.id);
  if (!buf && typeof indexedDB !== 'undefined') {
    const db = await openFontDb();
    buf = await new Promise<ArrayBuffer | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(meta.id);
      req.onsuccess = () => {
        const rec = req.result as StoredFontRecord | undefined;
        resolve(rec?.buffer);
      };
      req.onerror = () => reject(req.error);
    });
    if (buf) bufferCache.set(meta.id, buf);
  }
  if (!buf) return null;

  const dataUrl = `data:${meta.mimeType};base64,${arrayBufferToBase64(buf)}`;
  dataUrlCache.set(meta.id, dataUrl);
  return dataUrl;
}

export function resolveFontFamily(fontId: string, customFonts: CustomFontMeta[]): string {
  const custom = customFonts.find((f) => f.id === fontId);
  if (custom) {
    return `"${custom.cssFamily}", "BIZ UDGothic", ui-monospace, monospace`;
  }
  const builtIn = FONT_OPTIONS.find((f) => f.id === fontId);
  return builtIn ? builtIn.family : FONT_OPTIONS[0].family;
}

export function resolvePrintFontTarget(
  printFontId: string,
  editorFontId: string,
  customFonts: CustomFontMeta[],
  isRenderedMarkdown: boolean
): {family: string; customMeta: CustomFontMeta | null} {
  const effectiveId = printFontId === 'editor' ? editorFontId : printFontId;
  const custom = customFonts.find((f) => f.id === effectiveId) ?? null;
  if (custom) {
    return {
      family: `"${custom.cssFamily}", "Noto Sans JP", sans-serif`,
      customMeta: custom,
    };
  }
  const builtIn = FONT_OPTIONS.find((f) => f.id === effectiveId);
  if (builtIn) {
    return {family: builtIn.family, customMeta: null};
  }
  return {
    family: isRenderedMarkdown
      ? '"IBM Plex Sans JP", "Noto Sans JP", sans-serif'
      : FONT_OPTIONS[0].family,
    customMeta: null,
  };
}
