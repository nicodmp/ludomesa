import React, { useState } from 'react';
import { SessionProvider, useSessions } from './context/SessionContext.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Navbar } from './components/Navbar.tsx';
import { SessionsSidebar } from './components/SessionsSidebar.tsx';
import { SessionHeader } from './components/SessionHeader.tsx';
import { VotingTab } from './components/VotingTab.tsx';
import { ParticipantsTab } from './components/ParticipantsTab.tsx';
import { SmartSuggestionsTab } from './components/SmartSuggestionsTab.tsx';
import { LeaderboardTab } from './components/LeaderboardTab.tsx';
import { AddGameModal } from './components/AddGameModal.tsx';
import { CreateSessionModal } from './components/CreateSessionModal.tsx';
import { InviteParticipantModal } from './components/InviteParticipantModal.tsx';
import { RecordMatchModal } from './components/RecordMatchModal.tsx';
import { ToastNotification } from './components/ToastNotification.tsx';
import {
  Flame,
  Users,
  Sparkles,
  Trophy,
  Calendar,
  ArrowRight,
  Cloud,
  X,
} from 'lucide-react';

function SessionDashboard() {
  const {
    activeSession,
    participants,
    candidateGames,
    toasts,
    dismissToast,
    authReady,
    isCloudAuthenticated,
    cloudSyncBlocked,
    isRetryingCloudSync,
    retryCloudSync,
    isConnectingLudopedia,
    invitedSessionId,
    isJoiningSession,
    dismissInvitePrompt,
    connectLudopedia,
  } = useSessions();
  const [activeTab, setActiveTab] = useState<'votacao' | 'participantes' | 'sugestoes' | 'ranking'>('votacao');
  const [bannerDismissed, setBannerDismissed] = useState(false);

  // Modals visibility state
  const [isAddGameOpen, setIsAddGameOpen] = useState(false);
  const [isCreateSessionOpen, setIsCreateSessionOpen] = useState(false);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [isRecordMatchOpen, setIsRecordMatchOpen] = useState(false);

  const confirmedCount = participants.filter(p => p.status === 'confirmado').length;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col font-sans selection:bg-amber-500 selection:text-zinc-950">
      <Navbar
        onCreateSessionClick={() => setIsCreateSessionOpen(true)}
      />

      <div className="flex-1 max-w-7xl w-full mx-auto flex flex-col lg:flex-row">
        {/* Left Sidebar: All Sessions */}
        <SessionsSidebar onCreateSessionClick={() => setIsCreateSessionOpen(true)} />

        {/* Main Content Area */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 overflow-y-auto">
          {/* Invite Prompt when opening ?session=ID before Ludopedia connection */}
          {authReady && !isCloudAuthenticated && invitedSessionId && (
            <div className="p-4 sm:p-5 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Cloud className="w-4 h-4 text-amber-400" />
                  Convite para Sessão Compartilhada
                </h2>
                <p className="text-xs text-zinc-300">
                  Conecte sua conta da Ludopedia para abrir a sessão convidada, votar nos jogos e confirmar sua presença na nuvem.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => void connectLudopedia()}
                  disabled={isConnectingLudopedia}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-zinc-950 font-bold text-xs rounded-xl transition"
                >
                  {isConnectingLudopedia ? 'Conectando...' : 'Conectar Ludopedia e Participar'}
                </button>
                <button
                  type="button"
                  onClick={dismissInvitePrompt}
                  aria-label="Dispensar convite"
                  className="p-2 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Joining shared session spinner notice */}
          {isJoiningSession && (
            <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-300 font-medium flex items-center gap-2">
              <Cloud className="w-4 h-4 animate-pulse" />
              Entrando na sessão compartilhada...
            </div>
          )}

          {/* Cloud sync IAM retry banner */}
          {authReady && isCloudAuthenticated && cloudSyncBlocked && (
            <div className="px-4 py-3 bg-red-500/10 border border-red-500/30 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-red-200">
                <Cloud className="w-4 h-4 text-red-400 flex-shrink-0" />
                <span>
                  <strong className="text-white">Sincronização pausada:</strong> o servidor ainda recebeu erro de permissão ao acessar o Firestore. Se você acabou de conceder o papel no IAM, aguarde 1–2 minutos e tente novamente.
                </span>
              </div>
              <button
                type="button"
                onClick={() => void retryCloudSync()}
                disabled={isRetryingCloudSync}
                className="px-3 py-1.5 bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 disabled:opacity-60 text-white font-semibold text-xs rounded-xl transition flex-shrink-0 self-end sm:self-auto"
              >
                {isRetryingCloudSync ? 'Sincronizando...' : 'Tentar Sincronizar Agora'}
              </button>
            </div>
          )}

          {/* Local-mode cloud sync banner */}
          {authReady && !isCloudAuthenticated && !invitedSessionId && !bannerDismissed && (
            <div className="px-4 py-3 bg-zinc-900/90 border border-zinc-800 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-zinc-300">
                <Cloud className="w-4 h-4 text-amber-400 flex-shrink-0" />
                <span>
                  <strong className="text-white">Modo local:</strong> suas sessões ficam salvas apenas neste navegador. Conecte sua conta da Ludopedia para salvar na nuvem e compartilhar com amigos.
                </span>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0 self-end sm:self-auto">
                <button
                  type="button"
                  onClick={() => void connectLudopedia()}
                  disabled={isConnectingLudopedia}
                  className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-amber-300 font-semibold text-xs rounded-xl transition"
                >
                  {isConnectingLudopedia ? 'Conectando...' : 'Conectar Ludopedia'}
                </button>
                <button
                  type="button"
                  onClick={() => setBannerDismissed(true)}
                  aria-label="Ocultar aviso de modo local"
                  className="p-1 text-zinc-500 hover:text-zinc-300 rounded-lg transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {activeSession ? (
            <>
              {/* Session Header Card */}
              <SessionHeader
                onAddGameClick={() => setIsAddGameOpen(true)}
                onInviteClick={() => setIsInviteOpen(true)}
              />

              {/* Navigation Tabs */}
              <div className="flex items-center gap-2 p-1.5 bg-zinc-900 border border-zinc-800 rounded-2xl overflow-x-auto">
                <button
                  onClick={() => setActiveTab('votacao')}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition whitespace-nowrap ${
                    activeTab === 'votacao'
                      ? 'bg-amber-500 text-zinc-950 shadow-md shadow-amber-500/20'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                  }`}
                >
                  <Flame className="w-4 h-4" />
                  <span>Votação de Jogos</span>
                  {candidateGames.length > 0 && (
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                        activeTab === 'votacao' ? 'bg-zinc-950 text-amber-400' : 'bg-zinc-800 text-zinc-300'
                      }`}
                    >
                      {candidateGames.length}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => setActiveTab('participantes')}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition whitespace-nowrap ${
                    activeTab === 'participantes'
                      ? 'bg-amber-500 text-zinc-950 shadow-md shadow-amber-500/20'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Participantes & Presença</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                      activeTab === 'participantes' ? 'bg-zinc-950 text-amber-400' : 'bg-zinc-800 text-emerald-400'
                    }`}
                  >
                    {confirmedCount}
                  </span>
                </button>

                <button
                  onClick={() => setActiveTab('sugestoes')}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition whitespace-nowrap ${
                    activeTab === 'sugestoes'
                      ? 'bg-amber-500 text-zinc-950 shadow-md shadow-amber-500/20'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Sugestões Inteligentes</span>
                </button>

                <button
                  onClick={() => setActiveTab('ranking')}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition whitespace-nowrap ${
                    activeTab === 'ranking'
                      ? 'bg-amber-500 text-zinc-950 shadow-md shadow-amber-500/20'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                  }`}
                >
                  <Trophy className="w-4 h-4" />
                  <span>Ranking & Placar</span>
                </button>
              </div>

              {/* Active Tab Component */}
              <div className="pt-2">
                {activeTab === 'votacao' && <VotingTab onAddGameClick={() => setIsAddGameOpen(true)} />}
                {activeTab === 'participantes' && <ParticipantsTab onInviteClick={() => setIsInviteOpen(true)} />}
                {activeTab === 'sugestoes' && (
                  <SmartSuggestionsTab onAddGameClick={() => setIsAddGameOpen(true)} />
                )}
                {activeTab === 'ranking' && (
                  <LeaderboardTab onRecordMatchClick={() => setIsRecordMatchOpen(true)} />
                )}
              </div>
            </>
          ) : (
            <div className="py-24 text-center max-w-md mx-auto space-y-4">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-amber-500 shadow-xl">
                <Calendar className="w-8 h-8" />
              </div>
              <h2 className="text-xl font-bold text-white">Nenhuma sessão selecionada</h2>
              <p className="text-xs text-zinc-400">
                Selecione uma sessão existente na barra lateral ou agende um novo encontro de jogos de tabuleiro.
              </p>
              <button
                onClick={() => setIsCreateSessionOpen(true)}
                className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-xl text-sm transition shadow-lg shadow-amber-500/20 inline-flex items-center gap-2"
              >
                Criar Nova Sessão <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </main>
      </div>

      {/* Modals */}
      {activeSession && (
        <>
          <AddGameModal
            isOpen={isAddGameOpen}
            onClose={() => setIsAddGameOpen(false)}
            sessionId={activeSession.id}
          />
          <InviteParticipantModal
            isOpen={isInviteOpen}
            onClose={() => setIsInviteOpen(false)}
            sessionId={activeSession.id}
          />
          <RecordMatchModal
            isOpen={isRecordMatchOpen}
            onClose={() => setIsRecordMatchOpen(false)}
            sessionId={activeSession.id}
          />
        </>
      )}

      <CreateSessionModal
        isOpen={isCreateSessionOpen}
        onClose={() => setIsCreateSessionOpen(false)}
      />

      {/* Global in-app toast alerts */}
      <ToastNotification toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SessionProvider>
        <SessionDashboard />
      </SessionProvider>
    </ErrorBoundary>
  );
}
