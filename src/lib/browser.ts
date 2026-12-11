/** Messenger / Facebook / Instagram (and a few others) open links in a webview that often blocks the camera. */
export function isInAppBrowser(
  ua: string = typeof navigator === "undefined" ? "" : navigator.userAgent,
): boolean {
  return /FBAN|FBAV|FB_IAB|FBIOS|FB4A|Messenger|MessengerForiOS|Instagram|Line\/|MicroMessenger|TikTok|musical_ly/i.test(
    ua,
  );
}

export function isIOS(
  ua: string = typeof navigator === "undefined" ? "" : navigator.userAgent,
): boolean {
  return /iPhone|iPad|iPod/i.test(ua);
}

/**
 * Best guess whether this is a private/incognito tab, where saved data is wiped on close.
 * shortcut: browser heuristics (same ones the detectIncognito library uses); browsers change these, so a miss shows no warning, never blocks.
 */
export async function isPrivateTab(): Promise<boolean> {
  try {
    if ("chrome" in window) {
      // Chromium caps incognito storage far below a normal profile's quota.
      const { quota = Infinity } = await navigator.storage.estimate();
      const heap =
        (performance as Performance & { memory?: { jsHeapSizeLimit: number } })
          .memory?.jsHeapSizeLimit ?? 2 ** 30;
      return quota < heap * 2;
    }
    // Safari (every iPhone browser) and Firefox refuse this storage in private mode.
    if (!navigator.storage?.getDirectory) return false;
    await navigator.storage.getDirectory();
    return false;
  } catch {
    return "chrome" in window ? false : true;
  }
}
