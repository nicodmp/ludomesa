import type {
  CandidateGame,
  GameSession,
  GameVote,
  LudopediaGame,
  MatchRecord,
  ParticipantStatus,
  SessionNotification,
  SessionParticipant,
  VoteType,
} from '../types/index.ts';
import { buildApiUrl } from '../lib/apiConfig.ts';

export class SessionApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'SessionApiError';
    this.status = status;
    this.code = code;
  }
}

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(buildApiUrl(path), {
    credentials: 'include',
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });

  const payload = (await res.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
  };

  if (!res.ok) {
    throw new SessionApiError(
      payload.error || 'Erro ao comunicar com o servidor da LudoMesa.',
      res.status,
      payload.code,
    );
  }

  return payload as T;
}

export async function fetchCloudSessions(): Promise<GameSession[]> {
  const data = await apiRequest<{ sessions: GameSession[] }>('/api/sessions');
  return data.sessions || [];
}

export async function fetchCloudSessionDetails(sessionId: string): Promise<{
  session: GameSession;
  participants: SessionParticipant[];
  games: CandidateGame[];
  votes: GameVote[];
  notifications: SessionNotification[];
}> {
  return apiRequest(`/api/sessions/${encodeURIComponent(sessionId)}`);
}

export async function createCloudSession(
  data: Omit<GameSession, 'id' | 'hostId' | 'hostName' | 'createdAt' | 'updatedAt'>,
): Promise<{
  session: GameSession;
  participant: SessionParticipant;
  notification: SessionNotification;
}> {
  return apiRequest('/api/sessions', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function migrateLocalSessionsToCloud(payload: {
  sessions: GameSession[];
  participantsMap: Record<string, SessionParticipant[]>;
  gamesMap: Record<string, CandidateGame[]>;
  votesMap: Record<string, GameVote[]>;
  notificationsMap: Record<string, SessionNotification[]>;
  matches: MatchRecord[];
}): Promise<{ migratedIds: string[] }> {
  return apiRequest('/api/sessions/migrate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCloudSession(sessionId: string, data: Partial<GameSession>): Promise<void> {
  await apiRequest(`/api/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export async function deleteCloudSession(sessionId: string): Promise<void> {
  await apiRequest(`/api/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
  });
}

export async function joinCloudSession(sessionId: string): Promise<{ ok: boolean; alreadyMember: boolean }> {
  return apiRequest(`/api/sessions/${encodeURIComponent(sessionId)}/join`, {
    method: 'POST',
  });
}

export async function addCloudParticipant(
  sessionId: string,
  participant: { name: string; email?: string; ludopediaUser?: string },
): Promise<SessionParticipant> {
  const data = await apiRequest<{ participant: SessionParticipant }>(
    `/api/sessions/${encodeURIComponent(sessionId)}/participants`,
    {
      method: 'POST',
      body: JSON.stringify(participant),
    },
  );
  return data.participant;
}

export async function updateCloudParticipantStatus(
  sessionId: string,
  participantId: string,
  status: ParticipantStatus,
): Promise<void> {
  await apiRequest(
    `/api/sessions/${encodeURIComponent(sessionId)}/participants/${encodeURIComponent(participantId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    },
  );
}

export async function removeCloudParticipant(sessionId: string, participantId: string): Promise<void> {
  await apiRequest(
    `/api/sessions/${encodeURIComponent(sessionId)}/participants/${encodeURIComponent(participantId)}`,
    {
      method: 'DELETE',
    },
  );
}

export async function addCloudGameToSession(
  sessionId: string,
  game: LudopediaGame,
  source: 'busca' | 'colecao',
): Promise<CandidateGame> {
  const data = await apiRequest<{ game: CandidateGame }>(
    `/api/sessions/${encodeURIComponent(sessionId)}/games`,
    {
      method: 'POST',
      body: JSON.stringify({
        id_jogo: game.id_jogo,
        nm_jogo: game.nm_jogo,
        thumb: game.thumb,
        link: game.link,
        source,
        qt_jogadores_min: game.qt_jogadores_min || 2,
        qt_jogadores_max: game.qt_jogadores_max || 4,
        vl_tempo_jogo: game.vl_tempo_jogo || 60,
      }),
    },
  );
  return data.game;
}

export async function removeCloudGameFromSession(sessionId: string, gameId: string): Promise<void> {
  await apiRequest(
    `/api/sessions/${encodeURIComponent(sessionId)}/games/${encodeURIComponent(gameId)}`,
    {
      method: 'DELETE',
    },
  );
}

export async function castCloudVote(
  sessionId: string,
  gameId: string,
  vote: VoteType,
): Promise<GameVote> {
  const data = await apiRequest<{ vote: GameVote }>(
    `/api/sessions/${encodeURIComponent(sessionId)}/votes/${encodeURIComponent(gameId)}`,
    {
      method: 'PUT',
      body: JSON.stringify({ vote }),
    },
  );
  return data.vote;
}

export async function sendCloudNotification(
  sessionId: string,
  notification: {
    title: string;
    message: string;
    type?: SessionNotification['type'];
    recipientName?: string;
    recipientEmail?: string;
  },
): Promise<SessionNotification> {
  const data = await apiRequest<{ notification: SessionNotification }>(
    `/api/sessions/${encodeURIComponent(sessionId)}/notifications`,
    {
      method: 'POST',
      body: JSON.stringify(notification),
    },
  );
  return data.notification;
}

export async function fetchCloudMatches(): Promise<MatchRecord[]> {
  const data = await apiRequest<{ matches: MatchRecord[] }>('/api/matches');
  return data.matches || [];
}

export async function recordCloudMatch(
  matchData: Omit<MatchRecord, 'id' | 'createdAt'>,
): Promise<MatchRecord> {
  const data = await apiRequest<{ match: MatchRecord }>('/api/matches', {
    method: 'POST',
    body: JSON.stringify(matchData),
  });
  return data.match;
}
