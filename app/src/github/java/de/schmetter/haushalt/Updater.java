package de.schmetter.haushalt;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** GitHub-Fassung: lädt die neue APK aus dem Zweig "apk" und startet die Installation. */
class Updater {
    static final boolean ENABLED = true;
    static final int INSTALL = 3;

    interface Events {
        void on(String state, int pct, String msg);
    }

    private final Activity activity;
    private final Events events;
    private volatile boolean downloading;

    Updater(Activity a, Events e) {
        activity = a;
        events = e;
    }

    void start(String url) {
        if (downloading) return;
        downloading = true;
        events.on("progress", 0, "");
        new Thread(() -> download(url)).start();
    }

    void onPermissionResult() {
        if (activity.getPackageManager().canRequestPackageInstalls()) install();
    }

    private File apk() {
        return new File(new File(activity.getCacheDir(), "update"), "haushalt.apk");
    }

    private void download(String url) {
        File f = apk(), part = new File(f.getPath() + ".part");
        try {
            URL u = new URL(url);
            if (!"https".equals(u.getProtocol()) || !"raw.githubusercontent.com".equals(u.getHost())) throw new IOException("Adresse");
            f.getParentFile().mkdirs();
            f.delete();
            HttpURLConnection c = (HttpURLConnection) u.openConnection();
            c.setConnectTimeout(20000);
            c.setReadTimeout(30000);
            if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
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
            events.on("done", 100, "");
            activity.runOnUiThread(this::install);
        } catch (Exception e) {
            part.delete();
            events.on("error", 0, "Das Update konnte nicht geladen werden. Versuch es später noch einmal.");
        } finally {
            downloading = false;
        }
    }

    private void install() {
        if (!apk().exists()) return;
        if (!activity.getPackageManager().canRequestPackageInstalls()) {
            activity.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + activity.getPackageName())), INSTALL);
            return;
        }
        Uri u = FileProvider.getUriForFile(activity, activity.getPackageName() + ".files", apk());
        activity.startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(u, "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
    }
}
