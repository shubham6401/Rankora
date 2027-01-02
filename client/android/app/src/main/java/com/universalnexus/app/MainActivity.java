package com.universalnexus.app;

import android.app.DownloadManager;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            WebSettings settings = webView.getSettings();
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setAllowFileAccess(true);
            settings.setLoadWithOverviewMode(true);
            settings.setUseWideViewPort(true);

            CookieManager.getInstance().setAcceptCookie(true);
            CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

            webView.addJavascriptInterface(new AndroidDownloadBridge(), "UniversalNexusAndroid");

            webView.setDownloadListener((url, userAgent, contentDisposition, mimetype, contentLength) -> {
                if (url == null) return;
                if (url.startsWith("http://") || url.startsWith("https://")) {
                    String suggestedName = URLUtil.guessFileName(url, contentDisposition, mimetype);
                    enqueueSystemDownload(url, suggestedName, mimetype);
                }
            });
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = bridge != null ? bridge.getWebView() : null;
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    setEnabled(true);
                }
            }
        });
    }

    @Override
    public void onPause() {
        try {
            CookieManager.getInstance().flush();
        } catch (Exception ignored) {}
        super.onPause();
    }

    @Override
    public void onStop() {
        try {
            CookieManager.getInstance().flush();
        } catch (Exception ignored) {}
        super.onStop();
    }

    private void showToast(String message) {
        new Handler(Looper.getMainLooper()).post(() ->
            Toast.makeText(MainActivity.this, message, Toast.LENGTH_LONG).show()
        );
    }

    private void enqueueSystemDownload(String url, String fileName, String mimeType) {
        try {
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
            if (mimeType != null && !mimeType.trim().isEmpty()) {
                request.setMimeType(mimeType);
            }
            request.addRequestHeader("Cookie", CookieManager.getInstance().getCookie(url));
            request.setTitle(fileName);
            request.setDescription("Downloading from Universal Nexus");
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);

            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm != null) {
                dm.enqueue(request);
                showToast("Downloading " + fileName + " to Downloads");
            }
        } catch (Exception ex) {
            showToast("Download failed: " + ex.getMessage());
        }
    }

    private class AndroidDownloadBridge {
        @JavascriptInterface
        public void saveBase64File(String base64Data, String fileName, String mimeType) {
            try {
                if (base64Data == null || base64Data.isEmpty()) return;
                byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
                String safeName = (fileName == null || fileName.trim().isEmpty())
                    ? "universal-nexus-export.bin"
                    : fileName.replaceAll("[\\\\/:*?\"<>|]", "_");
                String safeMime = (mimeType == null || mimeType.trim().isEmpty())
                    ? "application/octet-stream"
                    : mimeType;

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Downloads.MIME_TYPE, safeMime);
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/UniversalNexus");

                    ContentResolver resolver = getContentResolver();
                    Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri != null) {
                        try (OutputStream out = resolver.openOutputStream(uri)) {
                            if (out != null) {
                                out.write(bytes);
                            }
                        }
                    }
                } else {
                    File downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                    File targetDir = new File(downloadsDir, "UniversalNexus");
                    if (!targetDir.exists()) targetDir.mkdirs();
                    File outFile = new File(targetDir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(bytes);
                    }
                }
                showToast("Saved " + safeName + " to Downloads/UniversalNexus");
            } catch (Exception ex) {
                showToast("Could not save file: " + ex.getMessage());
            }
        }

        @JavascriptInterface
        public void downloadUrl(String url, String fileName) {
            enqueueSystemDownload(url, fileName != null ? fileName : "universal-nexus-file", null);
        }

        @JavascriptInterface
        public void saveSession(String sessionJson) {
            try {
                SharedPreferences prefs = getSharedPreferences("UniversalNexusAuth", Context.MODE_PRIVATE);
                prefs.edit().putString("auth_session", sessionJson != null ? sessionJson : "").commit();
                CookieManager.getInstance().flush();
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public String getSession() {
            try {
                SharedPreferences prefs = getSharedPreferences("UniversalNexusAuth", Context.MODE_PRIVATE);
                return prefs.getString("auth_session", "");
            } catch (Exception ignored) {
                return "";
            }
        }

        @JavascriptInterface
        public void clearSession() {
            try {
                SharedPreferences prefs = getSharedPreferences("UniversalNexusAuth", Context.MODE_PRIVATE);
                prefs.edit().remove("auth_session").commit();
                CookieManager.getInstance().flush();
            } catch (Exception ignored) {}
        }
    }
}
