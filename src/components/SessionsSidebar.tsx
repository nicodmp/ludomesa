import React, { useState } from 'react';
import { useSessions } from '../context/SessionContext.tsx';
import { formatTimeCountdown } from '../utils/sessionRules.ts';
import { Calendar, Users, MapPin, Plus, ChevronRight, CheckCircle2, Clock } from 'lucide-react';

interface Props {
  onCreateSessionClick: () => void;
}

export const SessionsSidebar: React.FC<Props> = ({ onCreateSessionClick }) => {
  const { sessions, activeSessionId, setActiveSessionId } = useSessions();
  const [filter, setFilter] = useState<'all' | 'agendada' | 'concluida'>('all');
  const [isMobileExpanded, setIsMobileExpanded] = useState(false);

  const filteredSessions = sessions.filter(s => {
    if (filter === 'all') return true;
    return s.status === filter;
  });

  return (
    <aside className="w-full lg:w-80 flex-shrink-0 bg-zinc-900/60 lg:border-r border-zinc-800 p-4 flex flex-col gap-3">
      {/* Sidebar Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-white">Sessões Marcadas</h2>
          <p className="text-xs text-zinc-400">{sessions.length} encontro(s) cadastrados</p>
        </div>
        <div className="flex items-center gap-2">
          {/* Mobile expand toggle button */}
          <button
            onClick={() => setIsMobileExpanded(!isMobileExpanded)}
            className="lg:hidden text-xs px-2.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-medium rounded-lg border border-zinc-750 transition"
          >
            {isMobileExpanded ? 'Ocultar' : 'Ver Sessões'}
          </button>

          <button
            onClick={onCreateSessionClick}
            title="Nova Sessão"
            aria-label="Nova Sessão"
            className="p-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 rounded-lg border border-amber-500/30 transition"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className={`${isMobileExpanded ? 'flex' : 'hidden'} lg:flex flex-col gap-3`}>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1 p-1 bg-zinc-800/80 rounded-xl text-xs">
        <button
          onClick={() => setFilter('all')}
          className={`flex-1 py-1.5 rounded-lg font-medium transition ${
            filter === 'all' ? 'bg-zinc-700 text-white shadow-sm' : 'text-zinc-400 hover:text-white'
          }`}
        >
          Todas
        </button>
        <button
          onClick={() => setFilter('agendada')}
          className={`flex-1 py-1.5 rounded-lg font-medium transition ${
            filter === 'agendada' ? 'bg-zinc-700 text-white shadow-sm' : 'text-zinc-400 hover:text-white'
          }`}
        >
          Próximas
        </button>
        <button
          onClick={() => setFilter('concluida')}
          className={`flex-1 py-1.5 rounded-lg font-medium transition ${
            filter === 'concluida' ? 'bg-zinc-700 text-white shadow-sm' : 'text-zinc-400 hover:text-white'
          }`}
        >
          Concluídas
        </button>
      </div>

      {/* Session Cards List */}
      <div className="space-y-2.5 overflow-y-auto max-h-[600px] pr-1">
        {filteredSessions.length === 0 ? (
          <div className="py-8 text-center text-zinc-500 text-xs">
            Nenhuma sessão encontrada para este filtro.
          </div>
        ) : (
          filteredSessions.map(session => {
            const isSelected = session.id === activeSessionId;
            const countdown = formatTimeCountdown(session.date, session.time);

            return (
              <div
                key={session.id}
                onClick={() => setActiveSessionId(session.id)}
                className={`p-3.5 rounded-2xl border transition cursor-pointer text-left relative overflow-hidden group ${
                  isSelected
                    ? 'bg-zinc-800/90 border-amber-500/70 shadow-lg shadow-amber-500/5 ring-1 ring-amber-500/30'
                    : 'bg-zinc-850/60 hover:bg-zinc-800/70 border-zinc-800 text-zinc-300'
                }`}
              >
                {/* Active indicator bar */}
                {isSelected && (
                  <div className="absolute left-0 top-0 bottom-0 w-1 bg-amber-500" />
                )}

                <div className="flex items-start justify-between gap-2">
                  <h3 className={`text-sm font-bold truncate ${isSelected ? 'text-white' : 'text-zinc-200'}`}>
                    {session.title}
                  </h3>
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider flex-shrink-0 ${
                      session.status === 'concluida'
                        ? 'bg-zinc-700/60 text-zinc-300'
                        : session.status === 'confirmada'
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                        : 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                    }`}
                  >
                    {session.status}
                  </span>
                </div>

                <div className="mt-2 space-y-1 text-xs text-zinc-400">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-zinc-500" />
                    <span>
                      {session.date} às {session.time}
                    </span>
                    <span className="text-[10px] text-amber-400/90 font-medium ml-auto">
                      {countdown.text}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 truncate">
                    <MapPin className="w-3.5 h-3.5 text-zinc-500 flex-shrink-0" />
                    <span className="truncate">{session.location}</span>
                  </div>
                </div>

                <div className="mt-2.5 pt-2 border-t border-zinc-800/80 flex items-center justify-between text-[11px] text-zinc-400">
                  <span className="flex items-center gap-1">
                    <Users className="w-3 h-3 text-zinc-500" /> máx. {session.maxPlayers} jogadores
                  </span>
                  <span className="text-zinc-400 group-hover:text-amber-400 font-medium transition flex items-center gap-0.5">
                    Ver detalhes <ChevronRight className="w-3 h-3" />
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
      </div>
    </aside>
  );
};
