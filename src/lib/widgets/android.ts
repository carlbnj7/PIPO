/** Where the Android widget app (APK) is served from; null until it's published. */
export const ANDROID_WIDGET_APK: string | null = null;

/** Opens the PIPO Widgets app and hands it the site address and widget key. */
export function androidConnectLink(origin: string, key: string) {
  return `pipowidget://connect?url=${encodeURIComponent(origin)}&key=${encodeURIComponent(key)}`;
}
