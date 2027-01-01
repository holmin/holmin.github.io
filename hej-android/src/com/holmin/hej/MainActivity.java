package com.holmin.hej;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipboardManager;
import android.content.Context;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class MainActivity extends Activity {
    private static final String HARNESS_URL = "https://hej-live.eightyx.workers.dev/";
    private static final String COOKIE_NAME = "hej_live_invite";
    private static final Pattern INVITE_PATTERN = Pattern.compile("(?:/invite/|^)([A-Za-z0-9_-]{43})(?:$|[/?#])");
    private WebView webView;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setAllowFileAccess(false);
        webView.getSettings().setAllowContentAccess(false);
        webView.setWebViewClient(new WebViewClient());
        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(webView, false);
        setContentView(webView);

        String existingCookies = cookies.getCookie(HARNESS_URL);
        boolean enrolled = existingCookies != null && existingCookies.contains(COOKIE_NAME + "=");
        String inviteToken = enrolled ? null : clipboardInviteToken();
        if (inviteToken != null) {
            webView.loadUrl(HARNESS_URL + "invite/" + inviteToken + "?app=1");
        } else {
            webView.loadUrl(HARNESS_URL);
        }
    }

    private String clipboardInviteToken() {
        ClipboardManager clipboard = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
        if (clipboard == null || !clipboard.hasPrimaryClip() || clipboard.getPrimaryClip() == null || clipboard.getPrimaryClip().getItemCount() == 0) {
            return null;
        }
        CharSequence text = clipboard.getPrimaryClip().getItemAt(0).getText();
        if (text == null) return null;
        Matcher matcher = INVITE_PATTERN.matcher(text.toString().trim());
        return matcher.find() ? matcher.group(1) : null;
    }

    @Override
    protected void onDestroy() {
        webView.destroy();
        super.onDestroy();
    }
}
