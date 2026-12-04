package io.wuffbeat.mobile;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.Set;

public final class MainActivity extends Activity {
    private static final int CHOOSE_FILE = 6091;
    private static final int MAX_FILES = 32;
    private WebView web;
    private ValueCallback<Uri[]> currentPicker;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        final BundledSite site;
        try {
            site = new BundledSite(getAssets());
        } catch (IOException | RuntimeException error) {
            TextView failed = new TextView(this);
            failed.setText("This WuffBeat build is missing its game files.");
            failed.setPadding(24, 48, 24, 24);
            setContentView(failed);
            return;
        }
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xff201a18);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets edges = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                android.graphics.Insets ime = insets.getInsets(WindowInsets.Type.ime());
                view.setPadding(edges.left, edges.top, edges.right, Math.max(edges.bottom, ime.bottom));
                return insets;
            });
        }
        web = new WebView(this);
        web.setBackgroundColor(0xff201a18);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);

        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setUserAgentString(settings.getUserAgentString() + " WuffBeatNative/0.1.0-alpha.1");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) settings.setSafeBrowsingEnabled(true);

        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return site.intercept(request);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return true;
                Uri url = request.getUrl();
                if (BundledSite.opensGame(url)) return false;
                if (request.hasGesture() && "https".equals(url.getScheme()) && url.getHost() != null
                        && url.getUserInfo() == null) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE)); }
                    catch (ActivityNotFoundException ignored) { }
                }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                request.deny();
            }
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (view.getUrl() == null || !BundledSite.opensGame(Uri.parse(view.getUrl()))) {
                    callback.onReceiveValue(null);
                    return true;
                }
                finishPicker(null);
                currentPicker = callback;
                Intent doc = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                String[] types = chooserMimeTypes(params.getAcceptTypes());
                doc.setType(types.length == 1 ? types[0] : "*/*");
                if (types.length > 1) doc.putExtra(Intent.EXTRA_MIME_TYPES, types);
                doc.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try { startActivityForResult(doc, CHOOSE_FILE); }
                catch (ActivityNotFoundException | SecurityException error) { finishPicker(null); }
                return true;
            }
        });
        if (state == null || web.restoreState(state) == null) web.loadUrl(BundledSite.HOME);
    }

    private static String[] chooserMimeTypes(String[] raw) {
        Set<String> types = new LinkedHashSet<>();
        if (raw != null) for (String item : raw) {
            if (item == null || item.isEmpty()) continue;
            for (String term : item.split(",")) {
                String type = term.trim();
                if (type.contains("/")) types.add(type);
                else if (".zip".equals(type)) types.add("application/zip");
                else if (".pfmap".equals(type) || ".osz".equals(type) || ".osk".equals(type)) return new String[]{"*/*"};
                else if (".mp3".equals(type)) types.add("audio/mpeg");
                else if (".wav".equals(type)) types.add("audio/wav");
                else return new String[]{"*/*"};
            }
        }
        if (types.isEmpty()) return new String[]{"*/*"};
        return types.toArray(new String[0]);
    }

    private void finishPicker(Uri[] selection) {
        ValueCallback<Uri[]> pending = currentPicker;
        currentPicker = null;
        if (pending != null) pending.onReceiveValue(selection);
    }

    private static void addUri(Set<Uri> selection, Uri candidate) {
        if (candidate != null && "content".equals(candidate.getScheme()) && selection.size() < MAX_FILES) {
            selection.add(candidate);
        }
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent result) {
        super.onActivityResult(requestCode, resultCode, result);
        if (requestCode != CHOOSE_FILE) return;
        if (resultCode != RESULT_OK || result == null) {
            finishPicker(null);
            return;
        }
        Set<Uri> selection = new LinkedHashSet<>();
        addUri(selection, result.getData());
        ClipData clips = result.getClipData();
        if (clips != null) for (int i = 0; i < clips.getItemCount() && i < MAX_FILES; i++) {
            addUri(selection, clips.getItemAt(i).getUri());
        }
        finishPicker(selection.isEmpty() ? null : new ArrayList<>(selection).toArray(new Uri[0]));
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        if (web != null) web.saveState(state);
        super.onSaveInstanceState(state);
    }

    @Override protected void onDestroy() {
        finishPicker(null);
        if (web != null) {
            web.stopLoading();
            if (web.getParent() instanceof FrameLayout) ((FrameLayout) web.getParent()).removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
