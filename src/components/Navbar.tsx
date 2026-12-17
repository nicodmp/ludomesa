import React, { useState } from 'react';
import { useSessions } from '../context/SessionContext.tsx';
import { requestWebNotificationPermission } from '../services/notificationService.ts';
import {
  Dice5,
  Plus,
  Bell,
  User,
  LogOut,
  ExternalLink,
} from 'lucide-react';

interface Props {
  onCreateSessionClick: () => void;
}

export const Navbar: React.FC<Props> = ({ onCreateSessionClick }) => {
  const {
    currentUser,
    notifications,
    activeSession,
    ludopediaConfig,
    isConnectingLudopedia,
    connectLudopedia,
    disconnectLudopedia,
    addToast,
  } = useSessions();
  const [showNotificationsDrawer, setShowNotificationsDrawer] = useState(false);
  const [notificationGranted, setNotificationGranted] = useState(
    typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted'
  );

  const handleEnableWebNotifications = async () => {
    const granted = await requestWebNotificationPermission();
    setNotificationGranted(granted);
    if (granted) {
      addToast('success', 'Notificações ativadas! Você receberá alertas de confirmação de presença e votações.');
    }
  };

  const unreadCount = notifications.filter(n => !n.read).length;
  const connectedUserName =
    ludopediaConfig.isConnected && ludopediaConfig.username
      ? ludopediaConfig.username
      : currentUser?.displayName || 'Jogador';
  const connectedAvatarUrl =
    (ludopediaConfig.isConnected && ludopediaConfig.avatarUrl) || currentUser?.avatarUrl;

  return (
    <header className="sticky top-0 z-40 bg-zinc-950/90 backdrop-blur-md border-b border-zinc-800">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
        {/* Brand */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-amber-600 to-amber-400 flex items-center justify-center text-zinc-950 shadow-lg shadow-amber-500/20 flex-shrink-0">
            <Dice5 className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.5]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm sm:text-lg tracking-tight text-white whitespace-nowrap">LudoMesa</span>
              <span className="hidden sm:inline-block text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
                Ludopedia API
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 hidden sm:block">
              Sessões de Jogos de Tabuleiro & Votação
            </p>
          </div>
        </div>

        {/* Center / Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 flex-shrink-0">
          {/* Web notification request */}
          {!notificationGranted && (
            <button
              onClick={handleEnableWebNotifications}
              title="Ativar Notificações do Navegador"
              className="hidden lg:flex items-center gap-1.5 text-xs text-amber-300 hover:text-white bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 px-3 py-1.5 rounded-xl transition"
            >
              <Bell className="w-3.5 h-3.5 text-amber-400" /> Ativar Alertas
            </button>
          )}

          {/* New Session Button */}
          <button
            type="button"
            onClick={onCreateSessionClick}
            className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs sm:text-sm rounded-xl transition shadow-lg shadow-amber-500/20 active:scale-95 flex-shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span className="sm:hidden">Sessão</span>
            <span className="hidden sm:inline">Nova Sessão</span>
          </button>

          {/* Notifications Drawer Toggle */}
          <div className="relative">
            <button
              onClick={() => setShowNotificationsDrawer(!showNotificationsDrawer)}
              aria-label="Notificações"
              className="p-1.5 sm:p-2 text-zinc-300 hover:text-white rounded-xl hover:bg-zinc-800 transition relative"
            >
              <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-red-500 text-white rounded-full text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {/* Dropdown Drawer */}
            {showNotificationsDrawer && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl p-4 z-50 text-zinc-100 animate-fadeIn">
                <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-amber-400" />
                    <h3 className="font-bold text-sm text-white">Central de Notificações</h3>
                  </div>
                  <span className="text-[11px] text-zinc-400">
                    {activeSession ? activeSession.title : 'Todas as sessões'}
                  </span>
                </div>

                <div className="mt-3 space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {notifications.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-6 text-center">Nenhuma notificação no momento.</p>
                  ) : (
                    notifications.map(n => (
                      <div
                        key={n.id}
                        className="p-2.5 rounded-xl bg-zinc-800/60 border border-zinc-750/70 hover:bg-zinc-800 transition text-xs"
                      >
                        <div className="flex items-start justify-between gap-1">
                          <span className="font-semibold text-white">{n.title}</span>
                          <span className="text-[10px] text-zinc-500">
                            {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="text-zinc-300 mt-1 text-[11px] leading-relaxed">{n.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Ludopedia Direct OAuth Connection Button (sole login & cloud identity) */}
          {ludopediaConfig.isConnected ? (
            <div className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-xs font-semibold flex-shrink-0">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Conectado</span>
              <button
                type="button"
                onClick={() => void disconnectLudopedia()}
                aria-label="Desconectar conta da Ludopedia"
                title="Desconectar conta da Ludopedia"
                className="ml-0.5 text-zinc-400 hover:text-red-400 p-0.5 rounded transition"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void connectLudopedia()}
              disabled={isConnectingLudopedia}
              aria-label="Conectar Ludopedia"
              title="Conectar com sua conta da Ludopedia para salvar sessões na nuvem e acessar sua coleção"
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-60 disabled:cursor-wait text-amber-300 text-xs font-semibold transition active:scale-95 flex-shrink-0"
            >
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              <span className="sm:hidden">{isConnectingLudopedia ? 'Conectando...' : 'Conectar'}</span>
              <span className="hidden sm:inline">{isConnectingLudopedia ? 'Conectando...' : 'Conectar Ludopedia'}</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-80 hidden sm:inline" />
            </button>
          )}

          {/* User profile / Connected User */}
          <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-zinc-800">
            <div className="w-8 h-8 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center overflow-hidden flex-shrink-0">
              {connectedAvatarUrl ? (
                <img src={connectedAvatarUrl} alt={connectedUserName} className="w-full h-full object-cover" />
              ) : (
                <User className="w-4 h-4 text-zinc-400" />
              )}
            </div>
            <div className="text-left">
              <span className="block text-xs font-semibold text-white leading-tight max-w-[140px] truncate">
                {connectedUserName}
              </span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
