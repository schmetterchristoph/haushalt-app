package de.schmetter.haushalt;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ImageDecoder;
import android.graphics.Matrix;
import android.graphics.Point;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.provider.Settings;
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

import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.exifinterface.media.ExifInterface;
import androidx.webkit.WebViewAssetLoader;

import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedOutputStream;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.Locale;

/** Dünne Hülle: zeigt die Oberfläche aus den Assets und stellt Speicher, Dateien, Kamera und Updates bereit. */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int FILES = 1, EXPORT = 2, CAMERA = 4, PHOTO = 5, GALLERY = 6, NOTIFY = 7;
    private static final int PIC_SIZE = 1600, BON_SIZE = 3600;

    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private PermissionRequest cameraRequest;
    private String exportText, exportPics, photoFor, openTodo, bankReturn;
    private File pics, shots, taken;
    static final String UPDATE = "update"; // Meldung über eine neue Version angetippt
    private Updater updater;
    private int webNr;
    private final ArrayDeque<String> shared = new ArrayDeque<>();

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null) photoFor = state.getString("photoFor");
        updater = new Updater(this, this::updateEvent);
        pics = dir(getFilesDir(), "pics"); // Bilder zu Aufgaben
        shots = dir(getCacheDir(), "photo"); // dorthin schreibt die Kamera-App
        taken = dir(getFilesDir(), "taken"); // fertige Fotos, die die Oberfläche noch abholt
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

        webNr = updater.webNr();
        WebViewAssetLoader.Builder paths = new WebViewAssetLoader.Builder();
        if (webNr > 0) paths.addPathHandler("/assets/www/", new WebViewAssetLoader.InternalStoragePathHandler(this, updater.webDir()));
        WebViewAssetLoader loader = paths.addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .addPathHandler("/pics/", new WebViewAssetLoader.InternalStoragePathHandler(this, pics)).build();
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

            // Startet eine nachgeladene Oberfläche nicht, gilt wieder die aus der APK.
            @Override
            public void onPageFinished(WebView v, String url) {
                if (webNr > 0) v.postDelayed(() -> {
                    if (v == web && !isDestroyed()) v.evaluateJavascript("!!window.appReady", r -> {
                        if ("true".equals(r) || isDestroyed()) return;
                        Log.e("Haushalt", "Oberfläche " + webNr + " startet nicht");
                        updater.dropWeb();
                        reloadUi();
                    });
                }, 8000);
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
        if (state == null) {
            readShared(getIntent());
            readBank(getIntent());
            openTodo = getIntent().getStringExtra(Reminders.TODO);
        }
        web.loadUrl("https://" + HOST + "/assets/www/index.html");
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putString("photoFor", photoFor);
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        readShared(i);
        readBank(i);
        String t = i.getStringExtra(Reminders.TODO);
        if (t != null) {
            openTodo = t;
            js("open", null);
        }
        if (UPDATE.equals(i.getAction())) js("chk", null);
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
        boolean ok = res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED;
        if (code == PHOTO) {
            if (ok && photoFor != null) capture(photoFor);
            else js("toast", "Für Fotos braucht die App die Kamera-Freigabe. Du findest sie in den Android-Einstellungen unter Apps, Haushalt.");
            return;
        }
        if (code == NOTIFY) {
            js("notify", null);
            return;
        }
        if (code != CAMERA || cameraRequest == null) return;
        if (ok) cameraRequest.grant(cameraRequest.getResources());
        else cameraRequest.deny();
        cameraRequest = null;
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code == FILES && chooser != null) {
            Uri[] uris = result == RESULT_OK ? uris(data) : null;
            chooser.onReceiveValue(uris);
            chooser = null;
        } else if (code == EXPORT && result == RESULT_OK && data != null && exportText != null) {
            String text = exportText, ids = exportPics;
            Uri to = data.getData();
            new Thread(() -> writeBackup(to, text, ids)).start();
            exportText = null;
        } else if (code == PHOTO) {
            File[] l = shots.listFiles();
            if (l != null) for (File f : l) if (result != RESULT_OK || f.length() == 0 || !f.renameTo(new File(taken, f.getName()))) f.delete();
            js("photo", null);
        } else if (code == GALLERY) {
            Uri[] l = result == RESULT_OK ? uris(data) : null;
            if (l != null && photoFor != null) fetch(photoFor, l);
        } else if (code == Updater.INSTALL) {
            updater.onPermissionResult();
        }
    }

    /** Ein JSON-Dokument, in dem jedes Bild eine eigene Zeile hat. So muss beim Laden nie alles auf einmal in den Speicher. */
    private void writeBackup(Uri to, String text, String ids) {
        int n = 0;
        try (OutputStream o = new BufferedOutputStream(getContentResolver().openOutputStream(to, "wt"))) {
            o.write((text.substring(0, text.length() - 1) + ",\"pics\":{").getBytes(StandardCharsets.UTF_8));
            JSONArray l = new JSONArray(ids);
            if (l.length() > 5) js("toast", "Die Sicherung wird gespeichert. Lass die App kurz offen.");
            for (int k = 0; k < l.length(); k++) {
                File f = new File(pics, new File(l.getString(k)).getName() + ".jpg");
                if (!f.exists()) continue; // inzwischen gelöscht
                try (InputStream in = new FileInputStream(f)) {
                    String b = Base64.encodeToString(readAll(in, 30_000_000), Base64.NO_WRAP);
                    o.write(((n++ > 0 ? "," : "") + "\n\"" + l.getString(k) + "\":\"" + b + "\"").getBytes(StandardCharsets.UTF_8));
                }
            }
            o.write("\n}}".getBytes(StandardCharsets.UTF_8));
        } catch (Exception | OutOfMemoryError e) {
            Log.e("Haushalt", "Sicherung", e);
            js("toast", "Die Sicherung konnte nicht gespeichert werden.");
            return;
        }
        js("toast", n == 0 ? "Sicherung gespeichert." : "Sicherung mit " + (n == 1 ? "1 Bild" : n + " Bildern") + " gespeichert.");
    }

    private static File dir(File parent, String name) {
        File d = new File(parent, name);
        d.mkdirs();
        return d;
    }

    private static Uri[] uris(Intent data) {
        if (data == null) return null;
        ClipData c = data.getClipData();
        if (c == null) return data.getData() == null ? null : new Uri[]{data.getData()};
        Uri[] l = new Uri[c.getItemCount()];
        for (int i = 0; i < l.length; i++) l[i] = c.getItemAt(i).getUri();
        return l;
    }

    /** Fotoauswahl von Android. Sie braucht keine Freigabe, die App sieht nur die gewählten Bilder. */
    private void pick(String todo) {
        photoFor = todo;
        Intent i;
        if (Build.VERSION.SDK_INT >= 33) i = new Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*");
        else i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
        // Aufgaben können viele Bilder haben, ein Artikel vom Einkaufszettel nur eins.
        if (!todo.startsWith("ware") && !todo.equals("bon")) {
            if (Build.VERSION.SDK_INT >= 33) i.putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, MediaStore.getPickImagesMaxLimit());
            else i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        }
        try {
            startActivityForResult(i, GALLERY);
        } catch (ActivityNotFoundException e) {
            js("toast", "Auf diesem Handy fehlt eine Galerie-App.");
        }
    }

    /** Kopiert die gewählten Bilder selbst: Die WebView kann sie je nach Android-Version nicht lesen. */
    private void fetch(String todo, Uri[] l) {
        js("toast", l.length > 1 ? l.length + " Bilder werden eingefügt …" : "Bild wird eingefügt …");
        new Thread(() -> {
            int bad = 0;
            long now = System.currentTimeMillis();
            for (int n = 0; n < l.length; n++) {
                File tmp = new File(getCacheDir(), "galerie.tmp");
                try (InputStream in = getContentResolver().openInputStream(l[n]); OutputStream o = new FileOutputStream(tmp)) {
                    byte[] b = new byte[65536];
                    for (int k; (k = in.read(b)) > 0; ) o.write(b, 0, k);
                    if (!tmp.renameTo(new File(taken, todo + "-" + now + String.format(Locale.ROOT, "%04d", n) + ".jpg"))) bad++;
                } catch (Exception e) {
                    Log.e("Haushalt", "Bild nicht lesbar", e);
                    bad++;
                }
            }
            if (bad > 0) js("toast", bad == 1 ? "Ein Bild ließ sich nicht einfügen." : bad + " Bilder ließen sich nicht einfügen.");
            js("photo", null);
        }).start();
    }

    /** Öffnet die Kamera-App. Der Dateiname merkt sich die Aufgabe, falls Android die App währenddessen beendet. */
    private void capture(String todo) {
        photoFor = todo;
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.CAMERA}, PHOTO);
            return;
        }
        File[] old = shots.listFiles();
        if (old != null) for (File f : old) f.delete();
        Uri u = FileProvider.getUriForFile(this, getPackageName() + ".files", new File(dir(getCacheDir(), "photo"), todo + ".jpg"));
        Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, u);
        i.setClipData(ClipData.newRawUri(null, u));
        i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            startActivityForResult(i, PHOTO);
        } catch (ActivityNotFoundException e) {
            js("toast", "Auf diesem Handy fehlt eine Kamera-App.");
        }
    }

    /** Verkleinert ein Bild auf handliche Größe, richtig gedreht. Null, wenn es nicht lesbar ist. */
    private static String jpeg(byte[] in) {
        try {
            Bitmap b = bitmap(in, PIC_SIZE);
            if (b == null) return null;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            b.compress(Bitmap.CompressFormat.JPEG, 82, out);
            b.recycle();
            return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
        } catch (Exception | OutOfMemoryError e) {
            Log.e("Haushalt", "Bild nicht lesbar", e);
            return null;
        }
    }

    /** Bild, richtig gedreht, längste Seite höchstens max Punkte. */
    private static Bitmap bitmap(byte[] in, int max) throws IOException {
        Bitmap b;
        if (Build.VERSION.SDK_INT >= 28) {
            b = ImageDecoder.decodeBitmap(ImageDecoder.createSource(ByteBuffer.wrap(in)), (d, info, s) -> {
                d.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                int w = info.getSize().getWidth(), h = info.getSize().getHeight();
                float k = Math.min(1f, (float) max / Math.max(w, h));
                d.setTargetSize(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
            });
        } else {
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(in, 0, in.length, o);
            o.inJustDecodeBounds = false;
            o.inSampleSize = Math.max(1, Integer.highestOneBit(Math.max(1, Math.max(o.outWidth, o.outHeight) / max)));
            b = BitmapFactory.decodeByteArray(in, 0, in.length, o);
            int turn = new ExifInterface(new ByteArrayInputStream(in)).getRotationDegrees();
            if (b != null && turn != 0) {
                Matrix m = new Matrix();
                m.postRotate(turn);
                b = Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true);
            }
        }
        return b;
    }

    /** Liest den Text einer Quittung auf dem Handy (ML Kit, Modell in der App). Die Oberfläche bekommt je Textstück [Text, linke Mitte x und y, rechte Mitte x und y, Höhe]. */
    private void readBon(byte[] in) {
        try {
            Bitmap b = bitmap(in, BON_SIZE);
            if (b == null) throw new IOException("kein Bild");
            TextRecognizer r = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
            r.process(InputImage.fromBitmap(b, 0)).addOnCompleteListener(t -> {
                r.close();
                if (!t.isSuccessful()) Log.e("Haushalt", "Quittung nicht lesbar", t.getException());
                JSONArray l = new JSONArray();
                try {
                    if (t.isSuccessful()) for (Text.TextBlock k : t.getResult().getTextBlocks()) for (Text.Line z : k.getLines()) {
                        Point[] p = z.getCornerPoints(); // oben links, oben rechts, unten rechts, unten links
                        if (p == null || p.length < 4) continue;
                        l.put(new JSONArray().put(z.getText()).put((p[0].x + p[3].x) / 2).put((p[0].y + p[3].y) / 2).put((p[1].x + p[2].x) / 2).put((p[1].y + p[2].y) / 2)
                            .put(Math.round(Math.hypot(p[3].x - p[0].x, p[3].y - p[0].y))));
                    }
                    js("bon", new JSONObject().put("l", l));
                } catch (Exception e) {
                    js("bon", null);
                }
            });
        } catch (Exception | OutOfMemoryError e) {
            Log.e("Haushalt", "Quittung nicht lesbar", e);
            js("bon", null);
        }
    }

    /** Rückkehr von der Bankfreigabe im Browser: haushalt://bank?code=…&state=… Ob sie erwartet wird, prüft die Oberfläche. */
    private void readBank(Intent i) {
        Uri u = i == null || !Intent.ACTION_VIEW.equals(i.getAction()) ? null : i.getData();
        if (u == null || !"haushalt".equals(u.getScheme()) || !"bank".equals(u.getHost())) return;
        synchronized (this) {
            bankReturn = u.getEncodedQuery();
        }
        js("bank", null);
    }

    /** Anfrage an Enable Banking. Aus der WebView geht das nicht, weil der Dienst dort keine Antworten freigibt. */
    private static JSONObject bankCall(String method, String path, String token, String body) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL("https://api.enablebanking.com" + path).openConnection();
        try {
            c.setRequestMethod(method);
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(20_000);
            c.setReadTimeout(90_000);
            c.setRequestProperty("Authorization", "Bearer " + token);
            c.setRequestProperty("Accept", "application/json");
            if (!body.isEmpty()) {
                c.setRequestProperty("Content-Type", "application/json");
                c.setDoOutput(true);
                try (OutputStream o = c.getOutputStream()) {
                    o.write(body.getBytes(StandardCharsets.UTF_8));
                }
            }
            int status = c.getResponseCode();
            try (InputStream in = status < 400 ? c.getInputStream() : c.getErrorStream()) {
                return new JSONObject().put("status", status).put("text", in == null ? "" : new String(readAll(in, 30_000_000), StandardCharsets.UTF_8));
            }
        } finally {
            c.disconnect();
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

    private void reloadUi() {
        web.clearCache(true);
        recreate();
    }

    private void updateEvent(String state, int pct, String msg) {
        try {
            if ("web".equals(state)) runOnUiThread(this::reloadUi);
            else js("update", new JSONObject().put("state", state).put("pct", pct).put("msg", msg));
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
            if (webNr > 0) return webNr;
            try {
                PackageInfo p = getPackageManager().getPackageInfo(getPackageName(), 0);
                return Build.VERSION.SDK_INT >= 28 ? (int) p.getLongVersionCode() : p.versionCode;
            } catch (PackageManager.NameNotFoundException e) {
                return 0;
            }
        }

        @JavascriptInterface
        public String versionName() {
            if (webNr > 0) return "1.0." + webNr;
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (PackageManager.NameNotFoundException e) {
                return "?";
            }
        }

        private File pic(String id) {
            if (!id.matches("[a-z0-9]{1,40}")) throw new IllegalArgumentException("Bildname");
            return new File(pics, id + ".jpg");
        }

        @JavascriptInterface
        public String picList() {
            JSONArray a = new JSONArray();
            String[] l = pics.list();
            if (l != null) for (String n : l) if (n.endsWith(".jpg")) a.put(n.substring(0, n.length() - 4));
            return a.toString();
        }

        @JavascriptInterface
        public boolean picSave(String id, String data) {
            File f = pic(id), tmp = new File(pics, id + ".tmp");
            try (FileOutputStream o = new FileOutputStream(tmp)) {
                o.write(Base64.decode(data, Base64.DEFAULT));
                o.getFD().sync();
            } catch (IOException e) {
                tmp.delete();
                return false;
            }
            return tmp.renameTo(f);
        }

        @JavascriptInterface
        public String picRead(String id) {
            try (InputStream in = new FileInputStream(pic(id))) {
                return Base64.encodeToString(readAll(in, 30_000_000), Base64.NO_WRAP);
            } catch (IOException e) {
                return null;
            }
        }

        @JavascriptInterface
        public void picDelete(String id) {
            pic(id).delete();
        }

        @JavascriptInterface
        public void capture(String todo) {
            if (todo.matches("[a-z0-9]{1,40}")) runOnUiThread(() -> MainActivity.this.capture(todo));
        }

        @JavascriptInterface
        public void pick(String todo) {
            if (todo.matches("[a-z0-9]{1,40}")) runOnUiThread(() -> MainActivity.this.pick(todo));
        }

        @JavascriptInterface
        public void setReminders(String list) {
            try {
                Reminders.set(MainActivity.this, list);
            } catch (Exception e) {
                Log.e("Haushalt", "Erinnerungen", e);
            }
        }

        @JavascriptInterface
        public boolean updateNotes() {
            return Updater.ENABLED;
        }

        @JavascriptInterface
        public boolean canNotify() {
            return Reminders.allowed(MainActivity.this);
        }

        /** Fragt nach der Freigabe. Fragt Android nicht mehr selbst, öffnen sich auf Wunsch die Einstellungen. */
        @JavascriptInterface
        public void askNotify(boolean settings) {
            runOnUiThread(() -> {
                if (!settings && Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFY);
                else if (settings)
                    startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
            });
        }

        /** Aufgabe, deren Erinnerung angetippt wurde. */
        @JavascriptInterface
        public synchronized String takeOpen() {
            String t = openTodo;
            openTodo = null;
            return t;
        }

        /** Nächstes fertiges Foto mit der Aufgabe, zu der es gehört. */
        @JavascriptInterface
        public synchronized String takePhoto() {
            File[] l = taken.listFiles();
            if (l == null || l.length == 0) return null;
            Arrays.sort(l);
            String data = null;
            try (InputStream in = new FileInputStream(l[0])) {
                byte[] raw = readAll(in, 100_000_000);
                if (l[0].getName().startsWith("bon")) new Thread(() -> readBon(raw)).start();
                else data = jpeg(raw);
            } catch (IOException ignored) {
            }
            l[0].delete();
            try {
                return new JSONObject().put("t", l[0].getName().split("[-.]")[0]).put("data", data).toString();
            } catch (Exception e) {
                return null;
            }
        }

        @JavascriptInterface
        public String takeShared() {
            synchronized (shared) {
                return shared.poll();
            }
        }

        @JavascriptInterface
        public String takeBank() {
            synchronized (MainActivity.this) {
                String q = bankReturn;
                bankReturn = null;
                return q;
            }
        }

        @JavascriptInterface
        public void bankHttp(int id, String method, String path, String token, String body) {
            new Thread(() -> {
                JSONObject r = new JSONObject();
                try {
                    if (!path.startsWith("/")) throw new IOException("Pfad");
                    r = bankCall(method, path, token, body);
                } catch (Exception e) {
                    Log.e("Haushalt", "Bankabruf: " + e.getClass().getSimpleName()); // nie Adresse oder Inhalt
                }
                try {
                    js("http", r.put("id", id));
                } catch (Exception ignored) {
                }
            }).start();
        }

        @JavascriptInterface
        public void update(String url) {
            updater.start(url);
        }

        /** Neue Oberfläche ohne neue APK, nur wenn shell() zum Update passt. */
        @JavascriptInterface
        public void updateWeb(String url, String signature) {
            updater.startWeb(url, signature);
        }

        @JavascriptInterface
        public String shell() {
            return updater.shell();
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
        public void exportFile(String name, String text, String picIds) {
            runOnUiThread(() -> {
                exportText = text;
                exportPics = picIds;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, name), EXPORT);
                } catch (ActivityNotFoundException e) {
                    js("toast", "Auf diesem Handy fehlt eine Dateien-App.");
                }
            });
        }
    }
}
