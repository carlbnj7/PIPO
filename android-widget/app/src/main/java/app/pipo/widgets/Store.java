package app.pipo.widgets;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONException;

/** Everything this app keeps, in private app storage (backups are off in the manifest). */
final class Store {
    static final String NEW = "new";
    static final String OK = "ok";
    static final String OFFLINE = "offline";
    static final String ERROR = "error";
    static final String REMOVED = "removed";

    private static final String PREFS = "pipo_widget";

    private Store() {}

    private static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static String baseUrl(Context c) {
        return prefs(c).getString("url", null);
    }

    static String key(Context c) {
        return prefs(c).getString("key", null);
    }

    static boolean isConnected(Context c) {
        return key(c) != null && baseUrl(c) != null;
    }

    static void connect(Context c, String url, String key) {
        boolean lock = lockScreen(c);
        prefs(c).edit().clear()
                .putString("url", url)
                .putString("key", key)
                .putString("status", NEW)
                .putBoolean("lock", lock)
                .commit();
    }

    static void disconnect(Context c) {
        boolean lock = lockScreen(c);
        prefs(c).edit().clear().putBoolean("lock", lock).commit();
    }

    static String status(Context c) {
        return prefs(c).getString("status", NEW);
    }

    static String message(Context c) {
        return prefs(c).getString("message", null);
    }

    /** When the last good summary arrived (0 = never). */
    static long fetchedAt(Context c) {
        return prefs(c).getLong("at", 0L);
    }

    static Summary summary(Context c) {
        String json = prefs(c).getString("json", null);
        if (json == null) return null;
        try {
            return Summary.parse(json);
        } catch (JSONException e) {
            return null;
        }
    }

    static void saveSummary(Context c, String json, long now) {
        prefs(c).edit()
                .putString("json", json)
                .putLong("at", now)
                .putString("status", OK)
                .remove("message")
                .commit();
    }

    /** Keeps the last summary on screen while offline; forgets it once the key is removed. */
    static void saveStatus(Context c, String status, String message) {
        SharedPreferences.Editor e = prefs(c).edit().putString("status", status).putString("message", message);
        if (REMOVED.equals(status)) e.remove("json").remove("at");
        e.commit();
    }

    static boolean lockScreen(Context c) {
        return prefs(c).getBoolean("lock", false);
    }

    static void setLockScreen(Context c, boolean on) {
        prefs(c).edit().putBoolean("lock", on).commit();
    }
}
