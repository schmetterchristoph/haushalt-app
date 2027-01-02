package de.schmetter.haushalt;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Log;

import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.content.IntentCompat;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** GitHub-Fassung: lädt die neue APK aus dem Zweig "apk" und installiert sie. Ab Android 12 geht das ohne Rückfrage.
 * Manche Handys brechen diese direkte Installation ab. Dann öffnet die App das Installationsfenster von Android. */
class Updater {
    static final boolean ENABLED = true;
    static final int INSTALL = 3;

    interface Events {
        void on(String state, int pct, String msg);
    }

    private final Activity activity;
    private final Events events;
    private volatile boolean busy;
    private volatile int current;
    private final WebUpdate webUpdate;

    Updater(Activity a, Events e) {
        activity = a;
        events = e;
        webUpdate = new WebUpdate(a);
        UpdateCheck.plan(a);
    }

    /** Nummer der nachgeladenen Oberfläche, 0 wenn die aus der APK gilt. */
    int webNr() {
        return webUpdate.active();
    }

    File webDir() {
        return webUpdate.dir(webUpdate.active());
    }

    void dropWeb() {
        webUpdate.drop();
    }

    String shell() {
        return BuildConfig.HUELLE;
    }

    /** Lädt nur die Oberfläche neu. Danach startet die Ansicht neu, die App bleibt offen. */
    void startWeb(String url, String signature) {
        if (busy) return;
        busy = true;
        events.on("progress", 0, "");
        new Thread(() -> {
            try {
                HttpURLConnection c = open(url);
                webUpdate.install(WebUpdate.read(c.getInputStream()), signature);
                events.on("web", 100, "");
            } catch (Exception e) {
                Log.e("Haushalt", "Oberfläche laden", e);
                events.on("error", 0, "Das Update konnte nicht geladen werden (" + e.getMessage() + "). Versuch es später noch einmal.");
            } finally {
                busy = false;
            }
        }).start();
    }

    private static HttpURLConnection open(String url) throws IOException {
        URL u = new URL(url);
        if (!"https".equals(u.getProtocol()) || !"raw.githubusercontent.com".equals(u.getHost())) throw new IOException("Adresse");
        HttpURLConnection c = (HttpURLConnection) u.openConnection();
        c.setConnectTimeout(20000);
        c.setReadTimeout(30000);
        if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
        return c;
    }

