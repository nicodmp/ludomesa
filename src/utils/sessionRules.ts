import type { CandidateGame, GameVote, MatchRecord, ParticipantStatus, SessionParticipant, VoteType } from '../types/index.ts';

export const VOTE_WEIGHTS: Record<VoteType, number> = {
  quer_muito: 3,
  joga_se_der: 1,
  passo: 0,
};

export const VOTE_LABELS: Record<VoteType, { label: string; short: string; color: string }> = {
  quer_muito: { label: 'Quero Muito!', short: 'Muito Afim', color: 'bg-emerald-500 text-white' },
  joga_se_der: { label: 'Jogo se der', short: 'Topo', color: 'bg-amber-500 text-white' },
  passo: { label: 'Passo esta', short: 'Passo', color: 'bg-zinc-500 text-white' },
};

/**
 * Calculates aggregated score and individual breakdown for a game
 */
export function calculateGameScore(gameId: string, votes: GameVote[]): {
  totalScore: number;
  querMuitoCount: number;
  jogaSeDerCount: number;
  passoCount: number;
  totalVoters: number;
} {
  const gameVotes = votes.filter(v => v.gameId === gameId);
  let totalScore = 0;
  let querMuitoCount = 0;
  let jogaSeDerCount = 0;
  let passoCount = 0;

  for (const v of gameVotes) {
    totalScore += VOTE_WEIGHTS[v.vote] ?? 0;
    if (v.vote === 'quer_muito') querMuitoCount++;
    else if (v.vote === 'joga_se_der') jogaSeDerCount++;
    else if (v.vote === 'passo') passoCount++;
  }

  return {
    totalScore,
    querMuitoCount,
    jogaSeDerCount,
    passoCount,
    totalVoters: gameVotes.length,
  };
}

/**
 * Ranks candidate games by total votes score (descending), then by number of 'quer_muito', then by name
 */
export function rankCandidateGames(games: CandidateGame[], votes: GameVote[]): Array<CandidateGame & { stats: ReturnType<typeof calculateGameScore> }> {
  return games
    .map(game => ({
      ...game,
      stats: calculateGameScore(game.id, votes),
    }))
    .sort((a, b) => {
      if (b.stats.totalScore !== a.stats.totalScore) {
        return b.stats.totalScore - a.stats.totalScore;
      }
      if (b.stats.querMuitoCount !== a.stats.querMuitoCount) {
        return b.stats.querMuitoCount - a.stats.querMuitoCount;
      }
      return a.nm_jogo.localeCompare(b.nm_jogo);
    });
}

/**
 * Aggregates statistics of participants in a session
 */
export function getParticipantStats(participants: SessionParticipant[]): {
  total: number;
  confirmed: number;
  pending: number;
  declined: number;
  confirmedList: SessionParticipant[];
  pendingList: SessionParticipant[];
  declinedList: SessionParticipant[];
} {
  const confirmedList = participants.filter(p => p.status === 'confirmado');
  const pendingList = participants.filter(p => p.status === 'pendente');
  const declinedList = participants.filter(p => p.status === 'recusado');

  return {
    total: participants.length,
    confirmed: confirmedList.length,
    pending: pendingList.length,
    declined: declinedList.length,
    confirmedList,
    pendingList,
    declinedList,
  };
}

export interface GameSuggestion {
  game: CandidateGame;
  suitabilityScore: number;
  matchReasons: string[];
  fitsPlayerCount: boolean;
  fitsTime: boolean;
}

/**
 * Evaluates games based on the confirmed participants count and preferences
 */
