package app.pipo.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

/** The PIPO home-screen (and lock-screen, where supported) widget. */
public final class PipoWidgetProvider extends AppWidgetProvider {
    static final String ACTION_REFRESH = "app.pipo.widgets.action.REFRESH";
    private static final long STALE_MS = 5 * 60 * 1000L;

    @Override
    public void onUpdate(Context c, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, WidgetViews.build(c, manager.getAppWidgetOptions(id)));
        Jobs.sync(c);
        if (Store.isConnected(c) && System.currentTimeMillis() - Store.fetchedAt(c) > STALE_MS) Jobs.refreshSoon(c);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager manager, int id, Bundle options) {
        manager.updateAppWidget(id, WidgetViews.build(c, options));
    }

    @Override
    public void onEnabled(Context c) {
        Jobs.sync(c);
    }

    @Override
    public void onDisabled(Context c) {
        Jobs.sync(c);
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        if (ACTION_REFRESH.equals(intent.getAction())) {
            PendingResult pending = goAsync();
            Context app = c.getApplicationContext();
            new Thread(() -> {
                try {
                    Refresher.refresh(app);
                } finally {
                    pending.finish();
                }
            }, "pipo-widget-refresh").start();
            return;
        }
        super.onReceive(c, intent);
    }

    private static int[] ids(Context c) {
        return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, PipoWidgetProvider.class));
    }

    static boolean hasWidgets(Context c) {
        return ids(c).length > 0;
    }

    static void updateAll(Context c) {
        AppWidgetManager manager = AppWidgetManager.getInstance(c);
        for (int id : ids(c)) manager.updateAppWidget(id, WidgetViews.build(c, manager.getAppWidgetOptions(id)));
    }
}
