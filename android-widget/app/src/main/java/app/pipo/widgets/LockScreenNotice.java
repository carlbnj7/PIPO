package app.pipo.widgets;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;

/**
 * The optional always-on summary for the lock screen: a quiet notification
 * (no sound, no vibration) that shows the budget and next bills.
 */
final class LockScreenNotice {
    private static final String CHANNEL = "lock_summary";
    private static final int ID = 1;

    private LockScreenNotice() {}

    static boolean allowed(Context c) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        return nm != null && nm.areNotificationsEnabled();
    }

    static void update(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        Summary s = Store.summary(c);
        if (!Store.lockScreen(c) || !Store.isConnected(c) || Store.REMOVED.equals(Store.status(c)) || !allowed(c)) {
            nm.cancel(ID);
            return;
        }

        NotificationChannel channel = new NotificationChannel(CHANNEL, c.getString(R.string.channel_name),
                NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription(c.getString(R.string.channel_description));
        channel.setSound(null, null);
        channel.enableVibration(false);
        channel.setShowBadge(false);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(channel);

        Notification.Builder b = new Notification.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_pipo)
                .setColor(c.getColor(R.color.brand))
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setCategory(Notification.CATEGORY_STATUS)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setContentIntent(WidgetViews.openPipo(c, s));

        if (s == null) {
            b.setContentTitle(c.getString(R.string.widget_name)).setContentText(c.getString(R.string.widget_loading));
        } else {
            String title = c.getString(R.string.notice_title, s.headlineLabel, s.headlineText);
            String first = s.bills.isEmpty() ? c.getString(R.string.widget_no_bills) : s.bills.get(0).title() + " · " + s.bills.get(0).detail();
            StringBuilder big = new StringBuilder();
            if (s.hasBudget()) big.append(c.getString(R.string.widget_budget_used, s.percentUsed));
            for (Summary.Bill bill : s.bills) {
                if (big.length() > 0) big.append('\n');
                big.append(bill.title()).append(" · ").append(bill.detail());
            }
            if (s.bills.isEmpty()) {
                if (big.length() > 0) big.append('\n');
                big.append(first);
            }
            b.setContentTitle(title)
                    .setContentText(first)
                    .setStyle(new Notification.BigTextStyle().bigText(big.toString()));
        }
        String status = Store.status(c);
        if (Store.OFFLINE.equals(status) || Store.ERROR.equals(status)) b.setSubText(c.getString(R.string.notice_offline));
        nm.notify(ID, b.build());
    }
}
