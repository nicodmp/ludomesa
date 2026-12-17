import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  GameSession,
  SessionParticipant,
  CandidateGame,
  GameVote,
  SessionNotification,
  MatchRecord,
  UserProfile,
  ParticipantStatus,
  VoteType,
  LudopediaGame,
  LudopediaConfig,
} from '../types/index.ts';
import {
  getInitialLudopediaConfig,
  fetchAuthStatus,
  fetchOAuthUrl,
  logoutLudopedia,
} from '../services/ludopediaService.ts';
import {
  SessionApiError,
  addCloudGameToSession,
  addCloudParticipant,
  castCloudVote,
  createCloudSession,
  deleteCloudSession,
  fetchCloudMatches,
  fetchCloudSessionDetails,
  fetchCloudSessions,
  joinCloudSession,
  migrateLocalSessionsToCloud,
  recordCloudMatch,
  removeCloudGameFromSession,
  removeCloudParticipant,
  sendCloudNotification,
  updateCloudParticipantStatus,
  updateCloudSession,
} from '../services/sessionApi.ts';
import { isTrustedOAuthOrigin } from '../lib/oauthOrigin.ts';
import { sendLocalWebNotification } from '../services/notificationService.ts';
import {
  generateFirestoreId,
  isTerminalSessionStatus,
  parseInvitedSessionIdFromSearch,
  sanitizeMemberIds,
} from '../utils/firestorePayloads.ts';
import { resolveSessionApiError } from '../utils/apiErrorPolicy.ts';
import type { ToastMessage } from '../components/ToastNotification.tsx';

const LOCAL_STORAGE_KEYS = {
  sessions: 'ludomesa_real_sessions',
  activeId: 'ludomesa_real_active_id',
  participants: 'ludomesa_real_participants',
  games: 'ludomesa_real_games',
  votes: 'ludomesa_real_votes',
  notifications: 'ludomesa_real_notifications',
  matches: 'ludomesa_real_matches',
} as const;

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved ? (JSON.parse(saved) as T) : fallback;
  } catch {
    return fallback;
  }
}

