#!/usr/bin/env python3
"""Patch Capacitor's generated Android MainActivity.java with:
1. WindowInsets padding (prevents overlap with status bar, nav bar, and IME keyboard)
2. AndroidSystem JS bridge (syncs status bar / nav bar colors and light/dark icons)
3. AndroidPrint JS bridge (native Android PrintManager for real printing & PDF save)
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

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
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

public class MainActivity extends BridgeActivity {{
    private WebView mPrintWebView;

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
        }}

        neutralizeChildInsets();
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

