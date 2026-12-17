import React from 'react';
import { useSessions } from '../context/SessionContext.tsx';
import { calculateLeaderboard } from '../utils/sessionRules.ts';
import { Trophy, Plus, Calendar, Clock, Medal, Award, Flame, Users } from 'lucide-react';

interface Props {
  onRecordMatchClick: () => void;
}

export const LeaderboardTab: React.FC<Props> = ({ onRecordMatchClick }) => {
  const { matches, activeSession } = useSessions();

  if (!activeSession) return null;

  const leaderboard = calculateLeaderboard(matches);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 bg-zinc-900 border border-zinc-800 rounded-3xl">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-amber-500/10 text-amber-400 rounded-2xl">
            <Trophy className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">Ranking Geral entre Amigos</h2>
            <p className="text-xs text-zinc-400">
              Histórico acumulado de vitórias, aproveitamento e pontuação nas sessões
            </p>
          </div>
        </div>

        <button
          onClick={onRecordMatchClick}
          className="flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs sm:text-sm rounded-xl transition shadow-lg shadow-amber-500/20 active:scale-95 flex-shrink-0"
        >
          <Plus className="w-4 h-4" /> Registrar Partida
        </button>
      </div>

      {/* Leaderboard Table */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-3xl overflow-hidden shadow-xl">
        <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
          <h3 className="font-bold text-sm text-white flex items-center gap-2">
            <Medal className="w-4 h-4 text-amber-400" /> Tabela de Classificação
          </h3>
          <span className="text-xs text-zinc-400">{leaderboard.length} jogadores pontuados</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-zinc-300">
            <thead className="text-xs uppercase bg-zinc-950/60 text-zinc-400 border-b border-zinc-800">
              <tr>
                <th scope="col" className="px-5 py-3.5">Posição</th>
                <th scope="col" className="px-5 py-3.5">Jogador</th>
                <th scope="col" className="px-5 py-3.5 text-center">Partidas</th>
                <th scope="col" className="px-5 py-3.5 text-center">Vitórias</th>
                <th scope="col" className="px-5 py-3.5 text-center">% Vitória</th>
                <th scope="col" className="px-5 py-3.5 text-right">Pontos Totais</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80">
              {leaderboard.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-xs text-zinc-500">
                    Nenhuma partida registrada ainda. Clique em "Registrar Partida" para iniciar o ranking!
                  </td>
                </tr>
              ) : (
                leaderboard.map((item, index) => {
                  const isFirst = index === 0;
                  const isSecond = index === 1;
                  const isThird = index === 2;

                  return (
                    <tr
                      key={item.playerName}
                      className={`hover:bg-zinc-800/50 transition ${
                        isFirst ? 'bg-amber-500/5 font-semibold text-white' : ''
                      }`}
                    >
                      <td className="px-5 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {isFirst ? (
                            <span className="w-6 h-6 rounded-full bg-amber-500 text-zinc-950 font-black text-xs flex items-center justify-center shadow">
                              1
                            </span>
                          ) : isSecond ? (
                            <span className="w-6 h-6 rounded-full bg-zinc-400 text-zinc-950 font-black text-xs flex items-center justify-center">
                              2
                            </span>
                          ) : isThird ? (
                            <span className="w-6 h-6 rounded-full bg-amber-700 text-white font-black text-xs flex items-center justify-center">
                              3
                            </span>
                          ) : (
                            <span className="w-6 text-center text-zinc-500 text-xs font-bold">
                              #{index + 1}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap font-bold text-white flex items-center gap-2">
                        {item.playerName}
                        {isFirst && <Award className="w-4 h-4 text-amber-400 fill-amber-400" />}
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap text-center text-zinc-300">
                        {item.matchesPlayed}
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap text-center font-bold text-amber-400">
                        {item.wins}
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap text-center text-zinc-300">
                        <div className="inline-flex items-center gap-1.5">
                          <div className="w-12 h-1.5 bg-zinc-800 rounded-full overflow-hidden hidden sm:block">
                            <div
                              className="h-full bg-emerald-500 rounded-full"
                              style={{ width: `${item.winRate}%` }}
                            />
                          </div>
                          <span>{item.winRate}%</span>
                        </div>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap text-right font-mono font-bold text-zinc-100">
                        {item.totalPoints} pts
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Match History Cards */}
      <div className="space-y-3">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Clock className="w-4 h-4 text-amber-400" /> Histórico de Partidas Realizadas
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {matches.map(match => (
            <div
              key={match.id}
              className="p-4 bg-zinc-900 border border-zinc-800 rounded-2xl space-y-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-extrabold text-sm text-white">{match.gameTitle}</h4>
                  <div className="flex items-center gap-2 text-zinc-400 mt-0.5 text-[11px]">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-zinc-500" /> {match.playedAt}
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-zinc-500" /> {match.durationMinutes} min
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1 bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded-lg font-bold">
                  <Trophy className="w-3 h-3" /> Vencedor: {match.winnerName}
                </div>
              </div>

              {match.notes && (
                <p className="text-zinc-400 italic bg-zinc-950/40 p-2 rounded-lg text-[11px]">
                  "{match.notes}"
                </p>
              )}

              {/* Scores List */}
              <div className="space-y-1.5 pt-1">
                <span className="text-[10px] uppercase font-bold text-zinc-400 tracking-wider">
                  Placar da Partida:
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {match.scores.map((s, idx) => (
                    <div
                      key={idx}
                      className={`p-2 rounded-lg flex items-center justify-between ${
                        s.isWinner || s.playerName === match.winnerName
                          ? 'bg-amber-500/15 text-amber-300 font-bold border border-amber-500/30'
                          : 'bg-zinc-800/60 text-zinc-300'
                      }`}
                    >
                      <span className="truncate">{s.playerName}</span>
                      <span className="font-mono">{s.score} pts</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
