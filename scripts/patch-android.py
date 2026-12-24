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
import java.util.HashMap;
import java.util.Map;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {{
    private static final int REQ_OPEN_DOCUMENT = 9101;
    private static final int REQ_CREATE_DOCUMENT = 9102;

    private WebView mPrintWebView;
    private int mLastImeBottom = 0;
    private String mPendingOpenCallbackId = null;
    private String mPendingSaveCallbackId = null;
    private final Map<String, String> mPendingSaveBase64 = new HashMap<>();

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


install_android_icons()
