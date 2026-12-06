import { api } from '@/lib/api';
import type { PushDeviceRegister, VapidKey } from '@/types';

/** `POST /notifications/devices` — el dispositivo pasa a ser del usuario del token. */
export async function registerPushDevice(payload: PushDeviceRegister): Promise<void> {
  await api.post('/notifications/devices', payload);
}

/** `DELETE /notifications/devices` — solo da de baja los del propio usuario. */
export async function unregisterPushDevice(token: string): Promise<void> {
  await api.delete('/notifications/devices', { data: { token } });
}

/** `GET /notifications/vapid-key` */
export async function fetchVapidKey(): Promise<VapidKey> {
  const { data } = await api.get<VapidKey>('/notifications/vapid-key');
  return data;
}
