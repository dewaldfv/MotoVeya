import { base44 } from '@/api/base44Client';

const TOKEN_KEY = 'motoveya_native_device_token';
const DEVICE_ID_KEY = 'motoveya_native_device_id';
const PLATFORM_KEY = 'motoveya_native_platform';

// A 32+ char opaque token generated client-side at first enable. The native
// build reads this same token to authenticate background calls (native-location,
// trigger-emergency-native, revoke-native-tracking) when there is no live session.
export function generateDeviceToken() {
  const bytes = new Uint8Array(40);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function getStoredDeviceToken() {
  try { return localStorage.getItem(TOKEN_KEY) || null; } catch { return null; }
}

export function getStoredDeviceId() {
  try { return localStorage.getItem(DEVICE_ID_KEY) || null; } catch { return null; }
}

export function detectPlatform() {
  if (typeof window === 'undefined') return 'web';
  const bridge = window.MotoVeyaNative || window.AndroidMotoVeya;
  if (bridge?.isNativeLocationTrackingAvailable?.()) {
    const ua = (navigator.userAgent || '').toLowerCase();
    return /iphone|ipad|ipod/.test(ua) ? 'ios' : 'android';
  }
  return 'web';
}

// Register (or re-register) this device for background tracking. Called from the
// web foreground where the user has a live session; the returned device_token is
// what the native background service later uses to authenticate.
export async function registerNativeDevice({ platform, appVersion } = {}) {
  let token = getStoredDeviceToken();
  if (!token) {
    token = generateDeviceToken();
    try { localStorage.setItem(TOKEN_KEY, token); } catch {}
  }
  const plat = platform || detectPlatform();
  try { localStorage.setItem(PLATFORM_KEY, plat); } catch {}

  const res = await base44.functions.invoke('register-native-device', {
    device_token: token,
    platform: plat,
    app_version: appVersion || (navigator.userAgent || '').slice(0, 64),
  });
  const deviceId = res?.data?.device_id || res?.device_id;
  if (deviceId) {
    try { localStorage.setItem(DEVICE_ID_KEY, deviceId); } catch {}
  }
  return { token, deviceId, platform: plat };
}

export async function getMyDevices() {
  const me = await base44.auth.me();
  if (!me) return [];
  return (await base44.entities.NativeDevice.filter({ user_id: me.id }, '-created_date', 20)) || [];
}

export async function setTrackingEnabled(deviceId, enabled) {
  await base44.entities.NativeDevice.update(deviceId, { tracking_enabled: enabled });
}

// Called by the native bridge when the OS revokes location permission, or by the
// user from the in-app toggle. Hits the token-auth revocation endpoint so the
// server stops accepting background fixes immediately.
export async function revokeNativeTracking() {
  const token = getStoredDeviceToken();
  if (!token) return { ok: false };
  const res = await base44.functions.invoke('revoke-native-tracking', { device_token: token });
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(DEVICE_ID_KEY);
    localStorage.removeItem(PLATFORM_KEY);
  } catch {}
  return res?.data || res;
}

export const NATIVE_TRACKING_ENDPOINTS = {
  location: 'native-location',
  emergency: 'trigger-emergency-native',
  revoke: 'revoke-native-tracking',
  riderLocation: 'update-rider-location-native',
};

export function getNativeBridge() {
  if (typeof window === 'undefined') return null;
  return window.MotoVeyaNative || window.AndroidMotoVeya || null;
}

export function isNativeLocationTrackingAvailable() {
  const bridge = getNativeBridge();
  try { return !!bridge?.isNativeLocationTrackingAvailable?.(); } catch { return false; }
}

export function isBackgroundLocationGranted() {
  const bridge = getNativeBridge();
  try { return !!bridge?.isBackgroundLocationGranted?.(); } catch { return true; }
}

export function requestNativeLocationPermission() {
  const bridge = getNativeBridge();
  if (!bridge?.requestLocationPermissions) return Promise.resolve(null);
  return new Promise((resolve) => {
    const callbackName = '__motoveyaLocationPermissionResult';
    let settled = false;
    const finish = (granted) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      try { delete window[callbackName]; } catch {}
      resolve(!!granted);
    };
    const timeoutId = setTimeout(() => finish(false), 30000);
    window[callbackName] = finish;
    try {
      bridge.requestLocationPermissions(callbackName);
    } catch {
      finish(false);
    }
  });
}

export function isNativeCameraAndMicrophoneGranted() {
  const bridge = getNativeBridge();
  try { return !!bridge?.isCameraAndMicrophoneGranted?.(); } catch { return false; }
}

// Asks the native shell for camera + microphone. Android grants both in one
// system dialog, so this resolves true immediately when they are already held.
export function requestNativeCameraAndMicrophone() {
  const bridge = getNativeBridge();
  if (!bridge?.requestCameraAndMicrophonePermissions) return Promise.resolve(null);
  return new Promise((resolve) => {
    const callbackName = '__motoveyaMediaPermissionResult';
    let settled = false;
    const finish = (granted) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      try { delete window[callbackName]; } catch {}
      resolve(!!granted);
    };
    const timeoutId = setTimeout(() => finish(false), 30000);
    window[callbackName] = finish;
    try {
      bridge.requestCameraAndMicrophonePermissions(callbackName);
    } catch {
      finish(false);
    }
  });
}

