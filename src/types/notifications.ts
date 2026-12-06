/** Espeja `app/modules/notifications/schemas.py` y `models.py`. */

export const PushPlatform = {
  expo: 'expo',
  web: 'web',
} as const;
export type PushPlatform = (typeof PushPlatform)[keyof typeof PushPlatform];

export type PushDeviceRegister = {
  platform: PushPlatform;
  /** El token de Expo, o el `endpoint` de la suscripcion web. */
  token: string;
  /** Solo web. */
  p256dh?: string;
  /** Solo web. */
  auth?: string;
};

export type VapidKey = {
  /** `null` si el servidor no tiene Web Push configurado. */
  public_key: string | null;
};
