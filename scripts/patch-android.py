#!/usr/bin/env python3
"""Patch Capacitor's generated Android MainActivity.java with:
1. WindowInsets padding (prevents overlap with status bar, nav bar, and IME keyboard)
   + notifies JS via 'android-ime-change' event so editor auto-scrolls to cursor
2. AndroidSystem JS bridge (syncs status bar / nav bar colors and light/dark icons)
3. AndroidPrint JS bridge (native Android PrintManager for real printing & PDF save)
4. AndroidClipboard JS bridge (native ClipboardManager read/write for reliable paste/copy)
5. AndroidFiles JS bridge (Storage Access Framework open/create/overwrite with persistable URIs)
"""
import glob
import re

files = glob.glob("android/app/src/main/java/**/MainActivity.java", recursive=True)
if not files:
    raise SystemExit("MainActivity.java not found")

path = files[0]
with open(path, "r", encoding="utf-8") as f:
    src = f.read()

m = re.search(r"package\s+([\w.]+);", src)
pkg = m.group(1) if m else "jp.meditor.editor"

java_code = f"""package {pkg};

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {{
    private static final int REQ_OPEN_DOCUMENT = 9101;
    private static final int REQ_CREATE_DOCUMENT = 9102;

    private WebView mPrintWebView;
    private int mLastImeBottom = 0;
    private String mPendingOpenCallbackId = null;
    private String mPendingSaveCallbackId = null;
    private final Map<String, String> mPendingSaveBase64 = new HashMap<>();
    private final List<JSONObject> mPendingIncomingFiles = new ArrayList<>();

    @Override
    protected void onCreate(Bundle savedInstanceState) {{
        super.onCreate(savedInstanceState);

        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING);

        int nightMask = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        int initialBg = (nightMask == Configuration.UI_MODE_NIGHT_YES)
            ? Color.parseColor("#0f1217")
            : Color.parseColor("#f8f9fb");

        View content = findViewById(android.R.id.content);
        if (content != null) {{
            content.setBackgroundColor(initialBg);
            ViewCompat.setOnApplyWindowInsetsListener(content, (v, windowInsets) -> {{
                int barTypes = WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout();
                Insets bars = windowInsets.getInsets(barTypes);
                Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                int bottom = Math.max(bars.bottom, ime.bottom);
                v.setPadding(bars.left, bars.top, bars.right, bottom);

                if (ime.bottom != mLastImeBottom) {{
                    final int newImeBottom = ime.bottom;
                    mLastImeBottom = newImeBottom;
                    notifyImeChanged(newImeBottom);
                }}

                return new WindowInsetsCompat.Builder(windowInsets)
                    .setInsets(barTypes, Insets.NONE)
                    .setInsets(WindowInsetsCompat.Type.ime(), Insets.NONE)
                    .build();
            }});
            ViewCompat.requestApplyInsets(content);
        }}

        if (this.bridge != null && this.bridge.getWebView() != null) {{
            WebView wv = this.bridge.getWebView();
            wv.addJavascriptInterface(new AndroidPrintBridge(), "AndroidPrint");
            wv.addJavascriptInterface(new AndroidSystemBridge(), "AndroidSystem");
            wv.addJavascriptInterface(new AndroidClipboardBridge(), "AndroidClipboard");
            wv.addJavascriptInterface(new AndroidFilesBridge(), "AndroidFiles");
        }}

        neutralizeChildInsets();
        handleIncomingIntent(getIntent(), false);
    }}

    @Override
    protected void onNewIntent(Intent intent) {{
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingIntent(intent, true);
    }}

    private void notifyIncomingFileReady() {{
        if (this.bridge == null || this.bridge.getWebView() == null) return;
        final WebView wv = this.bridge.getWebView();
        runOnUiThread(() ->
            wv.evaluateJavascript("window.dispatchEvent(new CustomEvent('android-open-intent'));", null)
        );
    }}

    @SuppressWarnings("deprecation")
    private void handleIncomingIntent(final Intent intent, final boolean notifyJs) {{
        if (intent == null) return;
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        final String action = intent.getAction();
        if (action == null) return;

        Uri uri = null;
        String sharedText = null;

        if (Intent.ACTION_VIEW.equals(action) || Intent.ACTION_EDIT.equals(action)) {{
            uri = intent.getData();
        }} else if (Intent.ACTION_SEND.equals(action)) {{
            Object streamObj = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (streamObj instanceof Uri) {{
                uri = (Uri) streamObj;
            }} else {{
                CharSequence cs = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
                if (cs != null) sharedText = cs.toString();
            }}
        }}

        if (uri == null && sharedText == null) return;

        // Clear intent so configuration changes don't re-open the same file
        setIntent(new Intent(Intent.ACTION_MAIN));

        if (sharedText != null) {{
            try {{
                JSONObject obj = new JSONObject();
                obj.put("ok", true);
                obj.put("name", "shared.txt");
                obj.put("text", sharedText);
                synchronized (mPendingIncomingFiles) {{
                    mPendingIncomingFiles.add(obj);
                }}
                if (notifyJs) notifyIncomingFileReady();
            }} catch (Exception ignored) {{}}
            return;
        }}

        final Uri targetUri = uri;
        tryTakePersistablePermission(targetUri, intent);
        new Thread(() -> {{
            JSONObject obj = new JSONObject();
            try (InputStream is = getContentResolver().openInputStream(targetUri)) {{
                if (is == null) throw new IllegalStateException("ファイルを読み込めませんでした");
                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                byte[] buf = new byte[16384];
                int n;
                while ((n = is.read(buf)) != -1) {{
                    baos.write(buf, 0, n);
                }}
                String name = queryDisplayName(targetUri);
                String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                obj.put("ok", true);
                obj.put("uri", targetUri.toString());
                obj.put("name", name);
                obj.put("base64", b64);
            }} catch (Exception e) {{
                try {{
                    obj.put("ok", false);
                    obj.put("error", e.getMessage() != null ? e.getMessage() : "外部ファイルを開けませんでした");
                }} catch (Exception ignored) {{}}
            }}
            synchronized (mPendingIncomingFiles) {{
                mPendingIncomingFiles.add(obj);
            }}
            notifyIncomingFileReady();
        }}).start();
    }}

    private void notifyImeChanged(final int imeBottomPx) {{
        if (this.bridge == null || this.bridge.getWebView() == null) return;
        final WebView wv = this.bridge.getWebView();
        final String js = "window.dispatchEvent(new CustomEvent('android-ime-change', {{ detail: {{ imeHeight: " + imeBottomPx + " }} }}));";
        wv.post(() -> wv.evaluateJavascript(js, null));
        wv.postDelayed(() -> wv.evaluateJavascript(js, null), 140);
    }}

    @Override
    public void onResume() {{
        super.onResume();
        neutralizeChildInsets();
    }}

    private void resetPaddingAndMargins(View v) {{
        if (v == null) return;
        v.setPadding(0, 0, 0, 0);
        ViewGroup.LayoutParams lp = v.getLayoutParams();
        if (lp instanceof ViewGroup.MarginLayoutParams) {{
            ViewGroup.MarginLayoutParams mlp = (ViewGroup.MarginLayoutParams) lp;
            if (mlp.leftMargin != 0 || mlp.topMargin != 0 || mlp.rightMargin != 0 || mlp.bottomMargin != 0) {{
                mlp.setMargins(0, 0, 0, 0);
                v.setLayoutParams(mlp);
            }}
        }}
    }}

    // Prevent Capacitor 8's SystemBars plugin from double-applying IME/systemBar padding or margins
    // onto the WebView or its parent CoordinatorLayout (which squishes the WebView to a thin strip).
    private void neutralizeChildInsets() {{
        if (this.bridge == null || this.bridge.getWebView() == null) return;
        View content = findViewById(android.R.id.content);
        WebView wv = this.bridge.getWebView();
        wv.post(() -> {{
            View parent = (wv.getParent() instanceof View) ? (View) wv.getParent() : null;
            if (parent != null && parent != content) {{
                resetPaddingAndMargins(parent);
                ViewCompat.setOnApplyWindowInsetsListener(parent, (pv, in) -> {{
                    resetPaddingAndMargins(pv);
                    return in;
                }});
            }}
            resetPaddingAndMargins(wv);
            ViewCompat.setOnApplyWindowInsetsListener(wv, (w, in) -> {{
                resetPaddingAndMargins(w);
                return in;
            }});
            if (content != null) {{
                ViewCompat.requestApplyInsets(content);
            }}
        }});
    }}

    private String queryDisplayName(Uri uri) {{
        String result = null;
        try (Cursor cursor = getContentResolver().query(
            uri,
            new String[]{{OpenableColumns.DISPLAY_NAME}},
            null,
            null,
            null
        )) {{
            if (cursor != null && cursor.moveToFirst()) {{
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {{
                    result = cursor.getString(idx);
                }}
            }}
        }} catch (Exception ignored) {{}}
        if (result == null || result.isEmpty()) {{
            String seg = uri.getLastPathSegment();
            if (seg != null && !seg.isEmpty()) {{
                int slash = seg.lastIndexOf('/');
                result = (slash >= 0) ? seg.substring(slash + 1) : seg;
            }}
        }}
        return (result == null || result.isEmpty()) ? "untitled.txt" : result;
    }}

    private void tryTakePersistablePermission(Uri uri, Intent data) {{
        try {{
            int flags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
            int takeFlags = (data != null ? data.getFlags() : 0) & flags;
            if (takeFlags == 0) takeFlags = Intent.FLAG_GRANT_READ_URI_PERMISSION;
            getContentResolver().takePersistableUriPermission(uri, takeFlags);
        }} catch (Exception ignored) {{}}
    }}

    private void writeBytesToUri(Uri uri, byte[] bytes) throws Exception {{
        OutputStream os = null;
        try {{
            try {{
                os = getContentResolver().openOutputStream(uri, "wt");
            }} catch (IllegalArgumentException e) {{
                os = getContentResolver().openOutputStream(uri, "w");
            }}
            if (os == null) {{
                throw new IllegalStateException("出力ストリームを開けませんでした");
            }}
            os.write(bytes);
            os.flush();
        }} finally {{
            if (os != null) {{
                try {{ os.close(); }} catch (Exception ignored) {{}}
            }}
        }}
    }}

    private void emitFilesCallback(final String callbackId, final JSONObject payload) {{
        if (callbackId == null || this.bridge == null || this.bridge.getWebView() == null) return;
        final WebView wv = this.bridge.getWebView();
        final String js = "window.__meditorFilesCallback && window.__meditorFilesCallback("
            + JSONObject.quote(callbackId) + "," + payload.toString() + ");";
        runOnUiThread(() -> wv.evaluateJavascript(js, null));
    }}

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {{
        if (requestCode == REQ_OPEN_DOCUMENT) {{
            final String cbId = mPendingOpenCallbackId;
            mPendingOpenCallbackId = null;
            if (resultCode != Activity.RESULT_OK || data == null || data.getData() == null) {{
                try {{
                    JSONObject obj = new JSONObject();
                    obj.put("ok", false);
                    obj.put("cancelled", true);
                    emitFilesCallback(cbId, obj);
                }} catch (Exception ignored) {{}}
                return;
            }}
            final Uri uri = data.getData();
            tryTakePersistablePermission(uri, data);
            new Thread(() -> {{
                JSONObject obj = new JSONObject();
                try (InputStream is = getContentResolver().openInputStream(uri)) {{
                    if (is == null) throw new IllegalStateException("ファイルを読み込めませんでした");
                    ByteArrayOutputStream baos = new ByteArrayOutputStream();
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = is.read(buf)) != -1) {{
                        baos.write(buf, 0, n);
                    }}
                    String name = queryDisplayName(uri);
                    String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                    obj.put("ok", true);
                    obj.put("uri", uri.toString());
                    obj.put("name", name);
                    obj.put("base64", b64);
                }} catch (Exception e) {{
                    try {{
                        obj.put("ok", false);
                        obj.put("error", e.getMessage() != null ? e.getMessage() : "読み込み失敗");
                    }} catch (Exception ignored) {{}}
                }}
                emitFilesCallback(cbId, obj);
            }}).start();
            return;
        }}

        if (requestCode == REQ_CREATE_DOCUMENT) {{
            final String cbId = mPendingSaveCallbackId;
            mPendingSaveCallbackId = null;
            final String b64Data = (cbId != null) ? mPendingSaveBase64.remove(cbId) : null;
            if (resultCode != Activity.RESULT_OK || data == null || data.getData() == null) {{
                try {{
                    JSONObject obj = new JSONObject();
                    obj.put("ok", false);
                    obj.put("cancelled", true);
                    emitFilesCallback(cbId, obj);
                }} catch (Exception ignored) {{}}
                return;
            }}
            final Uri uri = data.getData();
            tryTakePersistablePermission(uri, data);
            new Thread(() -> {{
                JSONObject obj = new JSONObject();
                try {{
                    byte[] bytes = (b64Data != null && !b64Data.isEmpty())
                        ? Base64.decode(b64Data, Base64.DEFAULT)
                        : new byte[0];
                    writeBytesToUri(uri, bytes);
                    String name = queryDisplayName(uri);
                    obj.put("ok", true);
                    obj.put("uri", uri.toString());
                    obj.put("name", name);
                }} catch (Exception e) {{
                    try {{
                        obj.put("ok", false);
                        obj.put("error", e.getMessage() != null ? e.getMessage() : "保存失敗");
                    }} catch (Exception ignored) {{}}
                }}
                emitFilesCallback(cbId, obj);
            }}).start();
            return;
        }}

        super.onActivityResult(requestCode, resultCode, data);
    }}

    private class AndroidClipboardBridge {{
        @JavascriptInterface
        public String readText() {{
            try {{
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm == null || !cm.hasPrimaryClip()) return "";
                ClipData clip = cm.getPrimaryClip();
                if (clip == null || clip.getItemCount() == 0) return "";
                CharSequence cs = clip.getItemAt(0).coerceToText(MainActivity.this);
                return cs != null ? cs.toString() : "";
            }} catch (Exception e) {{
                return "";
            }}
        }}

        @JavascriptInterface
        public boolean writeText(final String text) {{
            try {{
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm == null) return false;
                ClipData clip = ClipData.newPlainText("MEditor", text != null ? text : "");
                cm.setPrimaryClip(clip);
                return true;
            }} catch (Exception e) {{
                return false;
            }}
        }}
    }}

    private class AndroidFilesBridge {{
        @JavascriptInterface
        public boolean isAvailable() {{
            return true;
        }}

        @JavascriptInterface
        public void openFile(final String callbackId) {{
            runOnUiThread(() -> {{
                try {{
                    mPendingOpenCallbackId = callbackId;
                    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("*/*");
                    intent.addFlags(
                        Intent.FLAG_GRANT_READ_URI_PERMISSION
                        | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                        | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                    );
                    startActivityForResult(intent, REQ_OPEN_DOCUMENT);
                }} catch (Exception e) {{
                    mPendingOpenCallbackId = null;
                    try {{
                        JSONObject obj = new JSONObject();
                        obj.put("ok", false);
                        obj.put("error", e.getMessage() != null ? e.getMessage() : "ファイル選択を開けませんでした");
                        emitFilesCallback(callbackId, obj);
                    }} catch (Exception ignored) {{}}
                }}
            }});
        }}

        @JavascriptInterface
        public void saveNewFile(
            final String callbackId,
            final String suggestedName,
            final String mimeType,
            final String base64Data
        ) {{
            runOnUiThread(() -> {{
                try {{
                    mPendingSaveCallbackId = callbackId;
                    mPendingSaveBase64.put(callbackId, base64Data != null ? base64Data : "");
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    String safeMime = (mimeType != null && !mimeType.isEmpty())
                        ? mimeType
                        : "application/octet-stream";
                    intent.setType(safeMime);
                    intent.putExtra(Intent.EXTRA_TITLE,
                        (suggestedName != null && !suggestedName.isEmpty()) ? suggestedName : "untitled.txt");
                    intent.addFlags(
                        Intent.FLAG_GRANT_READ_URI_PERMISSION
                        | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                        | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                    );
                    startActivityForResult(intent, REQ_CREATE_DOCUMENT);
                }} catch (Exception e) {{
                    mPendingSaveCallbackId = null;
                    mPendingSaveBase64.remove(callbackId);
                    try {{
                        JSONObject obj = new JSONObject();
                        obj.put("ok", false);
                        obj.put("error", e.getMessage() != null ? e.getMessage() : "保存ダイアログを開けませんでした");
                        emitFilesCallback(callbackId, obj);
                    }} catch (Exception ignored) {{}}
                }}
            }});
        }}

        @JavascriptInterface
        public String writeFile(final String uriStr, final String base64Data) {{
            JSONObject obj = new JSONObject();
            try {{
                Uri uri = Uri.parse(uriStr);
                byte[] bytes = (base64Data != null && !base64Data.isEmpty())
                    ? Base64.decode(base64Data, Base64.DEFAULT)
                    : new byte[0];
                writeBytesToUri(uri, bytes);
                obj.put("ok", true);
                obj.put("uri", uri.toString());
            }} catch (Exception e) {{
                try {{
                    obj.put("ok", false);
                    obj.put("error", e.getMessage() != null ? e.getMessage() : "上書き保存に失敗しました");
                }} catch (Exception ignored) {{}}
            }}
            return obj.toString();
        }}

        @JavascriptInterface
        public String consumePendingOpenFiles() {{
            JSONArray arr = new JSONArray();
            synchronized (mPendingIncomingFiles) {{
                for (JSONObject obj : mPendingIncomingFiles) {{
                    arr.put(obj);
                }}
                mPendingIncomingFiles.clear();
            }}
            return arr.toString();
        }}
    }}

    private class AndroidSystemBridge {{
        @JavascriptInterface
        public void setTheme(final boolean isDark, final String bgHex) {{
            runOnUiThread(() -> {{
                try {{
                    int color = Color.parseColor(bgHex);
                    View content = findViewById(android.R.id.content);
                    if (content != null) {{
                        content.setBackgroundColor(color);
                    }}
                    getWindow().setStatusBarColor(color);
                    getWindow().setNavigationBarColor(color);
                    WindowInsetsControllerCompat ctrl =
                        new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());
                    ctrl.setAppearanceLightStatusBars(!isDark);
                    ctrl.setAppearanceLightNavigationBars(!isDark);
                }} catch (Exception ignored) {{}}
            }});
        }}
    }}

    private class AndroidPrintBridge {{
        @JavascriptInterface
        public void printHtml(
            final String html,
            final String jobName,
            final String paperSize,
            final String orientation
        ) {{
            runOnUiThread(() -> {{
                WebView webView = new WebView(MainActivity.this);
                webView.getSettings().setJavaScriptEnabled(false);
                webView.setWebViewClient(new WebViewClient() {{
                    @Override
                    public void onPageFinished(WebView view, String url) {{
                        PrintManager printManager =
                            (PrintManager) getSystemService(Context.PRINT_SERVICE);
                        if (printManager == null) return;
                        String safeName = (jobName == null || jobName.isEmpty()) ? "MEditor" : jobName;
                        PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(safeName);

                        PrintAttributes.MediaSize media = PrintAttributes.MediaSize.ISO_A4;
                        if ("B5".equalsIgnoreCase(paperSize)) {{
                            media = PrintAttributes.MediaSize.ISO_B5;
                        }} else if ("Letter".equalsIgnoreCase(paperSize)) {{
                            media = PrintAttributes.MediaSize.NA_LETTER;
                        }}
                        if ("landscape".equalsIgnoreCase(orientation)) {{
                            media = media.asLandscape();
                        }} else {{
                            media = media.asPortrait();
                        }}

                        PrintAttributes attrs = new PrintAttributes.Builder()
                            .setMediaSize(media)
                            .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                            .build();
                        printManager.print(safeName, adapter, attrs);
                    }}
                }});
                mPrintWebView = webView;
                webView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
            }});
        }}
    }}
}}
"""

