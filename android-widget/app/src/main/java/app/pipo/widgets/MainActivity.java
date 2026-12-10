package app.pipo.widgets;

import android.Manifest;
import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

/** Connect this phone to PIPO, see the latest summary, and turn the lock-screen summary on or off. */
public final class MainActivity extends Activity {
    private static final int REQ_NOTIFICATIONS = 7;
    private static final long REFRESH_ON_OPEN_MS = 10 * 60 * 1000L;

    private View connectCard;
    private View confirmCard;
    private View statusCard;
    private View lockCard;
    private View disconnect;
    private TextView confirmTitle;
    private TextView connectError;
    private TextView statusTitle;
    private TextView statusDetail;
    private TextView previewLabel;
    private TextView previewAmount;
    private TextView previewBill;
    private EditText keyInput;
    private Button refreshButton;
    private View addWidget;
    private View addWidgetManual;
    private Switch lockSwitch;

    /** A connect link waiting for "Connect". */
    private String pendingUrl;
    private String pendingKey;
    private boolean busy;
    private boolean bindingSwitch;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        setContentView(R.layout.activity_main);

        connectCard = findViewById(R.id.connect_card);
        confirmCard = findViewById(R.id.confirm_card);
        statusCard = findViewById(R.id.status_card);
        lockCard = findViewById(R.id.lock_card);
        disconnect = findViewById(R.id.disconnect);
        confirmTitle = findViewById(R.id.confirm_title);
        connectError = findViewById(R.id.connect_error);
        statusTitle = findViewById(R.id.status_title);
        statusDetail = findViewById(R.id.status_detail);
        previewLabel = findViewById(R.id.preview_label);
        previewAmount = findViewById(R.id.preview_amount);
        previewBill = findViewById(R.id.preview_bill);
        keyInput = findViewById(R.id.key_input);
        refreshButton = findViewById(R.id.refresh_button);
        addWidget = findViewById(R.id.add_widget);
        addWidgetManual = findViewById(R.id.add_widget_manual);
        lockSwitch = findViewById(R.id.lock_switch);

