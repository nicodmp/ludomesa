import React, { useState } from 'react';
import { useSessions } from '../context/SessionContext.tsx';
import { getSmartGameSuggestions, getParticipantStats } from '../utils/sessionRules.ts';
import {
  Sparkles,
  Users,
  Clock,
  CheckCircle,
  Plus,
  Trophy,
} from 'lucide-react';

interface Props {
  onAddGameClick: () => void;
}

export const SmartSuggestionsTab: React.FC<Props> = ({ onAddGameClick }) => {
  const { activeSession, participants, candidateGames, votes, selectWinningGame } = useSessions();
  const [maxTimeFilter, setMaxTimeFilter] = useState<number>(120);

  if (!activeSession) return null;

  const stats = getParticipantStats(participants);
  const confirmedCount = stats.confirmed > 0 ? stats.confirmed : 1;

  // Run smart suggestion algorithm on real candidate games added to the session
  const candidateSuggestions = getSmartGameSuggestions(
    candidateGames,
    confirmedCount,
    maxTimeFilter,
    votes
  );

  return (
    <div className="space-y-6">
      {/* Smart Match Banner */}
      <div className="p-5 bg-gradient-to-r from-amber-500/10 via-zinc-900 to-zinc-900 border border-amber-500/30 rounded-3xl space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 bg-amber-500 text-zinc-950 rounded-2xl shadow-lg shadow-amber-500/30">
              <Sparkles className="w-6 h-6 stroke-[2.5]" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white">
                Sugestões Inteligentes para a Mesa
              </h2>
              <p className="text-xs text-zinc-300">
                Calculadas com base nos <strong className="text-amber-400">{confirmedCount} jogadores confirmados</strong> e nas fichas técnicas da Ludopedia.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-zinc-400 font-medium">Tempo Máx:</span>
            <select
              value={maxTimeFilter}
              onChange={e => setMaxTimeFilter(parseInt(e.target.value, 10))}
              aria-label="Filtro de tempo máximo de jogo"
              className="bg-zinc-800 border border-zinc-700 text-xs text-white rounded-xl px-3 py-1.5 focus:outline-none focus:border-amber-500"
            >
              <option value={45}>Até 45 min (Rápidos)</option>
              <option value={90}>Até 90 min (Médios)</option>
              <option value={150}>Até 150 min (Euros / Longos)</option>
              <option value={300}>Sem limite de tempo</option>
            </select>
          </div>
        </div>
      </div>

      {/* Suggested Candidate Games */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-500" />
            Classificação de Compatibilidade para a Mesa
          </h3>
          <button
            onClick={onAddGameClick}
            className="text-xs font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Adicionar Jogos da Ludopedia
          </button>
        </div>

        {candidateSuggestions.length === 0 ? (
          <div className="p-12 text-center bg-zinc-900 border border-zinc-800 rounded-3xl space-y-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-zinc-800 flex items-center justify-center text-zinc-500">
              <Sparkles className="w-6 h-6" />
            </div>
            <h4 className="text-base font-bold text-white">Nenhum jogo adicionado à sessão</h4>
            <p className="text-xs text-zinc-400 max-w-sm mx-auto">
              Adicione jogos através da busca geral ou da sua coleção na Ludopedia para ver as recomendações de compatibilidade.
            </p>
            <button
              onClick={onAddGameClick}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs rounded-xl transition inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Buscar na Ludopedia
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {candidateSuggestions.map(item => {
              const { game, suitabilityScore, matchReasons, fitsPlayerCount } = item;
              const isSelected = activeSession.selectedGameId === game.id;

              return (
                <div
                  key={game.id}
                  className={`p-4 rounded-2xl border transition flex flex-col justify-between ${
                    isSelected
                      ? 'bg-amber-500/10 border-amber-500 ring-1 ring-amber-500/40 shadow-xl'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-200'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-zinc-800 text-amber-400 border border-zinc-700">
                        Índice de Compatibilidade: {suitabilityScore}%
                      </span>
                      {fitsPlayerCount && (
                        <span className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                          <CheckCircle className="w-3.5 h-3.5" /> Compatível ({confirmedCount} jog.)
                        </span>
                      )}
                    </div>

                    <div className="flex gap-3 items-center">
                      <img
                        src={game.thumb || 'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?w=80&h=80&fit=crop'}
                        alt={game.nm_jogo}
                        className="w-16 h-16 object-cover rounded-xl bg-zinc-950 border border-zinc-700 flex-shrink-0"
                        onError={e => {
                          (e.target as HTMLImageElement).src =
                            'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?w=100&h=100&fit=crop';
                        }}
                      />
                      <div className="min-w-0">
                        <h4 className="font-bold text-base text-white truncate">{game.nm_jogo}</h4>
                        <div className="flex items-center gap-3 text-xs text-zinc-400 mt-1">
                          <span className="flex items-center gap-1">
                            <Users className="w-3.5 h-3.5 text-zinc-500" />
                            {game.qt_jogadores_min}-{game.qt_jogadores_max} jog.
                          </span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-zinc-500" />
                            {game.vl_tempo_jogo} min
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Match Reasons */}
                    <div className="mt-3 space-y-1">
                      {matchReasons.map((reason, rIdx) => (
                        <div key={rIdx} className="text-xs text-zinc-300 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0" />
                          <span>{reason}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-zinc-800 flex items-center justify-between">
                    <span className="text-[11px] text-zinc-400">
                      Adicionado por {game.addedByName}
                    </span>
                    <button
                      onClick={() => selectWinningGame(activeSession.id, isSelected ? null : game.id)}
                      className={`text-xs font-bold px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 ${
                        isSelected
                          ? 'bg-amber-500 text-zinc-950'
                          : 'bg-zinc-800 hover:bg-zinc-700 text-amber-300'
                      }`}
                    >
                      <Trophy className="w-3.5 h-3.5" />
                      {isSelected ? 'Escolhido para a Mesa' : 'Fixar como Jogo da Noite'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
