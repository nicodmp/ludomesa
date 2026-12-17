import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { NextFunction, Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import { createServer as createViteServer } from 'vite';
import {
  LudopediaUserProfile,
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  getRedirectUri,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
} from './server/oauthHelpers.ts';
import {
  deletePersistentSessionEntry,
  getPersistentSessionEntry,
  savePersistentSessionEntry,
  updatePersistentSessionUser,
} from './server/oauthSessionStore.ts';
import { registerSessionRoutes } from './server/sessionRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getLudopediaAppId(): string {
  return (process.env['LUDOPEDIA_APP_ID'] || '').trim();
}

function getLudopediaAppKey(): string {
  return (process.env['LUDOPEDIA_APP_KEY'] || '').trim();
}

function getEnvAccessToken(): string {
  return (process.env['LUDOPEDIA_ACCESS_TOKEN'] || '').trim();
}

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

let cachedEnvUser: LudopediaUserProfile | null = null;

async function verifyAndFetchUserProfile(token: string): Promise<LudopediaUserProfile | null> {
  if (!token) return null;
  try {
    const response = await fetch('https://ludopedia.com.br/api/v1/me', {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    });
    if (response.ok) {
      const data = (await response.json()) as {
        id_usuario?: number;
        usuario?: string;
        thumb?: string;
      };
      if (data.id_usuario && data.usuario) {
        return {
          id_usuario: data.id_usuario,
          usuario: data.usuario,
          thumb: data.thumb,
        };
      }
    }
  } catch (err) {
    console.error('Failed to verify token with Ludopedia /me:', err);
  }
  return null;
}

if (getEnvAccessToken()) {
  verifyAndFetchUserProfile(getEnvAccessToken()).then(u => {
    if (u) {
      cachedEnvUser = u;
      console.log(`Ludopedia API connected via env token for @${u.usuario} (ID ${u.id_usuario})`);
    }
  });
}

async function getAccessToken(req: Request): Promise<string | null> {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = await getPersistentSessionEntry(sid);
  if (session?.accessToken) {
    return session.accessToken;
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7).trim();
    if (token) return token;
  }

  const envToken = getEnvAccessToken();
  return envToken || null;
}

async function resolveLudopediaUser(req: Request): Promise<LudopediaUserProfile | null> {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = await getPersistentSessionEntry(sid);
  if (session) {
    if (!session.user) {
      const user = await verifyAndFetchUserProfile(session.accessToken);
      if (user) {
        await updatePersistentSessionUser(sid, user);
        session.user = user;
      }
    }
    return session.user ?? null;
  }

  const envToken = getEnvAccessToken();
  if (envToken) {
    if (!cachedEnvUser) {
      cachedEnvUser = await verifyAndFetchUserProfile(envToken);
    }
    return cachedEnvUser;
  }

  return null;
}

async function handleOAuthCallback(
  req: Request,
  res: Response,
  callbackPath: string,
): Promise<void> {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const errorDescription =
    typeof req.query['error_description'] === 'string'
      ? req.query['error_description']
      : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, BASE_COOKIE_OPTIONS);

  if (error) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml(false, errorDescription || error));
    return;
  }

  if (!code) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml(false, 'Código de autorização não recebido da Ludopedia.'));
    return;
  }

  if (!consumeOAuthState(state, stateNonce)) {
    res
      .status(400)
      .type('html')
      .send(
        renderOAuthCallbackHtml(
          false,
          'Sessão de autorização expirada ou inválida. Certifique-se de permitir cookies de terceiros e tente novamente.',
        ),
      );
    return;
  }

  const clientId = getLudopediaAppId();
  const clientSecret = getLudopediaAppKey();
  if (!clientId || !clientSecret) {
    res
      .status(400)
      .type('html')
      .send(
        renderOAuthCallbackHtml(
          false,
          'A chave LUDOPEDIA_APP_KEY ainda não foi configurada nos segredos do projeto no servidor.',
        ),
      );
    return;
  }

  try {
    const redirectUri = getRedirectUri(callbackPath);
    const params = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
    });

    const tokenResp = await fetch('https://ludopedia.com.br/tokenrequest', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: params.toString(),
    });

    const rawText = await tokenResp.text();
    let tokenData: {
      access_token?: string;
      error?: string;
      error_description?: string;
    } = {};

    try {
      tokenData = JSON.parse(rawText);
    } catch {
      res
        .status(500)
        .type('html')
        .send(
          renderOAuthCallbackHtml(
            false,
            'Resposta inesperada da Ludopedia ao validar o código de autorização.',
          ),
        );
      return;
    }

    if (!tokenResp.ok || !tokenData.access_token) {
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthCallbackHtml(
            false,
            tokenData.error_description ||
              tokenData.error ||
              'Falha ao trocar código pelo token de acesso na Ludopedia.',
          ),
        );
      return;
    }

    const user = await verifyAndFetchUserProfile(tokenData.access_token);
    const sessionId = crypto.randomBytes(32).toString('hex');
    await savePersistentSessionEntry(sessionId, tokenData.access_token, user);

    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.status(200).type('html').send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('OAuth callback error:', err);
    // Avoid 502/503/504 so Nginx does not intercept with warmup.html
    res
      .status(500)
      .type('html')
      .send(
        renderOAuthCallbackHtml(
          false,
          'Erro de comunicação com a Ludopedia ao concluir a autenticação.',
        ),
      );
  }
}

