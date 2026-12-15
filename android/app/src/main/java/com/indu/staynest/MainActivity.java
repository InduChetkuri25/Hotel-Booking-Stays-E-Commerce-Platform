package com.indu.staynest;

import android.app.Activity;
import android.content.*;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.*;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/** Local packaged UI with a private HTTPS origin. Android owns sharing, photos and navigation. */
public final class MainActivity extends Activity {
    private static final String LOCAL = "appassets.androidplatform.net";
    private static final Set<String> MEDIA = new HashSet<>(Arrays.asList(
        "en.wikipedia.org", "commons.wikimedia.org", "upload.wikimedia.org"));
    private WebView page;
    private ValueCallback<Uri[]> selectedImage;
    private static final int PICK_IMAGE = 71;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        android.widget.FrameLayout frame = new android.widget.FrameLayout(this);
        page = new WebView(this);
        frame.addView(page);
        page.setBackgroundColor(Color.rgb(255,252,246));
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            frame.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(frame);
        WebSettings settings = page.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUserAgentString(settings.getUserAgentString() + " StayNestAndroid/1.2");
        CookieManager.getInstance().setAcceptCookie(false);
        page.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("https".equals(uri.getScheme()) && "GET".equals(request.getMethod())) {
                    if (LOCAL.equals(uri.getAuthority())) return bundled(uri.getPath());
                    if (!request.isForMainFrame() && MEDIA.contains(uri.getAuthority())) return null;
                }
                return denied();
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("https".equals(uri.getScheme()) && LOCAL.equals(uri.getAuthority())) return false;
                if (!request.isForMainFrame() || !request.hasGesture()) return true;
                if ("staynest-print".equals(uri.getScheme()) && "receipt".equals(uri.getHost())) {
                    android.print.PrintManager manager = getSystemService(android.print.PrintManager.class);
                    if (manager != null) {
                        manager.print("StayNest", view.createPrintDocumentAdapter("StayNest"), new android.print.PrintAttributes.Builder().build());
                    } else message("Printing is unavailable.");
                } else if ("staynest-share".equals(uri.getScheme())) {
                    share(uri.getQueryParameter("text"));
                } else if ("https".equals(uri.getScheme())) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
                    } catch (ActivityNotFoundException ex) {
                        message("Install a browser or Maps to open this link.");
                    }
                }
                return true;
            }
        });
        page.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (selectedImage != null) selectedImage.onReceiveValue(null);
                selectedImage = callback;
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("image/*").putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/jpeg","image/png","image/webp"});
                try { startActivityForResult(pick, PICK_IMAGE); }
                catch (ActivityNotFoundException e) {
                    selectedImage.onReceiveValue(null);
                    selectedImage = null;
                    message("No photo picker available.");
                }
                return true;
            }
        });
        page.setDownloadListener((url, agent, disposition, mime, size) -> {
            String type = "data:text/plain;charset=utf-8,";
            if (url.startsWith(type)) share(Uri.decode(url.substring(type.length())));
        });
        if (Build.VERSION.SDK_INT >= 33)
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::back);
        if (state == null || page.restoreState(state) == null)
            page.loadUrl("https://" + LOCAL + "/mobile.html");
    }

    private WebResourceResponse bundled(String path) {
        if (path == null || path.contains("..") || !path.matches("/[A-Za-z0-9_./-]+")) return denied();
        String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(path.substring(path.lastIndexOf('.')+1));
        if (path.endsWith(".js")) type = "application/javascript";
        if (path.endsWith(".wasm")) type = "application/wasm";
        if (path.endsWith(".webp")) type = "image/webp";
        if (path.endsWith(".woff2")) type = "font/woff2";
        if (path.endsWith(".svg")) type = "image/svg+xml";
        if (type == null) type = "application/octet-stream";
        try {
            return new WebResourceResponse(type, type.startsWith("text/") ? "UTF-8" : null,
                getAssets().open(path.substring(1)));
        } catch (IOException e) { return denied(); }
    }
    private WebResourceResponse denied() {
        return new WebResourceResponse("text/plain","UTF-8",404,"Unavailable",null,new ByteArrayInputStream(new byte[0]));
    }
    private void message(String text) { Toast.makeText(this,text,Toast.LENGTH_SHORT).show(); }
    private void share(String text) {
        if (text==null || text.length()>10000) return;
        Intent share = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,text);
        startActivity(Intent.createChooser(share,"Share from StayNest"));
    }
    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data) {
        super.onActivityResult(requestCode,resultCode,data);
        if (requestCode!=PICK_IMAGE || selectedImage==null) return;
        Uri image = resultCode==RESULT_OK && data!=null ? data.getData() : null;
        boolean valid = image!=null && "content".equals(image.getScheme());
        selectedImage.onReceiveValue(valid ? new Uri[]{image} : null);
        selectedImage=null;
    }
    private void back() {
        if (page.canGoBack()) page.goBack();
        else if (page.getUrl()!=null && page.getUrl().contains("#/") && !page.getUrl().endsWith("#/"))
            page.evaluateJavascript("location.replace('#/')",null);
        else finish();
    }
    @Override public void onBackPressed() { back(); }
    @Override protected void onSaveInstanceState(Bundle state) {
        page.saveState(state);
        super.onSaveInstanceState(state);
    }
    @Override protected void onDestroy() {
        if (selectedImage!=null) selectedImage.onReceiveValue(null);
        page.destroy();
        super.onDestroy();
    }
}
