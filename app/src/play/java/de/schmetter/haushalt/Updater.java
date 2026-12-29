package de.schmetter.haushalt;

import android.app.Activity;

import java.io.File;

/** Play-Store-Fassung: Updates kommen von Google Play, die App lädt selbst nichts nach. */
class Updater {
    static final boolean ENABLED = false;
    static final int INSTALL = 3;

    interface Events {
        void on(String state, int pct, String msg);
    }

    Updater(Activity a, Events e) {
    }

    void start(String url) {
    }

    void onPermissionResult() {
    }

    int webNr() {
        return 0;
    }

    File webDir() {
        return null;
    }

    void dropWeb() {
    }

    String shell() {
        return "";
    }

    void startWeb(String url, String signature) {
    }
}
