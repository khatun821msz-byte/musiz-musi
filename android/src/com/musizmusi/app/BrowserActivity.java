package com.musizmusi.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

/** Small in-app browser for YouTube, Instagram, ... with a Download button that sends the page link to Musiz Musi. */
public class BrowserActivity extends Activity {
    private static final int BG = Color.parseColor("#0D0B14");
    private WebView web;
    private TextView title;
    private ProgressBar bar;

    private int dp(float v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(BG);

        LinearLayout top = new LinearLayout(this);
        top.setOrientation(LinearLayout.HORIZONTAL);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.setPadding(dp(6), dp(6), dp(8), dp(6));

        Button close = flatButton("✕");
        close.setOnClickListener(v -> finish());
        Button back = flatButton("‹");
        back.setTextSize(TypedValue.COMPLEX_UNIT_SP, 28);
        back.setOnClickListener(v -> { if (web.canGoBack()) web.goBack(); else finish(); });

        title = new TextView(this);
        title.setTextColor(Color.parseColor("#DDDDE6"));
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        title.setSingleLine(true);
        title.setEllipsize(TextUtils.TruncateAt.END);
        title.setPadding(dp(4), 0, dp(8), 0);

        Button dl = new Button(this);
        dl.setText("⬇  Download");
        dl.setAllCaps(false);
        dl.setTextColor(Color.WHITE);
        dl.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        dl.setTypeface(dl.getTypeface(), android.graphics.Typeface.BOLD);
        GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, new int[]{Color.parseColor("#A855F7"), Color.parseColor("#EC4899")});
        g.setCornerRadius(dp(22));
        dl.setBackground(g);
        dl.setPadding(dp(16), 0, dp(16), 0);
        dl.setMinHeight(0); dl.setMinimumHeight(0);
        dl.setOnClickListener(v -> askMode());

        top.addView(close, new LinearLayout.LayoutParams(dp(44), dp(44)));
        top.addView(back, new LinearLayout.LayoutParams(dp(44), dp(44)));
        top.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        top.addView(dl, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(42)));

        bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(100);

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setSupportMultipleWindows(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        // Plain mobile Chrome user agent so sites show their normal mobile pages
        s.setUserAgentString(s.getUserAgentString().replace("; wv", ""));
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                String sch = req.getUrl().getScheme();
                if ("http".equals(sch) || "https".equals(sch)) return false;
                return true; // ignore intent://, app links etc. so we stay in this browser
            }
            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean reload) { title.setText(clean(url)); }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int p) { bar.setProgress(p); bar.setVisibility(p >= 100 ? View.INVISIBLE : View.VISIBLE); }
            @Override
            public void onReceivedTitle(WebView view, String t) { if (t != null && !t.isEmpty()) title.setText(t); }
        });

        root.addView(top, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        root.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3)));
        root.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        setContentView(root);

        String url = getIntent().getStringExtra("url");
        web.loadUrl(url != null ? url : "https://www.google.com/");
    }

    private Button flatButton(String text) {
        Button b = new Button(this);
        b.setText(text);
        b.setTextColor(Color.WHITE);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        b.setBackgroundColor(Color.TRANSPARENT);
        b.setPadding(0, 0, 0, 0);
        b.setMinWidth(0); b.setMinimumWidth(0);
        return b;
    }

    private static String clean(String u) {
        if (u == null) return "";
        return u.replaceFirst("^https?://(www\\.|m\\.)?", "");
    }

    private void askMode() {
        final String url = web.getUrl();
        if (url == null || !url.startsWith("http")) return;
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle("Download this as")
                .setItems(new CharSequence[]{"🎵  Audio (song)", "🎬  Video"}, (d, which) -> send(url, which == 1 ? "video" : "audio"))
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void send(String url, String mode) {
        Intent i = new Intent(this, MainActivity.class);
        i.setAction(MainActivity.ACTION_LINK);
        i.putExtra("url", url);
        i.putExtra("mode", mode);
        i.addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        startActivity(i);
        finish();
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (web != null) { web.stopLoading(); web.loadUrl("about:blank"); web.destroy(); web = null; }
        super.onDestroy();
    }
}
