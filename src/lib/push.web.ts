import { fetchVapidKey, registerPushDevice, unregisterPushDevice } from '@/services/notifications';
import { PushPlatform } from '@/types';

import type { PushStatus } from './push';

/** Web Push estandar: Expo Push no cubre navegadores. Ver `public/sw.js`. */

const SERVICE_WORKER_URL = '/sw.js';

function isSupported() {
  return (
    typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window
  );
}

/** La clave VAPID llega en base64url y `subscribe` la quiere en bytes. */
function toBytes(base64Url: string) {
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

async function getSubscription() {
  const registration = await navigator.serviceWorker.getRegistration(SERVICE_WORKER_URL);
  return (await registration?.pushManager.getSubscription()) ?? null;
}

async function saveSubscription(subscription: PushSubscription) {
  const { endpoint, keys } = subscription.toJSON();
  if (!endpoint || !keys) throw new Error('Suscripcion web incompleta');
  await registerPushDevice({
    platform: PushPlatform.web,
    token: endpoint,
    p256dh: keys.p256dh,
    auth: keys.auth,
  });
}

/** Llamar desde un toque: algunos navegadores no piden permiso sin un gesto. */
export async function enablePush(): Promise<PushStatus> {
  if (!isSupported()) return 'unsupported';

  try {
    const { public_key: publicKey } = await fetchVapidKey();
    if (!publicKey) return 'unavailable';

    if ((await Notification.requestPermission()) !== 'granted') return 'denied';

    const registration = await navigator.serviceWorker.register(SERVICE_WORKER_URL);
    await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: toBytes(publicKey),
    });
    await saveSubscription(subscription);
    return 'enabled';
  } catch (error) {
    console.warn('No se pudieron activar las notificaciones', error);
    return 'unavailable';
  }
}

/** A diferencia del nativo no pide nada: el permiso necesita un gesto. */
export async function restorePush(): Promise<void> {
  if (!isSupported()) return;
  try {
    const subscription = await getSubscription();
    if (subscription) await saveSubscription(subscription);
  } catch (error) {
    console.warn('No se pudo restaurar la suscripcion', error);
  }
}

export async function disablePush(): Promise<void> {
  if (!isSupported()) return;
  try {
    const subscription = await getSubscription();
    if (!subscription) return;
    // Antes de la peticion: si da 401, el `logout` que dispara no repite la baja.
    await subscription.unsubscribe();
    await unregisterPushDevice(subscription.endpoint);
  } catch (error) {
    console.warn('No se pudo dar de baja la suscripcion', error);
  }
}

export async function getPushStatus(): Promise<PushStatus> {
  if (!isSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return (await getSubscription()) ? 'enabled' : 'disabled';
}

/** En web los avisos van por Web Push (`public/sw.js`), aun con la pestana cerrada. */
export function showLocalNotification(): void {}

/** En web el toque lo atiende `public/sw.js`, que abre la URL del ticket. */
export function listenForPushTaps(): () => void {
  return () => undefined;
}
