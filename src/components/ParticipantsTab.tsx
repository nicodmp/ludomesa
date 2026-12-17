import React, { useState } from 'react';
import { useSessions } from '../context/SessionContext.tsx';
import { getParticipantStats } from '../utils/sessionRules.ts';
import { sendLocalWebNotification } from '../services/notificationService.ts';
import type { ParticipantStatus } from '../types/index.ts';
import {
  Users,
  CheckCircle2,
  Clock,
  XCircle,
  UserPlus,
  Send,
  Bell,
  Trash2,
  Share2,
  Mail,
  UserCheck,
} from 'lucide-react';

interface Props {
  onInviteClick: () => void;
}

export const ParticipantsTab: React.FC<Props> = ({ onInviteClick }) => {
  const {
    activeSession,
    participants,
    notifications,
    updateParticipantStatus,
    removeParticipant,
    sendNotification,
  } = useSessions();

  const [notificationSentMessage, setNotificationSentMessage] = useState(false);

  if (!activeSession) return null;

  const stats = getParticipantStats(participants);
  const percentFilled = Math.min(100, Math.round((stats.confirmed / activeSession.maxPlayers) * 100));

  const handleSendReminderToAll = async () => {
    await sendNotification(
      activeSession.id,
      'Lembrete de Presença: Sessão de Board Games',
      `Olá convidados! A sessão "${activeSession.title}" acontecerá em ${activeSession.date} às ${activeSession.time}. Por favor confirmem ou atualizem sua presença no app!`,
      'lembrete'
    );
    sendLocalWebNotification(
      'Notificação de Presença Enviada!',
      `Lembrete enviado a todos os participantes da sessão "${activeSession.title}".`
    );
    setNotificationSentMessage(true);
    setTimeout(() => setNotificationSentMessage(false), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Overview Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 bg-zinc-900 border border-zinc-800 rounded-2xl flex items-center justify-between">
          <div>
            <span className="text-xs text-zinc-400 font-medium">Total Convidados</span>
            <p className="text-2xl font-black text-white mt-0.5">{stats.total}</p>
          </div>
          <div className="p-2.5 bg-zinc-800 text-zinc-300 rounded-xl">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 bg-zinc-900 border border-zinc-800 rounded-2xl flex items-center justify-between">
          <div>
            <span className="text-xs text-emerald-400 font-medium">Confirmados</span>
            <p className="text-2xl font-black text-emerald-400 mt-0.5">{stats.confirmed}</p>
          </div>
          <div className="p-2.5 bg-emerald-500/10 text-emerald-400 rounded-xl">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 bg-zinc-900 border border-zinc-800 rounded-2xl flex items-center justify-between">
          <div>
            <span className="text-xs text-amber-400 font-medium">Pendentes</span>
            <p className="text-2xl font-black text-amber-400 mt-0.5">{stats.pending}</p>
          </div>
          <div className="p-2.5 bg-amber-500/10 text-amber-400 rounded-xl">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 bg-zinc-900 border border-zinc-800 rounded-2xl flex items-center justify-between">
          <div>
            <span className="text-xs text-zinc-400 font-medium">Recusados</span>
            <p className="text-2xl font-black text-zinc-400 mt-0.5">{stats.declined}</p>
          </div>
          <div className="p-2.5 bg-zinc-800 text-zinc-500 rounded-xl">
            <XCircle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Capacity Progress Bar */}
      <div className="p-4 bg-zinc-900/80 border border-zinc-800 rounded-2xl space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold">
          <span className="text-zinc-300 flex items-center gap-1.5">
            <UserCheck className="w-4 h-4 text-emerald-400" />
            Capacidade da Mesa: {stats.confirmed} de {activeSession.maxPlayers} vagas ocupadas
          </span>
          <span className="text-amber-400 font-bold">{percentFilled}% preenchido</span>
        </div>
        <div className="w-full h-2.5 bg-zinc-800 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-500 rounded-full ${
              percentFilled >= 100 ? 'bg-red-500' : 'bg-gradient-to-r from-emerald-500 to-amber-500'
            }`}
            style={{ width: `${percentFilled}%` }}
          />
        </div>
        {stats.confirmed >= activeSession.maxPlayers && (
          <p className="text-[11px] text-amber-400 font-medium">
            Mesa cheia! Vagas esgotadas para esta sessão.
          </p>
        )}
      </div>

      {/* Participants List & Actions */}
      <div className="p-5 bg-zinc-900 border border-zinc-800 rounded-3xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-800">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-amber-500" /> Lista de Chamada & Presença
            </h3>
            <p className="text-xs text-zinc-400">
              Gerencie a confirmação de cada jogador e dispare lembretes de notificação
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handleSendReminderToAll}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 font-semibold text-xs rounded-xl transition"
            >
              <Send className="w-3.5 h-3.5" />
              {notificationSentMessage ? 'Lembrete Enviado!' : 'Disparar Lembrete'}
            </button>

            <button
              onClick={onInviteClick}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs rounded-xl transition shadow active:scale-95"
            >
              <UserPlus className="w-3.5 h-3.5" /> Convidar Amigo
            </button>
          </div>
        </div>

        {/* Participants Table/Cards */}
        <div className="space-y-2.5">
          {participants.map(p => {
            return (
              <div
                key={p.id}
                className="p-3.5 rounded-2xl bg-zinc-800/50 hover:bg-zinc-800/80 border border-zinc-750 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-zinc-700/60 border border-zinc-600 flex items-center justify-center font-bold text-sm text-zinc-200">
                    {p.name.charAt(0)}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-white">{p.name}</span>
                      {p.ludopediaUser && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-zinc-700/80 text-amber-300">
                          @{p.ludopediaUser}
                        </span>
                      )}
                    </div>
                    {p.email && (
                      <span className="text-xs text-zinc-400 flex items-center gap-1 mt-0.5">
                        <Mail className="w-3 h-3 text-zinc-500" /> {p.email}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto">
                  {/* Status buttons */}
                  <div className="flex items-center bg-zinc-900 p-1 rounded-xl border border-zinc-750 text-xs">
                    <button
                      onClick={() => updateParticipantStatus(activeSession.id, p.id, 'confirmado')}
                      className={`px-2.5 py-1 rounded-lg font-medium transition ${
                        p.status === 'confirmado'
                          ? 'bg-emerald-500 text-white font-bold shadow'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Confirmado
                    </button>
                    <button
                      onClick={() => updateParticipantStatus(activeSession.id, p.id, 'pendente')}
                      className={`px-2.5 py-1 rounded-lg font-medium transition ${
                        p.status === 'pendente'
                          ? 'bg-amber-500 text-zinc-950 font-bold shadow'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Pendente
                    </button>
                    <button
                      onClick={() => updateParticipantStatus(activeSession.id, p.id, 'recusado')}
                      className={`px-2.5 py-1 rounded-lg font-medium transition ${
                        p.status === 'recusado'
                          ? 'bg-zinc-600 text-white font-bold shadow'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Recusado
                    </button>
                  </div>

                  {/* Remove participant */}
                  <button
                    onClick={() => {
                      if (confirm(`Remover ${p.name} desta sessão?`)) {
                        removeParticipant(activeSession.id, p.id);
                      }
                    }}
                    title="Remover participante"
                    className="p-2 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 rounded-xl transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Notifications Log for this session */}
      <div className="p-5 bg-zinc-900 border border-zinc-800 rounded-3xl space-y-3">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Bell className="w-4 h-4 text-amber-400" /> Histórico de Notificações da Sessão
        </h3>
        <div className="space-y-2">
          {notifications.map(n => (
            <div
              key={n.id}
              className="p-3 bg-zinc-800/40 border border-zinc-750/60 rounded-xl text-xs flex items-start justify-between gap-3"
            >
              <div>
                <span className="font-semibold text-white block">{n.title}</span>
                <p className="text-zinc-300 mt-0.5 leading-relaxed">{n.message}</p>
              </div>
              <span className="text-[10px] text-zinc-500 flex-shrink-0">
                {new Date(n.createdAt).toLocaleDateString()} às{' '}
                {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
