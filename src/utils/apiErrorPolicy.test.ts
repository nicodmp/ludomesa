import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSessionApiError } from './apiErrorPolicy.ts';
import { SessionApiError } from '../services/sessionApi.ts';

test('resolveSessionApiError classifies HTTP 401 as auth_expired', () => {
  const err = new SessionApiError('Conecte sua conta da Ludopedia para sincronizar sessões na nuvem.', 401);
  const resolved = resolveSessionApiError(err, 'Erro padrão');
  assert.equal(resolved.kind, 'auth_expired');
  assert.match(resolved.message, /Ludopedia/i);
});

test('resolveSessionApiError classifies IAM_PERMISSION_REQUIRED as iam_blocked', () => {
  const err = new SessionApiError('Raw IAM error', 503, 'IAM_PERMISSION_REQUIRED');
  const resolved = resolveSessionApiError(err, 'Erro padrão');
  assert.equal(resolved.kind, 'iam_blocked');
  assert.match(resolved.message, /IAM/);
});

test('resolveSessionApiError falls back cleanly for generic errors', () => {
  const resolved = resolveSessionApiError(new Error('Falha de rede'), 'Erro padrão');
  assert.equal(resolved.kind, 'generic');
  assert.equal(resolved.message, 'Falha de rede');

  const unknownResolved = resolveSessionApiError(null, 'Erro padrão');
  assert.equal(unknownResolved.kind, 'generic');
  assert.equal(unknownResolved.message, 'Erro padrão');
});
