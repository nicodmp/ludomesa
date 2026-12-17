import { Express, Request, Response } from 'express';
import { FieldValue, getAdminFirestore, isFirestorePermissionDenied } from './firebaseAdmin.ts';
import { isAllowedRequestOrigin, type LudopediaUserProfile } from './oauthHelpers.ts';
import {
  canDeleteGame,
  canDeleteParticipant,
  canDeleteSession,
  canJoinSession,
  canMutateSessionSubresource,
  canReadSession,
  canUpdateSession,
  getLudopediaUid,
  type ServerSessionRecord,
} from './sessionAuthz.ts';
import {
  buildGameVotePayload,
  buildMatchRecordPayload,
  buildNotificationPayload,
  buildParticipantPayload,
  buildSessionCreatePayload,
  buildSessionGamePayload,
  buildSessionUpdatePayload,
  generateFirestoreId,
  isValidFirestoreId,
  sanitizeMemberIds,
  toIsoTimestamp,
} from '../src/utils/firestorePayloads.ts';
import type {
  CandidateGame,
  GameSession,
  GameVote,
  MatchRecord,
  ParticipantStatus,
  SessionNotification,
  SessionParticipant,
  SessionStatus,
  VoteType,
} from '../src/types/index.ts';

type ResolveUserFn = (req: Request) => Promise<LudopediaUserProfile | null>;

function serializeSessionDoc(id: string, data: Record<string, unknown>): GameSession {
  return {
    id,
    title: String(data.title || ''),
    description: String(data.description || ''),
    date: String(data.date || ''),
    time: String(data.time || ''),
    location: String(data.location || ''),
    hostId: String(data.hostId || ''),
    hostName: String(data.hostName || 'Anfitrião'),
    maxPlayers: Number(data.maxPlayers || 4),
    status: (data.status as SessionStatus) || 'agendada',
    selectedGameId: typeof data.selectedGameId === 'string' ? data.selectedGameId : null,
    memberIds: Array.isArray(data.memberIds) ? (data.memberIds as string[]) : [],
    createdAt: toIsoTimestamp(data.createdAt),
    updatedAt: toIsoTimestamp(data.updatedAt),
  };
}

function serializeParticipantDoc(id: string, sessionId: string, data: Record<string, unknown>): SessionParticipant {
  return {
    id,
    sessionId: String(data.sessionId || sessionId),
    userId: String(data.userId || ''),
    name: String(data.name || ''),
    email: typeof data.email === 'string' ? data.email : undefined,
    ludopediaUser: typeof data.ludopediaUser === 'string' ? data.ludopediaUser : undefined,
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : undefined,
    status: (data.status as ParticipantStatus) || 'pendente',
    updatedAt: toIsoTimestamp(data.updatedAt),
  };
}

function serializeGameDoc(id: string, sessionId: string, data: Record<string, unknown>): CandidateGame {
  return {
    id,
    sessionId: String(data.sessionId || sessionId),
    id_jogo: Number(data.id_jogo || 0),
    nm_jogo: String(data.nm_jogo || ''),
    thumb: String(data.thumb || ''),
    link: String(data.link || ''),
    addedByUserId: String(data.addedByUserId || ''),
    addedByName: String(data.addedByName || ''),
    source: data.source === 'colecao' ? 'colecao' : 'busca',
    qt_jogadores_min: Number(data.qt_jogadores_min || 2),
    qt_jogadores_max: Number(data.qt_jogadores_max || 4),
    vl_tempo_jogo: Number(data.vl_tempo_jogo || 60),
    voteScore: typeof data.voteScore === 'number' ? data.voteScore : undefined,
    createdAt: toIsoTimestamp(data.createdAt),
  };
}

function serializeVoteDoc(id: string, sessionId: string, data: Record<string, unknown>): GameVote {
  return {
    id,
    sessionId: String(data.sessionId || sessionId),
    gameId: String(data.gameId || ''),
    userId: String(data.userId || ''),
    userName: String(data.userName || ''),
    vote: (data.vote as VoteType) || 'joga_se_der',
    updatedAt: toIsoTimestamp(data.updatedAt),
  };
}

function serializeNotifDoc(id: string, sessionId: string, data: Record<string, unknown>): SessionNotification {
  return {
    id,
    sessionId: String(data.sessionId || sessionId),
    recipientEmail: typeof data.recipientEmail === 'string' ? data.recipientEmail : undefined,
    recipientName: String(data.recipientName || 'Participantes'),
    title: String(data.title || ''),
    message: String(data.message || ''),
    type: (data.type as SessionNotification['type']) || 'lembrete',
    read: Boolean(data.read),
    createdAt: toIsoTimestamp(data.createdAt),
  };
}

