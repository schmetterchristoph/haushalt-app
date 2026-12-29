package de.schmetter.haushalt;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Erinnerungen an Aufgaben. Die Oberfläche übergibt alle anstehenden, gestellt ist immer nur die nächste.
 * Läuft er ab, startet das Handy neu oder wird die App aktualisiert, zeigt run() Fälliges und stellt den nächsten.
 */
public class Reminders extends BroadcastReceiver {
    static final String TODO = "todo";
    private static final String CHANNEL = "erinnerung";

    @Override
    public void onReceive(Context c, Intent i) {
        run(c);
    }

    static boolean allowed(Context c) {
        return (Build.VERSION.SDK_INT < 33 || c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)
                && c.getSystemService(NotificationManager.class).areNotificationsEnabled();
    }

    private static SharedPreferences store(Context c) {
        return c.getSharedPreferences("erinnerungen", Context.MODE_PRIVATE);
    }

    private static JSONArray load(Context c) {
        try {
            return new JSONArray(store(c).getString("liste", "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    /** list: [{id, title, text, at}], at in Millisekunden. */
    static synchronized void set(Context c, String list) throws JSONException {
        JSONArray in = new JSONArray(list), old = load(c), out = new JSONArray();
        long now = System.currentTimeMillis();
        for (int n = 0; n < in.length(); n++) {
            JSONObject r = in.getJSONObject(n);
            // Liegt der Zeitpunkt schon zurück, zählt nur, was vorher gestellt war und gleich noch kommt.
            if (r.getLong("at") > now || has(old, r)) out.put(r);
        }
        store(c).edit().putString("liste", out.toString()).commit();
        run(c);
    }

    private static boolean has(JSONArray l, JSONObject r) throws JSONException {
        for (int n = 0; n < l.length(); n++) {
            JSONObject o = l.getJSONObject(n);
            if (o.getString("id").equals(r.getString("id")) && o.getLong("at") == r.getLong("at")) return true;
        }
        return false;
    }

    static synchronized void run(Context c) {
        try {
            JSONArray l = load(c), rest = new JSONArray();
            long now = System.currentTimeMillis(), next = Long.MAX_VALUE;
            for (int n = 0; n < l.length(); n++) {
                JSONObject r = l.getJSONObject(n);
                if (r.getLong("at") <= now) {
                    show(c, r);
                } else {
                    rest.put(r);
                    next = Math.min(next, r.getLong("at"));
                }
            }
            store(c).edit().putString("liste", rest.toString()).commit();
            // Auf die Minute genaue Wecker brauchen eine Sonderfreigabe. Ohne sie gilt: Der erste kommt höchstens 10 Minuten später,
            // ruht aber mit dem Handy. Der zweite kommt auch dann, dafür bis zu einer Stunde später. Wer zuerst kommt, erinnert.
            PendingIntent soon = alarm(c, 0), idle = alarm(c, 1);
            AlarmManager a = c.getSystemService(AlarmManager.class);
            if (next == Long.MAX_VALUE) {
                a.cancel(soon);
                a.cancel(idle);
            } else {
                a.setWindow(AlarmManager.RTC_WAKEUP, next, 10 * 60_000, soon);
                a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, idle);
            }
        } catch (JSONException e) {
            Log.e("Haushalt", "Erinnerungen", e);
        }
    }

    private static PendingIntent alarm(Context c, int n) {
        return PendingIntent.getBroadcast(c, n, new Intent(c, Reminders.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void show(Context c, JSONObject r) throws JSONException {
        if (!allowed(c)) return;
        NotificationManager m = c.getSystemService(NotificationManager.class);
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Erinnerungen an Aufgaben", NotificationManager.IMPORTANCE_HIGH);
        m.createNotificationChannel(ch);
        String id = r.getString("id");
        Intent open = new Intent(c, MainActivity.class).setAction("todo." + id).putExtra(TODO, id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        m.notify(id, 1, new Notification.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_check)
                .setColor(0xFFFFC93C)
                .setContentTitle(r.getString("title"))
                .setContentText(r.optString("text"))
                .setCategory(Notification.CATEGORY_REMINDER)
                .setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
                .build());
    }
}
