import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canDeleteGame,
  canDeleteParticipant,
  canDeleteSession,
  canJoinSession,
  canMutateSessionSubresource,
  canReadSession,
  canUpdateSession,
  getLudopediaUid,
} from './sessionAuthz.ts';

test('getLudopediaUid produces valid Firestore IDs', () => {
  assert.equal(getLudopediaUid(12345), 'ludopedia-12345');
});

test('canReadSession allows host or member and rejects outsiders', () => {
  const session = { hostId: 'ludopedia-1', memberIds: ['ludopedia-1', 'ludopedia-2'], status: 'agendada' as const };
  assert.equal(canReadSession(session, 'ludopedia-1'), true);
  assert.equal(canReadSession(session, 'ludopedia-2'), true);
  assert.equal(canReadSession(session, 'ludopedia-99'), false);
  assert.equal(canReadSession(null, 'ludopedia-1'), false);
});

test('canUpdateSession enforces host vs member roles and terminal locking', () => {
  const active = { hostId: 'ludopedia-1', memberIds: ['ludopedia-1', 'ludopedia-2'], status: 'agendada' as const };
  assert.equal(canUpdateSession(active, 'ludopedia-1', ['title', 'status']).allowed, true);
  assert.equal(canUpdateSession(active, 'ludopedia-2', ['selectedGameId']).allowed, true);
  assert.equal(canUpdateSession(active, 'ludopedia-2', ['title']).allowed, false);
  assert.equal(canUpdateSession(active, 'ludopedia-99', ['selectedGameId']).allowed, false);

  const terminal = { hostId: 'ludopedia-1', memberIds: ['ludopedia-1'], status: 'concluida' as const };
  assert.equal(canUpdateSession(terminal, 'ludopedia-1', ['title']).allowed, false);
});

test('canJoinSession blocks terminal sessions and 25-member cap', () => {
  const open = { hostId: 'ludopedia-1', memberIds: ['ludopedia-1'], status: 'agendada' as const };
  assert.equal(canJoinSession(open, 'ludopedia-2').allowed, true);

  const closed = { hostId: 'ludopedia-1', memberIds: ['ludopedia-1'], status: 'cancelada' as const };
  assert.equal(canJoinSession(closed, 'ludopedia-2').allowed, false);
  assert.equal(canJoinSession(closed, 'ludopedia-1').allowed, true);

  const full = {
    hostId: 'ludopedia-1',
    memberIds: Array.from({ length: 25 }, (_, i) => `ludopedia-${i + 1}`),
    status: 'agendada' as const,
  };
  assert.equal(canJoinSession(full, 'ludopedia-99').allowed, false);
});

test('canDeleteSession, canDeleteParticipant, and canDeleteGame enforce ownership', () => {
  const session = { hostId: 'ludopedia-1', memberIds: ['ludopedia-1', 'ludopedia-2'], status: 'agendada' as const };
  assert.equal(canDeleteSession(session, 'ludopedia-1').allowed, true);
  assert.equal(canDeleteSession(session, 'ludopedia-2').allowed, false);

  assert.equal(canDeleteParticipant(session, 'ludopedia-2', 'ludopedia-2').allowed, true);
  assert.equal(canDeleteParticipant(session, 'ludopedia-3', 'ludopedia-2').allowed, false);
  assert.equal(canDeleteParticipant(session, 'ludopedia-3', 'ludopedia-1').allowed, true);

  assert.equal(canDeleteGame(session, 'ludopedia-2', 'ludopedia-2').allowed, true);
  assert.equal(canDeleteGame(session, 'ludopedia-3', 'ludopedia-2').allowed, false);
  assert.equal(canMutateSessionSubresource(session, 'ludopedia-99').allowed, false);
});