        findViewById(R.id.open_pipo).setOnClickListener(v -> openUrl(getString(R.string.default_pipo_url) + "/widgets"));
        findViewById(R.id.connect_button).setOnClickListener(v -> connectFromInput());
        keyInput.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId != EditorInfo.IME_ACTION_DONE) return false;
            connectFromInput();
            return true;
        });
        findViewById(R.id.confirm_connect).setOnClickListener(v -> {
            if (pendingUrl != null && pendingKey != null) connect(pendingUrl, pendingKey);
        });
        findViewById(R.id.confirm_cancel).setOnClickListener(v -> {
            pendingUrl = null;
            pendingKey = null;
            render();
        });
        refreshButton.setOnClickListener(v -> refreshNow());
        addWidget.setOnClickListener(v -> AppWidgetManager.getInstance(this)
                .requestPinAppWidget(new ComponentName(this, PipoWidgetProvider.class), null, null));
        lockSwitch.setOnCheckedChangeListener((button, on) -> {
            if (!bindingSwitch) setLockScreen(on);
        });
        disconnect.setOnClickListener(v -> {
            Store.disconnect(this);
            Refresher.redraw(this);
            Toast.makeText(this, R.string.disconnected, Toast.LENGTH_LONG).show();
            render();
        });

        if (state != null) {
            pendingUrl = state.getString("pendingUrl");
            pendingKey = state.getString("pendingKey");
        } else {
            handleIntent(getIntent());
        }
        render();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent);
        render();
    }

    @Override
    protected void onResume() {
        super.onResume();
        render();
        if (Store.isConnected(this) && !Store.REMOVED.equals(Store.status(this))
                && System.currentTimeMillis() - Store.fetchedAt(this) > REFRESH_ON_OPEN_MS) {
            refreshNow();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putString("pendingUrl", pendingUrl);
        out.putString("pendingKey", pendingKey);
    }

    /** pipowidget://connect?url=…&key=… from PIPO → Widgets. Asks before connecting. */
    private void handleIntent(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction()) || intent.getData() == null) return;
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        ConnectLink link = ConnectLink.parse(intent.getData().toString(), null);
        if (link == null) {
            Toast.makeText(this, R.string.bad_link, Toast.LENGTH_LONG).show();
            return;
        }
        if (link.key.equals(Store.key(this)) && link.url.equals(Store.baseUrl(this))) {
            refreshNow();
            return;
        }
        pendingUrl = link.url;
        pendingKey = link.key;
    }

    private void connectFromInput() {
        String defaultUrl = getString(R.string.default_pipo_url);
        ConnectLink link = ConnectLink.parse(keyInput.getText().toString(), defaultUrl);
        if (link == null) {
            connectError.setText(R.string.bad_key);
            connectError.setVisibility(View.VISIBLE);
            return;
        }
        connectError.setVisibility(View.GONE);
        hideKeyboard();
        if (link.url.equals(ConnectLink.normalizeUrl(defaultUrl))) {
            connect(link.url, link.key);
        } else {
            // A pasted link for another site: show which site before connecting.
            pendingUrl = link.url;
            pendingKey = link.key;
            render();
        }
    }

    private void connect(String url, String key) {
        Store.connect(this, url, key);
        pendingUrl = null;
        pendingKey = null;
        keyInput.setText("");
        Refresher.redraw(this);
        render();
        refreshNow();
    }

    private void refreshNow() {
        if (busy || !Store.isConnected(this)) return;
        busy = true;
        render();
        new Thread(() -> {
            Refresher.refresh(getApplicationContext());
            runOnUiThread(() -> {
                busy = false;
                if (!isDestroyed()) render();
            });
        }, "pipo-refresh-now").start();
    }

    private void setLockScreen(boolean on) {
        if (on && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIFICATIONS);
            return;
        }
        if (on && !LockScreenNotice.allowed(this)) {
            Toast.makeText(this, R.string.lock_denied, Toast.LENGTH_LONG).show();
            openNotificationSettings();
            render();
            return;
        }
        Store.setLockScreen(this, on);
        Refresher.redraw(this);
        render();
        if (on && Store.summary(this) == null) refreshNow();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode != REQ_NOTIFICATIONS) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
            setLockScreen(true);
        } else {
            Toast.makeText(this, R.string.lock_denied, Toast.LENGTH_LONG).show();
            render();
        }
    }

    private void render() {
        boolean connected = Store.isConnected(this);
        boolean confirming = pendingUrl != null;
        String status = Store.status(this);
        boolean removed = connected && Store.REMOVED.equals(status);

        confirmCard.setVisibility(confirming ? View.VISIBLE : View.GONE);
        if (confirming) confirmTitle.setText(getString(R.string.confirm_title, ConnectLink.host(pendingUrl)));
        connectCard.setVisibility(!confirming && (!connected || removed) ? View.VISIBLE : View.GONE);
        statusCard.setVisibility(!confirming && connected ? View.VISIBLE : View.GONE);
        lockCard.setVisibility(!confirming && connected && !removed ? View.VISIBLE : View.GONE);
        disconnect.setVisibility(connected ? View.VISIBLE : View.GONE);
        if (!connected) return;

        String host = ConnectLink.host(Store.baseUrl(this));
        long at = Store.fetchedAt(this);
        if (busy) statusTitle.setText(R.string.refreshing);
        else if (removed) statusTitle.setText(R.string.status_removed);
        else if (Store.OK.equals(status)) statusTitle.setText(R.string.status_connected);
        else if (Store.OFFLINE.equals(status)) statusTitle.setText(R.string.status_offline);
        else if (Store.ERROR.equals(status)) statusTitle.setText(R.string.status_error);
        else statusTitle.setText(R.string.status_connecting);

        if (removed) {
            String message = Store.message(this);
            statusDetail.setText(message != null ? message : getString(R.string.status_removed_body));
        } else if (Store.ERROR.equals(status) && Store.message(this) != null) {
            statusDetail.setText(Store.message(this));
        } else if (at == 0) {
            statusDetail.setText(getString(R.string.status_detail_never, host));
        } else {
            statusDetail.setText(getString(R.string.status_detail, host, WidgetViews.updatedTime(this)));
        }

        Summary s = removed ? null : Store.summary(this);
        int preview = s == null ? View.GONE : View.VISIBLE;
        previewLabel.setVisibility(preview);
        previewAmount.setVisibility(preview);
        previewBill.setVisibility(preview);
        if (s != null) {
            previewLabel.setText(s.headlineLabel);
            previewAmount.setText(s.headlineText);
            previewBill.setText(s.bills.isEmpty() ? getString(R.string.widget_no_bills)
                    : s.bills.get(0).title() + " · " + s.bills.get(0).detail());
        }

        refreshButton.setVisibility(removed ? View.GONE : View.VISIBLE);
        refreshButton.setEnabled(!busy);
        refreshButton.setText(busy ? R.string.refreshing : R.string.refresh_now);
        boolean canPin = AppWidgetManager.getInstance(this).isRequestPinAppWidgetSupported();
        addWidget.setVisibility(!removed && canPin ? View.VISIBLE : View.GONE);
        addWidgetManual.setVisibility(!removed && !canPin ? View.VISIBLE : View.GONE);

        bindingSwitch = true;
        lockSwitch.setChecked(Store.lockScreen(this) && LockScreenNotice.allowed(this));
        bindingSwitch = false;
    }

    private void openUrl(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, R.string.no_browser, Toast.LENGTH_LONG).show();
        }
    }

    private void openNotificationSettings() {
        try {
            startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
        } catch (ActivityNotFoundException ignored) {
            // Nothing to open; the toast already explains what to do.
        }
    }

    private void hideKeyboard() {
        InputMethodManager imm = getSystemService(InputMethodManager.class);
        if (imm != null) imm.hideSoftInputFromWindow(keyInput.getWindowToken(), 0);
    }
}
