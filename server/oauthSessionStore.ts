import { getAdminFirestore } from './firebaseAdmin.ts';
import {
  SESSION_TTL_MS,
  deleteSessionEntry,
  getSessionEntry,
  saveSessionEntry,
  sha256Hex,
  updateSessionUser,
  type LudopediaUserProfile,
  type SessionEntry,
} from './oauthHelpers.ts';

const OAUTH_SESSIONS_COLLECTION = 'oauth_sessions';

export interface PersistentSessionRecord {
  accessToken: string;
  user: LudopediaUserProfile | null;
  expiresAt: number;
  updatedAt: number;
}

export interface OAuthSessionBackend {
  get(docId: string): Promise<PersistentSessionRecord | null>;
  set(docId: string, record: PersistentSessionRecord): Promise<void>;
  updateUser(docId: string, user: LudopediaUserProfile | null, updatedAt: number): Promise<void>;
  delete(docId: string): Promise<void>;
}

function normalizeUserProfile(raw: unknown): LudopediaUserProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id_usuario === 'number' ? obj.id_usuario : Number(obj.id_usuario);
  const usuario = typeof obj.usuario === 'string' ? obj.usuario : '';
  if (!Number.isFinite(id) || id <= 0 || !usuario) return null;
  return {
    id_usuario: id,
    usuario,
    ...(typeof obj.thumb === 'string' && obj.thumb ? { thumb: obj.thumb } : {}),
  };
}

function getDefaultFirestoreBackend(): OAuthSessionBackend {
  return {
    async get(docId: string): Promise<PersistentSessionRecord | null> {
      const snap = await getAdminFirestore().collection(OAUTH_SESSIONS_COLLECTION).doc(docId).get();
      if (!snap.exists) return null;
      const data = snap.data() as Record<string, unknown> | undefined;
      if (!data || typeof data.accessToken !== 'string' || typeof data.expiresAt !== 'number') {
        return null;
      }
      return {
        accessToken: data.accessToken,
        user: normalizeUserProfile(data.user),
        expiresAt: data.expiresAt,
        updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : Date.now(),
      };
    },
    async set(docId: string, record: PersistentSessionRecord): Promise<void> {
      await getAdminFirestore().collection(OAUTH_SESSIONS_COLLECTION).doc(docId).set(record);
    },
    async updateUser(docId: string, user: LudopediaUserProfile | null, updatedAt: number): Promise<void> {
      await getAdminFirestore().collection(OAUTH_SESSIONS_COLLECTION).doc(docId).update({
        user,
        updatedAt,
      });
    },
    async delete(docId: string): Promise<void> {
      await getAdminFirestore().collection(OAUTH_SESSIONS_COLLECTION).doc(docId).delete();
    },
  };
}

export async function savePersistentSessionEntry(
  sessionId: string,
  accessToken: string,
  user: LudopediaUserProfile | null = null,
  backend: OAuthSessionBackend = getDefaultFirestoreBackend(),
  expiresAt: number = Date.now() + SESSION_TTL_MS,
): Promise<void> {
  saveSessionEntry(sessionId, accessToken, user, expiresAt);
  const docId = sha256Hex(sessionId);
  try {
    await backend.set(docId, {
      accessToken,
      user,
      expiresAt,
      updatedAt: Date.now(),
    });
  } catch (err) {
    console.warn(
      'Aviso: não foi possível persistir sessão OAuth no Firestore (mantida apenas em memória):',
      err instanceof Error ? err.message : String(err),
    );
  }
}

export async function getPersistentSessionEntry(
  sessionId: string | undefined,
  backend: OAuthSessionBackend = getDefaultFirestoreBackend(),
): Promise<SessionEntry | null> {
  if (!sessionId) return null;

  const cached = getSessionEntry(sessionId);
  if (cached) return cached;

  const docId = sha256Hex(sessionId);
  try {
    const record = await backend.get(docId);
    if (!record) return null;

    if (record.expiresAt <= Date.now()) {
      deleteSessionEntry(sessionId);
      await backend.delete(docId).catch(() => {});
      return null;
    }

    saveSessionEntry(sessionId, record.accessToken, record.user, record.expiresAt);
    return {
      accessToken: record.accessToken,
      user: record.user,
      expiresAt: record.expiresAt,
    };
  } catch {
    return null;
  }
}

export async function updatePersistentSessionUser(
  sessionId: string | undefined,
  user: LudopediaUserProfile | null,
  backend: OAuthSessionBackend = getDefaultFirestoreBackend(),
): Promise<void> {
  if (!sessionId) return;
  updateSessionUser(sessionId, user);
  const docId = sha256Hex(sessionId);
  try {
    await backend.updateUser(docId, user, Date.now());
  } catch {
    // Ignore if document is missing or Firestore is unavailable
  }
}

export async function deletePersistentSessionEntry(
  sessionId: string | undefined,
  backend: OAuthSessionBackend = getDefaultFirestoreBackend(),
): Promise<void> {
  if (!sessionId) return;
  deleteSessionEntry(sessionId);
  const docId = sha256Hex(sessionId);
  try {
    await backend.delete(docId);
  } catch {
    // Best-effort cleanup in Firestore
  }
}