async function startServer() {
  const app = express();
  const PORT = process.env['PORT'] ? parseInt(process.env['PORT'], 10) : 3000;

  // CRITICAL: Nginx terminates TLS and forwards X-Forwarded-Proto: https.
  app.set('trust proxy', 1);
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin && isAllowedRequestOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });
  app.use(express.json());
  app.use(cookieParser());

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      ludopediaConfigured: Boolean(getLudopediaAppId() && getLudopediaAppKey()),
    });
  });

  // 1. Popup-based OAuth authorization URL generator
  app.get('/api/auth/url', (_req: Request, res: Response) => {
    const appId = getLudopediaAppId();
    if (!appId) {
      res.status(500).json({ error: 'LUDOPEDIA_APP_ID não configurado nos segredos do servidor.' });
      return;
    }

    const { state, nonce } = createOAuthState();
    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 10 * 60 * 1000,
    });

    const redirectUri = getRedirectUri('/auth/callback');
    const params = new URLSearchParams({
      app_id: appId,
      redirect_uri: redirectUri,
      state,
    });

    res.json({
      url: `https://ludopedia.com.br/oauth?${params.toString()}`,
      redirectUri,
    });
  });

  // 2. OAuth Callback handlers (with and without trailing slash)
  app.get(['/auth/callback', '/auth/callback/'], async (req: Request, res: Response) => {
    await handleOAuthCallback(req, res, '/auth/callback');
  });

  // Fallback handler if Ludopedia is configured with root `/` as redirect_uri
  app.get('/', async (req: Request, res: Response, next: NextFunction) => {
    if (typeof req.query['code'] === 'string' || typeof req.query['error'] === 'string') {
      await handleOAuthCallback(req, res, '/');
      return;
    }
    next();
  });

  // 3. Auth status check (reads server-side HttpOnly session cookie)
  app.get('/api/auth/status', async (req: Request, res: Response) => {
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const session = await getPersistentSessionEntry(sid);
    const configured = Boolean(getLudopediaAppId() && getLudopediaAppKey());

    if (session) {
      if (!session.user) {
        const user = await verifyAndFetchUserProfile(session.accessToken);
        if (user) {
          await updatePersistentSessionUser(sid, user);
          session.user = user;
        }
      }
      res.json({
        connected: true,
        configured,
        hasAppId: Boolean(getLudopediaAppId()),
        hasAppKey: Boolean(getLudopediaAppKey()),
        user: session.user,
      });
      return;
    }

    const envToken = getEnvAccessToken();
    if (envToken) {
      if (!cachedEnvUser) {
        cachedEnvUser = await verifyAndFetchUserProfile(envToken);
      }
      res.json({
        connected: Boolean(cachedEnvUser),
        configured,
        hasAppId: Boolean(getLudopediaAppId()),
        hasAppKey: Boolean(getLudopediaAppKey()),
        user: cachedEnvUser,
      });
      return;
    }

    res.json({
      connected: false,
      configured,
      hasAppId: Boolean(getLudopediaAppId()),
      hasAppKey: Boolean(getLudopediaAppKey()),
      user: null,
    });
  });

  // 4. Logout (Origin-validated for SameSite=None CSRF protection)
  app.post('/api/auth/logout', async (req: Request, res: Response) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    await deletePersistentSessionEntry(sid);
    res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
    res.json({ ok: true });
  });

  // GET /api/ludopedia/config (safe non-secret status endpoint)
  app.get('/api/ludopedia/config', async (req: Request, res: Response) => {
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const session = await getPersistentSessionEntry(sid);
    const hasEnvToken = Boolean(getEnvAccessToken());
    const user = session?.user ?? (hasEnvToken ? cachedEnvUser : null);

    res.json({
      configured: Boolean(getLudopediaAppId() && getLudopediaAppKey()),
      hasAppId: Boolean(getLudopediaAppId()),
      hasAppKey: Boolean(getLudopediaAppKey()),
      hasAccessToken: Boolean(session?.accessToken || hasEnvToken),
      user,
    });
  });

  // GET /api/ludopedia/me
  app.get('/api/ludopedia/me', async (req: Request, res: Response) => {
    const token = await getAccessToken(req);

    if (!token) {
      return res.status(401).json({
        error: 'Conta da Ludopedia não conectada. Clique em "Conectar Ludopedia" para autenticar.',
      });
    }

    try {
      const response = await fetch('https://ludopedia.com.br/api/v1/me', {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });

      const data = (await response.json()) as {
        id_usuario?: number;
        usuario?: string;
        thumb?: string;
      };
      if (response.ok && data.usuario && data.id_usuario) {
        const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
        await updatePersistentSessionUser(sid, {
          id_usuario: data.id_usuario,
          usuario: data.usuario,
          thumb: data.thumb,
        });
      }
      return res.status(response.status).json(data);
    } catch (err) {
      console.error('Erro ao chamar /api/v1/me na Ludopedia:', err);
      return res.status(502).json({
        error: 'Falha na conexão com https://ludopedia.com.br/api/v1/me',
        details: err instanceof Error ? err.message : String(err),
      });
    }
  });

  // GET /api/ludopedia/jogos
  app.get('/api/ludopedia/jogos', async (req: Request, res: Response) => {
    const token = await getAccessToken(req);

    if (!token) {
      return res.status(401).json({
        error: 'Conta da Ludopedia não conectada. Clique em "Conectar Ludopedia" para buscar jogos reais.',
      });
    }

    const { search = '', page = '1', rows = '20', tp_jogo = '' } = req.query as Record<string, string>;

    try {
      const upstreamUrl = new URL('https://ludopedia.com.br/api/v1/jogos');
      if (search) upstreamUrl.searchParams.append('search', search);
      if (page) upstreamUrl.searchParams.append('page', page);
      if (rows) upstreamUrl.searchParams.append('rows', rows);
      if (tp_jogo) upstreamUrl.searchParams.append('tp_jogo', tp_jogo);

      const response = await fetch(upstreamUrl.toString(), {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });

      const data = await response.json();
      return res.status(response.status).json(data);
    } catch (err) {
      console.error('Erro ao consultar /api/v1/jogos na Ludopedia:', err);
      return res.status(502).json({
        error: 'Falha na conexão com https://ludopedia.com.br/api/v1/jogos',
        details: err instanceof Error ? err.message : String(err),
      });
    }
  });

  // GET /api/ludopedia/jogos/:id
  app.get('/api/ludopedia/jogos/:id', async (req: Request, res: Response) => {
    const token = await getAccessToken(req);

    if (!token) {
      return res.status(401).json({
        error: 'Conta da Ludopedia não conectada.',
      });
    }

    const id = req.params.id;

    try {
      const response = await fetch(`https://ludopedia.com.br/api/v1/jogos/${id}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });

      const data = await response.json();
      return res.status(response.status).json(data);
    } catch (err) {
      console.error(`Erro ao consultar /api/v1/jogos/${id} na Ludopedia:`, err);
      return res.status(502).json({
        error: `Falha na conexão com https://ludopedia.com.br/api/v1/jogos/${id}`,
        details: err instanceof Error ? err.message : String(err),
      });
    }
  });

  // GET /api/ludopedia/colecao
  app.get('/api/ludopedia/colecao', async (req: Request, res: Response) => {
    const token = await getAccessToken(req);

    if (!token) {
      return res.status(401).json({
        error: 'Conta da Ludopedia não conectada para acessar coleções.',
      });
    }

    const { lista = 'colecao', search = '', page = '1', ordem = 'nome', tp_jogo = '' } = req.query as Record<string, string>;

    try {
      const upstreamUrl = new URL('https://ludopedia.com.br/api/v1/colecao');
      upstreamUrl.searchParams.append('lista', lista);
      if (search) upstreamUrl.searchParams.append('search', search);
      if (page) upstreamUrl.searchParams.append('page', page);
      if (ordem) upstreamUrl.searchParams.append('ordem', ordem);
      if (tp_jogo) upstreamUrl.searchParams.append('tp_jogo', tp_jogo);

      const response = await fetch(upstreamUrl.toString(), {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });

      const data = await response.json();
      return res.status(response.status).json(data);
    } catch (err) {
      console.error('Erro ao consultar /api/v1/colecao na Ludopedia:', err);
      return res.status(502).json({
        error: 'Falha na conexão com https://ludopedia.com.br/api/v1/colecao',
        details: err instanceof Error ? err.message : String(err),
      });
    }
  });

  // Cloud Sessions & Matches API (Firebase Admin SDK gated by Ludopedia OAuth identity)
  registerSessionRoutes(app, resolveLudopediaUser);

  // Mount Vite middleware in dev or static files in production
  if (process.env['NODE_ENV'] === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LudoMesa Server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
