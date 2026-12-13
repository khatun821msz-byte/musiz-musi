package com.musizmusi.app;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final int REQ_FILE = 11, REQ_PERM = 12;
    static MainActivity current;
    static final String ACTION_LINK = "com.musizmusi.app.LINK";
    private String pendingUrl, pendingMode;
    private boolean pageReady;

    WebView web;
    private ValueCallback<Uri[]> fileCallback;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        current = this;
        getWindow().setStatusBarColor(Color.parseColor("#0D0B14"));
        getWindow().setNavigationBarColor(Color.parseColor("#0D0B14"));

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0D0B14"));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setTextZoom(100);
        s.setUseWideViewPort(true);      // obey <meta name=viewport width=device-width>
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        web.setInitialScale(0);
        web.setHorizontalScrollBarEnabled(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW); // lets the app reach the PC downloader on home Wi-Fi

        web.addJavascriptInterface(new Bridge(this), "MusizAndroid");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return LocalServer.handle(MainActivity.this, req);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (!pageReady && url != null && url.contains(HOST)) { pageReady = true; view.postDelayed(MainActivity.this::deliverLink, 1500); }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                openPicker(params);
                return true;
            }
        });

        takeLink(getIntent());
        if (saved != null) web.restoreState(saved);
        else web.loadUrl("https://" + HOST + "/index.html");
    }

    private void openPicker(WebChromeClient.FileChooserParams params) {
        List<String> mimes = new ArrayList<>();
        for (String t : params.getAcceptTypes()) {
            if (t == null) continue;
            for (String part : t.split(",")) {
                part = part.trim();
                if (part.contains("/")) mimes.add(part);
                else if (part.equals(".json")) mimes.add("application/json");
                else if (part.startsWith(".m3u")) mimes.add("audio/x-mpegurl");
            }
        }
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        boolean json = mimes.contains("application/json");
        if (json || mimes.isEmpty()) {
            i.setType("*/*"); // JSON / M3U files often have no proper type on Android
        } else if (mimes.size() == 1) {
            i.setType(mimes.get(0));
        } else {
            i.setType("*/*");
            i.putExtra(Intent.EXTRA_MIME_TYPES, mimes.toArray(new String[0]));
        }
        if (params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE)
            i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        try {
            startActivityForResult(i, REQ_FILE);
        } catch (Exception e) {
            fileCallback.onReceiveValue(null);
            fileCallback = null;
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == REQ_FILE && fileCallback != null) {
            Uri[] out = null;
            if (res == RESULT_OK && data != null) {
                ClipData clip = data.getClipData();
                if (clip != null) {
                    out = new Uri[clip.getItemCount()];
                    for (int k = 0; k < out.length; k++) out[k] = clip.getItemAt(k).getUri();
                } else if (data.getData() != null) {
                    out = new Uri[]{data.getData()};
                }
            }
            fileCallback.onReceiveValue(out);
            fileCallback = null;
            return;
        }
        super.onActivityResult(req, res, data);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        takeLink(intent);
        if (pageReady) deliverLink();
    }

    /** A link from our in-app browser, or "Share → Musiz Musi" from YouTube / Instagram / any app. */
    private void takeLink(Intent i) {
        if (i == null) return;
        String url = null, mode = null;
        if (ACTION_LINK.equals(i.getAction())) { url = i.getStringExtra("url"); mode = i.getStringExtra("mode"); }
        else if (Intent.ACTION_SEND.equals(i.getAction())) url = i.getStringExtra(Intent.EXTRA_TEXT);
        else if (Intent.ACTION_VIEW.equals(i.getAction()) && i.getData() != null && !HOST.equals(i.getData().getHost())) url = i.getData().toString();
        if (url == null || url.trim().isEmpty()) return;
        pendingUrl = url; pendingMode = mode;
        i.setAction(Intent.ACTION_MAIN); // don't handle it twice
    }

    private void deliverLink() {
        if (pendingUrl == null || web == null) return;
        String code = "window.MusizNative && MusizNative.link(" + JSONObject.quote(pendingUrl) + "," + (pendingMode == null ? "null" : JSONObject.quote(pendingMode)) + ")";
        pendingUrl = null; pendingMode = null;
        web.evaluateJavascript(code, null);
    }

    void openBrowser(String url) {
        Intent i = new Intent(this, BrowserActivity.class);
        i.putExtra("url", url);
        startActivity(i);
    }

    void requestMusicPermission() {
        List<String> p = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= 33) {
            p.add(Manifest.permission.READ_MEDIA_AUDIO);
            p.add(Manifest.permission.POST_NOTIFICATIONS);
        } else {
            p.add(Manifest.permission.READ_EXTERNAL_STORAGE);
        }
        requestPermissions(p.toArray(new String[0]), REQ_PERM);
    }

    boolean hasMusicPermission() {
        String perm = Build.VERSION.SDK_INT >= 33 ? Manifest.permission.READ_MEDIA_AUDIO : Manifest.permission.READ_EXTERNAL_STORAGE;
        return checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] results) {
        if (req == REQ_PERM) js("window.MusizNative && MusizNative.permission(" + hasMusicPermission() + ")");
    }

    /** Run JavaScript in the page (safe from any thread). */
    void js(final String code) {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(code, null); });
    }

    static void sendAction(String action, long arg) {
        MainActivity a = current;
        if (a != null) a.js("window.MusizNative && MusizNative.action('" + action + "'," + arg + ")");
    }

    void setKeepScreenOn(boolean on) {
        runOnUiThread(() -> {
            if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(window.MusizNative && MusizNative.back()) ? 'yes' : 'no'", v -> {
            if (v == null || !v.contains("yes")) moveTaskToBack(true);
        });
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) web.saveState(out);
    }

    // Note: we deliberately do NOT call web.onPause() so music keeps playing in the background.

    @Override
    protected void onDestroy() {
        if (current == this) current = null;
        PlaybackService.stop(this);
        if (web != null) {
            web.loadUrl("about:blank");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
