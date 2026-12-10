# PIPO Widgets (Android)

A small companion app that puts your PIPO summary on Android:

- **Home screen widget**: budget left (or balance), a budget bar, and your next bills. It resizes from 2×1 up to 4×3.
- **Lock screen**: an optional quiet notification (no sound, no vibration) with the same summary. Phones that support lock-screen widgets can also place the widget there.
- Tapping the widget opens PIPO's dashboard.

It is plain Java with no third-party libraries. It only talks to your PIPO site.

## How it works

1. In PIPO, go to **Widgets → Android**. PIPO creates a widget key for this phone (`pw_…`). Only its hash is stored.
2. **Connect the widget app** opens `pipowidget://connect?url=…&key=…`. The app shows which site it will connect to and asks before saving anything.
3. Every ~30 minutes (JobScheduler, only with a network), the app calls `GET {PIPO}/api/widget` with `Authorization: Bearer pw_…` and redraws the widgets. You can also tap the refresh icon on the widget.

The key can only read the summary: name, balance, savings, this month's spending, budget and up to three upcoming bills. It cannot change anything. If you remove the key in PIPO → Widgets, the widget says so and stops showing data. **Hide amounts** in PIPO shows `₱ •••` instead of amounts on that widget, including on the lock screen.

The key is kept in private app storage, and Android backup is turned off. The app never follows redirects, so the key is only sent to the site you connected.

## Build

You need the Android SDK, either from Android Studio or from the command-line tools, with **Platform 35** installed. Then:

```bash
cd android-widget
./gradlew assembleRelease
```

The APK is written to `app/build/outputs/apk/release/app-release.apk`.

Signing: set these environment variables to sign with your own key. Keep the keystore out of the repo.

| Variable | |
|---|---|
| `PIPO_KEYSTORE` | path to your `.jks` file |
| `PIPO_KEYSTORE_PASSWORD` | keystore password |
| `PIPO_KEY_ALIAS` | key alias |
| `PIPO_KEY_PASSWORD` | key password |

Without them, the release APK is signed with your machine's debug key. It still installs, but an update signed with a different key won't install over it. Use the same key every time.

## Offer it in PIPO

1. Copy the APK to `public/downloads/pipo-widgets.apk` in the web app.
2. In `src/lib/widgets/android.ts`, set `ANDROID_WIDGET_APK = "/downloads/pipo-widgets.apk"`.
3. Deploy. The **Android** button on the Widgets page then turns on and walks people through installing and connecting.
