import { getApiOrigin } from './apiConfig.ts';

export function isTrustedOAuthOrigin(
  origin: string,
  currentOrigin: string = typeof window !== 'undefined' ? window.location.origin : '',
  apiOrigin: string = getApiOrigin(undefined, currentOrigin),
): boolean {
  if (!origin) return false;
  return origin === currentOrigin || (Boolean(apiOrigin) && origin === apiOrigin);
}
