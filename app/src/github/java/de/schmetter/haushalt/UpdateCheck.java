package de.schmetter.haushalt;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.util.Log;

import org.json.JSONObject;

import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Schaut etwa stündlich nach, ob es eine neue Version gibt, und meldet jede genau einmal. Den genauen Zeitpunkt wählt Android,
 * bei ruhendem Handy auch deutlich später. Geladen wird dabei nichts, das macht erst der Knopf in der App.
 */
public class UpdateCheck extends JobService {
    private static final String SOURCE = "https://raw.githubusercontent.com/schmetterchristoph/haushalt-app/apk/version.json";
    private static final String CHANNEL = "update";
    private static final int JOB = 7, NOTE = 7;
    private static final long EVERY = 60 * 60_000L;

    /** Beim Öffnen der App: Prüfung einplanen und eine alte Meldung wegräumen, denn die App zeigt das Update selbst an. */
    static void plan(Context c) {
        c.getSystemService(NotificationManager.class).cancel(CHANNEL, NOTE);
        JobScheduler s = c.getSystemService(JobScheduler.class);
        JobInfo old = s.getPendingJob(JOB);
        if (old != null && old.getIntervalMillis() == EVERY) return; // neu einplanen würde die Stunde von vorn beginnen
        s.schedule(new JobInfo.Builder(JOB, new ComponentName(c, UpdateCheck.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(EVERY)
                .setPersisted(true)
                .build());
    }

    @Override
    public boolean onStartJob(JobParameters p) {
        new Thread(() -> {
            try {
                check();
            } catch (Exception e) {
                Log.w("Haushalt", "Updateprüfung: " + e);
            }
            jobFinished(p, false);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters p) {
        return false; // in einer Stunde kommt ohnehin der nächste Versuch
    }

    private void check() throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(SOURCE).openConnection();
        JSONObject v;
        try {
            c.setConnectTimeout(20_000);
            c.setReadTimeout(20_000);
            c.setUseCaches(false);
            if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
            v = new JSONObject(new String(WebUpdate.read(c.getInputStream()), StandardCharsets.UTF_8));
        } finally {
            c.disconnect();
        }
        SharedPreferences prefs = getSharedPreferences("updatecheck", MODE_PRIVATE);
        int code = v.getInt("code"), have = Math.max(BuildConfig.VERSION_CODE, new WebUpdate(this).active());
        Log.i("Haushalt", "Updateprüfung: " + code + ", hier " + have);
        // Ohne Freigabe nichts merken, damit die Meldung nach dem Erlauben noch kommt.
        if (code <= have || code <= prefs.getInt("gemeldet", 0) || !Reminders.allowed(this)) return;
        NotificationManager m = getSystemService(NotificationManager.class);
        m.createNotificationChannel(new NotificationChannel(CHANNEL, "Neue Versionen der App", NotificationManager.IMPORTANCE_DEFAULT));
        String notes = v.optString("notes");
        Intent open = new Intent(this, MainActivity.class).setAction(MainActivity.UPDATE).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        m.notify(CHANNEL, NOTE, new Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_check)
                .setColor(0xFF6DBBFF)
                .setContentTitle("Update " + v.optString("name") + " ist da")
                .setContentText(notes)
                .setStyle(new Notification.BigTextStyle().bigText(notes))
                .setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
                .build());
        prefs.edit().putInt("gemeldet", code).apply();
    }
}
