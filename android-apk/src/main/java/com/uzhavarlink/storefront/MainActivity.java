package com.uzhavarlink.storefront;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import android.content.Intent;
import android.net.Uri;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.app.AlertDialog;
import android.content.Context;
import java.io.*;

public class MainActivity extends Activity {
    private WebView web;
    private ValueCallback<Uri[]> photoResult;
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request,result,data);
        if (request == 7 && photoResult != null) {
            photoResult.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));
            photoResult = null;
        }
    }
    private static final String HOST = "appassets.androidplatform.net";
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        registerCrashRecorder();
        showPreviousCrash();
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!HOST.equals(uri.getHost())) return null;
                String path = uri.getPath();
                if (path == null || path.contains("..")) return missing();
                String asset = path.equals("/") ? "index.html" : path.substring(1);
                String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(MimeTypeMap.getFileExtensionFromUrl(asset));
                if (asset.endsWith(".js")) mime = "application/javascript";
                if (asset.endsWith(".css")) mime = "text/css";
                try { return new WebResourceResponse(mime, null, getAssets().open(asset)); }
                catch(IOException e) { return missing(); }
            }
            private WebResourceResponse missing() {
                return new WebResourceResponse("text/plain","UTF-8",404,"Missing",null,null);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if ("https".equals(u.getScheme()) && HOST.equals(u.getHost())) return false;
                if (r.isForMainFrame() && ("tel".equals(u.getScheme()) || "https".equals(u.getScheme()))) {
                    Intent i = new Intent("tel".equals(u.getScheme()) ? Intent.ACTION_DIAL : Intent.ACTION_VIEW,u);
                    try { startActivity(i); } catch (android.content.ActivityNotFoundException ignored) {}
                }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (photoResult != null) photoResult.onReceiveValue(null);
                photoResult = callback;
                Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
                try { startActivityForResult(picker,7); }
                catch (android.content.ActivityNotFoundException e) { photoResult.onReceiveValue(null); photoResult=null; }
                return true;
            }
        });
        FirebasePhone.attach(this, web, "https://" + HOST);
        setContentView(web);
        web.loadUrl("https://" + HOST + "/");
    }

    private void registerCrashRecorder() {
        Thread.UncaughtExceptionHandler previous = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, error) -> {
            try (FileOutputStream output = openFileOutput("last-crash.txt", MODE_PRIVATE)) {
                StringWriter details = new StringWriter();
                error.printStackTrace(new PrintWriter(details));
                output.write(details.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
            } catch (Exception ignored) {
            }
            if (previous != null) previous.uncaughtException(thread, error);
        });
    }

    private void showPreviousCrash() {
        File report = new File(getFilesDir(), "last-crash.txt");
        if (!report.isFile()) return;
        try {
            byte[] bytes = java.nio.file.Files.readAllBytes(report.toPath());
            String details = new String(bytes, java.nio.charset.StandardCharsets.UTF_8);
            AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Last app crash details")
                .setMessage(details)
                .setPositiveButton("Copy details", (window, which) -> {
                    ClipboardManager clipboard = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    clipboard.setPrimaryClip(ClipData.newPlainText("Uzhavar Link crash details", details));
                    report.delete();
                })
                .setNegativeButton("Close", (window, which) -> {})
                .create();
            dialog.show();
            dialog.getWindow().setLayout(
                (int) (getResources().getDisplayMetrics().widthPixels * 0.9),
                (int) (getResources().getDisplayMetrics().heightPixels * 0.7));
        } catch (Exception ignored) {
        }
    }
    @Override public void onBackPressed() { if(web.canGoBack()) web.goBack(); else super.onBackPressed(); }
}