with open(path, "w", encoding="utf-8") as f:
    f.write(java_code)

print(f"Patched {path} successfully for package {pkg}")


def install_android_icons():
    import os
    src_any = "public/pwa-512x512.png"
    src_mask = "public/pwa-maskable-512x512.png"
    if not os.path.exists(src_any):
        print("Skipping Android icons: public/pwa-512x512.png not found")
        return

    try:
        from PIL import Image, ImageDraw
    except ImportError:
        print("Pillow not installed; skipping Android icon generation")
        return

    base = Image.open(src_any).convert("RGBA")
    mask_src = Image.open(src_mask).convert("RGBA") if os.path.exists(src_mask) else base

    res_root = "android/app/src/main/res"
    legacy_sizes = {
        "mipmap-mdpi": 48,
        "mipmap-hdpi": 72,
        "mipmap-xhdpi": 96,
        "mipmap-xxhdpi": 144,
        "mipmap-xxxhdpi": 192,
    }
    adaptive_sizes = {
        "mipmap-mdpi": 108,
        "mipmap-hdpi": 162,
        "mipmap-xhdpi": 216,
        "mipmap-xxhdpi": 324,
        "mipmap-xxxhdpi": 432,
    }

    for folder, size in legacy_sizes.items():
        out_dir = os.path.join(res_root, folder)
        os.makedirs(out_dir, exist_ok=True)
        sq = base.resize((size, size), Image.LANCZOS)
        sq.save(os.path.join(out_dir, "ic_launcher.png"), "PNG")

        # Circular mask for ic_launcher_round.png
        circ_mask = Image.new("L", (size, size), 0)
        ImageDraw.Draw(circ_mask).ellipse((0, 0, size - 1, size - 1), fill=255)
        rnd = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        rnd.paste(sq, (0, 0), circ_mask)
        rnd.save(os.path.join(out_dir, "ic_launcher_round.png"), "PNG")

    for folder, size in adaptive_sizes.items():
        out_dir = os.path.join(res_root, folder)
        os.makedirs(out_dir, exist_ok=True)
        fg = mask_src.resize((size, size), Image.LANCZOS)
        fg.save(os.path.join(out_dir, "ic_launcher_foreground.png"), "PNG")

    values_dir = os.path.join(res_root, "values")
    os.makedirs(values_dir, exist_ok=True)
    with open(os.path.join(values_dir, "ic_launcher_background.xml"), "w", encoding="utf-8") as bf:
        bf.write(
            '<?xml version="1.0" encoding="utf-8"?>\n'
            '<resources>\n'
            '    <color name="ic_launcher_background">#0A1D66</color>\n'
            '</resources>\n'
        )
    print("Installed MEditor Android launcher icons into all mipmap densities")