// --- Notifications (Android) ---
// The Android shell owns the POST_NOTIFICATIONS permission; the WebView cannot
// see it through the web Notification API, so ask the bridge instead.
export function isNativeNotificationSupported() {
  const bridge = getNativeBridge();
  return typeof bridge?.requestNotificationPermission === 'function';
}

export function isNativeNotificationPermissionGranted() {
  const bridge = getNativeBridge();
  try { return !!bridge?.isNotificationPermissionGranted?.(); } catch { return false; }
}

export function requestNativeNotificationPermission() {
  const bridge = getNativeBridge();
  if (typeof bridge?.requestNotificationPermission !== 'function') return Promise.resolve(null);
  return new Promise((resolve) => {
    const callbackName = '__motoveyaNotificationPermissionResult';
    let settled = false;
    const finish = (granted) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      try { delete window[callbackName]; } catch {}
      resolve(!!granted);
    };
    const timeoutId = setTimeout(() => finish(false), 30000);
    window[callbackName] = finish;
    try {
      bridge.requestNotificationPermission(callbackName);
    } catch {
      finish(false);
    }
  });
}

export async function startNativeLocationTracking() {
  if (!isNativeLocationTrackingAvailable()) return { started: false, native: false };
  // Only foreground location is required to run a location foreground service.
  // Requiring "Allow all the time" here used to block the service from starting
  // on Android 11+, leaving the web geolocation watch as the only source — and
  // that one dies when the screen locks.
  const permissionGranted = await requestNativeLocationPermission();
  if (permissionGranted === false) {
    return { started: false, native: true, permissionDenied: true, backgroundLocationGranted: isBackgroundLocationGranted() };
  }
  let token = getStoredDeviceToken();
  if (!token) {
    const registered = await registerNativeDevice({ platform: detectPlatform() }).catch(() => null);
    token = registered?.token || getStoredDeviceToken();
  }
  if (!token) return { started: false, native: true };
  const bridge = getNativeBridge();
  if (!bridge?.startNativeLocationTracking) return { started: false, native: true };
  const crashDetectionEnabled = (() => {
    try { return localStorage.getItem('motogo_crash_detection_enabled') !== 'false'; } catch { return true; }
  })();
  try {
    const startWithOptions = bridge.startNativeLocationTrackingWithCrashDetection;
    const started = typeof startWithOptions === 'function'
      ? !!startWithOptions.call(bridge, token, crashDetectionEnabled)
      : !!bridge.startNativeLocationTracking(token);
    return { started, native: true, crashDetectionEnabled, backgroundLocationGranted: isBackgroundLocationGranted() };
  } catch {
    return { started: false, native: true, crashDetectionEnabled };
  }
}

// Android 11+ never shows a runtime dialog for "Allow all the time". The bridge
// opens the app's permission settings instead. Returns true when the permission
// is already held or the settings screen was shown — never treat it as proof the
// rider granted anything. Re-read isBackgroundLocationGranted() on resume.
export function openBackgroundLocationSettings() {
  const bridge = getNativeBridge();
  try { return !!bridge?.requestBackgroundLocationPermission?.(); } catch { return false; }
}

// Android settings screens (location, battery) are separate activities, so the
// WebView is paused and cannot see the result. The native shell dispatches
// `motoveya:resume` from Activity.onResume; browsers fall back to focus and
// visibility events. Use this to re-read permission state after the rider returns.
export function onNativeResume(callback) {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback();
  window.addEventListener('motoveya:resume', handler);
  window.addEventListener('focus', handler);
  window.addEventListener('pageshow', handler);
  document.addEventListener('visibilitychange', handler);
  return () => {
    window.removeEventListener('motoveya:resume', handler);
    window.removeEventListener('focus', handler);
    window.removeEventListener('pageshow', handler);
    document.removeEventListener('visibilitychange', handler);
  };
}

export function isIgnoringBatteryOptimizations() {
  const bridge = getNativeBridge();
  try { return bridge?.isIgnoringBatteryOptimizations ? !!bridge.isIgnoringBatteryOptimizations() : true; } catch { return true; }
}

// Returns true when the app is already exempt or the Android prompt was shown.
// The rider still has to approve it; re-read isIgnoringBatteryOptimizations()
// on resume rather than assuming the exemption was granted.
export function requestBatteryOptimizationExemption() {
  const bridge = getNativeBridge();
  try { return !!bridge?.requestBatteryOptimizationExemption?.(); } catch { return false; }
}

export function setNativeCrashDetectionEnabled(enabled) {
  const bridge = getNativeBridge();
  if (!bridge?.setNativeCrashDetectionEnabled) return false;
  try { return !!bridge.setNativeCrashDetectionEnabled(!!enabled); } catch { return false; }
}

export function stopNativeLocationTracking() {
  const bridge = getNativeBridge();
  if (!bridge?.stopNativeLocationTracking) return false;
  try { return !!bridge.stopNativeLocationTracking(); } catch { return false; }
}