interface SessionContextType {
  currentUser: UserProfile | null;
  authReady: boolean;
  isCloudAuthenticated: boolean;
  cloudSyncBlocked: boolean;
  isRetryingCloudSync: boolean;
  retryCloudSync: () => Promise<void>;
  invitedSessionId: string | null;
  isJoiningSession: boolean;
  ludopediaConfig: LudopediaConfig;
  isConnectingLudopedia: boolean;
  sessions: GameSession[];
  activeSessionId: string | null;
  activeSession: GameSession | null;
  participants: SessionParticipant[];
  candidateGames: CandidateGame[];
  votes: GameVote[];
  notifications: SessionNotification[];
  matches: MatchRecord[];
  isLoading: boolean;
  toasts: ToastMessage[];
  addToast: (type: 'success' | 'error' | 'info', message: string) => void;
  dismissToast: (id: string) => void;
  refreshLudopediaConfig: () => Promise<LudopediaConfig>;
  connectLudopedia: () => Promise<void>;
  disconnectLudopedia: () => Promise<void>;
  userVoteForGame: (gameId: string) => VoteType | null;
  setActiveSessionId: (id: string | null) => void;
  createSession: (data: Omit<GameSession, 'id' | 'hostId' | 'hostName' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateSession: (sessionId: string, data: Partial<GameSession>) => Promise<void>;
  deleteSession: (sessionId: string) => Promise<void>;
  joinSessionById: (sessionId: string) => Promise<void>;
  dismissInvitePrompt: () => void;
  addParticipant: (sessionId: string, participant: { name: string; email?: string; ludopediaUser?: string }) => Promise<void>;
  updateParticipantStatus: (sessionId: string, participantId: string, status: ParticipantStatus) => Promise<void>;
  removeParticipant: (sessionId: string, participantId: string) => Promise<void>;
  addGameToSession: (sessionId: string, game: LudopediaGame, source: 'busca' | 'colecao') => Promise<void>;
  removeGameFromSession: (sessionId: string, gameId: string) => Promise<void>;
  castVote: (sessionId: string, gameId: string, vote: VoteType) => Promise<void>;
  selectWinningGame: (sessionId: string, gameId: string | null) => Promise<void>;
  sendNotification: (sessionId: string, title: string, message: string, type?: SessionNotification['type']) => Promise<void>;
  recordMatch: (sessionId: string, matchData: Omit<MatchRecord, 'id' | 'createdAt'>) => Promise<void>;
}

const SessionContext = createContext<SessionContextType | null>(null);

export const SessionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ludopediaConfig, setLudopediaConfigState] = useState<LudopediaConfig>(getInitialLudopediaConfig);
  const [authReady, setAuthReady] = useState(false);
  const [isConnectingLudopedia, setIsConnectingLudopedia] = useState(false);
  const [cloudSyncBlocked, setCloudSyncBlocked] = useState(false);
  const [isRetryingCloudSync, setIsRetryingCloudSync] = useState(false);
  const [isJoiningSession, setIsJoiningSession] = useState(false);
  const [invitedSessionId, setInvitedSessionId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return parseInvitedSessionIdFromSearch(window.location.search);
  });

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const migratedUidsRef = useRef<Set<string>>(new Set());
  const attemptedInviteJoinRef = useRef<string | null>(null);
  const iamWarnedRef = useRef(false);
  const authExpiredWarnedRef = useRef(false);
  const isSyncingCloudRef = useRef(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    setToasts(prev => {
      if (prev.some(t => t.type === type && t.message === message)) {
        return prev;
      }
      const id = `t-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      return [...prev, { id, type, message }];
    });
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const stopPopupPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const [sessions, setSessions] = useState<GameSession[]>(() =>
    readLocalJson<GameSession[]>(LOCAL_STORAGE_KEYS.sessions, [])
  );
  const [activeSessionId, setActiveSessionId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(LOCAL_STORAGE_KEYS.activeId) || null;
    } catch {
      return null;
    }
  });
  const [participantsMap, setParticipantsMap] = useState<Record<string, SessionParticipant[]>>(() =>
    readLocalJson<Record<string, SessionParticipant[]>>(LOCAL_STORAGE_KEYS.participants, {})
  );
  const [gamesMap, setGamesMap] = useState<Record<string, CandidateGame[]>>(() =>
    readLocalJson<Record<string, CandidateGame[]>>(LOCAL_STORAGE_KEYS.games, {})
  );
  const [votesMap, setVotesMap] = useState<Record<string, GameVote[]>>(() =>
    readLocalJson<Record<string, GameVote[]>>(LOCAL_STORAGE_KEYS.votes, {})
  );
  const [notificationsMap, setNotificationsMap] = useState<Record<string, SessionNotification[]>>(() =>
    readLocalJson<Record<string, SessionNotification[]>>(LOCAL_STORAGE_KEYS.notifications, {})
  );
  const [matches, setMatches] = useState<MatchRecord[]>(() =>
    readLocalJson<MatchRecord[]>(LOCAL_STORAGE_KEYS.matches, [])
  );
  const [isLoading, setIsLoading] = useState(false);

  const cloudUid =
    ludopediaConfig.isConnected && ludopediaConfig.userId
      ? `ludopedia-${ludopediaConfig.userId}`
      : null;
  const isCloudAuthenticated = Boolean(authReady && cloudUid);

  const currentUser: UserProfile | null = useMemo(() => {
    const displayName =
      (ludopediaConfig.isConnected && ludopediaConfig.username) || 'Jogador';
    const avatarUrl =
      ludopediaConfig.isConnected && ludopediaConfig.avatarUrl
        ? ludopediaConfig.avatarUrl
        : undefined;

    return {
      id: cloudUid || 'user-local',
      displayName,
      email: '',
      ludopediaUser: ludopediaConfig.isConnected ? ludopediaConfig.username : undefined,
      avatarUrl,
    };
  }, [cloudUid, ludopediaConfig]);

  const handleApiError = useCallback(
    (err: unknown, fallback: string) => {
      const resolved = resolveSessionApiError(err, fallback);
      if (resolved.kind === 'auth_expired') {
        setLudopediaConfigState(prev => ({
          ...getInitialLudopediaConfig(),
          hasAppKey: prev.hasAppKey,
          configured: prev.configured,
        }));
        setCloudSyncBlocked(false);
        if (!authExpiredWarnedRef.current) {
          authExpiredWarnedRef.current = true;
          addToast('error', resolved.message);
        }
        return;
      }
      if (resolved.kind === 'iam_blocked') {
        setCloudSyncBlocked(true);
        if (!iamWarnedRef.current) {
          iamWarnedRef.current = true;
          addToast('error', resolved.message);
        }
        return;
      }
      addToast('error', resolved.message);
    },
    [addToast],
  );

  const refreshLudopediaConfig = useCallback(async (): Promise<LudopediaConfig> => {
    const cfg = await fetchAuthStatus();
    if (cfg.isConnected) {
      authExpiredWarnedRef.current = false;
    }
    setLudopediaConfigState(cfg);
    setAuthReady(true);
    return cfg;
  }, []);

  // Sync backend Ludopedia auth status on initial mount
  useEffect(() => {
    void refreshLudopediaConfig();
  }, [refreshLudopediaConfig]);

  // Listen for Ludopedia OAuth popup completion messages
  useEffect(() => {
    const handleOAuthResult = async (data: { type?: string; error?: string } | undefined) => {
      if (!data?.type) return;
      if (data.type === 'OAUTH_AUTH_SUCCESS') {
        stopPopupPolling();
        popupRef.current = null;
        setIsConnectingLudopedia(false);
        setCloudSyncBlocked(false);
        iamWarnedRef.current = false;
        authExpiredWarnedRef.current = false;
        const cfg = await refreshLudopediaConfig();
        const userGreeting = cfg.username ? `@${cfg.username}` : 'Jogador';
        addToast('success', `Conta da Ludopedia conectada! Bem-vindo, ${userGreeting}.`);
      } else if (data.type === 'OAUTH_AUTH_ERROR') {
        stopPopupPolling();
        popupRef.current = null;
        setIsConnectingLudopedia(false);
        addToast('error', data.error || 'Falha ao autorizar acesso na Ludopedia.');
      }
    };

    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      void handleOAuthResult(event.data);
    };

    window.addEventListener('message', handleMessage);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('ludopedia_oauth_channel');
      channel.onmessage = event => {
        if (!popupRef.current) return;
        void handleOAuthResult(event.data);
      };
    }

    return () => {
      window.removeEventListener('message', handleMessage);
      if (channel) channel.close();
      stopPopupPolling();
    };
  }, [addToast, refreshLudopediaConfig, stopPopupPolling]);

  // Persist local cache
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEYS.sessions, JSON.stringify(sessions));
      if (activeSessionId) localStorage.setItem(LOCAL_STORAGE_KEYS.activeId, activeSessionId);
      else localStorage.removeItem(LOCAL_STORAGE_KEYS.activeId);
    } catch {}
  }, [sessions, activeSessionId]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEYS.participants, JSON.stringify(participantsMap));
    } catch {}
  }, [participantsMap]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEYS.games, JSON.stringify(gamesMap));
    } catch {}
  }, [gamesMap]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEYS.votes, JSON.stringify(votesMap));
    } catch {}
  }, [votesMap]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEYS.notifications, JSON.stringify(notificationsMap));
    } catch {}
  }, [notificationsMap]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEYS.matches, JSON.stringify(matches));
    } catch {}
  }, [matches]);

  const syncCloudOverview = useCallback(async () => {
    if (!cloudUid || cloudSyncBlocked || authExpiredWarnedRef.current) return;
    try {
      const [remoteSessions, remoteMatches] = await Promise.all([
        fetchCloudSessions(),
        fetchCloudMatches(),
      ]);
      setSessions(remoteSessions);
      setMatches(remoteMatches);
      setActiveSessionId(prev => {
        if (prev && remoteSessions.some(s => s.id === prev)) return prev;
        return remoteSessions[0]?.id || null;
      });
    } catch (err) {
      handleApiError(err, 'Erro ao sincronizar sessões na nuvem.');
    }
  }, [cloudUid, cloudSyncBlocked, handleApiError]);

  const runCloudSync = useCallback(async () => {
    if (!cloudUid || isSyncingCloudRef.current) return;
    isSyncingCloudRef.current = true;
    setIsLoading(true);
    try {
      if (!migratedUidsRef.current.has(cloudUid)) {
        const localSessions = readLocalJson<GameSession[]>(LOCAL_STORAGE_KEYS.sessions, []).filter(
          s => s.hostId === 'user-local',
        );
        if (localSessions.length > 0) {
          const localParticipants = readLocalJson<Record<string, SessionParticipant[]>>(
            LOCAL_STORAGE_KEYS.participants,
            {},
          );
          const localGames = readLocalJson<Record<string, CandidateGame[]>>(
            LOCAL_STORAGE_KEYS.games,
            {},
          );
          const localVotes = readLocalJson<Record<string, GameVote[]>>(
            LOCAL_STORAGE_KEYS.votes,
            {},
          );
          const localNotifs = readLocalJson<Record<string, SessionNotification[]>>(
            LOCAL_STORAGE_KEYS.notifications,
            {},
          );
          const localMatches = readLocalJson<MatchRecord[]>(LOCAL_STORAGE_KEYS.matches, []);

          const { migratedIds } = await migrateLocalSessionsToCloud({
            sessions: localSessions,
            participantsMap: localParticipants,
            gamesMap: localGames,
            votesMap: localVotes,
            notificationsMap: localNotifs,
            matches: localMatches,
          });
          if (migratedIds.length > 0) {
            addToast('success', `${migratedIds.length} sessão(ões) local(is) sincronizada(s) com a nuvem!`);
          }
        }
        migratedUidsRef.current.add(cloudUid);
      }
      await syncCloudOverview();
      setCloudSyncBlocked(false);
      iamWarnedRef.current = false;
    } catch (err) {
      handleApiError(err, 'Erro ao conectar sessões com a nuvem.');
    } finally {
      isSyncingCloudRef.current = false;
      setIsLoading(false);
    }
  }, [cloudUid, syncCloudOverview, addToast, handleApiError]);

  const retryCloudSync = useCallback(async () => {
    if (!cloudUid) return;
    setIsRetryingCloudSync(true);
    setCloudSyncBlocked(false);
    iamWarnedRef.current = false;
    try {
      await runCloudSync();
    } finally {
      setIsRetryingCloudSync(false);
    }
  }, [cloudUid, runCloudSync]);

  // One-time migration of local-only sessions + initial cloud fetch upon Ludopedia sign-in
  useEffect(() => {
    if (!authReady || !cloudUid || cloudSyncBlocked) return;
    void runCloudSync();
  }, [authReady, cloudUid, cloudSyncBlocked, runCloudSync]);

  const activeSession = useMemo(() => {
    return sessions.find(s => s.id === activeSessionId) || null;
  }, [sessions, activeSessionId]);

  const activeSessionHasCloudMember = Boolean(
    authReady &&
    cloudUid &&
    !cloudSyncBlocked &&
    activeSessionId &&
    activeSession &&
    (activeSession.hostId === cloudUid || activeSession.memberIds?.includes(cloudUid))
  );

  const syncActiveSessionDetails = useCallback(async (sessionId: string) => {
    if (!cloudUid || cloudSyncBlocked || authExpiredWarnedRef.current) return;
    try {
      const details = await fetchCloudSessionDetails(sessionId);
      setSessions(prev => prev.map(s => (s.id === sessionId ? details.session : s)));
      setParticipantsMap(prev => ({ ...prev, [sessionId]: details.participants }));
      setGamesMap(prev => ({ ...prev, [sessionId]: details.games }));
      setVotesMap(prev => ({ ...prev, [sessionId]: details.votes }));
      setNotificationsMap(prev => ({ ...prev, [sessionId]: details.notifications }));
    } catch (err) {
      handleApiError(err, 'Erro ao atualizar dados da sessão.');
    }
  }, [cloudUid, cloudSyncBlocked, handleApiError]);

  // Sync active session subcollections & poll periodically while tab is visible
  useEffect(() => {
    if (!activeSessionId || !activeSessionHasCloudMember) return;
    void syncActiveSessionDetails(activeSessionId);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncCloudOverview();
        void syncActiveSessionDetails(activeSessionId);
      }
    }, 12000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [activeSessionId, activeSessionHasCloudMember, syncCloudOverview, syncActiveSessionDetails]);

  const joinSessionById = useCallback(async (sessionId: string) => {
    if (!cloudUid || cloudSyncBlocked) return;
    setIsJoiningSession(true);
    try {
      const result = await joinCloudSession(sessionId);
      if (!result.alreadyMember) {
        addToast('success', 'Você entrou na sessão compartilhada e confirmou sua presença!');
      }
      await syncCloudOverview();
      setActiveSessionId(sessionId);
      await syncActiveSessionDetails(sessionId);
      setInvitedSessionId(null);
      if (typeof window !== 'undefined' && window.location.search.includes('session=')) {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('session');
        window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search);
      }
    } catch (err) {
      setInvitedSessionId(null);
      handleApiError(err, 'Não foi possível entrar nesta sessão (link inválido ou sessão encerrada).');
    } finally {
      setIsJoiningSession(false);
    }
  }, [cloudUid, cloudSyncBlocked, syncCloudOverview, syncActiveSessionDetails, addToast, handleApiError]);

  // Automatically join shared session once user connects Ludopedia
  useEffect(() => {
    if (!authReady || !cloudUid || cloudSyncBlocked || !invitedSessionId) return;
    if (attemptedInviteJoinRef.current === `${cloudUid}:${invitedSessionId}`) return;
    attemptedInviteJoinRef.current = `${cloudUid}:${invitedSessionId}`;
    void joinSessionById(invitedSessionId);
  }, [authReady, cloudUid, cloudSyncBlocked, invitedSessionId, joinSessionById]);

  const dismissInvitePrompt = useCallback(() => {
    setInvitedSessionId(null);
    if (typeof window !== 'undefined' && window.location.search.includes('session=')) {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('session');
      window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search);
    }
  }, []);

  const participants = useMemo(() => {
    return activeSessionId ? participantsMap[activeSessionId] || [] : [];
  }, [participantsMap, activeSessionId]);

  const candidateGames = useMemo(() => {
    return activeSessionId ? gamesMap[activeSessionId] || [] : [];
  }, [gamesMap, activeSessionId]);

  const votes = useMemo(() => {
    return activeSessionId ? votesMap[activeSessionId] || [] : [];
  }, [votesMap, activeSessionId]);

  const notifications = useMemo(() => {
    return activeSessionId ? notificationsMap[activeSessionId] || [] : [];
  }, [notificationsMap, activeSessionId]);

  const userVoteForGame = (gameId: string): VoteType | null => {
    if (!currentUser) return null;
    const vote = votes.find(v => v.gameId === gameId && v.userId === currentUser.id);
    return vote ? vote.vote : null;
  };

  const ensureSessionMutable = useCallback(
    (sessionId: string): boolean => {
      const target = sessions.find(s => s.id === sessionId);
      if (target && isTerminalSessionStatus(target.status)) {
        addToast('info', 'Esta sessão já foi encerrada e está bloqueada para alterações.');
        return false;
      }
      return true;
    },
    [sessions, addToast],
  );

  const sendNotification = async (
    sessionId: string,
    title: string,
    message: string,
    type: SessionNotification['type'] = 'lembrete',
  ) => {
    if (cloudUid && !cloudSyncBlocked) {
      try {
        const savedNotif = await sendCloudNotification(sessionId, {
          title,
          message,
          type,
          recipientName: 'Participantes da Sessão',
        });
        setNotificationsMap(prev => ({
          ...prev,
          [sessionId]: [savedNotif, ...(prev[sessionId] || [])],
        }));
        return;
      } catch (err) {
        handleApiError(err, 'Erro ao registrar notificação na nuvem.');
        return;
      }
    }

    const newNotif: SessionNotification = {
      id: generateFirestoreId('notif'),
      sessionId,
      title,
      message,
      type,
      recipientName: 'Participantes da Sessão',
      read: false,
      createdAt: new Date().toISOString(),
    };

    setNotificationsMap(prev => ({
      ...prev,
      [sessionId]: [newNotif, ...(prev[sessionId] || [])],
    }));
  };

  const createSession = async (
    data: Omit<GameSession, 'id' | 'hostId' | 'hostName' | 'createdAt' | 'updatedAt'>,
  ): Promise<string> => {
    if (cloudUid && !cloudSyncBlocked) {
      try {
        const created = await createCloudSession(data);
        setSessions(prev => [created.session, ...prev]);
        setActiveSessionId(created.session.id);
        setParticipantsMap(prev => ({ ...prev, [created.session.id]: [created.participant] }));
        setNotificationsMap(prev => ({ ...prev, [created.session.id]: [created.notification] }));
        return created.session.id;
      } catch (err) {
        handleApiError(err, 'Não foi possível criar a sessão na nuvem.');
        if (!(err instanceof SessionApiError && err.code === 'IAM_PERMISSION_REQUIRED')) {
          throw err;
        }
      }
    }

    const newId = generateFirestoreId('sessao');
    const hostId = 'user-local';
    const hostName = currentUser?.displayName || 'Anfitrião';
    const now = new Date().toISOString();

    const newSession: GameSession = {
      ...data,
      id: newId,
      hostId,
      hostName,
      memberIds: [hostId],
      createdAt: now,
      updatedAt: now,
    };

    const hostParticipant: SessionParticipant = {
      id: generateFirestoreId('part'),
      sessionId: newId,
      userId: hostId,
      name: `${hostName} (Anfitrião)`,
      ludopediaUser: currentUser?.ludopediaUser,
      avatarUrl: currentUser?.avatarUrl,
      status: 'confirmado',
      updatedAt: now,
    };

    const welcomeNotif: SessionNotification = {
      id: generateFirestoreId('notif'),
      sessionId: newId,
      title: 'Sessão Criada com Sucesso!',
      message: 'Adicione jogos da base oficial da Ludopedia e convide os amigos.',
      type: 'convite',
      recipientName: hostName,
      read: false,
      createdAt: now,
    };

    setSessions(prev => [newSession, ...prev]);
    setActiveSessionId(newId);
    setParticipantsMap(prev => ({ ...prev, [newId]: [hostParticipant] }));
    setNotificationsMap(prev => ({ ...prev, [newId]: [welcomeNotif] }));
    return newId;
  };

  const updateSession = async (sessionId: string, data: Partial<GameSession>) => {
    if (!ensureSessionMutable(sessionId)) return;
    const now = new Date().toISOString();

    if (cloudUid && !cloudSyncBlocked) {
      try {
        await updateCloudSession(sessionId, data);
      } catch (err) {
        handleApiError(err, 'Não foi possível atualizar a sessão.');
        return;
      }
    }

    setSessions(prev =>
      prev.map(s => (s.id === sessionId ? { ...s, ...data, updatedAt: now } : s)),
    );
  };

  const deleteSession = async (sessionId: string) => {
    if (cloudUid && !cloudSyncBlocked) {
      try {
        await deleteCloudSession(sessionId);
      } catch (err) {
        handleApiError(err, 'Não foi possível excluir esta sessão.');
        return;
      }
    }

    setSessions(prev => {
      const remaining = prev.filter(s => s.id !== sessionId);
      if (activeSessionId === sessionId) {
        setActiveSessionId(remaining.length > 0 ? remaining[0].id : null);
      }
      return remaining;
    });
  };

  const addParticipant = async (
    sessionId: string,
    p: { name: string; email?: string; ludopediaUser?: string },
  ) => {
    if (!ensureSessionMutable(sessionId)) return;

    let createdParticipant: SessionParticipant;

    if (cloudUid && !cloudSyncBlocked) {
      try {
        createdParticipant = await addCloudParticipant(sessionId, p);
      } catch (err) {
        handleApiError(err, 'Erro ao adicionar convidado.');
        throw err;
      }
    } else {
      createdParticipant = {
        id: generateFirestoreId('part'),
        sessionId,
        userId: generateFirestoreId('invite'),
        name: p.name,
        email: p.email,
        ludopediaUser: p.ludopediaUser,
        status: 'pendente',
        updatedAt: new Date().toISOString(),
      };
    }

    setParticipantsMap(prev => ({
      ...prev,
      [sessionId]: [...(prev[sessionId] || []), createdParticipant],
    }));

    await sendNotification(
      sessionId,
      `Convite para ${p.name}`,
      'Aguardando confirmação de presença para a sessão de board games.',
      'convite',
    );
  };

  const updateParticipantStatus = async (
    sessionId: string,
    participantId: string,
    status: ParticipantStatus,
  ) => {
    if (!ensureSessionMutable(sessionId)) return;
    const now = new Date().toISOString();

    if (cloudUid && !cloudSyncBlocked) {
      try {
        await updateCloudParticipantStatus(sessionId, participantId, status);
      } catch (err) {
        handleApiError(err, 'Erro ao atualizar presença.');
        return;
      }
    }

    setParticipantsMap(prev => ({
      ...prev,
      [sessionId]: (prev[sessionId] || []).map(p =>
        p.id === participantId ? { ...p, status, updatedAt: now } : p,
      ),
    }));

    const part = participantsMap[sessionId]?.find(p => p.id === participantId);
    if (part) {
      const statusText =
        status === 'confirmado'
          ? 'confirmou presença!'
          : status === 'recusado'
          ? 'não poderá comparecer.'
          : 'está pendente.';
      sendLocalWebNotification('Atualização de Presença', `${part.name} ${statusText}`);
      await sendNotification(
        sessionId,
        `Presença ${status.toUpperCase()}: ${part.name}`,
        `${part.name} ${statusText}`,
        'confirmacao',
      );
    }
  };

  const removeParticipant = async (sessionId: string, participantId: string) => {
    if (!ensureSessionMutable(sessionId)) return;

    if (cloudUid && !cloudSyncBlocked) {
      try {
        await removeCloudParticipant(sessionId, participantId);
      } catch (err) {
        handleApiError(err, 'Erro ao remover participante.');
        return;
      }
    }

    setParticipantsMap(prev => ({
      ...prev,
      [sessionId]: (prev[sessionId] || []).filter(p => p.id !== participantId),
    }));
  };

  const castVote = async (sessionId: string, gameId: string, voteType: VoteType) => {
    if (!ensureSessionMutable(sessionId)) return;
    const userId = cloudUid || 'user-local';
    const userName = currentUser?.displayName || 'Jogador';
    const now = new Date().toISOString();
    const voteId = `v-${userId}-${gameId}`;

    let savedVote: GameVote = {
      id: voteId,
      sessionId,
      gameId,
      userId,
      userName,
      vote: voteType,
      updatedAt: now,
    };

    if (cloudUid && !cloudSyncBlocked) {
      try {
        savedVote = await castCloudVote(sessionId, gameId, voteType);
      } catch (err) {
        handleApiError(err, 'Erro ao registrar voto na nuvem.');
        return;
      }
    }

    setVotesMap(prev => {
      const currentVotes = prev[sessionId] || [];
      const filtered = currentVotes.filter(v => !(v.gameId === gameId && v.userId === userId));
      return {
        ...prev,
        [sessionId]: [...filtered, savedVote],
      };
    });
  };

  const addGameToSession = async (
    sessionId: string,
    game: LudopediaGame,
    source: 'busca' | 'colecao',
  ) => {
    if (!ensureSessionMutable(sessionId)) return;

    const existing = gamesMap[sessionId] || [];
    if (existing.some(g => g.id_jogo === game.id_jogo)) {
      addToast('info', `O jogo "${game.nm_jogo}" já está na lista desta sessão!`);
      return;
    }

    const addedByName = currentUser?.displayName || 'Jogador';
    let candidate: CandidateGame;

    if (cloudUid && !cloudSyncBlocked) {
      try {
        candidate = await addCloudGameToSession(sessionId, game, source);
      } catch (err) {
        handleApiError(err, 'Erro ao adicionar jogo à sessão.');
        throw err;
      }
    } else {
      candidate = {
        id: generateFirestoreId('cg'),
        sessionId,
        id_jogo: game.id_jogo,
        nm_jogo: game.nm_jogo,
        thumb: game.thumb,
        link: game.link,
        addedByUserId: 'user-local',
        addedByName,
        source,
        qt_jogadores_min: game.qt_jogadores_min || 2,
        qt_jogadores_max: game.qt_jogadores_max || 4,
        vl_tempo_jogo: game.vl_tempo_jogo || 60,
        createdAt: new Date().toISOString(),
      };
    }

    setGamesMap(prev => ({
      ...prev,
      [sessionId]: [...(prev[sessionId] || []), candidate],
    }));

    await castVote(sessionId, candidate.id, 'quer_muito');

    await sendNotification(
      sessionId,
      `Jogo adicionado: ${game.nm_jogo}`,
      `${addedByName} adicionou "${game.nm_jogo}" via ${
        source === 'colecao' ? 'sua coleção na Ludopedia' : 'busca na Ludopedia'
      }.`,
      'votacao',
    );
  };

  const removeGameFromSession = async (sessionId: string, gameId: string) => {
    if (!ensureSessionMutable(sessionId)) return;

    if (cloudUid && !cloudSyncBlocked) {
      try {
        await removeCloudGameFromSession(sessionId, gameId);
      } catch (err) {
        handleApiError(err, 'Apenas o anfitrião ou quem adicionou o jogo pode removê-lo.');
        return;
      }
    }

    setGamesMap(prev => ({
      ...prev,
      [sessionId]: (prev[sessionId] || []).filter(g => g.id !== gameId),
    }));
    setVotesMap(prev => ({
      ...prev,
      [sessionId]: (prev[sessionId] || []).filter(v => v.gameId !== gameId),
    }));
    setSessions(prev =>
      prev.map(s =>
        s.id === sessionId && s.selectedGameId === gameId
          ? { ...s, selectedGameId: null, updatedAt: new Date().toISOString() }
          : s,
      ),
    );
    addToast('info', 'Jogo removido da sessão.');
  };

  const selectWinningGame = async (sessionId: string, gameId: string | null) => {
    if (!ensureSessionMutable(sessionId)) return;
    await updateSession(sessionId, { selectedGameId: gameId });
    if (gameId) {
      const game = gamesMap[sessionId]?.find(g => g.id === gameId);
      if (game) {
        sendLocalWebNotification('Jogo Escolhido para a Mesa!', `"${game.nm_jogo}" definido como o principal da sessão.`);
        await sendNotification(
          sessionId,
          `Jogo Principal Definido: ${game.nm_jogo}`,
          `O anfitrião fixou "${game.nm_jogo}" para a mesa desta sessão!`,
          'confirmacao',
        );
      }
    }
  };

  const recordMatch = async (
    sessionId: string,
    matchData: Omit<MatchRecord, 'id' | 'createdAt'>,
  ) => {
    const session = sessions.find(s => s.id === sessionId);
    const hostId = session?.hostId || cloudUid || 'user-local';
    const memberIds = sanitizeMemberIds(session?.memberIds, hostId);

    let savedMatch: MatchRecord;
    if (cloudUid && !cloudSyncBlocked) {
      try {
        savedMatch = await recordCloudMatch(matchData);
      } catch (err) {
        handleApiError(err, 'Erro ao salvar partida no ranking.');
        throw err;
      }
    } else {
      savedMatch = {
        ...matchData,
        id: generateFirestoreId('match'),
        sessionId,
        hostId,
        memberIds,
        createdAt: new Date().toISOString(),
      };
    }

    setMatches(prev => [savedMatch, ...prev]);

    await sendNotification(
      sessionId,
      `Partida Registrada: ${matchData.gameTitle}`,
      `Vencedor: ${matchData.winnerName}! Ranking e pontuação atualizados.`,
      'confirmacao',
    );
  };

  const connectLudopedia = async () => {
    authExpiredWarnedRef.current = false;
    setIsConnectingLudopedia(true);
    try {
      const url = await fetchOAuthUrl();
      const popup = window.open(
        url,
        'ludopedia_oauth',
        'width=620,height=720,menubar=no,toolbar=no,status=no,resizable=yes,scrollbars=yes',
      );

      if (!popup) {
        setIsConnectingLudopedia(false);
        addToast(
          'error',
          'Pop-up bloqueado pelo navegador. Permita pop-ups para este site e tente conectar novamente.',
        );
        return;
      }

      popupRef.current = popup;
      stopPopupPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPopupPolling();
        popupRef.current = null;
        setIsConnectingLudopedia(false);
        setCloudSyncBlocked(false);
        iamWarnedRef.current = false;
        authExpiredWarnedRef.current = false;
        const cfg = await refreshLudopediaConfig();
        if (cfg.isConnected) {
          const userGreeting = cfg.username ? `@${cfg.username}` : 'Jogador';
          addToast('success', `Conta da Ludopedia conectada! Bem-vindo, ${userGreeting}.`);
        }
      }, 500);
    } catch (err) {
      setIsConnectingLudopedia(false);
      addToast(
        'error',
        err instanceof Error ? err.message : 'Erro ao iniciar conexão com a Ludopedia.',
      );
    }
  };

  const disconnectLudopedia = async () => {
    try {
      await logoutLudopedia();
    } catch (err) {
      console.error('Erro ao encerrar sessão na Ludopedia:', err);
    }
    migratedUidsRef.current.clear();
    setCloudSyncBlocked(false);
    iamWarnedRef.current = false;
    authExpiredWarnedRef.current = false;
    setLudopediaConfigState(prev => ({
      ...getInitialLudopediaConfig(),
      hasAppKey: prev.hasAppKey,
      configured: prev.configured,
    }));
    setSessions([]);
    setActiveSessionId(null);
    setParticipantsMap({});
    setGamesMap({});
    setVotesMap({});
    setNotificationsMap({});
    setMatches([]);
    localStorage.removeItem(LOCAL_STORAGE_KEYS.sessions);
    localStorage.removeItem(LOCAL_STORAGE_KEYS.activeId);
    localStorage.removeItem(LOCAL_STORAGE_KEYS.participants);
    localStorage.removeItem(LOCAL_STORAGE_KEYS.games);
    localStorage.removeItem(LOCAL_STORAGE_KEYS.votes);
    localStorage.removeItem(LOCAL_STORAGE_KEYS.notifications);
    localStorage.removeItem(LOCAL_STORAGE_KEYS.matches);
    addToast('info', 'Conta da Ludopedia desconectada.');
  };

  return (
    <SessionContext.Provider
      value={{
        currentUser,
        authReady,
        isCloudAuthenticated,
        cloudSyncBlocked,
        isRetryingCloudSync,
        retryCloudSync,
        invitedSessionId,
        isJoiningSession,
        ludopediaConfig,
        isConnectingLudopedia,
        sessions,
        activeSessionId,
        activeSession,
        participants,
        candidateGames,
        votes,
        notifications,
        matches,
        isLoading,
        toasts,
        addToast,
        dismissToast,
        refreshLudopediaConfig,
        connectLudopedia,
        disconnectLudopedia,
        userVoteForGame,
        setActiveSessionId,
        createSession,
        updateSession,
        deleteSession,
        joinSessionById,
        dismissInvitePrompt,
        addParticipant,
        updateParticipantStatus,
        removeParticipant,
        addGameToSession,
        removeGameFromSession,
        castVote,
        selectWinningGame,
        sendNotification,
        recordMatch,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
};

export const useSessions = () => {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error('useSessions must be used within a SessionProvider');
  }
  return context;
};
