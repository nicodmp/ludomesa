import { isTerminalSessionStatus, isValidFirestoreId } from '../src/utils/firestorePayloads.ts';
import type { SessionStatus } from '../src/types/index.ts';

export interface ServerSessionRecord {
  hostId: string;
  memberIds: string[];
  status: SessionStatus;
}

export interface AuthzCheckResult {
  allowed: boolean;
  statusCode?: number;
  reason?: string;
}

const HOST_ALLOWED_UPDATE_KEYS = new Set([
  'title',
  'description',
  'date',
  'time',
  'location',
  'maxPlayers',
  'status',
  'selectedGameId',
]);

export function getLudopediaUid(idUsuario: number): string {
  return `ludopedia-${Math.trunc(idUsuario)}`;
}

export function canReadSession(session: ServerSessionRecord | null | undefined, uid: string): boolean {
  if (!session || !isValidFirestoreId(uid)) return false;
  return session.hostId === uid || (Array.isArray(session.memberIds) && session.memberIds.includes(uid));
}

export function canUpdateSession(
  session: ServerSessionRecord | null | undefined,
  uid: string,
  patchKeys: string[],
): AuthzCheckResult {
  if (!session) {
    return { allowed: false, statusCode: 404, reason: 'Sessão não encontrada.' };
  }
  if (!canReadSession(session, uid)) {
    return { allowed: false, statusCode: 403, reason: 'Você não participa desta sessão.' };
  }
  if (isTerminalSessionStatus(session.status)) {
    return {
      allowed: false,
      statusCode: 409,
      reason: 'Esta sessão já foi encerrada e não aceita mais alterações.',
    };
  }
  if (patchKeys.length === 0) {
    return { allowed: false, statusCode: 400, reason: 'Nenhum campo válido para atualizar.' };
  }

  const isHost = session.hostId === uid;
  if (isHost) {
    const allAllowed = patchKeys.every(k => HOST_ALLOWED_UPDATE_KEYS.has(k));
    if (!allAllowed) {
      return { allowed: false, statusCode: 400, reason: 'Campos não permitidos na atualização.' };
    }
    return { allowed: true };
  }

  // Non-host members can only pin/unpin the winning game
  if (patchKeys.length === 1 && patchKeys[0] === 'selectedGameId') {
    return { allowed: true };
  }
  return {
    allowed: false,
    statusCode: 403,
    reason: 'Apenas o anfitrião pode editar os detalhes ou o status da sessão.',
  };
}

export function canDeleteSession(
  session: ServerSessionRecord | null | undefined,
  uid: string,
): AuthzCheckResult {
  if (!session) {
    return { allowed: false, statusCode: 404, reason: 'Sessão não encontrada.' };
  }
  if (session.hostId !== uid) {
    return { allowed: false, statusCode: 403, reason: 'Apenas o anfitrião pode excluir esta sessão.' };
  }
  return { allowed: true };
}

export function canJoinSession(
  session: ServerSessionRecord | null | undefined,
  uid: string,
): AuthzCheckResult {
  if (!session) {
    return { allowed: false, statusCode: 404, reason: 'Sessão não encontrada.' };
  }
  if (canReadSession(session, uid)) {
    return { allowed: true };
  }
  if (isTerminalSessionStatus(session.status)) {
    return {
      allowed: false,
      statusCode: 409,
      reason: 'Esta sessão já foi encerrada e não aceita novos participantes.',
    };
  }
  const members = Array.isArray(session.memberIds) ? session.memberIds : [];
  if (members.length >= 25) {
    return {
      allowed: false,
      statusCode: 409,
      reason: 'Limite máximo de membros da sessão atingido.',
    };
  }
  return { allowed: true };
}

export function canMutateSessionSubresource(
  session: ServerSessionRecord | null | undefined,
  uid: string,
): AuthzCheckResult {
  if (!session) {
    return { allowed: false, statusCode: 404, reason: 'Sessão não encontrada.' };
  }
  if (!canReadSession(session, uid)) {
    return { allowed: false, statusCode: 403, reason: 'Você não participa desta sessão.' };
  }
  if (isTerminalSessionStatus(session.status)) {
    return {
      allowed: false,
      statusCode: 409,
      reason: 'Esta sessão já foi encerrada e está bloqueada para alterações.',
    };
  }
  return { allowed: true };
}

export function canDeleteParticipant(
  session: ServerSessionRecord | null | undefined,
  participantUserId: string,
  uid: string,
): AuthzCheckResult {
  const base = canMutateSessionSubresource(session, uid);
  if (!base.allowed || !session) return base;
  if (session.hostId !== uid && participantUserId !== uid) {
    return {
      allowed: false,
      statusCode: 403,
      reason: 'Apenas o anfitrião ou o próprio participante pode remover este registro.',
    };
  }
  return { allowed: true };
}

export function canDeleteGame(
  session: ServerSessionRecord | null | undefined,
  addedByUserId: string,
  uid: string,
): AuthzCheckResult {
  const base = canMutateSessionSubresource(session, uid);
  if (!base.allowed || !session) return base;
  if (session.hostId !== uid && addedByUserId !== uid) {
    return {
      allowed: false,
      statusCode: 403,
      reason: 'Apenas o anfitrião ou quem adicionou o jogo pode removê-lo.',
    };
  }
  return { allowed: true };
}
