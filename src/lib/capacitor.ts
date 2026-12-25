import {Capacitor} from '@capacitor/core';
import {App as CapApp} from '@capacitor/app';
import {StatusBar, Style} from '@capacitor/status-bar';

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

/**
 * Configure native Android system bar colors and icon contrast for SEBA Field Manager.
 * Safely no-ops when running in a regular web browser.
 */
export async function configureNativeBars(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await StatusBar.setOverlaysWebView({overlay: false});
  } catch {
    // Ignored on Android 15+ where edge-to-edge system bars are enforced
  }
  try {
    await StatusBar.setBackgroundColor({color: '#0c2340'});
    await StatusBar.setStyle({style: Style.Dark});
  } catch {
    // Keep app functional even if WebView does not support color override
  }
}

/**
 * Register Android hardware back-button listener.
 * Returns a cleanup callback to unregister the listener.
 */
export function registerAndroidBackButton(onBack: () => boolean): () => void {
  if (!isNativeAndroid()) {
    return () => {};
  }

  let disposed = false;
  let removeFn: (() => Promise<void>) | null = null;

  void CapApp.addListener('backButton', () => {
    const handled = onBack();
    if (!handled) {
      void CapApp.exitApp();
    }
  }).then((handle) => {
    if (disposed) {
      void handle.remove();
    } else {
      removeFn = () => handle.remove();
    }
  });

  return () => {
    disposed = true;
    if (removeFn) {
      void removeFn();
    }
  };
}
