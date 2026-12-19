package com.woodstone.alkkagi;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.view.View;
import android.graphics.Color;
import java.io.IOException;

public class MainActivity extends Activity {
    private WebView game;
    private static final String HOST = "game.local";

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        game = new WebView(this);
        game.setBackgroundColor(Color.rgb(24, 39, 34));
        game.setOverScrollMode(View.OVER_SCROLL_NEVER);
        game.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        game.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !HOST.equals(request.getUrl().getHost());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String path = request.getUrl().getPath();
                if (!HOST.equals(request.getUrl().getHost()) || path == null || !path.startsWith("/")) return null;
                String file = path.substring(1);
                if (path.endsWith("/")) file += "index.html";
                // Only serve the packaged site, including nested game entry points.
                if (!file.matches("(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_-]+\\.(html|css|js|png|svg|woff2|wasm|json|orb|txt|mp3)")) {
                    return new WebResourceResponse("text/plain", "UTF-8", new java.io.ByteArrayInputStream(new byte[0]));
                }
                String type;
                switch (file.substring(file.lastIndexOf('.') + 1)) {
                    case "html": type = "text/html"; break;
                    case "css": type = "text/css"; break;
                    case "js": type = "text/javascript"; break;
                    case "png": type = "image/png"; break;
                    case "svg": type = "image/svg+xml"; break;
                    case "woff2": type = "font/woff2"; break;
                    case "wasm": type = "application/wasm"; break;
                    case "json": type = "application/json"; break;
                    case "txt": type = "text/plain"; break;
                    case "mp3": type = "audio/mpeg"; break;
                    default: type = "application/octet-stream";
                }
                String encoding = type.startsWith("text/") ? "UTF-8" : null;
                try { return new WebResourceResponse(type, encoding, getAssets().open(file)); }
                catch (IOException error) { return new WebResourceResponse("text/plain", "UTF-8", new java.io.ByteArrayInputStream("Asset missing".getBytes())); }
            }
        });
        setContentView(game);
        game.loadUrl("https://" + HOST + "/index.html");
    }
    @Override protected void onPause() { super.onPause(); game.onPause(); game.pauseTimers(); }
    @Override protected void onResume() { super.onResume(); if (game != null) { game.onResume(); game.resumeTimers(); } }
    @Override protected void onDestroy() { game.destroy(); super.onDestroy(); }
}
