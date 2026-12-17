import React, { useState } from 'react';
import { useSessions } from '../context/SessionContext.tsx';
import { rankCandidateGames, VOTE_LABELS } from '../utils/sessionRules.ts';
import type { VoteType } from '../types/index.ts';
import {
  Users,
  Clock,
  ExternalLink,
  Trash2,
  Trophy,
  Check,
  Plus,
  Star,
  ThumbsUp,
  XCircle,
  HelpCircle,
  Flame,
} from 'lucide-react';

interface Props {
  onAddGameClick: () => void;
}

export const VotingTab: React.FC<Props> = ({ onAddGameClick }) => {
  const {
    activeSession,
    candidateGames,
    votes,
    castVote,
    userVoteForGame,
    selectWinningGame,
    removeGameFromSession,
  } = useSessions();

  const [confirmingDeleteGameId, setConfirmingDeleteGameId] = useState<string | null>(null);
  const [removingGameId, setRemovingGameId] = useState<string | null>(null);

  if (!activeSession) return null;

  const rankedGames = rankCandidateGames(candidateGames, votes);

  return (
    <div className="space-y-6">
      {/* Tab Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-zinc-900/80 border border-zinc-800 rounded-2xl">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-500" /> Votação dos Jogos da Sessão
          </h2>
          <p className="text-xs text-zinc-400">
            Cada participante vota em sua preferência: <strong className="text-emerald-400">Quero Muito (+3)</strong>,{' '}
            <strong className="text-amber-400">Topo (+1)</strong> ou <strong className="text-zinc-400">Passo (0)</strong>.
          </p>
        </div>
        <button
          onClick={onAddGameClick}
          className="flex items-center gap-1.5 px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs rounded-xl transition shadow active:scale-95 flex-shrink-0"
        >
          <Plus className="w-4 h-4" /> Adicionar Jogo da Ludopedia
        </button>
      </div>

      {/* Candidate Games Grid */}
      {rankedGames.length === 0 ? (
        <div className="p-12 text-center bg-zinc-900/40 border border-zinc-800 rounded-3xl space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-zinc-800 flex items-center justify-center text-zinc-500">
            <Flame className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-white">Nenhum jogo em votação ainda</h3>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">
            Adicione jogos pesquisando diretamente na base da Ludopedia ou importando os títulos da coleção dos convidados.
          </p>
          <button
            onClick={onAddGameClick}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs rounded-xl transition inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Adicionar Primeiro Jogo
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {rankedGames.map((game, index) => {
            const currentVote = userVoteForGame(game.id);
            const isSelectedAsTable = activeSession.selectedGameId === game.id;
            const isTopVoted = index === 0 && game.stats.totalScore > 0;

            return (
              <div
                key={game.id}
                className={`p-4 rounded-2xl border transition relative overflow-hidden flex flex-col justify-between ${
                  isSelectedAsTable
                    ? 'bg-amber-500/10 border-amber-500 ring-1 ring-amber-500/40 shadow-xl'
                    : 'bg-zinc-900/80 hover:bg-zinc-900 border-zinc-800 text-zinc-200'
                }`}
              >
                {/* Ranking Tag */}
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-xs font-black px-2.5 py-0.5 rounded-full ${
                        index === 0
                          ? 'bg-amber-500 text-zinc-950 shadow'
                          : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
                      }`}
                    >
                      #{index + 1}
                    </span>
                    {isTopVoted && !isSelectedAsTable && (
                      <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider bg-amber-400/10 px-2 py-0.5 rounded-full">
                        Mais Votado 🔥
                      </span>
                    )}
                    {isSelectedAsTable && (
                      <span className="text-[10px] font-bold text-zinc-950 bg-amber-400 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <Trophy className="w-3 h-3" /> Jogo da Mesa
                      </span>
                    )}
                  </div>

                  <span className="text-xs font-bold text-white bg-zinc-800 px-2.5 py-0.5 rounded-full border border-zinc-700">
                    {game.stats.totalScore} {game.stats.totalScore === 1 ? 'ponto' : 'pontos'}
                  </span>
                </div>

                {/* Game Info Main */}
                <div className="flex gap-3.5 items-start">
                  <img
                    src={game.thumb}
                    alt={game.nm_jogo}
                    className="w-20 h-20 object-cover rounded-xl bg-zinc-950 border border-zinc-750 flex-shrink-0 shadow-md"
                    onError={e => {
                      (e.target as HTMLImageElement).src =
                        'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?w=100&h=100&fit=crop';
                    }}
                  />
                  <div className="flex-1 min-w-0">
                    <h3 className="text-base font-extrabold text-white leading-tight truncate">
                      {game.nm_jogo}
                    </h3>

                    <div className="flex items-center gap-3 mt-1.5 text-xs text-zinc-400">
                      <span className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-zinc-500" />
                        {game.qt_jogadores_min}-{game.qt_jogadores_max} jog.
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-zinc-500" />
                        {game.vl_tempo_jogo} min
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-zinc-400">
                      <span>Adicionado por <strong className="text-zinc-200">{game.addedByName}</strong></span>
                      <span className="text-zinc-600">•</span>
                      <span className="text-amber-400/90 font-medium">
                        {game.source === 'colecao' ? 'Coleção Ludopedia' : 'Busca Ludopedia'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Vote Counts Breakdown */}
                <div className="mt-3 py-2 px-3 bg-zinc-950/60 rounded-xl border border-zinc-800/80 flex items-center justify-between text-xs text-zinc-400">
                  <span className="text-emerald-400 font-medium flex items-center gap-1">
                    ⭐ {game.stats.querMuitoCount} quer muito
                  </span>
                  <span className="text-amber-400 font-medium flex items-center gap-1">
                    👍 {game.stats.jogaSeDerCount} topo
                  </span>
                  <span className="text-zinc-400 font-medium flex items-center gap-1">
                    ✋ {game.stats.passoCount} passo
                  </span>
                </div>

                {/* Vote Action Buttons */}
                <div className="mt-3.5 pt-3 border-t border-zinc-800 flex flex-col gap-2">
                  <span className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider">
                    Seu Voto:
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      onClick={() => castVote(activeSession.id, game.id, 'quer_muito')}
                      className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl text-xs font-semibold transition ${
                        currentVote === 'quer_muito'
                          ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20 ring-1 ring-emerald-400'
                          : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-750 hover:text-white'
                      }`}
                    >
                      <Star className="w-3.5 h-3.5" /> Quero Muito!
                    </button>

                    <button
                      onClick={() => castVote(activeSession.id, game.id, 'joga_se_der')}
                      className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl text-xs font-semibold transition ${
                        currentVote === 'joga_se_der'
                          ? 'bg-amber-500 text-zinc-950 shadow-lg shadow-amber-500/20 ring-1 ring-amber-400'
                          : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-750 hover:text-white'
                      }`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" /> Topo
                    </button>

                    <button
                      onClick={() => castVote(activeSession.id, game.id, 'passo')}
                      className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl text-xs font-semibold transition ${
                        currentVote === 'passo'
                          ? 'bg-zinc-600 text-white ring-1 ring-zinc-400'
                          : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-750 hover:text-zinc-200'
                      }`}
                    >
                      <XCircle className="w-3.5 h-3.5" /> Passo
                    </button>
                  </div>
                </div>

                {/* Footer Controls: Select as main game & Delete */}
                <div className="mt-3 pt-2.5 border-t border-zinc-800/80 flex items-center justify-between text-xs">
                  <a
                    href={game.link}
                    target="_blank"
                    rel="noreferrer"
                    className="text-zinc-500 hover:text-amber-400 flex items-center gap-1 text-[11px]"
                  >
                    Ver na Ludopedia <ExternalLink className="w-3 h-3" />
                  </a>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() =>
                        selectWinningGame(
                          activeSession.id,
                          isSelectedAsTable ? null : game.id
                        )
                      }
                      className={`text-xs font-semibold px-2.5 py-1 rounded-lg transition flex items-center gap-1 ${
                        isSelectedAsTable
                          ? 'bg-amber-500 text-zinc-950 font-bold'
                          : 'bg-zinc-800 hover:bg-zinc-700 text-amber-300'
                      }`}
                    >
                      <Trophy className="w-3.5 h-3.5" />
                      {isSelectedAsTable ? 'Jogo da Mesa' : 'Fixar para a Mesa'}
                    </button>

                    {confirmingDeleteGameId === game.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={removingGameId === game.id}
                          onClick={async () => {
                            setRemovingGameId(game.id);
                            try {
                              await removeGameFromSession(activeSession.id, game.id);
                              setConfirmingDeleteGameId(null);
                            } finally {
                              setRemovingGameId(null);
                            }
                          }}
                          className="px-2 py-1 text-[11px] font-bold bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white rounded-lg transition"
                        >
                          {removingGameId === game.id ? 'Removendo...' : 'Confirmar'}
                        </button>
                        <button
                          type="button"
                          disabled={removingGameId === game.id}
                          onClick={() => setConfirmingDeleteGameId(null)}
                          className="px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800 rounded-lg transition"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmingDeleteGameId(game.id)}
                        title="Remover jogo"
                        aria-label={`Remover ${game.nm_jogo}`}
                        className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
