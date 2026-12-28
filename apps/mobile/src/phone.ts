/** What only the phone can do. In an ordinary browser (pnpm dev:web) links open in a new tab, and there is no camera. */
import { onBackButtonPress } from "@tauri-apps/api/app";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { cancel, checkPermissions, Format, requestPermissions, scan } from "@tauri-apps/plugin-barcode-scanner";
import { getCurrent, onOpenUrl } from "@tauri-apps/plugin-deep-link";

export const canScan = isTauri();
/** Reads one QR code. The camera is behind the page, which has to be clear until this ends. Null when the person stops it. */
export async function readCode(): Promise<string | null> {
  if ((await checkPermissions()) !== "granted" && (await requestPermissions()) !== "granted") throw new Error("The app may not use the camera. Allow it in the settings of the phone, or paste the link.");
  const off = document.documentElement.dataset;
  off.scan = "";
  try {
    return (await scan({ windowed: true, formats: [Format.QRCode] })).content;
  } catch (e) {
    if (stopped) return null;
    throw new Error("The camera did not start. Paste the link instead.", { cause: e });
  } finally {
    stopped = false;
    delete off.scan;
  }
}
let stopped = false;
export function stopCode() {
  stopped = true;
  void cancel().catch(() => {});
}
/** Links that were opened outside, with this app: the one that started it, and each one after that. */
export function onLink(f: (url: string) => void): () => void {
  if (!isTauri()) return () => {};
  let on = true;
  const each = (urls: string[] | null) => on && urls?.[0] && f(urls[0]);
  const off = onOpenUrl(each);
  void off.then(getCurrent).then(each).catch(() => {});
  return () => {
    on = false;
    void off.then((end) => end()).catch(() => {});
  };
}
/** The back button of Android. By itself it leaves the app when a link opened the block, because nobody had touched the page yet. */
export function onBack(f: () => void): () => void {
  if (!isTauri()) return () => {};
  const on = onBackButtonPress(f);
  on.catch(() => {});
  return () => void on.then((l) => l.unregister()).catch(() => {});
}
export const visit = (url: string) => (isTauri() ? void invoke("plugin:opener|open_url", { url }) : void open(url, "_blank", "noopener"));
