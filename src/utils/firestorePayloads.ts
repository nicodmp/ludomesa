import type {
  CandidateGame,
  GameSession,
  GameVote,
  MatchRecord,
  ParticipantStatus,
  PlayerScore,
  SessionNotification,
  SessionParticipant,
  SessionStatus,
  VoteType,
} from '../types/index.ts';

export const FIRESTORE_LIMITS = {
  TITLE_MAX: 100,
  DESCRIPTION_MAX: 500,
  LOCATION_MAX: 150,
  NAME_MAX: 100,
  EMAIL_MAX: 150,
  LUDOPEDIA_USER_MAX: 50,
  URL_MAX: 500,
  ID_MAX: 128,
  SELECTED_GAME_ID_MAX: 64,
  GAME_TITLE_MAX: 150,
  NOTIF_TITLE_MAX: 120,
  NOTIF_MESSAGE_MAX: 500,
  NOTES_MAX: 500,
  MAX_MEMBERS: 25,
  MAX_SCORES: 25,
  MIN_PLAYERS: 2,
  MAX_PLAYERS: 20,
} as const;

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const VALID_TIME_REGEX = /^[0-9]{2}:[0-9]{2}$/;

const VALID_SESSION_STATUSES = new Set<SessionStatus>([
  'agendada',
  'confirmada',
  'em_andamento',
  'concluida',
  'cancelada',
]);

const VALID_PARTICIPANT_STATUSES = new Set<ParticipantStatus>([
  'confirmado',
  'pendente',
  'recusado',
]);

const VALID_VOTE_TYPES = new Set<VoteType>(['quer_muito', 'joga_se_der', 'passo']);
const VALID_NOTIF_TYPES = new Set<SessionNotification['type']>([
  'convite',
  'lembrete',
  'votacao',
  'confirmacao',
]);

