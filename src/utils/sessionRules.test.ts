import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateGameScore,
  rankCandidateGames,
  getParticipantStats,
  getSmartGameSuggestions,
  formatTimeCountdown,
  calculateLeaderboard,
} from './sessionRules.ts';
import type { CandidateGame, GameVote, SessionParticipant, MatchRecord } from '../types/index.ts';

test('calculateGameScore correctly assigns weights to votes', () => {
  const votes: GameVote[] = [
    { id: '1', sessionId: 's1', gameId: 'g1', userId: 'u1', userName: 'Lucas', vote: 'quer_muito', updatedAt: '' },
    { id: '2', sessionId: 's1', gameId: 'g1', userId: 'u2', userName: 'Ana', vote: 'quer_muito', updatedAt: '' },
    { id: '3', sessionId: 's1', gameId: 'g1', userId: 'u3', userName: 'Carlos', vote: 'joga_se_der', updatedAt: '' },
    { id: '4', sessionId: 's1', gameId: 'g1', userId: 'u4', userName: 'Beatriz', vote: 'passo', updatedAt: '' },
  ];

  const score = calculateGameScore('g1', votes);
  // 3 + 3 + 1 + 0 = 7
  assert.equal(score.totalScore, 7);
  assert.equal(score.querMuitoCount, 2);
  assert.equal(score.jogaSeDerCount, 1);
  assert.equal(score.passoCount, 1);
  assert.equal(score.totalVoters, 4);
});

test('rankCandidateGames sorts games by score descending', () => {
  const games: CandidateGame[] = [
    {
      id: 'g1',
      sessionId: 's1',
      id_jogo: 397,
      nm_jogo: 'Catan',
      thumb: '',
      link: '',
      addedByUserId: 'u1',
      addedByName: 'Lucas',
      source: 'busca',
      qt_jogadores_min: 3,
      qt_jogadores_max: 4,
      vl_tempo_jogo: 90,
      createdAt: '',
    },
    {
      id: 'g2',
      sessionId: 's1',
      id_jogo: 404,
      nm_jogo: 'Terra Mystica',
      thumb: '',
      link: '',
      addedByUserId: 'u2',
      addedByName: 'Ana',
      source: 'colecao',
      qt_jogadores_min: 2,
      qt_jogadores_max: 5,
      vl_tempo_jogo: 120,
      createdAt: '',
    },
  ];

  const votes: GameVote[] = [
    { id: '1', sessionId: 's1', gameId: 'g2', userId: 'u1', userName: 'Lucas', vote: 'quer_muito', updatedAt: '' },
    { id: '2', sessionId: 's1', gameId: 'g2', userId: 'u2', userName: 'Ana', vote: 'quer_muito', updatedAt: '' },
    { id: '3', sessionId: 's1', gameId: 'g1', userId: 'u1', userName: 'Lucas', vote: 'joga_se_der', updatedAt: '' },
  ];

  const ranked = rankCandidateGames(games, votes);
  assert.equal(ranked[0].id, 'g2');
  assert.equal(ranked[0].stats.totalScore, 6);
  assert.equal(ranked[1].id, 'g1');
  assert.equal(ranked[1].stats.totalScore, 1);
});

test('getParticipantStats groups attendees correctly', () => {
  const participants: SessionParticipant[] = [
    { id: 'p1', sessionId: 's1', userId: 'u1', name: 'Lucas', status: 'confirmado', updatedAt: '' },
    { id: 'p2', sessionId: 's1', userId: 'u2', name: 'Ana', status: 'confirmado', updatedAt: '' },
    { id: 'p3', sessionId: 's1', userId: 'u3', name: 'Pedro', status: 'pendente', updatedAt: '' },
    { id: 'p4', sessionId: 's1', userId: 'u4', name: 'Mariana', status: 'recusado', updatedAt: '' },
  ];

  const stats = getParticipantStats(participants);
  assert.equal(stats.total, 4);
  assert.equal(stats.confirmed, 2);
  assert.equal(stats.pending, 1);
  assert.equal(stats.declined, 1);
});

test('getSmartGameSuggestions favors games matching player count', () => {
  const games: CandidateGame[] = [
    {
      id: 'g-catan',
      sessionId: 's1',
      id_jogo: 397,
      nm_jogo: 'Catan',
      thumb: '',
      link: '',
      addedByUserId: 'u1',
      addedByName: 'Lucas',
      source: 'busca',
      qt_jogadores_min: 3,
      qt_jogadores_max: 4,
      vl_tempo_jogo: 75,
      createdAt: '',
    },
    {
      id: 'g-7wonders-duel',
      sessionId: 's1',
      id_jogo: 100,
      nm_jogo: '7 Wonders Duel',
      thumb: '',
      link: '',
      addedByUserId: 'u2',
      addedByName: 'Ana',
      source: 'colecao',
      qt_jogadores_min: 2,
      qt_jogadores_max: 2,
      vl_tempo_jogo: 30,
      createdAt: '',
    },
  ];

  // If 4 confirmed players, Catan fits (3-4) while 7 Wonders Duel does not (2 max)
  const suggestions = getSmartGameSuggestions(games, 4, 120);
  assert.equal(suggestions[0].game.id, 'g-catan');
  assert.equal(suggestions[0].fitsPlayerCount, true);
  assert.equal(suggestions[1].game.id, 'g-7wonders-duel');
  assert.equal(suggestions[1].fitsPlayerCount, false);
});

test('calculateLeaderboard aggregates points and wins per player', () => {
  const matches: MatchRecord[] = [
    {
      id: 'm1',
      sessionId: 's1',
      gameId: 397,
      gameTitle: 'Catan',
      playedAt: '2026-10-10',
      winnerName: 'Lucas',
      durationMinutes: 80,
      scores: [
        { playerId: 'u1', playerName: 'Lucas', score: 10, isWinner: true },
        { playerId: 'u2', playerName: 'Ana', score: 8, isWinner: false },
      ],
      createdAt: '',
    },
    {
      id: 'm2',
      sessionId: 's1',
      gameId: 404,
      gameTitle: 'Terra Mystica',
      playedAt: '2026-10-12',
      winnerName: 'Ana',
      durationMinutes: 120,
      scores: [
        { playerId: 'u1', playerName: 'Lucas', score: 95, isWinner: false },
        { playerId: 'u2', playerName: 'Ana', score: 110, isWinner: true },
      ],
      createdAt: '',
    },
  ];

  const leaderboard = calculateLeaderboard(matches);
  assert.equal(leaderboard.length, 2);
  // Both have 1 win, 2 matches played, 50% winRate
  assert.equal(leaderboard[0].matchesPlayed, 2);
  assert.equal(leaderboard[0].wins, 1);
  assert.equal(leaderboard[0].winRate, 50);
});

test('formatTimeCountdown formats dates and relative time', () => {
  const today = new Date('2026-10-15T12:00:00');
  const resToday = formatTimeCountdown('2026-10-15', '19:00', today);
  assert.equal(resToday.isToday, true);

  const resPast = formatTimeCountdown('2026-10-01', '10:00', today);
  assert.equal(resPast.isPast, true);
});
