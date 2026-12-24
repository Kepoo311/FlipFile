export const APP_ID = 'app.flipfile.converter';
export const APP_NAME = 'FlipFile';
export const TAGLINE_ID = 'Ubah file harian, cepat dan tanpa upload.';
export const OFFLINE_LABEL = 'Diproses di perangkat';

export type AppIdentity = {
  id: string;
  name: string;
};

export function getAppIdentity(): AppIdentity {
  return { id: APP_ID, name: APP_NAME };
}
