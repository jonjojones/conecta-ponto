import assert from 'node:assert/strict';
import test from 'node:test';
import { isInstalled, phoneKind } from './install.js';

const ua = {
  iphoneSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/138.0.7204.119 Mobile/15E148 Safari/604.1',
  iphoneInstagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 389.0.0.49.87 (iPhone15,3; iOS 18_5; pt_BR)',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
  androidChrome: 'Mozilla/5.0 (Linux; Android 14; SM-A155M) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SM-A155M) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36',
  androidFacebook: 'Mozilla/5.0 (Linux; Android 14; SM-A155M Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/138.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/520.0.0.47.73;]',
  androidWebView: 'Mozilla/5.0 (Linux; Android 14; moto g54; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/138.0.0.0 Mobile Safari/537.36',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36',
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'
};

test('each phone gets the instructions for its own browser', () => {
  assert.equal(phoneKind({ userAgent: ua.iphoneSafari, maxTouchPoints: 5 }), 'iphone-safari');
  assert.equal(phoneKind({ userAgent: ua.iphoneChrome, maxTouchPoints: 5 }), 'iphone-other');
  assert.equal(phoneKind({ userAgent: ua.androidChrome, maxTouchPoints: 5 }), 'android');
  assert.equal(phoneKind({ userAgent: ua.samsung, maxTouchPoints: 5 }), 'samsung');
});

test('an iPad asking for the desktop site is still treated as an iPhone-style device', () => {
  assert.equal(phoneKind({ userAgent: ua.ipad, maxTouchPoints: 5 }), 'iphone-safari');
  assert.equal(phoneKind({ userAgent: ua.ipad, maxTouchPoints: 0 }), null);
});

test('browsers inside other apps are told to open the real browser first', () => {
  assert.equal(phoneKind({ userAgent: ua.iphoneInstagram, maxTouchPoints: 5 }), 'in-app');
  assert.equal(phoneKind({ userAgent: ua.androidFacebook, maxTouchPoints: 5 }), 'in-app');
  assert.equal(phoneKind({ userAgent: ua.androidWebView, maxTouchPoints: 5 }), 'in-app');
});

test('computers get no note', () => {
  assert.equal(phoneKind({ userAgent: ua.mac, maxTouchPoints: 0 }), null);
  assert.equal(phoneKind({ userAgent: ua.windows, maxTouchPoints: 0 }), null);
  assert.equal(phoneKind({}), null);
});

test('an app opened from the home screen is recognised as installed', () => {
  assert.equal(isInstalled({ navigator: { standalone: true } }), true);
  assert.equal(isInstalled({ navigator: {}, matchMedia: () => ({ matches: true }) }), true);
  assert.equal(isInstalled({ navigator: {}, matchMedia: () => ({ matches: false }) }), false);
  assert.equal(isInstalled({}), false);
});
