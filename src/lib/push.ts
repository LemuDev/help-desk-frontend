import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { RealtimeNotification } from '@/lib/realtime';
import { registerPushDevice, unregisterPushDevice } from '@/services/notifications';
import { PushPlatform } from '@/types';

/** Avisos con Expo Push en nativo. En web se usa `push.web.ts`. */

export type PushStatus = 'enabled' | 'disabled' | 'denied' | 'unsupported' | 'unavailable';

/** `ANDROID_CHANNEL` en `app/modules/notifications/sender.py`. */
const ANDROID_CHANNEL = 'tickets';
const TOKEN_ATTEMPTS = 3;
const TOKEN_RETRY_MS = 2000;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let currentToken: string | null = null;
let lastOpenedId: string | null = null;

/** La llamada va a la red y falla sin conexion: la doc pide reintentar. */
async function getExpoToken(projectId: string): Promise<string> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    } catch (error) {
      if (attempt >= TOKEN_ATTEMPTS) throw error;
      await new Promise((resolve) => setTimeout(resolve, TOKEN_RETRY_MS));
    }
  }
}

// Sin comprobar `Device.isDevice`: un emulador con Google Play recibe FCM, y
// sin Google Play falla `getExpoPushTokenAsync`, que ya se captura abajo.
export async function enablePush(): Promise<PushStatus> {
  try {
    // Antes del permiso: en Android 13+ sin un canal no sale el dialogo.
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL, {
        name: 'Tickets',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }

    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) permission = await Notifications.requestPermissionsAsync();
    if (!permission.granted) return 'denied';

    // Canal y permiso van antes: sin `projectId` (sin EAS ni FCM) los avisos
    // locales de `showLocalNotification` los siguen necesitando.
    const projectId =
      Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
    if (!projectId) return 'unavailable';

    const token = await getExpoToken(projectId);
    await registerPushDevice({ platform: PushPlatform.expo, token });
    currentToken = token;
    return 'enabled';
  } catch (error) {
    // Sin avisos la app sigue funcionando: no se le muestra un error al usuario.
    console.warn('No se pudieron activar las notificaciones', error);
    return 'unavailable';
  }
}

/** Al abrir la app con sesion. En nativo el permiso se pide aqui mismo. */
export async function restorePush(): Promise<void> {
  await enablePush();
}

export async function disablePush(): Promise<void> {
  const token = currentToken;
  // Antes de la peticion: si da 401, el `logout` que dispara no repite la baja.
  currentToken = null;
  if (token) await unregisterPushDevice(token).catch(() => undefined);
}

/**
 * Muestra un aviso llegado por el socket. Solo sirve con la app viva, pero no
 * necesita FCM. Con push remota activa el mismo aviso ya llega por Expo Push.
 */
export function showLocalNotification({ title, body, ticket_id }: RealtimeNotification) {
  if (currentToken) return;
  void Notifications.scheduleNotificationAsync({
    content: { title, body, data: { ticket_id } },
    // Inmediato, en el canal que crea `enablePush`.
    trigger: { channelId: ANDROID_CHANNEL },
  }).catch((error) => console.warn('No se pudo mostrar el aviso', error));
}

export async function getPushStatus(): Promise<PushStatus> {
  return currentToken ? 'enabled' : 'disabled';
}

/** Devuelve la funcion que deja de escuchar. */
export function listenForPushTaps(onOpen: (ticketId: string) => void): () => void {
  const open = (response: Notifications.NotificationResponse | null) => {
    if (response?.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    // En arranque en frio puede llegar tanto por el listener como por la ultima.
    const { identifier, content } = response.notification.request;
    if (identifier === lastOpenedId) return;
    lastOpenedId = identifier;

    const ticketId = content.data?.ticket_id;
    if (typeof ticketId === 'string') onOpen(ticketId);
  };

  const subscription = Notifications.addNotificationResponseReceivedListener(open);
  void Notifications.getLastNotificationResponseAsync().then(open);
  return () => subscription.remove();
}
