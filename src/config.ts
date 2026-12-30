export const SITE_URL: string = ((import.meta.env.VITE_SITE_URL as string | undefined) || 'https://chhakni.vercel.app').replace(/\/$/, '');
export const API_BASE: string = ((import.meta.env.VITE_API_BASE as string | undefined) ?? '').replace(/\/$/, '');
export const REPO_URL = 'https://github.com/1804091Sadia/chhakni';
export const APK_URL = `${REPO_URL}/releases/latest/download/Chhakni.apk`;
export const APP_VERSION: string = __APP_VERSION__;
