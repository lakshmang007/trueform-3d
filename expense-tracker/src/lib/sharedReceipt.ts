import { registerPlugin } from '@capacitor/core';
import { isNative } from './install';

interface SharedReceiptPlugin {
  /** The image last shared to the app from another app, once; empty when there is none. */
  take(): Promise<{ dataUrl?: string }>;
  addListener(event: 'shared', listener: () => void): Promise<{ remove: () => Promise<void> }>;
}

// Native side: android/app/src/main/java/.../SharedReceiptPlugin.java.
const Native = registerPlugin<SharedReceiptPlugin>('SharedReceipt');

/**
 * A receipt photo shared to the app from the gallery, WhatsApp or another app, if one is
 * waiting: from Android's share sheet in the APK, or the Web Share Target in the installed web app.
 */
export async function takeSharedReceipt(): Promise<Blob | null> {
  try {
    if (isNative) {
      const { dataUrl } = await Native.take();
      return dataUrl ? await (await fetch(dataUrl)).blob() : null;
    }
    const url = new URL(location.href);
    if (url.searchParams.get('receipt') !== 'shared' || !('caches' in window)) return null;
    url.searchParams.delete('receipt');
    history.replaceState(history.state, '', url.href);
    const cache = await caches.open('shared-receipt');
    const key = new URL('./shared-receipt', document.baseURI).href;
    const response = await cache.match(key);
    await cache.delete(key);
    return response ? await response.blob() : null;
  } catch {
    return null;
  }
}

/** Calls back when a receipt is shared while the Android app is already open. */
export function onSharedReceipt(listener: () => void): () => void {
  if (!isNative) return () => undefined;
  const handle = Native.addListener('shared', listener);
  return () => void handle.then((h) => h.remove());
}
