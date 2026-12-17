export function normalizeApiBaseUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  return trimmed.replace(/\/+$/, '');
}

function getConfiguredApiBaseUrl(): string {
  const metaEnv = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
  return normalizeApiBaseUrl(metaEnv?.VITE_API_BASE_URL);
}

export function buildApiUrl(path: string, explicitBaseUrl?: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base =
    explicitBaseUrl !== undefined
      ? normalizeApiBaseUrl(explicitBaseUrl)
      : getConfiguredApiBaseUrl();

  if (!base) return normalizedPath;
  return `${base}${normalizedPath}`;
}

export function getApiOrigin(
  explicitBaseUrl?: string,
  fallbackOrigin: string = typeof window !== 'undefined' ? window.location.origin : '',
): string {
  const base =
    explicitBaseUrl !== undefined
      ? normalizeApiBaseUrl(explicitBaseUrl)
      : getConfiguredApiBaseUrl();

  if (!base) return fallbackOrigin;
  try {
    return new URL(base).origin;
  } catch {
    return fallbackOrigin;
  }
}
