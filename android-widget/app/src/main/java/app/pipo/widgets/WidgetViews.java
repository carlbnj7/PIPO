package app.pipo.widgets;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.format.DateFormat;
import android.text.format.DateUtils;
import android.util.ArrayMap;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;

import java.util.Date;
import java.util.Map;

/** Builds the home-screen and lock-screen widget views from the saved summary. */
final class WidgetViews {
    private static final int[] BILL_ROWS = {R.id.bill_row_1, R.id.bill_row_2, R.id.bill_row_3};
    private static final int[] BILL_TITLES = {R.id.bill_title_1, R.id.bill_title_2, R.id.bill_title_3};
    private static final int[] BILL_DETAILS = {R.id.bill_detail_1, R.id.bill_detail_2, R.id.bill_detail_3};

    // Sizes in dp where each layout starts to fit.
    private static final float MEDIUM_H = 140f;
    private static final float LARGE_W = 250f;
    private static final float LARGE_H = 140f;
    private static final float LARGE3_H = 190f;

    private WidgetViews() {}

    static RemoteViews build(Context c, Bundle options) {
        if (!Store.isConnected(c)) {
            return message(c, c.getString(R.string.widget_setup_title), c.getString(R.string.widget_setup_body));
        }
        String status = Store.status(c);
        if (Store.REMOVED.equals(status)) {
            return message(c, c.getString(R.string.status_removed), c.getString(R.string.widget_removed_body));
        }
        Summary s = Store.summary(c);
        if (s == null) {
            String body = Store.ERROR.equals(status) && Store.message(c) != null
                    ? Store.message(c) : c.getString(R.string.widget_loading);
            return message(c, c.getString(R.string.widget_name), body);
        }

        boolean keyguard = options != null
                && options.getInt(AppWidgetManager.OPTION_APPWIDGET_HOST_CATEGORY, -1)
                == AppWidgetProviderInfo.WIDGET_CATEGORY_KEYGUARD;
        if (keyguard) return lock(c, s);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            // Android 12+: the launcher picks the biggest layout that fits, and keeps it right while resizing.
            Map<SizeF, RemoteViews> sizes = new ArrayMap<>();
            sizes.put(new SizeF(40f, 40f), small(c, s));
            sizes.put(new SizeF(100f, MEDIUM_H), medium(c, s));
            sizes.put(new SizeF(LARGE_W, LARGE_H), large(c, s, 2));
            sizes.put(new SizeF(LARGE_W, LARGE3_H), large(c, s, 3));
            return new RemoteViews(sizes);
        }
        // Android 8–11: portrait width is the min width, portrait height is the max height.
        int w = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
        int h = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
        if (w == 0 || h == 0) return medium(c, s);
        if (h < MEDIUM_H) return small(c, s);
        if (w >= LARGE_W) return large(c, s, h >= LARGE3_H ? 3 : 2);
        return medium(c, s);
    }

    private static RemoteViews small(Context c, Summary s) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_small);
        headline(c, v, s, s.headlineLabel);
        v.setOnClickPendingIntent(android.R.id.background, openPipo(c, s));
        return v;
    }

    private static RemoteViews medium(Context c, Summary s) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_medium);
        headline(c, v, s, s.headlineLabel);
        budget(c, v, s);
        bills(c, v, s, 1);
        v.setOnClickPendingIntent(android.R.id.background, openPipo(c, s));
        v.setOnClickPendingIntent(R.id.refresh, refresh(c));
        return v;
    }

    private static RemoteViews large(Context c, Summary s, int billCount) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_large);
        headline(c, v, s, s.headlineLabel);
        budget(c, v, s);
        bills(c, v, s, billCount);
        if (s.spentText != null) {
            v.setTextViewText(R.id.spent_text, c.getString(R.string.widget_spent, s.spentText));
        } else {
            v.setViewVisibility(R.id.spent_text, View.GONE);
        }
        String time = updatedTime(c);
        String status = Store.status(c);
        if (Store.OFFLINE.equals(status)) time = c.getString(R.string.widget_offline, time);
        else if (Store.ERROR.equals(status)) time = c.getString(R.string.widget_not_updated, time);
        v.setTextViewText(R.id.updated, time);
        v.setOnClickPendingIntent(android.R.id.background, openPipo(c, s));
        v.setOnClickPendingIntent(R.id.refresh, refresh(c));
        return v;
    }

    /** Lock-screen hosts: "PIPO · Left to spend", the amount, and the next bill. */
    private static RemoteViews lock(Context c, Summary s) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_lock);
        headline(c, v, s, c.getString(R.string.widget_name) + " · " + s.headlineLabel);
        if (s.bills.isEmpty()) {
            v.setTextViewText(R.id.bill_detail_1, c.getString(R.string.widget_no_bills));
        } else {
            Summary.Bill b = s.bills.get(0);
            v.setTextViewText(R.id.bill_detail_1, b.title() + " · " + b.dueText);
        }
        v.setOnClickPendingIntent(android.R.id.background, openPipo(c, s));
        return v;
    }

    private static RemoteViews message(Context c, String title, String body) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_message);
        v.setTextViewText(R.id.msg_title, title);
        v.setTextViewText(R.id.msg_body, body);
        Intent app = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(android.R.id.background, PendingIntent.getActivity(c, 3, app,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }

    private static void headline(Context c, RemoteViews v, Summary s, String label) {
        String status = Store.status(c);
        if (Store.OFFLINE.equals(status)) label = c.getString(R.string.widget_label_offline, label);
        else if (Store.ERROR.equals(status)) label = c.getString(R.string.widget_label_stale, label);
        v.setTextViewText(R.id.label, label);
        v.setTextViewText(R.id.amount, s.headlineText);
        if (s.overBudget) warn(c, v, R.id.amount);
    }

    private static void budget(Context c, RemoteViews v, Summary s) {
        if (!s.hasBudget()) {
            v.setViewVisibility(R.id.budget_row, View.GONE);
            return;
        }
        int bar = s.overBudget ? R.id.budget_bar_over : R.id.budget_bar;
        v.setViewVisibility(R.id.budget_bar, s.overBudget ? View.GONE : View.VISIBLE);
        v.setViewVisibility(R.id.budget_bar_over, s.overBudget ? View.VISIBLE : View.GONE);
        v.setProgressBar(bar, 100, Math.min(100, s.percentUsed), false);
        v.setTextViewText(R.id.budget_text, c.getString(R.string.widget_budget_short, s.percentUsed));
    }

    private static void bills(Context c, RemoteViews v, Summary s, int max) {
        v.setViewVisibility(R.id.no_bills, s.bills.isEmpty() ? View.VISIBLE : View.GONE);
        for (int i = 0; i < BILL_ROWS.length; i++) {
            boolean show = i < max && i < s.bills.size();
            v.setViewVisibility(BILL_ROWS[i], show ? View.VISIBLE : View.GONE);
            if (!show) continue;
            Summary.Bill b = s.bills.get(i);
            v.setTextViewText(BILL_TITLES[i], b.title());
            v.setTextViewText(BILL_DETAILS[i], b.detail());
            if (b.overdue) warn(c, v, BILL_DETAILS[i]);
        }
    }

    /** Amber text that still follows light and dark mode on Android 12+. */
    private static void warn(Context c, RemoteViews v, int id) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            v.setColorStateList(id, "setTextColor", R.color.warn);
        } else {
            v.setTextColor(id, c.getColor(R.color.warn));
        }
    }

    static String updatedTime(Context c) {
        long at = Store.fetchedAt(c);
        if (at == 0) return "";
        if (DateUtils.isToday(at)) return DateFormat.getTimeFormat(c).format(new Date(at));
        return DateUtils.formatDateTime(c, at,
                DateUtils.FORMAT_SHOW_DATE | DateUtils.FORMAT_ABBREV_MONTH | DateUtils.FORMAT_SHOW_TIME);
    }

    /** Opens PIPO's dashboard (the installed PIPO app if you added it to your home screen). */
    static PendingIntent openPipo(Context c, Summary s) {
        Intent view = new Intent(Intent.ACTION_VIEW, Uri.parse(pipoUrl(c, s)))
                .addCategory(Intent.CATEGORY_BROWSABLE)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, 1, view, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Only open pages on the PIPO site this phone is connected to. */
    static String pipoUrl(Context c, Summary s) {
        String base = Store.baseUrl(c);
        if (s != null && s.openUrl != null && base != null && s.openUrl.startsWith(base + "/")) return s.openUrl;
        return (base != null ? base : c.getString(R.string.default_pipo_url)) + "/dashboard";
    }

    private static PendingIntent refresh(Context c) {
        Intent i = new Intent(c, PipoWidgetProvider.class).setAction(PipoWidgetProvider.ACTION_REFRESH);
        return PendingIntent.getBroadcast(c, 2, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
