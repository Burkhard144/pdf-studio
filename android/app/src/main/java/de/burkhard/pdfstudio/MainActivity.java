package de.burkhard.pdfstudio;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.os.Parcelable;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * PDF Studio als Android-App: zeigt die Web-App aus den Assets in einem WebView.
 * - Speichern unter (Ordner wählen) und Teilen über Android
 * - "Öffnen mit" / Standard-App für PDF sowie Dateien über "Teilen" empfangen
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/assets/www/index.html";
    private static final int REQ_CHOOSE = 1;
    private static final int REQ_SAVE = 2;

    private WebView web;
    private WebViewAssetLoader loader;
    private ValueCallback<Uri[]> fileCallback;

    private final List<Uri> incoming = new ArrayList<>();
    private final List<JSONObject> pending = new ArrayList<>();
    private boolean jsReady = false;

    private ByteArrayOutputStream saveBuffer;
    private String saveName = "dokument.pdf";
    private String saveMime = "application/pdf";
    private byte[] saveBytes;

    private static final Map<String, String> MIME = new HashMap<>();
    static {
        MIME.put("html", "text/html");
        MIME.put("htm", "text/html");
        MIME.put("js", "application/javascript");
        MIME.put("mjs", "application/javascript");
        MIME.put("json", "application/json");
        MIME.put("webmanifest", "application/manifest+json");
        MIME.put("css", "text/css");
        MIME.put("svg", "image/svg+xml");
        MIME.put("png", "image/png");
        MIME.put("jpg", "image/jpeg");
        MIME.put("ttf", "font/ttf");
        MIME.put("woff2", "font/woff2");
        MIME.put("wasm", "application/wasm");
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView.setWebContentsDebuggingEnabled(true);
        web = new WebView(this);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);

        loader = new WebViewAssetLoader.Builder()
                .setDomain(HOST)
                .addPathHandler("/assets/", this::assetResponse)
                .addPathHandler("/incoming/", this::incomingResponse)
                .build();

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, u));
                } catch (Exception e) {
                    toast("Link kann nicht geöffnet werden");
                }
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                List<String> mimes = new ArrayList<>();
                boolean unknown = false;
                for (String a : params.getAcceptTypes()) {
                    if (a == null) continue;
                    for (String t : a.split(",")) {
                        t = t.trim().toLowerCase(Locale.ROOT);
                        if (t.isEmpty()) continue;
                        String m = t.contains("/") ? t : MimeTypeMap.getSingleton().getMimeTypeFromExtension(t.replace(".", ""));
                        if (m == null) { unknown = true; continue; }
                        if (!mimes.contains(m)) mimes.add(m);
                    }
                }
                if (!mimes.isEmpty() && !unknown) i.putExtra(Intent.EXTRA_MIME_TYPES, mimes.toArray(new String[0]));
                if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try {
                    startActivityForResult(i, REQ_CHOOSE);
                } catch (ActivityNotFoundException e) {
                    fileCallback.onReceiveValue(null);
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });

        web.addJavascriptInterface(new Bridge(), "AndroidBridge");
        handleIntent(getIntent());
        web.loadUrl(START);
    }

    /* ---------- Dateien aus den Assets mit korrektem Typ ausliefern ---------- */
    private WebResourceResponse assetResponse(String path) {
        try {
            InputStream is = getAssets().open(path);
            String ext = path.contains(".") ? path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT) : "";
            String mime = MIME.get(ext);
            if (mime == null) mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
            if (mime == null) mime = "application/octet-stream";
            boolean text = mime.startsWith("text/") || mime.contains("javascript") || mime.contains("json");
            return new WebResourceResponse(mime, text ? "utf-8" : null, is);
        } catch (Exception e) {
            WebResourceResponse r = new WebResourceResponse("text/plain", "utf-8", null);
            r.setStatusCodeAndReasonPhrase(404, "Not Found");
            return r;
        }
    }

    /* ---------- Übergebene Dateien ("Öffnen mit", "Teilen") ---------- */
    private WebResourceResponse incomingResponse(String path) {
        try {
            int idx = Integer.parseInt(path.replaceAll("[^0-9]", ""));
            Uri u = incoming.get(idx);
            String type = getContentResolver().getType(u);
            InputStream is = getContentResolver().openInputStream(u);
            return new WebResourceResponse(type != null ? type : "application/octet-stream", null, is);
        } catch (Exception e) {
            WebResourceResponse r = new WebResourceResponse("text/plain", "utf-8", null);
            r.setStatusCodeAndReasonPhrase(404, "Not Found");
            return r;
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent);
    }

    @SuppressWarnings("deprecation")
    private void handleIntent(Intent it) {
        if (it == null || it.getAction() == null) return;
        List<Uri> uris = new ArrayList<>();
        String action = it.getAction();
        if (Intent.ACTION_VIEW.equals(action) && it.getData() != null) {
            uris.add(it.getData());
        } else if (Intent.ACTION_SEND.equals(action)) {
            Parcelable p = it.getParcelableExtra(Intent.EXTRA_STREAM);
            if (p instanceof Uri) uris.add((Uri) p);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            ArrayList<Parcelable> list = it.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (list != null) for (Parcelable p : list) if (p instanceof Uri) uris.add((Uri) p);
        }
        if (uris.isEmpty() && it.getClipData() != null) {
            ClipData cd = it.getClipData();
            for (int i = 0; i < cd.getItemCount(); i++) if (cd.getItemAt(i).getUri() != null) uris.add(cd.getItemAt(i).getUri());
        }
        for (Uri u : uris) {
            try {
                incoming.add(u);
                JSONObject o = new JSONObject();
                o.put("url", "https://" + HOST + "/incoming/" + (incoming.size() - 1));
                o.put("name", displayName(u, "datei"));
                String t = getContentResolver().getType(u);
                o.put("type", t != null ? t : (it.getType() != null ? it.getType() : ""));
                pending.add(o);
            } catch (Exception ignored) { }
        }
        it.setAction(null);
        deliver();
    }

    private void deliver() {
        if (!jsReady || pending.isEmpty()) return;
        JSONArray arr = new JSONArray();
        for (JSONObject o : pending) arr.put(o);
        pending.clear();
        web.evaluateJavascript("window.__androidIncoming && window.__androidIncoming(" + arr + ")", null);
    }

    private String displayName(Uri u, String fallback) {
        try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String n = c.getString(0);
                if (n != null && !n.isEmpty()) return n;
            }
        } catch (Exception ignored) { }
        String last = u.getLastPathSegment();
        return last != null ? last : fallback;
    }

    /* ---------- Schnittstelle für die Web-App ---------- */
    private class Bridge {
        @JavascriptInterface
        public void ready() {
            runOnUiThread(() -> { jsReady = true; deliver(); });
        }

        @JavascriptInterface
        public void beginSave(String name, String mime) {
            saveBuffer = new ByteArrayOutputStream();
            saveName = (name == null || name.isEmpty()) ? "dokument.pdf" : name;
            saveMime = (mime == null || mime.isEmpty()) ? "application/octet-stream" : mime;
        }

        @JavascriptInterface
        public void saveChunk(String b64) {
            if (saveBuffer == null) saveBuffer = new ByteArrayOutputStream();
            byte[] b = Base64.decode(b64, Base64.DEFAULT);
            saveBuffer.write(b, 0, b.length);
        }

        @JavascriptInterface
        public void finishSave(String mode) {
            runOnUiThread(() -> {
                saveBytes = saveBuffer != null ? saveBuffer.toByteArray() : new byte[0];
                saveBuffer = null;
                if ("share".equals(mode)) shareFile();
                else {
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType(saveMime);
                    i.putExtra(Intent.EXTRA_TITLE, saveName);
                    try {
                        startActivityForResult(i, REQ_SAVE);
                    } catch (ActivityNotFoundException e) {
                        savedCallback(false, "Kein Dateimanager gefunden");
                    }
                }
            });
        }

        @JavascriptInterface
        public boolean isApp() { return true; }
    }

    private void shareFile() {
        try {
            File dir = new File(getCacheDir(), "share");
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
            File f = new File(dir, saveName.replaceAll("[\\\\/:*?\"<>|]", "_"));
            try (FileOutputStream os = new FileOutputStream(f)) { os.write(saveBytes); }
            Uri u = FileProvider.getUriForFile(this, getPackageName() + ".files", f);
            Intent s = new Intent(Intent.ACTION_SEND);
            s.setType(saveMime);
            s.putExtra(Intent.EXTRA_STREAM, u);
            s.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(Intent.createChooser(s, "Teilen"));
            savedCallback(true, saveName);
        } catch (Exception e) {
            savedCallback(false, "Teilen nicht möglich");
        }
    }

    private void savedCallback(boolean ok, String msg) {
        web.evaluateJavascript("window.__androidSaved && window.__androidSaved(" + ok + "," + JSONObject.quote(msg) + ")", null);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_CHOOSE) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    ClipData cd = data.getClipData();
                    result = new Uri[cd.getItemCount()];
                    for (int i = 0; i < cd.getItemCount(); i++) result[i] = cd.getItemAt(i).getUri();
                } else if (data.getData() != null) {
                    result = new Uri[]{data.getData()};
                }
            }
            if (fileCallback != null) fileCallback.onReceiveValue(result);
            fileCallback = null;
        } else if (requestCode == REQ_SAVE) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                Uri u = data.getData();
                try {
                    OutputStream os;
                    try { os = getContentResolver().openOutputStream(u, "wt"); } catch (Exception e) { os = getContentResolver().openOutputStream(u, "w"); }
                    if (os == null) throw new Exception("Kein Zugriff");
                    try (OutputStream o = os) { o.write(saveBytes); }
                    savedCallback(true, displayName(u, saveName));
                } catch (Exception e) {
                    savedCallback(false, "Speichern fehlgeschlagen");
                }
            } else {
                savedCallback(false, "Speichern abgebrochen");
            }
            saveBytes = null;
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("(window.__androidBack && window.__androidBack()) ? 'y' : 'n'", v -> {
            if (!"\"y\"".equals(v)) MainActivity.super.onBackPressed();
        });
    }

    private void toast(String s) {
        Toast.makeText(this, s, Toast.LENGTH_SHORT).show();
    }
}
