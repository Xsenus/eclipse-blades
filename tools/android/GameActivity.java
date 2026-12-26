package ru.xsenplay.eclipse.qa;

import android.app.Activity;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;

/** Offline QA build. All requests stay inside the signed package. */
public final class GameActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private WebView game;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        game = new WebView(this);
        game.setBackgroundColor(0xff060c17);
        WebSettings settings = game.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        game.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !allowed(request);
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (!allowed(request)) return missing();
                Uri uri = request.getUrl();
                String path = uri.getPath().substring(1);
                if (path.isEmpty()) path = "index.html";
                try {
                    InputStream stream = getAssets().open(path);
                    String type = mime(path);
                    return new WebResourceResponse(type, type.startsWith("text/") ? "UTF-8" : null, stream);
                } catch (IOException unavailable) {
                    return missing();
                }
            }
        });
        // WebView padding does not resize the CSS viewport. Resize the child
        // through its parent so edge-to-edge system bars cannot cover controls.
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xff060c17);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets edges = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        root.addView(game);
        setContentView(root);
        root.requestApplyInsets();
        game.loadUrl("https://" + HOST + "/index.html");
    }
    private static boolean allowed(WebResourceRequest request) {
        Uri uri = request.getUrl();
        String path = uri.getPath();
        return "GET".equals(request.getMethod()) && "https".equals(uri.getScheme())
            && HOST.equals(uri.getAuthority()) && path != null && path.startsWith("/")
            && !path.contains("..") && !path.contains("\\");
    }
    private static String mime(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js")) return "text/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".webmanifest")) return "application/manifest+json";
        if (path.endsWith(".woff2")) return "font/woff2";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".webp")) return "image/webp";
        if (path.endsWith(".mp3")) return "audio/mpeg";
        return "text/plain";
    }
    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not found", Collections.emptyMap(), null);
    }

    @Override public void onBackPressed() {
        game.evaluateJavascript("(() => {" +
            "if(!document.querySelector('#game:not(.home), #overlay:not([hidden])')) return false;" +
            "window.dispatchEvent(new KeyboardEvent('keydown', {code:'Escape', key:'Escape'})); return true;" +
            "})()", result -> { if (!"true".equals(result)) finish(); });
    }
    @Override protected void onPause() {
        game.evaluateJavascript("window.dispatchEvent(new Event('blur'))", null);
        game.onPause();
        game.pauseTimers();
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        game.resumeTimers();
        game.onResume();
    }
    @Override protected void onDestroy() {
        game.destroy();
        super.onDestroy();
    }
}
