/** Messenger / Facebook / Instagram (and a few others) open links in a webview that often blocks the camera. */
export function isInAppBrowser(ua: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean {
  return /FBAN|FBAV|FB_IAB|FBIOS|FB4A|Messenger|MessengerForiOS|Instagram|Line\/|MicroMessenger|TikTok|musical_ly/i.test(ua)
}

export function isIOS(ua: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean {
  return /iPhone|iPad|iPod/i.test(ua)
}
