import React, { useState } from 'react';
import { useSessions } from '../context/SessionContext.tsx';
import type { PlayerScore } from '../types/index.ts';
import { X, Trophy, Clock, Calendar, CheckCircle } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  sessionId: string;
}

export const RecordMatchModal: React.FC<Props> = ({ isOpen, onClose, sessionId }) => {
  const { candidateGames, participants, recordMatch } = useSessions();
  const [selectedGameId, setSelectedGameId] = useState<number>(
    candidateGames.length > 0 ? candidateGames[0].id_jogo : 397
  );
  const [playedAt, setPlayedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [notes, setNotes] = useState('');
  const [winnerName, setWinnerName] = useState(
    participants.length > 0 ? participants[0].name : ''
  );

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Participant scores
  const [playerScores, setPlayerScores] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    participants.forEach(p => {
      initial[p.name] = 0;
    });
    return initial;
  });

  if (!isOpen) return null;

  const handleScoreChange = (name: string, score: number) => {
    setPlayerScores(prev => ({ ...prev, [name]: score }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const game = candidateGames.find(g => g.id_jogo === selectedGameId);
    const gameTitle = game ? game.nm_jogo : 'Jogo de Tabuleiro';
    const winnerParticipant = participants.find(p => p.name === winnerName);

    const scoresList: PlayerScore[] = participants.map(p => ({
      playerId: p.userId,
      playerName: p.name,
      score: playerScores[p.name] || 0,
      isWinner: p.name === winnerName,
    }));

    try {
      setIsSubmitting(true);
      await recordMatch(sessionId, {
        sessionId,
        gameId: selectedGameId,
        gameTitle,
        playedAt,
        winnerId: winnerParticipant?.userId,
        winnerName: winnerName || participants[0]?.name || 'Vencedor',
        durationMinutes,
        notes: notes.trim() || undefined,
        scores: scoresList,
      });
      onClose();
    } catch (err) {
      console.error('Failed to record match:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-lg p-6 shadow-2xl text-zinc-100 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-zinc-800">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-amber-500/10 text-amber-400 rounded-xl">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Registrar Partida & Placar</h2>
              <p className="text-xs text-zinc-400">Grave os pontos, vencedor e alimente o ranking dos amigos</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="p-2 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300 mb-1">
              Jogo Disputado *
            </label>
            <select
              value={selectedGameId}
              onChange={e => setSelectedGameId(parseInt(e.target.value, 10))}
              className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
            >
              {candidateGames.map(g => (
                <option key={g.id_jogo} value={g.id_jogo}>
                  {g.nm_jogo} ({g.vl_tempo_jogo} min)
                </option>
              ))}
              {candidateGames.length === 0 && (
                <option value={397}>Catan (Jogo Padrão)</option>
              )}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300 mb-1">
                Data da Partida
              </label>
              <div className="relative">
                <Calendar className="absolute left-3 top-2.5 w-4 h-4 text-zinc-500" />
                <input
                  type="date"
                  value={playedAt}
                  onChange={e => setPlayedAt(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-zinc-800 border border-zinc-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300 mb-1">
                Duração (minutos)
              </label>
              <div className="relative">
                <Clock className="absolute left-3 top-2.5 w-4 h-4 text-zinc-500" />
                <input
                  type="number"
                  min={5}
                  max={600}
                  value={durationMinutes}
                  onChange={e => setDurationMinutes(parseInt(e.target.value, 10) || 60)}
                  className="w-full pl-9 pr-3 py-2 bg-zinc-800 border border-zinc-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300 mb-1">
              Grande Vencedor 🏆
            </label>
            <select
              value={winnerName}
              onChange={e => setWinnerName(e.target.value)}
              className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-xl text-sm text-amber-300 font-semibold focus:outline-none focus:border-amber-500"
            >
              {participants.map(p => (
                <option key={p.id} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300 mb-1.5">
              Pontuação dos Jogadores
            </label>
            <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
              {participants.map(p => (
                <div
                  key={p.id}
                  className="flex items-center justify-between p-2.5 bg-zinc-800/60 rounded-xl border border-zinc-750"
                >
                  <span className="text-sm font-medium text-white flex items-center gap-1.5">
                    {p.name === winnerName && <Trophy className="w-4 h-4 text-amber-400" />}
                    {p.name}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-zinc-400">Pontos:</span>
                    <input
                      type="number"
                      value={playerScores[p.name] ?? 0}
                      onChange={e => handleScoreChange(p.name, parseInt(e.target.value, 10) || 0)}
                      className="w-20 px-2.5 py-1 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-right text-white font-mono focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300 mb-1">
              Observações ou Momentos Marcantes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="ex: Jogada histórica com 3 pontos no último turno!"
              className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="pt-4 border-t border-zinc-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm text-zinc-300 hover:bg-zinc-800 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-2 px-5 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-zinc-950 font-bold rounded-xl text-sm transition shadow-lg shadow-amber-500/20"
            >
              <CheckCircle className="w-4 h-4" /> {isSubmitting ? 'Salvando...' : 'Salvar Partida'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
