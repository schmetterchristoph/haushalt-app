package de.schmetter.haushalt;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;
import android.util.Base64;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.cert.CertificateFactory;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/** Neue Fassungen der Oberfläche (HTML, JS, CSS) ohne neue APK. Angenommen wird nur, was mit dem Schlüssel dieser App signiert ist. */
class WebUpdate {
    private static final int MAX = 30_000_000;
    private final Activity activity;
    private final SharedPreferences prefs;
    private final File root;

    WebUpdate(Activity a) {
        activity = a;
        prefs = a.getSharedPreferences("oberflaeche", Context.MODE_PRIVATE);
        root = new File(a.getFilesDir(), "web");
    }

    /** Nummer der aktiven Oberfläche, 0 wenn die aus der APK gilt. */
    int active() {
        int nr = prefs.getInt("nr", 0);
        if (nr == 0) return 0;
        if (nr > apkCode() && BuildConfig.HUELLE.equals(prefs.getString("huelle", "")) && new File(dir(nr), "index.html").exists()) return nr;
        drop();
        return 0;
    }

    File dir(int nr) {
        return new File(root, String.valueOf(nr));
    }

    void drop() {
        prefs.edit().clear().commit();
        delete(root);
    }

    void install(byte[] zip, String signature) throws Exception {
        java.security.Signature s = java.security.Signature.getInstance("SHA256withRSA");
        s.initVerify(CertificateFactory.getInstance("X.509").generateCertificate(new ByteArrayInputStream(certificate())));
        s.update(zip);
        if (!s.verify(Base64.decode(signature, Base64.DEFAULT))) throw new IOException("Signatur");

        File tmp = new File(root, "neu");
        delete(tmp);
        String base = tmp.getCanonicalPath() + File.separator;
        int total = 0;
        try (ZipInputStream in = new ZipInputStream(new ByteArrayInputStream(zip))) {
            byte[] b = new byte[65536];
            for (ZipEntry e; (e = in.getNextEntry()) != null; ) {
                if (e.isDirectory()) continue;
                File f = new File(tmp, e.getName());
                if (!f.getCanonicalPath().startsWith(base)) throw new IOException("Pfad");
                f.getParentFile().mkdirs();
                try (FileOutputStream o = new FileOutputStream(f)) {
                    for (int n; (n = in.read(b)) > 0; ) {
                        if ((total += n) > MAX) throw new IOException("zu groß");
                        o.write(b, 0, n);
                    }
                    o.getFD().sync();
                }
            }
        }
        JSONObject meta = new JSONObject(new String(read(new java.io.FileInputStream(new File(tmp, "web.json"))), StandardCharsets.UTF_8));
        int nr = meta.getInt("nr"), old = active();
        if (nr <= Math.max(old, apkCode())) throw new IOException("ältere Version");
        if (!BuildConfig.HUELLE.equals(meta.getString("huelle"))) throw new IOException("passt nicht zu dieser App");
        if (!new File(tmp, "index.html").exists()) throw new IOException("unvollständig");
        delete(dir(nr));
        if (!tmp.renameTo(dir(nr))) throw new IOException("Speicher");
        if (!prefs.edit().putInt("nr", nr).putString("huelle", BuildConfig.HUELLE).commit()) throw new IOException("Speicher");
        if (old != 0) delete(dir(old));
    }

    static byte[] read(InputStream in) throws IOException {
        try (InputStream i = in; ByteArrayOutputStream o = new ByteArrayOutputStream()) {
            byte[] b = new byte[65536];
            for (int n; (n = i.read(b)) > 0; ) {
                o.write(b, 0, n);
                if (o.size() > MAX) throw new IOException("zu groß");
            }
            return o.toByteArray();
        }
    }

    private int apkCode() {
        return BuildConfig.VERSION_CODE;
    }

    @SuppressWarnings("deprecation")
    private byte[] certificate() throws PackageManager.NameNotFoundException {
        PackageManager pm = activity.getPackageManager();
        Signature[] s;
        if (Build.VERSION.SDK_INT >= 28) {
            PackageInfo p = pm.getPackageInfo(activity.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
            s = p.signingInfo.getApkContentsSigners();
        } else {
            s = pm.getPackageInfo(activity.getPackageName(), PackageManager.GET_SIGNATURES).signatures;
        }
        return s[0].toByteArray();
    }

    private static void delete(File f) {
        File[] all = f.listFiles();
        if (all != null) for (File c : all) delete(c);
        f.delete();
    }
}
