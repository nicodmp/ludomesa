import type { GameSession, SessionNotification } from '../types/index.ts';

export async function requestWebNotificationPermission(): Promise<boolean> {
  if (!('Notification' in window)) {
    return false;
  }
  if (Notification.permission === 'granted') {
    return true;
  }
  if (Notification.permission !== 'denied') {
    const perm = await Notification.requestPermission();
    return perm === 'granted';
  }
  return false;
}

export function sendLocalWebNotification(title: string, body: string, icon?: string) {
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: icon || '/favicon.ico',
      });
    } catch (e) {
      console.warn('Web notification dispatch error:', e);
    }
  }
}

export function generateSessionInviteMessage(session: GameSession, customName?: string): string {
  const greeting = customName ? `Fala ${customName}!` : 'Fala galera!';
  return `${greeting} Você foi convidado para a sessão de board games "${session.title}"!
📅 Data: ${session.date} às ${session.time}
📍 Local: ${session.location}
🎲 Votação de jogos aberta: Adicione seus jogos da Ludopedia e vote nos favoritos da noite!
Confirme sua presença no app LudoMesa: ${window.location.origin}?session=${session.id}`;
}

export function generateWhatsAppShareUrl(session: GameSession, customName?: string): string {
  const text = encodeURIComponent(generateSessionInviteMessage(session, customName));
  return `https://api.whatsapp.com/send?text=${text}`;
}