export function getSmartGameSuggestions(
  games: CandidateGame[],
  confirmedPlayersCount: number,
  maxAvailableMinutes: number = 180,
  votes: GameVote[] = []
): GameSuggestion[] {
  const effectiveCount = Math.max(1, confirmedPlayersCount);

  return games.map(game => {
    let score = 0;
    const matchReasons: string[] = [];

    const min = game.qt_jogadores_min || 1;
    const max = game.qt_jogadores_max || 99;
    const duration = game.vl_tempo_jogo || 60;

    const fitsPlayerCount = effectiveCount >= min && effectiveCount <= max;
    const fitsTime = duration <= maxAvailableMinutes;

    if (fitsPlayerCount) {
      score += 50;
      matchReasons.push(`Perfeito para ${effectiveCount} jogadores (suporta de ${min} a ${max})`);
    } else if (effectiveCount < min) {
      score -= 30;
      matchReasons.push(`Faltam ${min - effectiveCount} jogadores (mínimo ${min})`);
    } else {
      score -= 30;
      matchReasons.push(`Excede o limite de ${max} jogadores para a mesa`);
    }

    if (fitsTime) {
      score += 20;
      matchReasons.push(`Tempo estimado (${duration} min) cabe no horário previsto`);
    } else {
      score -= 10;
      matchReasons.push(`Partida longa (${duration} min)`);
    }

    // Add voting popularity bonus
    const voteStats = calculateGameScore(game.id, votes);
    if (voteStats.totalScore > 0) {
      score += voteStats.totalScore * 5;
      matchReasons.push(`${voteStats.totalScore} pts em votos da galera`);
    }

    return {
      game,
      suitabilityScore: Math.max(0, score),
      matchReasons,
      fitsPlayerCount,
      fitsTime,
    };
  }).sort((a, b) => b.suitabilityScore - a.suitabilityScore);
}

/**
 * Calculates friendly human countdown to session
 */
export function formatTimeCountdown(dateStr: string, timeStr: string, now: Date = new Date()): {
  text: string;
  isPast: boolean;
  isToday: boolean;
  isSoon: boolean;
} {
  const target = new Date(`${dateStr}T${timeStr}:00`);
  if (isNaN(target.getTime())) {
    return { text: 'Data a definir', isPast: false, isToday: false, isSoon: false };
  }

  const diffMs = target.getTime() - now.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));

  const isToday = now.toISOString().slice(0, 10) === dateStr;
  const isPast = diffMs < 0;
  const isSoon = !isPast && diffHours <= 48;

  if (isPast) {
    return { text: 'Sessão já realizada', isPast: true, isToday, isSoon: false };
  }
  if (diffHours < 1) {
    const mins = Math.max(1, Math.floor(diffMs / (1000 * 60)));
    return { text: `Começa em ${mins} minutos!`, isPast: false, isToday: true, isSoon: true };
  }
  if (isToday) {
    return { text: `Hoje às ${timeStr}`, isPast: false, isToday: true, isSoon: true };
  }
  if (diffDays === 1) {
    return { text: `Amanhã às ${timeStr}`, isPast: false, isToday: false, isSoon: true };
  }
  return { text: `Em ${diffDays} dias`, isPast: false, isToday: false, isSoon: false };
}

/**
 * Aggregates match leaderboard from score history
 */
export function calculateLeaderboard(matches: MatchRecord[]): Array<{
  playerName: string;
  matchesPlayed: number;
  wins: number;
  winRate: number;
  totalPoints: number;
}> {
  const playerMap = new Map<string, { matchesPlayed: number; wins: number; totalPoints: number }>();

  for (const match of matches) {
    for (const score of match.scores) {
      const current = playerMap.get(score.playerName) || { matchesPlayed: 0, wins: 0, totalPoints: 0 };
      current.matchesPlayed += 1;
      current.totalPoints += score.score;
      if (score.isWinner || match.winnerName === score.playerName) {
        current.wins += 1;
      }
      playerMap.set(score.playerName, current);
    }
  }

  return Array.from(playerMap.entries())
    .map(([playerName, stats]) => ({
      playerName,
      matchesPlayed: stats.matchesPlayed,
      wins: stats.wins,
      winRate: stats.matchesPlayed > 0 ? Math.round((stats.wins / stats.matchesPlayed) * 100) : 0,
      totalPoints: stats.totalPoints,
    }))
    .sort((a, b) => {
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.winRate !== a.winRate) return b.winRate - a.winRate;
      return b.totalPoints - a.totalPoints;
    });
}
