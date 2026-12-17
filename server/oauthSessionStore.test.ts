import test from 'node:test';
import assert from 'node:assert/strict';
import { deleteSessionEntry, getSessionEntry, sha256Hex } from './oauthHelpers.ts';
import {
  deletePersistentSessionEntry,
  getPersistentSessionEntry,
  savePersistentSessionEntry,
  updatePersistentSessionUser,
  type OAuthSessionBackend,
  type PersistentSessionRecord,
} from './oauthSessionStore.ts';

function createInMemoryFirestoreMock(): {
  backend: OAuthSessionBackend;
  docs: Map<string, PersistentSessionRecord>;
} {
  const docs = new Map<string, PersistentSessionRecord>();
  return {
    docs,
    backend: {
      async get(docId) {
        const entry = docs.get(docId);
        return entry ? { ...entry, user: entry.user ? { ...entry.user } : null } : null;
      },
      async set(docId, record) {
        docs.set(docId, { ...record, user: record.user ? { ...record.user } : null });
      },
      async updateUser(docId, user, updatedAt) {
        const existing = docs.get(docId);
        if (!existing) throw new Error('NOT_FOUND');
        docs.set(docId, { ...existing, user: user ? { ...user } : null, updatedAt });
      },
      async delete(docId) {
        docs.delete(docId);
      },
    },
  };
}

test('persists OAuth session using hashed doc ID and restores after L1 memory reset', async () => {
  const { backend, docs } = createInMemoryFirestoreMock();
  const sid = 'raw-cookie-session-id-999';
  const expectedDocId = sha256Hex(sid);

  try {
    await savePersistentSessionEntry(
      sid,
      'ludo-access-token-123',
      { id_usuario: 77, usuario: 'meeple_master' },
      backend,
    );

    assert.equal(docs.has(sid), false, 'raw sessionId must never be used as Firestore doc ID');
    assert.equal(docs.has(expectedDocId), true, 'hashed sessionId must be stored in Firestore');

    // Simulate server restart wiping L1 in-memory cache
    deleteSessionEntry(sid);
    assert.equal(getSessionEntry(sid), null);

    const restored = await getPersistentSessionEntry(sid, backend);
    assert.ok(restored);
    assert.equal(restored.accessToken, 'ludo-access-token-123');
    assert.equal(restored.user?.id_usuario, 77);
    assert.equal(restored.user?.usuario, 'meeple_master');

    // Should also re-populate L1 cache
    assert.equal(getSessionEntry(sid)?.accessToken, 'ludo-access-token-123');
  } finally {
    await deletePersistentSessionEntry(sid, backend);
  }
});

test('updates user profile in both L1 and persistent store, and deletes both on logout', async () => {
  const { backend, docs } = createInMemoryFirestoreMock();
  const sid = 'session-update-delete-456';

  await savePersistentSessionEntry(sid, 'token-xyz', null, backend);
  await updatePersistentSessionUser(sid, { id_usuario: 12, usuario: 'ana_board' }, backend);

  deleteSessionEntry(sid);
  const restored = await getPersistentSessionEntry(sid, backend);
  assert.equal(restored?.user?.usuario, 'ana_board');

  await deletePersistentSessionEntry(sid, backend);
  assert.equal(getSessionEntry(sid), null);
  assert.equal(docs.size, 0);
  assert.equal(await getPersistentSessionEntry(sid, backend), null);
});

test('rejects and deletes expired persistent sessions', async () => {
  const { backend, docs } = createInMemoryFirestoreMock();
  const sid = 'expired-session-789';
  const expiredAt = Date.now() - 5000;

  await savePersistentSessionEntry(
    sid,
    'expired-token',
    { id_usuario: 5, usuario: 'old_player' },
    backend,
    expiredAt,
  );
  deleteSessionEntry(sid);

  const entry = await getPersistentSessionEntry(sid, backend);
  assert.equal(entry, null);
  assert.equal(docs.size, 0, 'expired Firestore session doc should be cleaned up');
});

test('falls back gracefully to L1 cache if persistent backend throws', async () => {
  const failingBackend: OAuthSessionBackend = {
    async get() {
      throw new Error('Firestore unavailable');
    },
    async set() {
      throw new Error('Firestore unavailable');
    },
    async updateUser() {
      throw new Error('Firestore unavailable');
    },
    async delete() {
      throw new Error('Firestore unavailable');
    },
  };
  const sid = 'fallback-session-321';

  await savePersistentSessionEntry(
    sid,
    'token-fallback',
    { id_usuario: 88, usuario: 'local_only' },
    failingBackend,
  );

  // L1 hit still succeeds even when backend is down
  const fromCache = await getPersistentSessionEntry(sid, failingBackend);
  assert.equal(fromCache?.accessToken, 'token-fallback');

  // If L1 misses while backend is down, returns null without throwing
  deleteSessionEntry(sid);
  assert.equal(await getPersistentSessionEntry(sid, failingBackend), null);
});