def patch_android_manifest():
    manifest_path = "android/app/src/main/AndroidManifest.xml"
    try:
        with open(manifest_path, "r", encoding="utf-8") as mf:
            xml = mf.read()
    except FileNotFoundError:
        print(f"Skipping manifest patch: {manifest_path} not found")
        return

    marker = "<!-- MEDITOR_FILE_INTENTS -->"
    if marker in xml:
        print("AndroidManifest.xml already contains MEditor file intent filters")
        return

    code_exts = [
        "txt", "log", "csv", "md", "markdown", "mdx",
        "html", "htm", "xhtml", "css", "scss", "js", "mjs", "cjs", "jsx",
        "ts", "mts", "tsx", "php", "phtml", "xml", "svg", "json", "jsonc",
        "c", "h", "cpp", "cc", "cxx", "hpp", "hh", "cs", "java",
        "py", "pyw", "rb", "rake", "pl", "pm", "vb", "bas", "vbs",
        "bat", "cmd", "ps1", "psm1", "psd1", "sql",
        "ini", "inf", "conf", "cfg", "tex", "ltx", "sty", "cls",
        "yaml", "yml", "toml", "sh",
    ]
    path_patterns = []
    for ext in code_exts:
        path_patterns.append(f'                <data android:pathPattern=".*\\\\.{ext}" />')
        if ext in ("txt", "log", "csv", "md", "html", "htm", "xml", "json", "bat", "cmd", "ps1", "sql", "ini", "cfg", "tex", "vb", "vbs", "c", "h", "cpp", "cs", "java", "py", "php", "rb", "pl"):
            path_patterns.append(f'                <data android:pathPattern=".*\\\\.{ext.upper()}" />')
    patterns_xml = "\n".join(path_patterns)

    intent_filters = f"""            {marker}
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <action android:name="android.intent.action.EDIT" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="content" />
                <data android:scheme="file" />
                <data android:mimeType="text/*" />
                <data android:mimeType="application/json" />
                <data android:mimeType="application/xml" />
                <data android:mimeType="application/javascript" />
                <data android:mimeType="application/x-javascript" />
                <data android:mimeType="application/ecmascript" />
                <data android:mimeType="application/x-php" />
                <data android:mimeType="application/x-httpd-php" />
                <data android:mimeType="application/x-python" />
                <data android:mimeType="application/x-ruby" />
                <data android:mimeType="application/x-perl" />
                <data android:mimeType="application/sql" />
                <data android:mimeType="application/x-sql" />
                <data android:mimeType="application/x-sh" />
                <data android:mimeType="application/x-bat" />
                <data android:mimeType="application/x-powershell" />
                <data android:mimeType="application/x-tex" />
                <data android:mimeType="application/x-latex" />
                <data android:mimeType="application/x-ini" />
                <data android:mimeType="application/toml" />
                <data android:mimeType="application/yaml" />
                <data android:mimeType="application/x-yaml" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <action android:name="android.intent.action.EDIT" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="content" />
                <data android:scheme="file" />
                <data android:host="*" />
                <data android:mimeType="application/octet-stream" />
{patterns_xml}
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="text/*" />
            </intent-filter>
"""

    updated, count = re.subn(
        r'(<activity[^>]*android:name="\.MainActivity"[^>]*>.*?)(</activity>)',
        lambda match: match.group(1) + intent_filters + "        " + match.group(2),
        xml,
        count=1,
        flags=re.S,
    )
    if count == 0:
        print("Warning: Could not find .MainActivity in AndroidManifest.xml")
        return

    with open(manifest_path, "w", encoding="utf-8") as mf:
        mf.write(updated)
    print(f"Patched {manifest_path} with text/code VIEW, EDIT, and SEND intent filters")


def patch_android_version():
    import json
    gradle_path = "android/app/build.gradle"
    try:
        with open("package.json", "r", encoding="utf-8") as pf:
            pkg_version = str(json.load(pf).get("version", "1.0.0")).strip()
    except Exception:
        pkg_version = "1.0.0"

    parts = [int(p) for p in re.findall(r"\d+", pkg_version)[:3]]
    while len(parts) < 3:
        parts.append(0)
    version_code = max(1, parts[0] * 10000 + parts[1] * 100 + parts[2])

    try:
        with open(gradle_path, "r", encoding="utf-8") as gf:
            gradle = gf.read()
    except FileNotFoundError:
        print(f"Skipping version patch: {gradle_path} not found")
        return

    gradle_new = re.sub(r'versionCode\s+\d+', f'versionCode {version_code}', gradle, count=1)
    gradle_new = re.sub(r'versionName\s+"[^"]*"', f'versionName "{pkg_version}"', gradle_new, count=1)

    with open(gradle_path, "w", encoding="utf-8") as gf:
        gf.write(gradle_new)
    print(f"Synced {gradle_path} version to {pkg_version} (versionCode {version_code})")


patch_android_version()
patch_android_manifest()
install_android_icons()
