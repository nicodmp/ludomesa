export type ParticipantStatus = 'confirmado' | 'pendente' | 'recusado';
export type SessionStatus = 'agendada' | 'confirmada' | 'em_andamento' | 'concluida' | 'cancelada';
export type VoteType = 'quer_muito' | 'joga_se_der' | 'passo';

export interface LudopediaGame {
  id_jogo: number;
  nm_jogo: string;
  nm_original?: string;
  thumb: string;
  link: string;
  tp_jogo?: 'b' | 'e';
  ano_publicacao?: number;
  qt_jogadores_min: number;
  qt_jogadores_max: number;
  vl_tempo_jogo: number;
  idade_minima?: number;
  rank?: number;
  vl_nota?: number;
  descricao?: string;
  mecanicas?: Array<{ id_mecanica: number; nm_mecanica: string }>;
  categorias?: Array<{ id_categoria: number; nm_categoria: string }>;
}

export interface LudopediaCollectionItem {
  id_usuario_jogo?: number;
  id_jogo: number;
  nm_jogo: string;
  thumb: string;
  link: string;
  fl_tem?: number;
  fl_favorito?: number;
  fl_quer?: number;
  fl_teve?: number;
  fl_jogou?: number;
  vl_nota?: number;
  qt_partidas?: number;
}

export interface GameSession {
  id: string;
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  location: string;
  hostId: string;
  hostName: string;
  maxPlayers: number;
  status: SessionStatus;
  selectedGameId?: string | null;
  memberIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SessionParticipant {
  id: string;
  sessionId: string;
  userId: string;
  name: string;
  email?: string;
  ludopediaUser?: string;
  status: ParticipantStatus;
  avatarUrl?: string;
  updatedAt: string;
}

export interface CandidateGame {
  id: string;
  sessionId: string;
  id_jogo: number;
  nm_jogo: string;
  thumb: string;
  link: string;
  addedByUserId: string;
  addedByName: string;
  source: 'busca' | 'colecao';
  qt_jogadores_min: number;
  qt_jogadores_max: number;
  vl_tempo_jogo: number;
  voteScore?: number;
  createdAt: string;
}

export interface GameVote {
  id: string;
  sessionId: string;
  gameId: string;
  userId: string;
  userName: string;
  vote: VoteType;
  updatedAt: string;
}

export interface SessionNotification {
  id: string;
  sessionId: string;
  recipientEmail?: string;
  recipientName: string;
  title: string;
  message: string;
  type: 'convite' | 'lembrete' | 'votacao' | 'confirmacao';
  read: boolean;
  createdAt: string;
}

export interface PlayerScore {
  playerId: string;
  playerName: string;
  score: number;
  isWinner: boolean;
}

export interface MatchRecord {
  id: string;
  sessionId: string;
  hostId?: string;
  memberIds?: string[];
  gameId: number;
  gameTitle: string;
  playedAt: string;
  winnerId?: string;
  winnerName: string;
  durationMinutes: number;
  notes?: string;
  scores: PlayerScore[];
  createdAt: string;
}

export interface UserProfile {
  id: string;
  displayName: string;
  email: string;
  ludopediaUser?: string;
  avatarUrl?: string;
}

export interface LudopediaConfig {
  hasAppKey: boolean;
  userId?: number;
  username?: string;
  avatarUrl?: string;
  isConnected: boolean;
  configured: boolean;
}