export function clampString(value: string | undefined | null, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function isValidFirestoreId(id: string | undefined | null): id is string {
  return typeof id === 'string' && VALID_ID_REGEX.test(id);
}

export function generateFirestoreId(prefix: string): string {
  const safePrefix = clampString(prefix, 24).replace(/[^a-zA-Z0-9_-]/g, '') || 'doc';
  const rand = Math.random().toString(36).slice(2, 8);
  return `${safePrefix}-${Date.now()}-${rand}`;
}

export function isValidDateStr(value: string): boolean {
  return VALID_DATE_REGEX.test(value);
}

export function isValidTimeStr(value: string): boolean {
  return VALID_TIME_REGEX.test(value);
}

export function toIsoTimestamp(value: unknown, fallbackIso?: string): string {
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  if (value && typeof value === 'object') {
    const maybeTimestamp = value as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTimestamp.toDate === 'function') {
      return maybeTimestamp.toDate().toISOString();
    }
    if (typeof maybeTimestamp.seconds === 'number') {
      return new Date(maybeTimestamp.seconds * 1000).toISOString();
    }
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  return fallbackIso ?? new Date().toISOString();
}

export function parseInvitedSessionIdFromSearch(search: string): string | null {
  if (!search) return null;
  const params = new URLSearchParams(search);
  const candidate = params.get('session')?.trim() || '';
  return isValidFirestoreId(candidate) ? candidate : null;
}

export function isTerminalSessionStatus(status: SessionStatus): boolean {
  return status === 'concluida' || status === 'cancelada';
}

export function sanitizeMemberIds(ids: string[] | undefined, requiredUid: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  if (isValidFirestoreId(requiredUid)) {
    seen.add(requiredUid);
    result.push(requiredUid);
  }
  for (const id of ids || []) {
    if (result.length >= FIRESTORE_LIMITS.MAX_MEMBERS) break;
    if (isValidFirestoreId(id) && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

export function buildSessionCreatePayload<T>(
  input: Omit<GameSession, 'id' | 'hostId' | 'hostName' | 'createdAt' | 'updatedAt'>,
  hostId: string,
  hostName: string,
  timestampValue: T,
): Record<string, unknown> {
  const title = clampString(input.title, FIRESTORE_LIMITS.TITLE_MAX) || 'Sessão de Jogos';
  const description = clampString(input.description, FIRESTORE_LIMITS.DESCRIPTION_MAX);
  const location = clampString(input.location, FIRESTORE_LIMITS.LOCATION_MAX) || 'A definir';
  const safeHostId = clampString(hostId, FIRESTORE_LIMITS.ID_MAX);
  const safeHostName = clampString(hostName, FIRESTORE_LIMITS.NAME_MAX) || 'Anfitrião';
  const date = isValidDateStr(input.date) ? input.date : new Date().toISOString().slice(0, 10);
  const time = isValidTimeStr(input.time) ? input.time : '19:30';
  const maxPlayers = Math.min(
    FIRESTORE_LIMITS.MAX_PLAYERS,
    Math.max(FIRESTORE_LIMITS.MIN_PLAYERS, Math.round(Number(input.maxPlayers) || 4)),
  );
  const status: SessionStatus = VALID_SESSION_STATUSES.has(input.status) ? input.status : 'agendada';

  const payload: Record<string, unknown> = {
    title,
    description,
    date,
    time,
    location,
    hostId: safeHostId,
    hostName: safeHostName,
    maxPlayers,
    status,
    memberIds: [safeHostId],
    createdAt: timestampValue,
    updatedAt: timestampValue,
  };

  if (input.selectedGameId !== undefined) {
    payload.selectedGameId =
      input.selectedGameId === null
        ? null
        : clampString(input.selectedGameId, FIRESTORE_LIMITS.SELECTED_GAME_ID_MAX);
  }

  return payload;
}

export function buildSessionUpdatePayload<T>(
  patch: Partial<GameSession>,
  timestampValue: T,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    updatedAt: timestampValue,
  };

  if (typeof patch.title === 'string') {
    const cleanTitle = clampString(patch.title, FIRESTORE_LIMITS.TITLE_MAX);
    if (cleanTitle) payload.title = cleanTitle;
  }
  if (typeof patch.description === 'string') {
    payload.description = clampString(patch.description, FIRESTORE_LIMITS.DESCRIPTION_MAX);
  }
  if (typeof patch.date === 'string' && isValidDateStr(patch.date)) {
    payload.date = patch.date;
  }
  if (typeof patch.time === 'string' && isValidTimeStr(patch.time)) {
    payload.time = patch.time;
  }
  if (typeof patch.location === 'string') {
    const cleanLocation = clampString(patch.location, FIRESTORE_LIMITS.LOCATION_MAX);
    if (cleanLocation) payload.location = cleanLocation;
  }
  if (typeof patch.maxPlayers === 'number') {
    payload.maxPlayers = Math.min(
      FIRESTORE_LIMITS.MAX_PLAYERS,
      Math.max(FIRESTORE_LIMITS.MIN_PLAYERS, Math.round(patch.maxPlayers)),
    );
  }
  if (patch.status && VALID_SESSION_STATUSES.has(patch.status)) {
    payload.status = patch.status;
  }
  if (patch.selectedGameId !== undefined) {
    payload.selectedGameId =
      patch.selectedGameId === null
        ? null
        : clampString(patch.selectedGameId, FIRESTORE_LIMITS.SELECTED_GAME_ID_MAX);
  }

  return payload;
}

export function buildParticipantPayload<T>(
  participant: Omit<SessionParticipant, 'id' | 'updatedAt'>,
  timestampValue: T,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    sessionId: clampString(participant.sessionId, FIRESTORE_LIMITS.ID_MAX),
    userId: clampString(participant.userId, FIRESTORE_LIMITS.ID_MAX),
    name: clampString(participant.name, FIRESTORE_LIMITS.NAME_MAX) || 'Participante',
    status: VALID_PARTICIPANT_STATUSES.has(participant.status) ? participant.status : 'pendente',
    updatedAt: timestampValue,
  };

  const email = clampString(participant.email, FIRESTORE_LIMITS.EMAIL_MAX);
  if (email) payload.email = email;

  const ludopediaUser = clampString(participant.ludopediaUser, FIRESTORE_LIMITS.LUDOPEDIA_USER_MAX);
  if (ludopediaUser) payload.ludopediaUser = ludopediaUser;

  const avatarUrl = clampString(participant.avatarUrl, FIRESTORE_LIMITS.URL_MAX);
  if (avatarUrl) payload.avatarUrl = avatarUrl;

  return payload;
}

export function buildSessionGamePayload<T>(
  game: Omit<CandidateGame, 'id' | 'createdAt'>,
  timestampValue: T,
): Record<string, unknown> {
  const minPlayers = Math.min(99, Math.max(1, Math.round(Number(game.qt_jogadores_min) || 2)));
  const maxPlayers = Math.min(99, Math.max(minPlayers, Math.round(Number(game.qt_jogadores_max) || 4)));
  const playTime = Math.min(1440, Math.max(0, Math.round(Number(game.vl_tempo_jogo) || 60)));

  const payload: Record<string, unknown> = {
    sessionId: clampString(game.sessionId, FIRESTORE_LIMITS.ID_MAX),
    id_jogo: Math.max(1, Math.round(Number(game.id_jogo) || 1)),
    nm_jogo: clampString(game.nm_jogo, FIRESTORE_LIMITS.GAME_TITLE_MAX) || 'Jogo de Tabuleiro',
    thumb: clampString(game.thumb, FIRESTORE_LIMITS.URL_MAX),
    link: clampString(game.link, FIRESTORE_LIMITS.URL_MAX),
    addedByUserId: clampString(game.addedByUserId, FIRESTORE_LIMITS.ID_MAX),
    addedByName: clampString(game.addedByName, FIRESTORE_LIMITS.NAME_MAX) || 'Jogador',
    source: game.source === 'colecao' ? 'colecao' : 'busca',
    qt_jogadores_min: minPlayers,
    qt_jogadores_max: maxPlayers,
    vl_tempo_jogo: playTime,
    createdAt: timestampValue,
  };

  if (typeof game.voteScore === 'number' && Number.isFinite(game.voteScore)) {
    payload.voteScore = Math.round(game.voteScore);
  }

  return payload;
}

export function buildGameVotePayload<T>(
  vote: Omit<GameVote, 'id' | 'updatedAt'>,
  timestampValue: T,
): Record<string, unknown> {
  return {
    sessionId: clampString(vote.sessionId, FIRESTORE_LIMITS.ID_MAX),
    gameId: clampString(vote.gameId, FIRESTORE_LIMITS.ID_MAX),
    userId: clampString(vote.userId, FIRESTORE_LIMITS.ID_MAX),
    userName: clampString(vote.userName, FIRESTORE_LIMITS.NAME_MAX) || 'Jogador',
    vote: VALID_VOTE_TYPES.has(vote.vote) ? vote.vote : 'joga_se_der',
    updatedAt: timestampValue,
  };
}

export function buildNotificationPayload<T>(
  notif: Omit<SessionNotification, 'id' | 'createdAt'>,
  timestampValue: T,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    sessionId: clampString(notif.sessionId, FIRESTORE_LIMITS.ID_MAX),
    recipientName: clampString(notif.recipientName, FIRESTORE_LIMITS.NAME_MAX) || 'Participantes',
    title: clampString(notif.title, FIRESTORE_LIMITS.NOTIF_TITLE_MAX) || 'Atualização',
    message: clampString(notif.message, FIRESTORE_LIMITS.NOTIF_MESSAGE_MAX) || 'Nova atividade na sessão.',
    type: VALID_NOTIF_TYPES.has(notif.type) ? notif.type : 'lembrete',
    read: Boolean(notif.read),
    createdAt: timestampValue,
  };

  const recipientEmail = clampString(notif.recipientEmail, FIRESTORE_LIMITS.EMAIL_MAX);
  if (recipientEmail) payload.recipientEmail = recipientEmail;

  return payload;
}

export function buildMatchRecordPayload<T>(
  match: Omit<MatchRecord, 'id' | 'createdAt'>,
  hostId: string,
  memberIds: string[],
  timestampValue: T,
): Record<string, unknown> {
  const safeScores: PlayerScore[] = (match.scores || [])
    .slice(0, FIRESTORE_LIMITS.MAX_SCORES)
    .map(s => ({
      playerId: clampString(s.playerId, FIRESTORE_LIMITS.ID_MAX) || 'player',
      playerName: clampString(s.playerName, FIRESTORE_LIMITS.NAME_MAX) || 'Jogador',
      score: Number.isFinite(Number(s.score)) ? Number(s.score) : 0,
      isWinner: Boolean(s.isWinner),
    }));

  const payload: Record<string, unknown> = {
    sessionId: clampString(match.sessionId, FIRESTORE_LIMITS.ID_MAX),
    hostId: clampString(hostId, FIRESTORE_LIMITS.ID_MAX),
    memberIds: sanitizeMemberIds(memberIds, hostId),
    gameId: Math.max(1, Math.round(Number(match.gameId) || 1)),
    gameTitle: clampString(match.gameTitle, FIRESTORE_LIMITS.GAME_TITLE_MAX) || 'Jogo de Tabuleiro',
    playedAt: isValidDateStr(match.playedAt) ? match.playedAt : new Date().toISOString().slice(0, 10),
    winnerName: clampString(match.winnerName, FIRESTORE_LIMITS.NAME_MAX) || 'Vencedor',
    durationMinutes: Math.min(1440, Math.max(1, Math.round(Number(match.durationMinutes) || 60))),
    scores: safeScores,
    createdAt: timestampValue,
  };

  const winnerId = clampString(match.winnerId, FIRESTORE_LIMITS.ID_MAX);
  if (winnerId) payload.winnerId = winnerId;

  const notes = clampString(match.notes, FIRESTORE_LIMITS.NOTES_MAX);
  if (notes) payload.notes = notes;

  return payload;
}

export function buildUserProfilePayload<T>(
  profile: {
    userId: string;
    displayName: string;
    email: string;
    ludopediaUser?: string;
    avatarUrl?: string;
  },
  timestampValue: T,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    userId: clampString(profile.userId, FIRESTORE_LIMITS.ID_MAX),
    displayName: clampString(profile.displayName, FIRESTORE_LIMITS.NAME_MAX) || 'Jogador',
    email: clampString(profile.email, FIRESTORE_LIMITS.EMAIL_MAX),
    updatedAt: timestampValue,
  };

  const ludopediaUser = clampString(profile.ludopediaUser, FIRESTORE_LIMITS.LUDOPEDIA_USER_MAX);
  if (ludopediaUser) payload.ludopediaUser = ludopediaUser;

  const avatarUrl = clampString(profile.avatarUrl, FIRESTORE_LIMITS.URL_MAX);
  if (avatarUrl) payload.avatarUrl = avatarUrl;

  return payload;
}
