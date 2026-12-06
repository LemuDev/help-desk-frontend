import { API_URL } from '@/lib/api';

/**
 * Socket unico contra `WS /ws` (`app/modules/realtime/router.py`). Solo trae
 * avisos: los datos se vuelven a pedir por REST, que aplica permisos y alcance.
 */

export type RealtimeEvent =
  | { type: 'ticket'; event: 'created' | 'updated' | 'deleted'; ticket_id: string }
  /** Se pudieron perder eventos: hay que recargar lo que se este viendo. */
  | { type: 'resync' };

/**
 * Un aviso para mostrar, ya filtrado por destinatario en el backend
 * (`hub.notify`). Va aparte de `RealtimeEvent` para que las pantallas de
 * tickets no lo confundan con un cambio.
 */
export type RealtimeNotification = { title: string; body: string; ticket_id: string };

type Listener = (event: RealtimeEvent) => void;
type NotificationListener = (notification: RealtimeNotification) => void;

/** `CLOSE_UNAUTHORIZED` en el router: token invalido, caducado o cuenta inactiva. */
const CLOSE_UNAUTHORIZED = 4401;
const MAX_RETRY_MS = 30_000;

const listeners = new Set<Listener>();
const notificationListeners = new Set<NotificationListener>();

let socket: WebSocket | null = null;
let session: { token: string; onUnauthorized: () => void } | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let failedAttempts = 0;
let hasBeenReady = false;

function emit(event: RealtimeEvent) {
  listeners.forEach((listener) => listener(event));
}

function clearRetry() {
  if (retryTimer !== null) clearTimeout(retryTimer);
  retryTimer = null;
}

function open() {
  if (!session) return;
  clearRetry();

  const { token, onUnauthorized } = session;
  // `http` -> `ws` y `https` -> `wss`.
  const current = new WebSocket(`${API_URL.replace(/^http/, 'ws')}/ws`);
  socket = current;

  // Un socket reemplazado aun puede avisar de su cierre: solo cuenta el vigente.
  current.onopen = () => {
    if (current === socket) current.send(JSON.stringify({ type: 'auth', token }));
  };

  current.onmessage = ({ data }) => {
    if (current !== socket) return;
    const message = JSON.parse(String(data)) as
      | RealtimeEvent
      | { type: 'ready' }
      | ({ type: 'notification' } & RealtimeNotification);

    if (message.type === 'notification') {
      const { title, body, ticket_id } = message;
      notificationListeners.forEach((listener) => listener({ title, body, ticket_id }));
      return;
    }
    if (message.type !== 'ready') {
      emit(message);
      return;
    }
    failedAttempts = 0;
    // En la primera conexion las pantallas acaban de cargar. Al reconectar, lo
    // ocurrido mientras tanto no llego por aqui.
    if (hasBeenReady) emit({ type: 'resync' });
    hasBeenReady = true;
  };

  current.onclose = ({ code }) => {
    if (current !== socket) return;
    socket = null;

    if (code === CLOSE_UNAUTHORIZED) {
      onUnauthorized();
      return;
    }
    // Con jitter: al reiniciar la API no vuelven todos a la vez.
    const delay = Math.min(MAX_RETRY_MS, 1000 * 2 ** failedAttempts);
    failedAttempts += 1;
    retryTimer = setTimeout(open, delay * (0.5 + Math.random() / 2));
  };
}

export function connectRealtime(token: string, onUnauthorized: () => void) {
  disconnectRealtime();
  session = { token, onUnauthorized };
  open();
}

export function disconnectRealtime() {
  clearRetry();
  session = null;
  failedAttempts = 0;
  hasBeenReady = false;

  const current = socket;
  socket = null;
  current?.close();
}

/** Al volver a primer plano: el sistema suele matar el socket en segundo plano. */
export function ensureRealtimeConnected() {
  if (socket === null) open();
}

/** Devuelve la funcion que cancela la suscripcion. */
export function subscribeRealtime(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Devuelve la funcion que cancela la suscripcion. */
export function subscribeNotifications(listener: NotificationListener): () => void {
  notificationListeners.add(listener);
  return () => notificationListeners.delete(listener);
}