function serializeMatchDoc(id: string, data: Record<string, unknown>): MatchRecord {
  return {
    id,
    sessionId: String(data.sessionId || ''),
    hostId: typeof data.hostId === 'string' ? data.hostId : undefined,
    memberIds: Array.isArray(data.memberIds) ? (data.memberIds as string[]) : undefined,
    gameId: Number(data.gameId || 0),
    gameTitle: String(data.gameTitle || ''),
    playedAt: String(data.playedAt || ''),
    winnerId: typeof data.winnerId === 'string' ? data.winnerId : undefined,
    winnerName: String(data.winnerName || ''),
    durationMinutes: Number(data.durationMinutes || 60),
    notes: typeof data.notes === 'string' ? data.notes : undefined,
    scores: Array.isArray(data.scores) ? (data.scores as MatchRecord['scores']) : [],
    createdAt: toIsoTimestamp(data.createdAt),
  };
}

function handleRouteError(res: Response, err: unknown, fallbackMessage: string) {
  console.error(fallbackMessage, err);
  if (isFirestorePermissionDenied(err)) {
    res.status(503).json({
      code: 'IAM_PERMISSION_REQUIRED',
      error:
        'O servidor ainda não tem permissão IAM (roles/datastore.user) no projeto Firebase para acessar o Firestore.',
    });
    return;
  }
  res.status(500).json({ error: fallbackMessage });
}

