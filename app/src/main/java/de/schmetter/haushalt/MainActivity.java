package de.schmetter.haushalt;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;

/** Dünne Hülle: zeigt die Oberfläche aus den Assets und stellt Speicher, Dateien, Kamera und Updates bereit. */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int FILES = 1, EXPORT = 2, CAMERA = 4;

    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private PermissionRequest cameraRequest;
    private String exportText;
    private Updater updater;
    private final ArrayDeque<String> shared = new ArrayDeque<>();

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        updater = new Updater(this, this::updateEvent);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        FrameLayout root = new FrameLayout(this);
        root.addView(web);
        setContentView(root);
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets i = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsetsCompat.CONSUMED;
        });

        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new Bridge(), "Native");

        WebViewAssetLoader loader = new WebViewAssetLoader.Builder().addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return loader.shouldInterceptRequest(r.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (HOST.equals(r.getUrl().getHost())) return false;
                open(r.getUrl());
                return true;
            }

            // Ohne das beendet Android die ganze App, wenn der WebView-Prozess stirbt. Gespeichert ist da schon alles.
            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                Log.e("Haushalt", "WebView-Prozess beendet, Absturz: " + d.didCrash());
                recreate();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = cb;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try {
                    startActivityForResult(i, FILES);
                } catch (ActivityNotFoundException e) {
                    chooser = null;
                    return false;
                }
                return true;
            }

            @Override
            public void onPermissionRequest(PermissionRequest r) {
                runOnUiThread(() -> {
                    boolean video = HOST.equals(r.getOrigin().getHost()) && r.getResources().length == 1 && PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r.getResources()[0]);
                    if (!video) {
                        r.deny();
                    } else if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                        r.grant(r.getResources());
                    } else {
                        cameraRequest = r;
                        requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA);
                    }
                });
            }
        });
        if (state == null) readShared(getIntent());
        web.loadUrl("https://" + HOST + "/assets/www/index.html");
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        readShared(i);
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        boolean night = (c.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        web.setBackgroundColor(getColor(R.color.bg));
        getWindow().getDecorView().setBackgroundColor(getColor(R.color.bg));
        new androidx.core.view.WindowInsetsControllerCompat(getWindow(), web).setAppearanceLightStatusBars(!night);
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.appBack?window.appBack():false", r -> {
            if (!"true".equals(r)) moveTaskToBack(true);
        });
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] p, int[] res) {
        if (code != CAMERA || cameraRequest == null) return;
        if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) cameraRequest.grant(cameraRequest.getResources());
        else cameraRequest.deny();
        cameraRequest = null;
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code == FILES && chooser != null) {
            Uri[] uris = null;
            if (result == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    uris = new Uri[data.getClipData().getItemCount()];
                    for (int i = 0; i < uris.length; i++) uris[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) uris = new Uri[]{data.getData()};
            }
            chooser.onReceiveValue(uris);
            chooser = null;
        } else if (code == EXPORT && result == RESULT_OK && data != null && exportText != null) {
            try (OutputStream o = getContentResolver().openOutputStream(data.getData(), "wt")) {
                o.write(exportText.getBytes(StandardCharsets.UTF_8));
                js("toast", "Sicherung gespeichert.");
            } catch (Exception e) {
                js("toast", "Die Sicherung konnte nicht gespeichert werden.");
            }
            exportText = null;
        } else if (code == Updater.INSTALL) {
            updater.onPermissionResult();
        }
    }

    private void readShared(Intent i) {
        if (i == null || !Intent.ACTION_SEND.equals(i.getAction())) return;
        Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM);
        // Nur Inhalte anderer Apps, nie Pfade auf eigene Dateien.
        if (u == null || !"content".equals(u.getScheme()) || (getPackageName() + ".files").equals(u.getAuthority())) return;
        new Thread(() -> {
            String name = "Kontoauszug";
            try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                if (c != null && c.moveToFirst() && c.getString(0) != null) name = c.getString(0);
            } catch (Exception ignored) {
            }
            try (InputStream in = getContentResolver().openInputStream(u)) {
                byte[] b = readAll(in, 30_000_000);
                JSONObject o = new JSONObject().put("name", name).put("data", Base64.encodeToString(b, Base64.NO_WRAP));
                synchronized (shared) {
                    shared.add(o.toString());
                }
                js("shared", null);
            } catch (Exception e) {
                js("toast", "Die Datei konnte nicht gelesen werden.");
            }
        }).start();
    }

    private static byte[] readAll(InputStream in, int max) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] b = new byte[65536];
        for (int n; (n = in.read(b)) > 0; ) {
            o.write(b, 0, n);
            if (o.size() > max) throw new IOException("zu groß");
        }
        return o.toByteArray();
    }

    private void open(Uri u) {
        if (!"https".equals(u.getScheme())) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u));
        } catch (ActivityNotFoundException ignored) {
        }
    }

    private void js(String type, Object data) {
        String d = data == null ? "null" : data instanceof JSONObject ? data.toString() : JSONObject.quote(data.toString());
        runOnUiThread(() -> web.evaluateJavascript("window.onNative&&window.onNative('" + type + "'," + d + ")", null));
    }

    private void updateEvent(String state, int pct, String msg) {
        try {
            js("update", new JSONObject().put("state", state).put("pct", pct).put("msg", msg));
        } catch (Exception ignored) {
        }
    }

    private class Bridge {
        private final File file = new File(getFilesDir(), "haushalt.json"), backup = new File(getFilesDir(), "haushalt.bak");

        @JavascriptInterface
        public synchronized String load() {
            for (File f : new File[]{file, backup}) {
                if (!f.exists()) continue;
                try (InputStream in = new FileInputStream(f)) {
                    String s = new String(readAll(in, 200_000_000), StandardCharsets.UTF_8);
                    new JSONObject(s);
                    return s;
                } catch (Exception e) {
                    f.renameTo(new File(f.getPath() + ".defekt"));
                }
            }
            return "";
        }

        @JavascriptInterface
        public synchronized boolean save(String s) {
            File tmp = new File(file.getPath() + ".tmp");
            try (FileOutputStream o = new FileOutputStream(tmp)) {
                o.write(s.getBytes(StandardCharsets.UTF_8));
                o.getFD().sync();
            } catch (IOException e) {
                tmp.delete();
                return false;
            }
            if (file.exists()) file.renameTo(backup);
            return tmp.renameTo(file);
        }

        @JavascriptInterface
        public int versionCode() {
            try {
                PackageInfo p = getPackageManager().getPackageInfo(getPackageName(), 0);
                return Build.VERSION.SDK_INT >= 28 ? (int) p.getLongVersionCode() : p.versionCode;
            } catch (PackageManager.NameNotFoundException e) {
                return 0;
            }
        }

        @JavascriptInterface
        public String versionName() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (PackageManager.NameNotFoundException e) {
                return "?";
            }
        }

        @JavascriptInterface
        public String takeShared() {
            synchronized (shared) {
                return shared.poll();
            }
        }

        @JavascriptInterface
        public void update(String url) {
            updater.start(url);
        }

        /** Im Play Store kommen Updates von Google, dort zeigt die App keine eigenen an. */
        @JavascriptInterface
        public boolean selfUpdate() {
            return Updater.ENABLED;
        }

        @JavascriptInterface
        public void openUrl(String url) {
            runOnUiThread(() -> open(Uri.parse(url)));
        }

        @JavascriptInterface
        public void share(String text) {
            runOnUiThread(() -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null)));
        }

        @JavascriptInterface
        public void exportFile(String name, String text) {
            runOnUiThread(() -> {
                exportText = text;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, name), EXPORT);
                } catch (ActivityNotFoundException e) {
                    js("toast", "Auf diesem Handy fehlt eine Dateien-App.");
                }
            });
        }
    }
}
