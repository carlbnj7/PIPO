package app.pipo.widgets;

import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;

/** Background refresh: about every 30 minutes while a widget or the lock-screen summary is in use. */
final class Jobs {
    private static final int PERIODIC = 1;
    private static final int NOW = 2;
    private static final long INTERVAL = 30 * 60 * 1000L;
    private static final long FLEX = 10 * 60 * 1000L;

    private Jobs() {}

    static void sync(Context c) {
        JobScheduler js = c.getSystemService(JobScheduler.class);
        if (js == null) return;
        boolean wanted = Store.isConnected(c)
                && !Store.REMOVED.equals(Store.status(c))
                && (PipoWidgetProvider.hasWidgets(c) || Store.lockScreen(c));
        if (!wanted) {
            js.cancel(PERIODIC);
            return;
        }
        if (js.getPendingJob(PERIODIC) == null) {
            js.schedule(new JobInfo.Builder(PERIODIC, new ComponentName(c, RefreshJobService.class))
                    .setPeriodic(INTERVAL, FLEX)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setPersisted(true)
                    .build());
        }
    }

    /** One refresh as soon as there is a network. */
    static void refreshSoon(Context c) {
        JobScheduler js = c.getSystemService(JobScheduler.class);
        if (js == null || !Store.isConnected(c)) return;
        js.schedule(new JobInfo.Builder(NOW, new ComponentName(c, RefreshJobService.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .build());
    }
}
