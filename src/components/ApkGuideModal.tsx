import React, {useState} from 'react';
import {Check, Copy, Download, Smartphone, X} from 'lucide-react';

interface ApkGuideModalProps {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onInstallPWA: () => void;
  onClose: () => void;
}

const CAPACITOR_CONFIG = `{
  "appId": "jp.meditor.editor",
  "appName": "MEditor",
  "webDir": "dist",
  "bundledWebRuntime": false,
  "android": {
    "allowMixedContent": false,
    "backgroundColor": "#0f1217",
    "captureInput": true
  },
  "server": {
    "androidScheme": "https"
  }
}`;

const BUILD_COMMANDS = `npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
cd android && ./gradlew assembleDebug
# 出力先: android/app/build/outputs/apk/debug/app-debug.apk`;

const GH_WORKFLOW_YML = `name: Build Android APK
on:
  workflow_dispatch:
  push:
    branches: [ main ]
    tags:
      - 'v*'

permissions:
  contents: write

jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 21
      - run: npm install
      - run: npm run build
      - run: npm install @capacitor/core @capacitor/cli @capacitor/android
      - run: npx cap add android && npx cap sync android
      - run: cd android && chmod +x gradlew && ./gradlew assembleDebug
      - run: cp android/app/build/outputs/apk/debug/app-debug.apk MEditor-debug.apk
      - uses: actions/upload-artifact@v4
        with:
          name: MEditor-debug-apk
          path: MEditor-debug.apk
      - uses: softprops/action-gh-release@v2
        with:
          tag_name: \${{ startsWith(github.ref, 'refs/tags/') && github.ref_name || 'latest' }}
          name: \${{ startsWith(github.ref, 'refs/tags/') && github.ref_name || 'MEditor Latest Build' }}
          files: MEditor-debug.apk
          make_latest: true
`;

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], {type: 'text/plain;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const ApkGuideModal: React.FC<ApkGuideModalProps> = ({
  isInstallable,
  isInstalled,
  isIOS,
  onInstallPWA,
  onClose,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 pt-safe pb-safe sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Androidインストール・APK作成手順"
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div
        className="relative flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-primary)',
        }}
      >
        {/* Header */}
        <div
          className="flex h-13 shrink-0 items-center justify-between border-b px-4 sm:px-5"
          style={{borderColor: 'var(--border-subtle)'}}
        >
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4" style={{color: 'var(--accent)'}} />
            <h2 className="text-sm font-semibold">Android インストール & 野良APK作成ガイド</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-hover)]"
            style={{color: 'var(--text-secondary)'}}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 text-sm leading-relaxed thin-scrollbar sm:p-5">
          {/* Option 1: Direct PWA */}
          <section
            className="rounded-xl border p-4"
            style={{backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)'}}
          >
            <h3 className="text-sm font-semibold">方法1: いまスグ Android へインストール（PWA・推奨）</h3>
            <p className="mt-1.5 text-xs" style={{color: 'var(--text-secondary)'}}>
              ブラウザのアドレスバーなしでフルスクリーン動作し、オフラインでも起動・編集できます。apkの署名や更新手間がありません。
            </p>
            {isInstalled ? (
              <p className="mt-3 text-xs font-semibold" style={{color: 'var(--accent)'}}>
                インストール済みアプリとして動作しています。
              </p>
            ) : isInstallable ? (
              <button
                type="button"
                onClick={onInstallPWA}
                className="mt-3 flex h-10 cursor-pointer items-center gap-2 rounded-lg px-4 text-xs font-semibold"
                style={{backgroundColor: 'var(--accent)', color: 'var(--accent-text)'}}
              >
                <Download className="h-4 w-4" />
                MEditor をインストールする
              </button>
            ) : isIOS ? (
              <ol className="mt-2.5 list-decimal space-y-1 pl-5 text-xs" style={{color: 'var(--text-secondary)'}}>
                <li>Safari 下部の「共有」アイコンをタップ</li>
                <li>「ホーム画面に追加」を選択</li>
              </ol>
            ) : (
              <ol className="mt-2.5 list-decimal space-y-1 pl-5 text-xs" style={{color: 'var(--text-secondary)'}}>
                <li>Android の Chrome でこのページを開く</li>
                <li>右上のメニュー「⋮」→「ホーム画面に追加」または「アプリをインストール」をタップ</li>
              </ol>
            )}
          </section>

          {/* Option 2: Sideloadable APK */}
          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold">方法2: 野良APK（.apk）としてビルドする</h3>
              <p className="mt-1 text-xs" style={{color: 'var(--text-secondary)'}}>
                この実行環境では署名済み Android バイナリ（.apk）を直接生成することはできないため、同梱済みの{' '}
                <code className="rounded px-1 py-0.5 font-mono text-[11px]" style={{backgroundColor: 'var(--code-bg)'}}>
                  capacitor.config.json
                </code>{' '}
                を使って GitHub Actions（PC不要・無料）またはローカル環境で APK を作成してください。
              </p>
            </div>

            {/* Download helper files */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => downloadTextFile('capacitor.config.json', CAPACITOR_CONFIG)}
                className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-medium hover:bg-[var(--bg-hover)]"
                style={{borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-canvas)'}}
              >
                <Download className="h-3.5 w-3.5" />
                capacitor.config.json を保存
              </button>
              <button
                type="button"
                onClick={() => downloadTextFile('build-android-apk.yml', GH_WORKFLOW_YML)}
                className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-medium hover:bg-[var(--bg-hover)]"
                style={{borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-canvas)'}}
              >
                <Download className="h-3.5 w-3.5" />
                GitHub Actions用YAMLを保存
              </button>
            </div>

            {/* Local build commands */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="text-xs font-semibold" style={{color: 'var(--text-secondary)'}}>
                  ローカルでビルドするコマンド（Node.js + Android SDK）
                </span>
                <button
                  type="button"
                  onClick={() => copyText('cmd', BUILD_COMMANDS)}
                  className="flex cursor-pointer items-center gap-1 text-xs font-medium"
                  style={{color: 'var(--accent)'}}
                >
                  {copiedId === 'cmd' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedId === 'cmd' ? 'コピー済み' : 'コピー'}
                </button>
              </div>
              <pre
                className="overflow-x-auto rounded-lg border p-3 font-mono text-[11.5px] leading-relaxed"
                style={{
                  backgroundColor: 'var(--code-bg)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {BUILD_COMMANDS}
              </pre>
            </div>

            {/* Android sideload tip */}
            <div
              className="rounded-lg border p-3 text-xs"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              生成された <strong style={{color: 'var(--text-primary)'}}>app-debug.apk</strong> を Android 端末へ転送し、タップするとインストールできます。初回は「提供元不明のアプリのインストールを許可」を有効にしてください。
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
