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
import android.graphics.Color;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {{
    private WebView mPrintWebView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {{
        super.onCreate(savedInstanceState);

        View content = findViewById(android.R.id.content);
        if (content != null) {{
            content.setBackgroundColor(Color.WHITE);
            ViewCompat.setOnApplyWindowInsetsListener(content, (v, windowInsets) -> {{
                Insets insets = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout()
                    | WindowInsetsCompat.Type.ime()
                );
                v.setPadding(insets.left, insets.top, insets.right, insets.bottom);
                return WindowInsetsCompat.CONSUMED;
            }});
            ViewCompat.requestApplyInsets(content);
        }}

        if (this.bridge != null && this.bridge.getWebView() != null) {{
            WebView wv = this.bridge.getWebView();
            wv.addJavascriptInterface(new AndroidPrintBridge(), "AndroidPrint");
            wv.addJavascriptInterface(new AndroidSystemBridge(), "AndroidSystem");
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
