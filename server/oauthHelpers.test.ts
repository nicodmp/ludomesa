import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consumeOAuthState,
  createOAuthState,
  deleteSessionEntry,
  getRedirectUri,
  getSessionEntry,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveSessionEntry,
  updateSessionUser,
} from './oauthHelpers.ts';

test('createOAuthState and consumeOAuthState validate matching state and nonce single-use', () => {
  const { state, nonce } = createOAuthState();
  assert.equal(consumeOAuthState(state, nonce), true);
  // Single-use: second attempt must fail
  assert.equal(consumeOAuthState(state, nonce), false);
});

test('consumeOAuthState rejects wrong nonce or missing cookie', () => {
  const { state } = createOAuthState();
  assert.equal(consumeOAuthState(state, undefined), false);
  assert.equal(consumeOAuthState(state, 'wrong-nonce'), false);
});

test('consumeOAuthState supports providers that omit state when valid nonce cookie is present', () => {
  const { nonce } = createOAuthState();
  assert.equal(consumeOAuthState(undefined, nonce), true);
  // Single-use: cannot reuse nonce
  assert.equal(consumeOAuthState(undefined, nonce), false);
});

test('session store saves, retrieves, updates user, and deletes sessions', () => {
  const sid = 'test-session-123';
  saveSessionEntry(sid, 'secret-token-abc', { id_usuario: 42, usuario: 'boardgamer' });

  const entry = getSessionEntry(sid);
  assert.ok(entry);
  assert.equal(entry.accessToken, 'secret-token-abc');
  assert.equal(entry.user?.usuario, 'boardgamer');

  updateSessionUser(sid, { id_usuario: 42, usuario: 'updated_gamer' });
  assert.equal(getSessionEntry(sid)?.user?.usuario, 'updated_gamer');

  deleteSessionEntry(sid);
  assert.equal(getSessionEntry(sid), null);
});

test('getRedirectUri and isAllowedRequestOrigin respect APP_URL and FRONTEND_URL', () => {
  const prevAppUrl = process.env['APP_URL'];
  const prevFrontendUrl = process.env['FRONTEND_URL'];
  const prevExtraOrigins = process.env['CORS_ALLOWED_ORIGINS'];
  process.env['APP_URL'] = 'https://example-app.run.app/';
  process.env['FRONTEND_URL'] = 'https://user.github.io/LudoMesa';
  process.env['CORS_ALLOWED_ORIGINS'] = 'https://preview.example.com, invalid-url';

  try {
    assert.equal(getRedirectUri('/auth/callback'), 'https://example-app.run.app/auth/callback');
    assert.equal(isAllowedRequestOrigin('https://example-app.run.app'), true);
    assert.equal(isAllowedRequestOrigin('https://user.github.io'), true);
    assert.equal(isAllowedRequestOrigin('https://preview.example.com'), true);
    assert.equal(isAllowedRequestOrigin('https://evil.example.com'), false);
    assert.equal(isAllowedRequestOrigin(undefined), false);
  } finally {
    if (prevAppUrl === undefined) delete process.env['APP_URL'];
    else process.env['APP_URL'] = prevAppUrl;
    if (prevFrontendUrl === undefined) delete process.env['FRONTEND_URL'];
    else process.env['FRONTEND_URL'] = prevFrontendUrl;
    if (prevExtraOrigins === undefined) delete process.env['CORS_ALLOWED_ORIGINS'];
    else process.env['CORS_ALLOWED_ORIGINS'] = prevExtraOrigins;
  }
});

test('renderOAuthCallbackHtml escapes script payloads and posts OAUTH_AUTH_SUCCESS/ERROR to allowlisted origins', () => {
  const okHtml = renderOAuthCallbackHtml(true, undefined, [
    'https://example-app.run.app',
    'https://user.github.io',
  ]);
  assert.match(okHtml, /OAUTH_AUTH_SUCCESS/);
  assert.match(okHtml, /window\.opener\.postMessage/);
  assert.match(okHtml, /https:\/\/user\.github\.io/);

  const errHtml = renderOAuthCallbackHtml(false, '</script><script>alert(1)</script>');
  assert.match(errHtml, /OAUTH_AUTH_ERROR/);
  assert.doesNotMatch(errHtml, /<\/script><script>alert\(1\)/);
});
