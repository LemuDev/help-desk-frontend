import { router } from 'expo-router';
import { useEffect } from 'react';

import { listenForPushTaps, restorePush, showLocalNotification } from '@/lib/push';
import { subscribeNotifications } from '@/lib/realtime';
import { useAuthStore } from '@/store/auth-store';

/** Registra el dispositivo con la sesion y abre el ticket al tocar un aviso. */
export function usePushNotifications() {
  const token = useAuthStore((state) => state.token);

  useEffect(() => {
    if (!token) return;
    void restorePush();
    const stopLocal = subscribeNotifications(showLocalNotification);
    const stopTaps = listenForPushTaps((id) =>
      router.push({ pathname: '/tickets/[id]', params: { id } }),
    );
    return () => {
      stopLocal();
      stopTaps();
    };
  }, [token]);
}
