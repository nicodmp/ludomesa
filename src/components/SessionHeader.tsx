import React, { useState } from 'react';
import { useSessions } from '../context/SessionContext.tsx';
import { formatTimeCountdown, getParticipantStats } from '../utils/sessionRules.ts';
import { generateWhatsAppShareUrl, generateSessionInviteMessage } from '../services/notificationService.ts';
import type { SessionStatus } from '../types/index.ts';
import {
  Calendar,
  Clock,
  MapPin,
  Users,
  Share2,
  Copy,
  Check,
  Plus,
  UserPlus,
  Trash2,
  Trophy,
} from 'lucide-react';

interface Props {
  onAddGameClick: () => void;
  onInviteClick: () => void;
}

export const SessionHeader: React.FC<Props> = ({ onAddGameClick, onInviteClick }) => {
  const { activeSession, participants, updateSession, deleteSession, candidateGames } = useSessions();
  const [copied, setCopied] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  if (!activeSession) return null;

  const isTerminal = activeSession.status === 'concluida' || activeSession.status === 'cancelada';
  const stats = getParticipantStats(participants);
  const countdown = formatTimeCountdown(activeSession.date, activeSession.time);
  const selectedGame = candidateGames.find(g => g.id === activeSession.selectedGameId);

  const handleCopyLink = () => {
    const text = generateSessionInviteMessage(activeSession);
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    updateSession(activeSession.id, { status: e.target.value as SessionStatus });
  };

  const whatsappUrl = generateWhatsAppShareUrl(activeSession);

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-5 sm:p-6 shadow-xl relative overflow-hidden text-zinc-100">
      {/* Glow decorative background */}
      <div className="absolute top-0 right-0 w-80 h-80 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Left Side: Session Title & Meta */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`text-xs font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                activeSession.status === 'confirmada'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : activeSession.status === 'concluida'
                  ? 'bg-zinc-700 text-zinc-300'
                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
              }`}
            >
              {activeSession.status}
            </span>

            <span className="text-xs px-2.5 py-0.5 bg-zinc-800 text-amber-400 font-semibold rounded-full border border-zinc-700">
              {countdown.text}
            </span>

            {selectedGame && (
              <span className="flex items-center gap-1 text-xs px-2.5 py-0.5 bg-amber-500 text-zinc-950 font-bold rounded-full shadow">
                <Trophy className="w-3 h-3" /> Mesa Principal: {selectedGame.nm_jogo}
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            {activeSession.title}
          </h1>

          <div className="flex flex-wrap items-center gap-y-1 gap-x-4 text-xs sm:text-sm text-zinc-400">
            <span className="flex items-center gap-1.5 text-zinc-300">
              <Calendar className="w-4 h-4 text-amber-500" />
              {activeSession.date}
            </span>
            <span className="flex items-center gap-1.5 text-zinc-300">
              <Clock className="w-4 h-4 text-amber-500" />
              {activeSession.time}
            </span>
            <span className="flex items-center gap-1.5 text-zinc-300">
              <MapPin className="w-4 h-4 text-amber-500" />
              {activeSession.location}
            </span>
            <span className="flex items-center gap-1.5 text-zinc-300 font-medium">
              <Users className="w-4 h-4 text-emerald-400" />
              {stats.confirmed}/{activeSession.maxPlayers} confirmados
            </span>
          </div>

          {activeSession.description && (
            <p className="text-xs sm:text-sm text-zinc-300/90 max-w-2xl pt-1">
              {activeSession.description}
            </p>
          )}
        </div>

        {/* Right Side: Quick Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 pt-2 lg:pt-0">
          {!isTerminal && (
            <>
              <button
                onClick={onAddGameClick}
                className="flex items-center gap-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs sm:text-sm rounded-xl transition shadow-lg shadow-amber-500/20 active:scale-95"
              >
                <Plus className="w-4 h-4" />
                <span>Adicionar Jogo</span>
              </button>

              <button
                onClick={onInviteClick}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-zinc-800 hover:bg-zinc-750 text-white font-semibold text-xs sm:text-sm rounded-xl border border-zinc-700 transition"
              >
                <UserPlus className="w-4 h-4 text-blue-400" />
                <span>Convidar</span>
              </button>
            </>
          )}

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            title="Compartilhar Convite no WhatsApp"
            className="p-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30 rounded-xl transition"
          >
            <Share2 className="w-4 h-4" />
          </a>

          <button
            onClick={handleCopyLink}
            title="Copiar link da sessão"
            aria-label="Copiar link da sessão"
            className="p-2 bg-zinc-800 hover:bg-zinc-750 text-zinc-300 rounded-xl border border-zinc-700 transition"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
          </button>

          {/* Change session status */}
          <select
            value={activeSession.status}
            onChange={handleStatusChange}
            disabled={isTerminal}
            aria-label="Status da Sessão"
            className="text-xs bg-zinc-800 border border-zinc-700 text-zinc-200 rounded-xl px-2.5 py-2 focus:outline-none focus:border-amber-500 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <option value="agendada">Agendada</option>
            <option value="confirmada">Confirmada</option>
            <option value="em_andamento">Em Andamento</option>
            <option value="concluida">Concluída</option>
            <option value="cancelada">Cancelada</option>
          </select>

          {confirmingDelete ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setConfirmingDelete(false);
                  void deleteSession(activeSession.id);
                }}
                className="px-2.5 py-1.5 text-xs font-bold bg-red-600 hover:bg-red-500 text-white rounded-xl transition"
              >
                Confirmar
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="px-2 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800 rounded-xl transition"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              title="Excluir Sessão"
              aria-label="Excluir Sessão"
              className="p-2 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-xl transition"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