    void start(String url) {
        if (busy) return;
        // Erst die Erlaubnis, dann laden: Android beendet die App beim Umschalten, deshalb die Adresse merken.
        if (!activity.getPackageManager().canRequestPackageInstalls()) {
            activity.getPreferences(Context.MODE_PRIVATE).edit().putString("update", url).commit();
            activity.runOnUiThread(() -> activity.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + activity.getPackageName())), INSTALL));
            return;
        }
        busy = true;
        events.on("progress", 0, "");
        new Thread(() -> download(url)).start();
    }

    void onPermissionResult() {
        String url = activity.getPreferences(Context.MODE_PRIVATE).getString("update", null);
        activity.getPreferences(Context.MODE_PRIVATE).edit().remove("update").apply();
        if (url == null) return;
        if (activity.getPackageManager().canRequestPackageInstalls()) start(url);
        else events.on("error", 0, "Ohne die Erlaubnis „Aus dieser Quelle zulassen“ kann sich die App nicht aktualisieren.");
    }

    private File apk() {
        return new File(new File(activity.getCacheDir(), "update"), "haushalt.apk");
    }

    private void download(String url) {
        File f = apk(), part = new File(f.getPath() + ".part");
        try {
            f.getParentFile().mkdirs();
            f.delete();
            HttpURLConnection c = open(url);
            long total = c.getContentLengthLong(), done = 0;
            int last = -1;
            try (InputStream in = c.getInputStream(); OutputStream o = new FileOutputStream(part)) {
                byte[] b = new byte[65536];
                for (int n; (n = in.read(b)) > 0; ) {
                    o.write(b, 0, n);
                    done += n;
                    int p = total > 0 ? (int) (done * 100 / total) : 50;
                    if (p != last) events.on("progress", last = p, "");
                }
            }
            if (total > 0 && done != total) throw new IOException("unvollständig");
            PackageInfo info = activity.getPackageManager().getPackageArchiveInfo(part.getPath(), 0);
            if (info == null || !activity.getPackageName().equals(info.packageName)) throw new IOException("Paket");
            if (!part.renameTo(f)) throw new IOException("Speicher");
        } catch (Exception e) {
            Log.e("Haushalt", "Update laden", e);
            part.delete();
            busy = false;
            events.on("error", 0, "Das Update konnte nicht geladen werden. Versuch es später noch einmal.");
            return;
        }
        if (activity.getPreferences(Context.MODE_PRIVATE).getBoolean("fenster", false)) {
            activity.getPreferences(Context.MODE_PRIVATE).edit().remove("fenster").apply(); // gilt für einen Versuch
            window("");
            return;
        }
        events.on("install", 100, "");
        try {
            Thread.sleep(2500); // Zeit zum Lesen, dass sich die App gleich schließt
            install(f);
        } catch (Exception e) {
            Log.e("Haushalt", "Update installieren", e);
            failed(PackageInstaller.STATUS_FAILURE, String.valueOf(e), false);
        }
    }

    /** Übergibt die geladene APK an das Installationsfenster von Android. Bei ACTION_VIEW melden sich auch fremde Apps („Öffnen mit“). */
    @SuppressWarnings("deprecation")
    private void window(String msg) {
        busy = false;
        events.on("confirm", 100, msg);
        activity.runOnUiThread(() -> {
            try {
                Uri u = FileProvider.getUriForFile(activity, activity.getPackageName() + ".files", apk());
                Intent i = new Intent(Intent.ACTION_INSTALL_PACKAGE).setDataAndType(u, "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try {
                    activity.startActivity(i);
                } catch (ActivityNotFoundException e) {
                    activity.startActivity(i.setAction(Intent.ACTION_VIEW));
                }
            } catch (Exception e) {
                Log.e("Haushalt", "Installationsfenster", e);
                events.on("error", 0, "Das Installationsfenster lässt sich nicht öffnen. " + e);
            }
        });
    }

    private void install(File f) throws IOException {
        PackageInstaller installer = activity.getPackageManager().getPackageInstaller();
        for (PackageInstaller.SessionInfo old : installer.getMySessions()) installer.abandonSession(old.getSessionId());
        PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        p.setAppPackageName(activity.getPackageName());
        p.setSize(f.length());
        if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = installer.createSession(p);
        current = id;
        try (PackageInstaller.Session session = installer.openSession(id)) {
            try (InputStream in = new FileInputStream(f); OutputStream o = session.openWrite("haushalt.apk", 0, f.length())) {
                byte[] b = new byte[65536];
                for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
                session.fsync(o);
            }
            Context app = activity.getApplicationContext();
            String action = app.getPackageName() + ".INSTALL_" + id;
            ContextCompat.registerReceiver(app, new BroadcastReceiver() {
                private boolean asked;

                @Override
                public void onReceive(Context c, Intent i) {
                    int status = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
                    Log.i("Haushalt", "Installation: " + status + " " + i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
                    if (id != current) { // durch einen neuen Versuch ersetzt
                        app.unregisterReceiver(this);
                        return;
                    }
                    if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                        asked = true;
                        // Knopf wieder freigeben, falls der Dialog ohne Antwort verschwindet.
                        busy = false;
                        events.on("confirm", 100, "");
                        Intent ask = IntentCompat.getParcelableExtra(i, Intent.EXTRA_INTENT, Intent.class);
                        if (ask != null) activity.startActivity(ask);
                        return;
                    }
                    app.unregisterReceiver(this);
                    if (status != PackageInstaller.STATUS_SUCCESS) failed(status, i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE), asked);
                }
            }, new IntentFilter(action), ContextCompat.RECEIVER_NOT_EXPORTED);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            session.commit(PendingIntent.getBroadcast(app, id, new Intent(action).setPackage(app.getPackageName()), flags).getIntentSender());
        }
    }

    private void failed(int status, String reason, boolean asked) {
        busy = false;
        if (status == PackageInstaller.STATUS_FAILURE_STORAGE) {
            events.on("error", 0, "Für das Update ist zu wenig Speicher frei.");
            return;
        }
        String detail = " (Meldung von Android: " + status + ", " + reason + "; " + Build.MANUFACTURER + " " + Build.MODEL + ", Android " + Build.VERSION.RELEASE + ")";
        // Nach einem Dialog kann es ein gewolltes Abbrechen sein, dann nicht gleich das nächste Fenster öffnen.
        if (asked) {
            activity.getPreferences(Context.MODE_PRIVATE).edit().putBoolean("fenster", true).apply();
            events.on("error", 0, "Das Update wurde abgebrochen. Fragt Play Protect nach, wähle „App scannen“. Tippe noch einmal auf „Jetzt aktualisieren“, dann öffnet sich das Installationsfenster von Android." + detail);
        } else window("Android hat die direkte Installation nicht zugelassen, meist wegen Play Protect. Bestätige das Update bitte im Installationsfenster von Android." + detail);
    }
}
