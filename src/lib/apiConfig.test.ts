import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApiUrl, getApiOrigin, normalizeApiBaseUrl } from './apiConfig.ts';
import { isTrustedOAuthOrigin } from './oauthOrigin.ts';

test('normalizeApiBaseUrl trims whitespace and trailing slashes', () => {
  assert.equal(normalizeApiBaseUrl('  https://api.ludomesa.app///  '), 'https://api.ludomesa.app');
  assert.equal(normalizeApiBaseUrl(''), '');
  assert.equal(normalizeApiBaseUrl(undefined), '');
});

test('buildApiUrl keeps relative paths when base URL is empty and prefixes when configured', () => {
  assert.equal(buildApiUrl('/api/sessions', ''), '/api/sessions');
  assert.equal(buildApiUrl('api/auth/status', ''), '/api/auth/status');
  assert.equal(
    buildApiUrl('/api/sessions', 'https://ludomesa-api.run.app/'),
    'https://ludomesa-api.run.app/api/sessions',
  );
});

test('getApiOrigin extracts origin from API base URL or falls back to frontend origin', () => {
  assert.equal(
    getApiOrigin('https://ludomesa-api.run.app/v1/', 'https://user.github.io'),
    'https://ludomesa-api.run.app',
  );
  assert.equal(getApiOrigin('', 'https://user.github.io'), 'https://user.github.io');
});

test('isTrustedOAuthOrigin accepts both current frontend origin and configured backend origin', () => {
  assert.equal(
    isTrustedOAuthOrigin('https://user.github.io', 'https://user.github.io', 'https://api.run.app'),
    true,
  );
  assert.equal(
    isTrustedOAuthOrigin('https://api.run.app', 'https://user.github.io', 'https://api.run.app'),
    true,
  );
  assert.equal(
    isTrustedOAuthOrigin('https://evil.example.com', 'https://user.github.io', 'https://api.run.app'),
    false,
  );
});
