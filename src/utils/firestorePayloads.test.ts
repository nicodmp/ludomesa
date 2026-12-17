import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIRESTORE_LIMITS,
  buildGameVotePayload,
  buildMatchRecordPayload,
  buildNotificationPayload,
  buildParticipantPayload,
  buildSessionCreatePayload,
  buildSessionGamePayload,
  buildSessionUpdatePayload,
  buildUserProfilePayload,
  generateFirestoreId,
  isTerminalSessionStatus,
  isValidFirestoreId,
  parseInvitedSessionIdFromSearch,
  sanitizeMemberIds,
  toIsoTimestamp,
} from './firestorePayloads';

test('parseInvitedSessionIdFromSearch extracts valid session IDs and rejects invalid ones', () => {
  assert.equal(parseInvitedSessionIdFromSearch('?session=sessao-1700000000-abc123'), 'sessao-1700000000-abc123');
  assert.equal(parseInvitedSessionIdFromSearch('?foo=1&session=s_123'), 's_123');
  assert.equal(parseInvitedSessionIdFromSearch('?session=../bad/path'), null);
  assert.equal(parseInvitedSessionIdFromSearch('?session='), null);
  assert.equal(parseInvitedSessionIdFromSearch(''), null);
});

test('generateFirestoreId always produces rules-compliant IDs', () => {
  const id = generateFirestoreId('sessao');
  assert.equal(isValidFirestoreId(id), true);
  assert.match(id, /^sessao-[0-9]+-[a-z0-9]+$/);
});

test('buildSessionCreatePayload enforces schema bounds and memberIds', () => {
  const sentinel = { __serverTimestamp: true };
  const payload = buildSessionCreatePayload(
    {
      title: 'x'.repeat(200),
      description: 'y'.repeat(700),
      date: '2026-12-20',
      time: '20:00',
      location: 'z'.repeat(250),
      maxPlayers: 99,
      status: 'agendada',
    },
    'uid123',
    'Alice',
    sentinel,
  );

  assert.equal((payload.title as string).length, FIRESTORE_LIMITS.TITLE_MAX);
  assert.equal((payload.description as string).length, FIRESTORE_LIMITS.DESCRIPTION_MAX);
  assert.equal((payload.location as string).length, FIRESTORE_LIMITS.LOCATION_MAX);
  assert.equal(payload.maxPlayers, FIRESTORE_LIMITS.MAX_PLAYERS);
  assert.equal(payload.hostId, 'uid123');
  assert.deepEqual(payload.memberIds, ['uid123']);
  assert.equal(payload.createdAt, sentinel);
  assert.equal(payload.updatedAt, sentinel);
  assert.equal('selectedGameId' in payload, false);
});

test('buildSessionUpdatePayload supports clearing selectedGameId and enforces terminal check helper', () => {
  const update = buildSessionUpdatePayload({ selectedGameId: null, status: 'confirmada' }, 'ts');
  assert.equal(update.selectedGameId, null);
  assert.equal(update.status, 'confirmada');
  assert.equal(update.updatedAt, 'ts');

  assert.equal(isTerminalSessionStatus('concluida'), true);
  assert.equal(isTerminalSessionStatus('cancelada'), true);
  assert.equal(isTerminalSessionStatus('agendada'), false);
});

test('buildParticipantPayload omits undefined optional fields and truncates strings', () => {
  const payload = buildParticipantPayload(
    {
      sessionId: 'sessao-1',
      userId: 'uid-1',
      name: 'Carlos',
      email: '   ',
      ludopediaUser: undefined,
      status: 'confirmado',
    },
    'ts',
  );

  assert.equal(payload.name, 'Carlos');
  assert.equal('email' in payload, false);
  assert.equal('ludopediaUser' in payload, false);
  assert.equal(payload.updatedAt, 'ts');
});

test('buildSessionGamePayload, buildGameVotePayload, buildNotificationPayload produce valid shapes', () => {
  const gamePayload = buildSessionGamePayload(
    {
      sessionId: 'sessao-1',
      id_jogo: 397,
      nm_jogo: 'Catan',
      thumb: 'https://example.com/catan.jpg',
      link: 'https://ludopedia.com.br/jogo/catan',
      addedByUserId: 'uid-1',
      addedByName: 'Alice',
      source: 'busca',
      qt_jogadores_min: 3,
      qt_jogadores_max: 4,
      vl_tempo_jogo: 90,
    },
    'ts',
  );
  assert.equal(gamePayload.id_jogo, 397);
  assert.equal(gamePayload.createdAt, 'ts');

  const votePayload = buildGameVotePayload(
    {
      sessionId: 'sessao-1',
      gameId: 'cg-1',
      userId: 'uid-1',
      userName: 'Alice',
      vote: 'quer_muito',
    },
    'ts',
  );
  assert.equal(votePayload.vote, 'quer_muito');

  const notifPayload = buildNotificationPayload(
    {
      sessionId: 'sessao-1',
      recipientName: 'Todos',
      title: 'Aviso',
      message: 'Começamos às 19h',
      type: 'lembrete',
      read: false,
    },
    'ts',
  );
  assert.equal(notifPayload.read, false);
});

test('buildMatchRecordPayload bounds memberIds and scores and omits empty optional fields', () => {
  const manyIds = Array.from({ length: 40 }, (_, i) => `uid-${i}`);
  const manyScores = Array.from({ length: 30 }, (_, i) => ({
    playerId: `uid-${i}`,
    playerName: `Player ${i}`,
    score: i * 10,
    isWinner: i === 0,
  }));

  const payload = buildMatchRecordPayload(
    {
      sessionId: 'sessao-1',
      gameId: 397,
      gameTitle: 'Catan',
      playedAt: '2026-12-20',
      winnerName: 'Player 0',
      durationMinutes: 90,
      notes: '  ',
      scores: manyScores,
    },
    'host-uid',
    manyIds,
    'ts',
  );

  assert.equal((payload.memberIds as string[]).length, FIRESTORE_LIMITS.MAX_MEMBERS);
  assert.equal((payload.memberIds as string[])[0], 'host-uid');
  assert.equal((payload.scores as unknown[]).length, FIRESTORE_LIMITS.MAX_SCORES);
  assert.equal('notes' in payload, false);
  assert.equal('winnerId' in payload, false);
});

test('sanitizeMemberIds deduplicates and keeps requiredUid first', () => {
  assert.deepEqual(sanitizeMemberIds(['u2', 'u1', 'u2', '../bad'], 'u1'), ['u1', 'u2']);
});

test('buildUserProfilePayload creates clean PII-scoped profile', () => {
  const payload = buildUserProfilePayload(
    {
      userId: 'uid-1',
      displayName: 'Alice',
      email: 'alice@example.com',
      ludopediaUser: 'alice_bg',
    },
    'ts',
  );
  assert.equal(payload.userId, 'uid-1');
  assert.equal(payload.ludopediaUser, 'alice_bg');
  assert.equal('avatarUrl' in payload, false);
});

test('toIsoTimestamp normalizes Firestore Timestamp-like objects and ISO strings', () => {
  const fromObj = toIsoTimestamp({ toDate: () => new Date('2026-12-14T12:00:00.000Z') });
  assert.equal(fromObj, '2026-12-14T12:00:00.000Z');

  const fromSeconds = toIsoTimestamp({ seconds: 1700000000 });
  assert.equal(fromSeconds, new Date(1700000000 * 1000).toISOString());

  const fromStr = toIsoTimestamp('2026-12-14T12:00:00.000Z');
  assert.equal(fromStr, '2026-12-14T12:00:00.000Z');
});