export function registerSessionRoutes(app: Express, resolveLudopediaUser: ResolveUserFn): void {
  async function requireAuth(
    req: Request,
    res: Response,
    requireMutationOrigin: boolean,
  ): Promise<{ user: LudopediaUserProfile; uid: string } | null> {
    if (requireMutationOrigin && !isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Origem não autorizada.' });
      return null;
    }

    const user = await resolveLudopediaUser(req);
    if (!user?.id_usuario || !user?.usuario) {
      res.status(401).json({
        error: 'Conecte sua conta da Ludopedia para sincronizar sessões na nuvem.',
      });
      return null;
    }

    return { user, uid: getLudopediaUid(user.id_usuario) };
  }

  // GET /api/sessions - List sessions where authenticated Ludopedia user is host or member
  app.get('/api/sessions', async (req: Request, res: Response) => {
    const authCtx = await requireAuth(req, res, false);
    if (!authCtx) return;

    try {
      const db = getAdminFirestore();
      const snap = await db
        .collection('sessions')
        .where('memberIds', 'array-contains', authCtx.uid)
        .limit(50)
        .get();

      const sessions = snap.docs
        .map(d => serializeSessionDoc(d.id, d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      res.json({ sessions });
    } catch (err) {
      handleRouteError(res, err, 'Erro ao listar sessões na nuvem.');
    }
  });

  // GET /api/sessions/:sessionId - Load a session and its subcollections
  app.get('/api/sessions/:sessionId', async (req: Request, res: Response) => {
    const authCtx = await requireAuth(req, res, false);
    if (!authCtx) return;

    const sessionId = req.params.sessionId;
    if (!isValidFirestoreId(sessionId)) {
      res.status(400).json({ error: 'Identificador de sessão inválido.' });
      return;
    }

    try {
      const db = getAdminFirestore();
      const sessionRef = db.collection('sessions').doc(sessionId);
      const sessionSnap = await sessionRef.get();
      if (!sessionSnap.exists) {
        res.status(404).json({ error: 'Sessão não encontrada.' });
        return;
      }

      const raw = sessionSnap.data() as Record<string, unknown>;
      const session = serializeSessionDoc(sessionSnap.id, raw);
      if (!canReadSession(session as ServerSessionRecord, authCtx.uid)) {
        res.status(403).json({ error: 'Você não participa desta sessão.' });
        return;
      }

      const [partSnap, gameSnap, voteSnap, notifSnap] = await Promise.all([
        sessionRef.collection('participants').limit(50).get(),
        sessionRef.collection('games').limit(50).get(),
        sessionRef.collection('votes').limit(100).get(),
        sessionRef.collection('notifications').limit(50).get(),
      ]);

      const participants = partSnap.docs.map(d => serializeParticipantDoc(d.id, sessionId, d.data()));
      const games = gameSnap.docs.map(d => serializeGameDoc(d.id, sessionId, d.data()));
      const votes = voteSnap.docs.map(d => serializeVoteDoc(d.id, sessionId, d.data()));
      const notifications = notifSnap.docs
        .map(d => serializeNotifDoc(d.id, sessionId, d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      res.json({ session, participants, games, votes, notifications });
    } catch (err) {
      handleRouteError(res, err, 'Erro ao carregar detalhes da sessão.');
    }
  });

  // POST /api/sessions - Create a new session in Firestore
  app.post('/api/sessions', async (req: Request, res: Response) => {
    const authCtx = await requireAuth(req, res, true);
    if (!authCtx) return;

    const body = req.body as Partial<GameSession>;
    const sessionId = generateFirestoreId('sessao');
    const partId = `part-${authCtx.uid}`;
    const notifId = generateFirestoreId('notif');

    try {
      const db = getAdminFirestore();
      const nowIso = new Date().toISOString();
      const sessionPayload = buildSessionCreatePayload(
        {
          title: body.title || 'Sessão de Jogos',
          description: body.description || '',
          date: body.date || nowIso.slice(0, 10),
          time: body.time || '19:30',
          location: body.location || 'A definir',
          maxPlayers: Number(body.maxPlayers || 5),
          status: (body.status as SessionStatus) || 'agendada',
          selectedGameId: body.selectedGameId,
        },
        authCtx.uid,
        authCtx.user.usuario,
        FieldValue.serverTimestamp(),
      );

      const participantPayload = buildParticipantPayload(
        {
          sessionId,
          userId: authCtx.uid,
          name: `${authCtx.user.usuario} (Anfitrião)`,
          ludopediaUser: authCtx.user.usuario,
          avatarUrl: authCtx.user.thumb,
          status: 'confirmado',
        },
        FieldValue.serverTimestamp(),
      );

      const welcomeNotifPayload = buildNotificationPayload(
        {
          sessionId,
          title: 'Sessão Criada com Sucesso!',
          message: 'Adicione jogos da base oficial da Ludopedia e convide os amigos.',
          type: 'convite',
          recipientName: authCtx.user.usuario,
          read: false,
        },
        FieldValue.serverTimestamp(),
      );

      const sessionRef = db.collection('sessions').doc(sessionId);
      const batch = db.batch();
      batch.set(sessionRef, sessionPayload);
      batch.set(sessionRef.collection('participants').doc(partId), participantPayload);
      batch.set(sessionRef.collection('notifications').doc(notifId), welcomeNotifPayload);
      await batch.commit();

      res.status(201).json({
        session: serializeSessionDoc(sessionId, { ...sessionPayload, createdAt: nowIso, updatedAt: nowIso }),
        participant: serializeParticipantDoc(partId, sessionId, { ...participantPayload, updatedAt: nowIso }),
        notification: serializeNotifDoc(notifId, sessionId, { ...welcomeNotifPayload, createdAt: nowIso }),
      });
    } catch (err) {
      handleRouteError(res, err, 'Erro ao criar sessão na nuvem.');
    }
  });

  // POST /api/sessions/migrate - Migrate local-only sessions created before Ludopedia login
  app.post('/api/sessions/migrate', async (req: Request, res: Response) => {
    const authCtx = await requireAuth(req, res, true);
    if (!authCtx) return;

    const body = req.body as {
      sessions?: GameSession[];
      participantsMap?: Record<string, SessionParticipant[]>;
      gamesMap?: Record<string, CandidateGame[]>;
      votesMap?: Record<string, GameVote[]>;
      notificationsMap?: Record<string, SessionNotification[]>;
      matches?: MatchRecord[];
    };

    const localSessions = (body.sessions || []).filter(s => s.hostId === 'user-local').slice(0, 10);
    if (localSessions.length === 0) {
      res.json({ migratedIds: [] });
      return;
    }

    try {
      const db = getAdminFirestore();
      const migratedIds: string[] = [];

      for (const s of localSessions) {
        const sid = isValidFirestoreId(s.id) ? s.id : generateFirestoreId('sessao');
        const sessionRef = db.collection('sessions').doc(sid);
        const existingSnap = await sessionRef.get();
        if (existingSnap.exists) continue;

        const batch = db.batch();
        batch.set(
          sessionRef,
          buildSessionCreatePayload(
            {
              title: s.title,
              description: s.description,
              date: s.date,
              time: s.time,
              location: s.location,
              maxPlayers: s.maxPlayers,
              status: s.status,
              selectedGameId: s.selectedGameId,
            },
            authCtx.uid,
            authCtx.user.usuario,
            FieldValue.serverTimestamp(),
          ),
        );

        const parts = (body.participantsMap?.[s.id] || []).slice(0, 25);
        for (const p of parts) {
          const pid = isValidFirestoreId(p.id) ? p.id : generateFirestoreId('part');
          const mappedUserId = p.userId === 'user-local' ? authCtx.uid : p.userId;
          batch.set(
            sessionRef.collection('participants').doc(pid),
            buildParticipantPayload(
              {
                sessionId: sid,
                userId: mappedUserId,
                name: p.userId === 'user-local' ? `${authCtx.user.usuario} (Anfitrião)` : p.name,
                email: p.email,
                ludopediaUser: p.userId === 'user-local' ? authCtx.user.usuario : p.ludopediaUser,
                avatarUrl: p.userId === 'user-local' ? authCtx.user.thumb : p.avatarUrl,
                status: p.status,
              },
              FieldValue.serverTimestamp(),
            ),
          );
        }

        const games = (body.gamesMap?.[s.id] || []).slice(0, 50);
        for (const g of games) {
          const gid = isValidFirestoreId(g.id) ? g.id : generateFirestoreId('cg');
          batch.set(
            sessionRef.collection('games').doc(gid),
            buildSessionGamePayload(
              {
                ...g,
                sessionId: sid,
                addedByUserId: authCtx.uid,
                addedByName: g.addedByName || authCtx.user.usuario,
              },
              FieldValue.serverTimestamp(),
            ),
          );
        }

        const votes = (body.votesMap?.[s.id] || []).slice(0, 100);
        for (const v of votes) {
          if (v.userId !== 'user-local' && v.userId !== authCtx.uid) continue;
          const vid = `v-${authCtx.uid}-${v.gameId}`;
          if (!isValidFirestoreId(vid)) continue;
          batch.set(
            sessionRef.collection('votes').doc(vid),
            buildGameVotePayload(
              {
                sessionId: sid,
                gameId: v.gameId,
                userId: authCtx.uid,
                userName: authCtx.user.usuario,
                vote: v.vote,
              },
              FieldValue.serverTimestamp(),
            ),
          );
        }

        const notifs = (body.notificationsMap?.[s.id] || []).slice(0, 50);
        for (const n of notifs) {
          const nid = isValidFirestoreId(n.id) ? n.id : generateFirestoreId('notif');
          batch.set(
            sessionRef.collection('notifications').doc(nid),
            buildNotificationPayload({ ...n, sessionId: sid }, FieldValue.serverTimestamp()),
          );
        }

        const relatedMatches = (body.matches || []).filter(m => m.sessionId === s.id).slice(0, 20);
        for (const m of relatedMatches) {
          const mid = isValidFirestoreId(m.id) ? m.id : generateFirestoreId('match');
          batch.set(
            db.collection('matches').doc(mid),
            buildMatchRecordPayload({ ...m, sessionId: sid }, authCtx.uid, [authCtx.uid], FieldValue.serverTimestamp()),
          );
        }

        await batch.commit();
        migratedIds.push(sid);
      }

      res.json({ migratedIds });
    } catch (err) {
      handleRouteError(res, err, 'Erro ao sincronizar sessões locais com a nuvem.');
    }
  });

  // PATCH /api/sessions/:sessionId - Update session metadata, status, or selectedGameId
  app.patch('/api/sessions/:sessionId', async (req: Request, res: Response) => {
    const authCtx = await requireAuth(req, res, true);
    if (!authCtx) return;

    const sessionId = req.params.sessionId;
    if (!isValidFirestoreId(sessionId)) {
      res.status(400).json({ error: 'Identificador de sessão inválido.' });
      return;
    }

    try {
      const db = getAdminFirestore();
      const sessionRef = db.collection('sessions').doc(sessionId);
      const snap = await sessionRef.get();
      const existing = snap.exists ? serializeSessionDoc(snap.id, snap.data() as Record<string, unknown>) : null;
      const patchKeys = Object.keys((req.body || {}) as Record<string, unknown>).filter(k => k !== 'updatedAt');

      const authz = canUpdateSession(existing as ServerSessionRecord | null, authCtx.uid, patchKeys);
      if (!authz.allowed) {
        res.status(authz.statusCode || 403).json({ error: authz.reason });
        return;
      }

      const updatePayload = buildSessionUpdatePayload(req.body as Partial<GameSession>, FieldValue.serverTimestamp());
      await sessionRef.update(updatePayload);
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err, 'Erro ao atualizar sessão.');
    }
  });

  // DELETE /api/sessions/:sessionId - Host deletes session and subcollections
  app.delete('/api/sessions/:sessionId', async (req: Request, res: Response) => {
    const authCtx = await requireAuth(req, res, true);
    if (!authCtx) return;

    const sessionId = req.params.sessionId;
    if (!isValidFirestoreId(sessionId)) {
      res.status(400).json({ error: 'Identificador de sessão inválido.' });
      return;
    }

    try {
      const db = getAdminFirestore();
      const sessionRef = db.collection('sessions').doc(sessionId);
      const snap = await sessionRef.get();
      const existing = snap.exists ? serializeSessionDoc(snap.id, snap.data() as Record<string, unknown>) : null;

      const authz = canDeleteSession(existing as ServerSessionRecord | null, authCtx.uid);
      if (!authz.allowed) {
        res.status(authz.statusCode || 403).json({ error: authz.reason });
        return;
      }

      for (const sub of ['participants', 'games', 'votes', 'notifications'] as const) {
        const subSnap = await sessionRef.collection(sub).limit(100).get();
        if (!subSnap.empty) {
          const batch = db.batch();
          subSnap.docs.forEach(d => batch.delete(d.ref));
          await batch.commit();
        }
      }
      await sessionRef.delete();
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err, 'Erro ao excluir sessão.');
    }
  });

  // POST /api/sessions/:sessionId/join - Invited user joins shared session
  app.post('/api/sessions/:sessionId/join', async (req: Request, res: Response) => {
    const authCtx = await requireAuth(req, res, true);
    if (!authCtx) return;

    const sessionId = req.params.sessionId;
    if (!isValidFirestoreId(sessionId)) {
      res.status(400).json({ error: 'Link de sessão inválido.' });
      return;
    }

    try {
      const db = getAdminFirestore();
      const sessionRef = db.collection('sessions').doc(sessionId);
      const snap = await sessionRef.get();
      const existing = snap.exists ? serializeSessionDoc(snap.id, snap.data() as Record<string, unknown>) : null;

      const authz = canJoinSession(existing as ServerSessionRecord | null, authCtx.uid);
      if (!authz.allowed || !existing) {
        res.status(authz.statusCode || 403).json({ error: authz.reason });
        return;
      }

      const alreadyMember = canReadSession(existing as ServerSessionRecord, authCtx.uid);
      if (!alreadyMember) {
        const partId = `part-${authCtx.uid}`;
        const batch = db.batch();
        batch.update(sessionRef, {
          memberIds: FieldValue.arrayUnion(authCtx.uid),
          updatedAt: FieldValue.serverTimestamp(),
        });
        batch.set(
          sessionRef.collection('participants').doc(partId),
          buildParticipantPayload(
            {
              sessionId,
              userId: authCtx.uid,
              name: authCtx.user.usuario,
              ludopediaUser: authCtx.user.usuario,
              avatarUrl: authCtx.user.thumb,
              status: 'confirmado',
            },
            FieldValue.serverTimestamp(),
          ),
        );
        await batch.commit();
      }

      res.json({ ok: true, alreadyMember });
    } catch (err) {
      handleRouteError(res, err, 'Erro ao entrar na sessão compartilhada.');
    }
  });

  // POST /api/sessions/:sessionId/participants
  app.post('/api/sessions/:sessionId/participants', async (req: Request, res: Response) => {
    const authCtx = await requireAuth(req, res, true);
    if (!authCtx) return;

    const sessionId = req.params.sessionId;
    if (!isValidFirestoreId(sessionId)) {
      res.status(400).json({ error: 'Identificador de sessão inválido.' });
      return;
    }

    try {
      const db = getAdminFirestore();
      const sessionRef = db.collection('sessions').doc(sessionId);
      const snap = await sessionRef.get();
      const existing = snap.exists ? serializeSessionDoc(snap.id, snap.data() as Record<string, unknown>) : null;
      const authz = canMutateSessionSubresource(existing as ServerSessionRecord | null, authCtx.uid);
      if (!authz.allowed) {
        res.status(authz.statusCode || 403).json({ error: authz.reason });
        return;
      }

      const body = req.body as { name?: string; email?: string; ludopediaUser?: string };
      const partId = generateFirestoreId('part');
      const nowIso = new Date().toISOString();
      const payload = buildParticipantPayload(
        {
          sessionId,
          userId: generateFirestoreId('invite'),
          name: body.name || 'Convidado',
          email: body.email,
          ludopediaUser: body.ludopediaUser,
          status: 'pendente',
        },
        FieldValue.serverTimestamp(),
      );

      await sessionRef.collection('participants').doc(partId).set(payload);
      res.status(201).json({
        participant: serializeParticipantDoc(partId, sessionId, { ...payload, updatedAt: nowIso }),
      });
    } catch (err) {
      handleRouteError(res, err, 'Erro ao adicionar participante.');
    }
  });

  // PATCH /api/sessions/:sessionId/participants/:participantId
  app.patch('/api/sessions/:sessionId/participants/:participantId', async (req: Request, res: Response) => {
    const authCtx = await requireAuth(req, res, true);
    if (!authCtx) return;

    const { sessionId, participantId } = req.params;
    if (!isValidFirestoreId(sessionId) || !isValidFirestoreId(participantId)) {
      res.status(400).json({ error: 'Identificador inválido.' });
      return;
    }

    try {
      const db = getAdminFirestore();
      const sessionRef = db.collection('sessions').doc(sessionId);
      const snap = await sessionRef.get();
      const existing = snap.exists ? serializeSessionDoc(snap.id, snap.data() as Record<string, unknown>) : null;
      const authz = canMutateSessionSubresource(existing as ServerSessionRecord | null, authCtx.uid);
      if (!authz.allowed) {
        res.status(authz.statusCode || 403).json({ error: authz.reason });
        return;
      }

      const status = (req.body as { status?: ParticipantStatus })?.status;
      if (!status || !['confirmado', 'pendente', 'recusado'].includes(status)) {
        res.status(400).json({ error: 'Status de participante inválido.' });
        return;
      }

      await sessionRef.collection('participants').doc(participantId).update({
        status,
        updatedAt: FieldValue.serverTimestamp(),
      });
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err, 'Erro ao atualizar presença do participante.');
    }
  });

  // DELETE /api/sessions/:sessionId/participants/:participantId
  app.delete('/api/sessions/:sessionId/participants/:participantId', async (req: Request, res: Response) => {
    const authCtx = await requireAuth(req, res, true);
    if (!authCtx) return;

    const { sessionId, participantId } = req.params;
    if (!isValidFirestoreId(sessionId) || !isValidFirestoreId(participantId)) {
      res.status(400).json({ error: 'Identificador inválido.' });
      return;
    }

    try {
      const db = getAdminFirestore();
      const sessionRef = db.collection('sessions').doc(sessionId);
      const [sessionSnap, partSnap] = await Promise.all([
        sessionRef.get(),
        sessionRef.collection('participants').doc(participantId).get(),
      ]);

      const existing = sessionSnap.exists
        ? serializeSessionDoc(sessionSnap.id, sessionSnap.data() as Record<string, unknown>)
        : null;
      const partUserId = String((partSnap.data() as Record<string, unknown> | undefined)?.userId || '');
      const authz = canDeleteParticipant(existing as ServerSessionRecord | null, partUserId, authCtx.uid);
      if (!authz.allowed) {
        res.status(authz.statusCode || 403).json({ error: authz.reason });
        return;
      }

      await partSnap.ref.delete();
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err, 'Erro ao remover participante.');
    }
  });

  // POST /api/sessions/:sessionId/games
  app.post('/api/sessions/:sessionId/games', async (req: Request, res: Response) => {
    const authCtx = await requireAuth(req, res, true);
    if (!authCtx) return;

    const sessionId = req.params.sessionId;
    if (!isValidFirestoreId(sessionId)) {
      res.status(400).json({ error: 'Identificador de sessão inválido.' });
      return;
    }

    try {
      const db = getAdminFirestore();
      const sessionRef = db.collection('sessions').doc(sessionId);
      const snap = await sessionRef.get();
      const existing = snap.exists ? serializeSessionDoc(snap.id, snap.data() as Record<string, unknown>) : null;
      const authz = canMutateSessionSubresource(existing as ServerSessionRecord | null, authCtx.uid);
      if (!authz.allowed) {
        res.status(authz.statusCode || 403).json({ error: authz.reason });
        return;
      }

      const body = req.body as Partial<CandidateGame>;
      const gameId = generateFirestoreId('cg');
      const nowIso = new Date().toISOString();
      const payload = buildSessionGamePayload(
        {
          sessionId,
          id_jogo: Number(body.id_jogo || 1),
          nm_jogo: body.nm_jogo || 'Jogo de Tabuleiro',
          thumb: body.thumb || '',
          link: body.link || '',
          addedByUserId: authCtx.uid,
          addedByName: authCtx.user.usuario,
          source: body.source === 'colecao' ? 'colecao' : 'busca',
          qt_jogadores_min: Number(body.qt_jogadores_min || 2),
          qt_jogadores_max: Number(body.qt_jogadores_max || 4),
          vl_tempo_jogo: Number(body.vl_tempo_jogo || 60),
        },
        FieldValue.serverTimestamp(),
      );

      await sessionRef.collection('games').doc(gameId).set(payload);
      res.status(201).json({
        game: serializeGameDoc(gameId, sessionId, { ...payload, createdAt: nowIso }),
      });
    } catch (err) {
      handleRouteError(res, err, 'Erro ao adicionar jogo à sessão.');
    }
  });

  // DELETE /api/sessions/:sessionId/games/:gameId
  app.delete('/api/sessions/:sessionId/games/:gameId', async (req: Request, res: Response) => {
    const authCtx = await requireAuth(req, res, true);
    if (!authCtx) return;

    const { sessionId, gameId } = req.params;
    if (!isValidFirestoreId(sessionId) || !isValidFirestoreId(gameId)) {
      res.status(400).json({ error: 'Identificador inválido.' });
      return;
    }

    try {
      const db = getAdminFirestore();
      const sessionRef = db.collection('sessions').doc(sessionId);
      const [sessionSnap, gameSnap] = await Promise.all([
        sessionRef.get(),
        sessionRef.collection('games').doc(gameId).get(),
      ]);

      const existing = sessionSnap.exists
        ? serializeSessionDoc(sessionSnap.id, sessionSnap.data() as Record<string, unknown>)
        : null;
      const baseAuthz = canMutateSessionSubresource(existing as ServerSessionRecord | null, authCtx.uid);
      if (!baseAuthz.allowed) {
        res.status(baseAuthz.statusCode || 403).json({ error: baseAuthz.reason });
        return;
      }
      if (!gameSnap.exists) {
        res.status(404).json({ error: 'Jogo não encontrado nesta sessão.' });
        return;
      }
      const addedByUserId = String((gameSnap.data() as Record<string, unknown> | undefined)?.addedByUserId || '');
      const authz = canDeleteGame(existing as ServerSessionRecord | null, addedByUserId, authCtx.uid);
      if (!authz.allowed) {
        res.status(authz.statusCode || 403).json({ error: authz.reason });
        return;
      }

      const votesSnap = await sessionRef
        .collection('votes')
        .where('gameId', '==', gameId)
        .limit(100)
        .get();

      const batch = db.batch();
      batch.delete(gameSnap.ref);
      votesSnap.docs.forEach(d => batch.delete(d.ref));
      if (existing && existing.selectedGameId === gameId) {
        batch.update(sessionRef, {
          selectedGameId: null,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      await batch.commit();
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err, 'Erro ao remover jogo da sessão.');
    }
  });

  // PUT /api/sessions/:sessionId/votes/:gameId
  app.put('/api/sessions/:sessionId/votes/:gameId', async (req: Request, res: Response) => {
    const authCtx = await requireAuth(req, res, true);
    if (!authCtx) return;

    const { sessionId, gameId } = req.params;
    if (!isValidFirestoreId(sessionId) || !isValidFirestoreId(gameId)) {
      res.status(400).json({ error: 'Identificador inválido.' });
      return;
    }

    try {
      const db = getAdminFirestore();
      const sessionRef = db.collection('sessions').doc(sessionId);
      const snap = await sessionRef.get();
      const existing = snap.exists ? serializeSessionDoc(snap.id, snap.data() as Record<string, unknown>) : null;
      const authz = canMutateSessionSubresource(existing as ServerSessionRecord | null, authCtx.uid);
      if (!authz.allowed) {
        res.status(authz.statusCode || 403).json({ error: authz.reason });
        return;
      }

      const vote = (req.body as { vote?: VoteType })?.vote;
      if (!vote || !['quer_muito', 'joga_se_der', 'passo'].includes(vote)) {
        res.status(400).json({ error: 'Tipo de voto inválido.' });
        return;
      }

      const voteId = `v-${authCtx.uid}-${gameId}`;
      const nowIso = new Date().toISOString();
      const payload = buildGameVotePayload(
        {
          sessionId,
          gameId,
          userId: authCtx.uid,
          userName: authCtx.user.usuario,
          vote,
        },
        FieldValue.serverTimestamp(),
      );

      await sessionRef.collection('votes').doc(voteId).set(payload);
      res.json({
        vote: serializeVoteDoc(voteId, sessionId, { ...payload, updatedAt: nowIso }),
      });
    } catch (err) {
      handleRouteError(res, err, 'Erro ao registrar voto.');
    }
  });

  // POST /api/sessions/:sessionId/notifications
  app.post('/api/sessions/:sessionId/notifications', async (req: Request, res: Response) => {
    const authCtx = await requireAuth(req, res, true);
    if (!authCtx) return;

    const sessionId = req.params.sessionId;
    if (!isValidFirestoreId(sessionId)) {
      res.status(400).json({ error: 'Identificador de sessão inválido.' });
      return;
    }

    try {
      const db = getAdminFirestore();
      const sessionRef = db.collection('sessions').doc(sessionId);
      const snap = await sessionRef.get();
      const existing = snap.exists ? serializeSessionDoc(snap.id, snap.data() as Record<string, unknown>) : null;
      if (!existing || !canReadSession(existing as ServerSessionRecord, authCtx.uid)) {
        res.status(403).json({ error: 'Você não participa desta sessão.' });
        return;
      }

      const body = req.body as Partial<SessionNotification>;
      const notifId = generateFirestoreId('notif');
      const nowIso = new Date().toISOString();
      const payload = buildNotificationPayload(
        {
          sessionId,
          recipientEmail: body.recipientEmail,
          recipientName: body.recipientName || 'Participantes da Sessão',
          title: body.title || 'Atualização',
          message: body.message || '',
          type: body.type || 'lembrete',
          read: false,
        },
        FieldValue.serverTimestamp(),
      );

      await sessionRef.collection('notifications').doc(notifId).set(payload);
      res.status(201).json({
        notification: serializeNotifDoc(notifId, sessionId, { ...payload, createdAt: nowIso }),
      });
    } catch (err) {
      handleRouteError(res, err, 'Erro ao registrar notificação.');
    }
  });

  // GET /api/matches
  app.get('/api/matches', async (req: Request, res: Response) => {
    const authCtx = await requireAuth(req, res, false);
    if (!authCtx) return;

    try {
      const db = getAdminFirestore();
      const snap = await db
        .collection('matches')
        .where('memberIds', 'array-contains', authCtx.uid)
        .limit(50)
        .get();

      const matches = snap.docs
        .map(d => serializeMatchDoc(d.id, d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      res.json({ matches });
    } catch (err) {
      handleRouteError(res, err, 'Erro ao carregar histórico de partidas.');
    }
  });

  // POST /api/matches
  app.post('/api/matches', async (req: Request, res: Response) => {
    const authCtx = await requireAuth(req, res, true);
    if (!authCtx) return;

    const body = req.body as Omit<MatchRecord, 'id' | 'createdAt'>;
    if (!body?.sessionId || !isValidFirestoreId(body.sessionId)) {
      res.status(400).json({ error: 'Sessão inválida.' });
      return;
    }

    try {
      const db = getAdminFirestore();
      const sessionSnap = await db.collection('sessions').doc(body.sessionId).get();
      const session = sessionSnap.exists
        ? serializeSessionDoc(sessionSnap.id, sessionSnap.data() as Record<string, unknown>)
        : null;
      if (!session || !canReadSession(session as ServerSessionRecord, authCtx.uid)) {
        res.status(403).json({ error: 'Você não participa desta sessão.' });
        return;
      }

      const matchId = generateFirestoreId('match');
      const nowIso = new Date().toISOString();
      const memberIds = sanitizeMemberIds(session.memberIds, session.hostId);
      const payload = buildMatchRecordPayload(
        body,
        session.hostId,
        memberIds,
        FieldValue.serverTimestamp(),
      );

      await db.collection('matches').doc(matchId).set(payload);
      res.status(201).json({
        match: serializeMatchDoc(matchId, { ...payload, createdAt: nowIso }),
      });
    } catch (err) {
      handleRouteError(res, err, 'Erro ao registrar partida no ranking.');
    }
  });
}
