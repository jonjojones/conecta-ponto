// Which "add to home screen" instructions fit this phone. Pure functions, so they can be tested
// with the user-agent strings of real phones.
//
//   iphone-safari   Safari on iPhone or iPad: Share, then "Adicionar à Tela de Início"
//   iphone-other    Chrome, Edge or Firefox on iPhone: the same, from the share button by the address bar
//   in-app          a browser inside another app (Instagram, Facebook, TikTok...): open in the real browser first
//   samsung         Samsung Internet: menu, "Adicionar página a", "Tela inicial"
//   android         Chrome and other Android browsers: menu, "Adicionar à tela inicial" or "Instalar app"
//   null            a computer, or anything else: no note

export function phoneKind({ userAgent = '', maxTouchPoints = 0 } = {}) {
  const ua = String(userAgent);
  // iPadOS asks for the desktop site and says "Macintosh"; only touch gives it away.
  const iPhone = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
  const android = /Android/.test(ua);
  if (!iPhone && !android) return null;
  if (/Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok|musical_ly|Snapchat|; wv\)/.test(ua)) return 'in-app';
  if (iPhone) return /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) ? 'iphone-other' : 'iphone-safari';
  if (/SamsungBrowser/.test(ua)) return 'samsung';
  return 'android';
}

// Already opened from the home screen: nothing to suggest.
export function isInstalled(win = globalThis) {
  return Boolean(win.navigator?.standalone) || Boolean(win.matchMedia?.('(display-mode: standalone)').matches);
}

export const phoneNames = { 'iphone-safari': 'iPhone', 'iphone-other': 'iPhone', samsung: 'Android', android: 'Android', 'in-app': '' };
