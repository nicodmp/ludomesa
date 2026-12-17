import React, { useState } from 'react';
import { useSessions } from '../context/SessionContext.tsx';
import { generateWhatsAppShareUrl, generateSessionInviteMessage } from '../services/notificationService.ts';
import { X, UserPlus, Mail, Share2, Copy, Check, MessageSquare } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  sessionId: string;
}

export const InviteParticipantModal: React.FC<Props> = ({ isOpen, onClose, sessionId }) => {
  const { addParticipant, activeSession } = useSessions();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [ludopediaUser, setLudopediaUser] = useState('');
  const [copied, setCopied] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen || !activeSession) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    try {
      setIsSubmitting(true);
      await addParticipant(sessionId, {
        name: name.trim(),
        email: email.trim() || undefined,
        ludopediaUser: ludopediaUser.trim() || undefined,
      });
      setName('');
      setEmail('');
      setLudopediaUser('');
      onClose();
    } catch (err) {
      console.error('Failed to add participant:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyInvite = () => {
    const text = generateSessionInviteMessage(activeSession, name || undefined);
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const whatsappUrl = generateWhatsAppShareUrl(activeSession, name || undefined);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-lg p-6 shadow-2xl text-zinc-100">
        <div className="flex items-center justify-between pb-4 border-b border-zinc-800">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-500/10 text-blue-400 rounded-xl">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Convidar Participante</h2>
              <p className="text-xs text-zinc-400">Adicione à lista de chamada e envie o link de confirmação</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="p-2 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300 mb-1">
              Nome do Amigo / Convidado *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="ex: Carlos Eduardo"
              className="w-full px-3 py-2 bg-zinc-800/80 border border-zinc-700 rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300 mb-1">
              Usuário da Ludopedia (Opcional)
            </label>
            <input
              type="text"
              value={ludopediaUser}
              onChange={e => setLudopediaUser(e.target.value)}
              placeholder="ex: meeple_br"
              className="w-full px-3 py-2 bg-zinc-800/80 border border-zinc-700 rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500"
            />
            <p className="text-[11px] text-zinc-400 mt-1">Permite puxar a coleção deste amigo para as sugestões da mesa.</p>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-300 mb-1">
              E-mail para Notificação (Opcional)
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-2.5 w-4 h-4 text-zinc-500" />
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="ex: amigo@email.com"
                className="w-full pl-9 pr-3 py-2 bg-zinc-800/80 border border-zinc-700 rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="p-3 bg-zinc-800/50 rounded-xl border border-zinc-750 flex flex-col gap-2">
            <span className="text-xs font-semibold text-zinc-300">Compartilhar Convite Rápido:</span>
            <div className="flex items-center gap-2">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="flex-1 flex items-center justify-center gap-2 py-2 px-3 bg-emerald-600 hover:bg-emerald-500 text-white font-medium rounded-lg text-xs transition"
              >
                <Share2 className="w-3.5 h-3.5" /> Enviar no WhatsApp
              </a>

              <button
                type="button"
                onClick={handleCopyInvite}
                className="flex items-center gap-1.5 py-2 px-3 bg-zinc-700 hover:bg-zinc-600 text-zinc-200 rounded-lg text-xs font-medium transition"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copiado!' : 'Copiar Texto'}
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-zinc-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm text-zinc-300 hover:bg-zinc-800 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-blue-500 hover:bg-blue-400 text-white font-bold rounded-xl text-sm transition shadow-lg shadow-blue-500/20"
            >
              {isSubmitting ? 'Adicionando...' : 'Adicionar Convidado'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
