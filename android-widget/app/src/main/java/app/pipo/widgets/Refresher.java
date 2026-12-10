package app.pipo.widgets;

import android.content.Context;

/** Fetches the summary, saves it, then redraws the widgets and the lock-screen notification. */
final class Refresher {
    private Refresher() {}

    /** Blocking network call: never run this on the main thread. */
    static synchronized void refresh(Context context) {
        Context c = context.getApplicationContext();
        String url = Store.baseUrl(c);
        String key = Store.key(c);
        if (url != null && key != null) {
            Api.Result r = Api.fetch(url, key);
            // Skip the result if this phone was disconnected or reconnected meanwhile.
            if (key.equals(Store.key(c))) {
                switch (r.kind) {
                    case Api.OK:
                        Store.saveSummary(c, r.body, System.currentTimeMillis());
                        break;
                    case Api.REMOVED:
                        Store.saveStatus(c, Store.REMOVED, r.message);
                        break;
                    case Api.OFFLINE:
                        Store.saveStatus(c, Store.OFFLINE, null);
                        break;
                    default:
                        Store.saveStatus(c, Store.ERROR, r.message);
                        break;
                }
            }
        }
        redraw(c);
    }

    static void redraw(Context c) {
        PipoWidgetProvider.updateAll(c);
        LockScreenNotice.update(c);
        Jobs.sync(c);
    }
}
