import crypto from 'node:crypto';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_STATES = 1000;
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MAX_SESSIONS = 5000;

export interface LudopediaUserProfile {
  id_usuario: number;
  usuario: string;
  thumb?: string;
}

interface PendingStateEntry {
  nonceHash: string;
  expiresAt: number;
}

interface PendingNonceEntry {
  expiresAt: number;
}

export interface SessionEntry {
  accessToken: string;
  user: LudopediaUserProfile | null;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __oauthPendingStates?: Map<string, PendingStateEntry>;
  __oauthPendingNonces?: Map<string, PendingNonceEntry>;
  __oauthSessions?: Map<string, SessionEntry>;
};

const pendingStates = (globalStore.__oauthPendingStates ??= new Map());
const pendingNonces = (globalStore.__oauthPendingNonces ??= new Map());
const sessions = (globalStore.__oauthSessions ??= new Map());

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'oauth_session';

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

function parseHttpOrigin(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function getAllowedOrigins(): string[] {
  const origins = new Set<string>([getExpectedOrigin()]);
  const rawExtras = [
    process.env['FRONTEND_URL'] || '',
    process.env['CORS_ALLOWED_ORIGINS'] || '',
  ]
    .join(',')
    .split(',');

  for (const candidate of rawExtras) {
    const origin = parseHttpOrigin(candidate);
    if (origin) origins.add(origin);
  }
  return Array.from(origins);
}

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  return Boolean(originHeader && getAllowedOrigins().includes(originHeader));
}

export function getRedirectUri(callbackPath = '/auth/callback'): string {
  const normalizedPath = callbackPath.startsWith('/') ? callbackPath : `/${callbackPath}`;
  return `${getAppUrl()}${normalizedPath}`;
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function pruneExpiredAndCap<T extends { expiresAt: number }>(map: Map<string, T>, maxEntries: number): void {
  const now = Date.now();
  for (const [key, entry] of map.entries()) {
    if (entry.expiresAt <= now) map.delete(key);
  }
  while (map.size >= maxEntries) {
    const oldestKey = map.keys().next().value;
    if (!oldestKey) break;
    map.delete(oldestKey);
  }
}

export function createOAuthState(): { state: string; nonce: string } {
  const now = Date.now();
  pruneExpiredAndCap(pendingStates, MAX_PENDING_STATES);
  pruneExpiredAndCap(pendingNonces, MAX_PENDING_STATES);

  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  const nonceHash = sha256Hex(nonce);
  const expiresAt = now + STATE_TTL_MS;

  pendingStates.set(state, { nonceHash, expiresAt });
  pendingNonces.set(nonceHash, { expiresAt });
  return { state, nonce };
}

/**
 * Validates and consumes the browser-bound OAuth state/nonce.
 * If the provider echoed `state`, both `state` and the `oauth_state_nonce` cookie must match.
 * If the provider (e.g. Ludopedia) omitted `state` in the redirect, the single-use `oauth_state_nonce`
 * cookie is still verified against pending server-issued nonces to preserve browser binding.
 */
export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): boolean {
  if (!cookieNonce) return false;
  const actualNonceHash = sha256Hex(cookieNonce);

  if (incomingState) {
    const entry = pendingStates.get(incomingState);
    pendingStates.delete(incomingState);
    pendingNonces.delete(actualNonceHash);
    if (!entry || entry.expiresAt <= Date.now()) return false;

    const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
    const actualBuf = Buffer.from(actualNonceHash, 'utf8');
    return (
      expectedBuf.length === actualBuf.length &&
      crypto.timingSafeEqual(expectedBuf, actualBuf)
    );
  }

  const nonceEntry = pendingNonces.get(actualNonceHash);
  pendingNonces.delete(actualNonceHash);
  if (!nonceEntry || nonceEntry.expiresAt <= Date.now()) return false;
  return true;
}

export function saveSessionEntry(
  sessionId: string,
  accessToken: string,
  user: LudopediaUserProfile | null = null,
  expiresAt: number = Date.now() + SESSION_TTL_MS,
): void {
  pruneExpiredAndCap(sessions, MAX_SESSIONS);
  sessions.set(sessionId, {
    accessToken,
    user,
    expiresAt,
  });
}

export function getSessionEntry(sessionId: string | undefined): SessionEntry | null {
  if (!sessionId) return null;
  const entry = sessions.get(sessionId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return null;
  }
  return entry;
}

export function updateSessionUser(
  sessionId: string | undefined,
  user: LudopediaUserProfile | null,
): void {
  if (!sessionId) return;
  const entry = getSessionEntry(sessionId);
  if (entry) {
    entry.user = user;
  }
}

export function deleteSessionEntry(sessionId: string | undefined): void {
  if (sessionId) sessions.delete(sessionId);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderOAuthCallbackHtml(
  success: boolean,
  errorMessage?: string,
  targetOrigins: string[] = getAllowedOrigins(),
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Falha na autenticação com a Ludopedia' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const safeTargets = JSON.stringify(targetOrigins).replace(/</g, '\\u003c');
  const titleText = success
    ? 'Ludopedia conectada com sucesso!'
    : 'Não foi possível conectar com a Ludopedia';
  const bodyText = escapeHtml(
    success
      ? 'Autenticação concluída. Esta janela será fechada automaticamente.'
      : errorMessage || 'Você pode fechar esta janela e tentar novamente.',
  );

  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${titleText}</title>
    <style>
      body {
        margin: 0;
        font-family: system-ui, -apple-system, sans-serif;
        background: #09090b;
        color: #f4f4f5;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        text-align: center;
      }
      .card {
        max-width: 400px;
        background: #18181b;
        border: 1px solid #27272a;
        border-radius: 16px;
        padding: 24px;
      }
      h1 { font-size: 18px; margin: 0 0 8px; color: ${success ? '#34d399' : '#f87171'}; }
      p { font-size: 14px; margin: 0 0 16px; color: #a1a1aa; line-height: 1.5; }
      button {
        background: #f59e0b;
        color: #09090b;
        border: none;
        border-radius: 10px;
        padding: 10px 16px;
        font-weight: 700;
        cursor: pointer;
      }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>${titleText}</h1>
      <p>${bodyText}</p>
      <button type="button" onclick="window.close()">Fechar janela</button>
    </div>
    <script>
      (function () {
        var msg = ${safeJson};
        try {
          if (typeof BroadcastChannel !== 'undefined') {
            var ch = new BroadcastChannel('ludopedia_oauth_channel');
            ch.postMessage(msg);
            ch.close();
          }
        } catch (e) {}
        if (window.opener) {
          var targets = ${safeTargets};
          for (var i = 0; i < targets.length; i++) {
            try {
              window.opener.postMessage(msg, targets[i]);
            } catch (e) {}
          }
          window.close();
        } else {
          try {
            window.close();
          } catch (e) {}
        }
      })();
    </script>
  </body>
</html>`;
}
