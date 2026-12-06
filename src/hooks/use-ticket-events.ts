import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import {
  connectRealtime,
  disconnectRealtime,
  ensureRealtimeConnected,
  subscribeRealtime,
  type RealtimeEvent,
} from '@/lib/realtime';
import { useAuthStore } from '@/store/auth-store';

/**
 * Mantiene abierto el socket mientras haya sesion. Va en el layout de `(app)`,
 * que solo se monta con sesion. En un efecto porque la web se prerenderiza y
 * ahi no hay `WebSocket`.
 */
export function useRealtimeConnection() {
  const token = useAuthStore((state) => state.token);

  useEffect(() => {
    if (!token) return;
    // El interceptor de `api.ts` solo ve los 401 de axios.
    connectRealtime(token, () => void useAuthStore.getState().logout());

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') ensureRealtimeConnected();
    });
    return () => {
      subscription.remove();
      disconnectRealtime();
    };
  }, [token]);
}

/** Llama a `onEvent` con cada aviso. `onEvent` no necesita ser estable. */
export function useTicketEvents(onEvent: (event: RealtimeEvent) => void) {
  // En un ref para no resuscribirse en cada render.
  const onEventRef = useRef(onEvent);
  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => subscribeRealtime((event) => onEventRef.current(event)), []);
}
