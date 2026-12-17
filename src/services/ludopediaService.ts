import type { LudopediaGame, LudopediaCollectionItem, LudopediaConfig } from '../types/index.ts';
import { buildApiUrl } from '../lib/apiConfig.ts';

export function getInitialLudopediaConfig(): LudopediaConfig {
  return {
    hasAppKey: false,
    userId: undefined,
    username: undefined,
    avatarUrl: undefined,
    isConnected: false,
    configured: false,
  };
}

export async function fetchAuthStatus(): Promise<LudopediaConfig> {
  try {
    const res = await fetch(buildApiUrl('/api/auth/status'), {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const data = (await res.json()) as {
        connected?: boolean;
        configured?: boolean;
        hasAppKey?: boolean;
        user?: { id_usuario?: number; usuario?: string; thumb?: string } | null;
      };
      return {
        hasAppKey: Boolean(data.hasAppKey),
        userId: data.user?.id_usuario,
        username: data.user?.usuario,
        avatarUrl: data.user?.thumb,
        isConnected: Boolean(data.connected),
        configured: Boolean(data.configured),
      };
    }
  } catch (err) {
    console.error('Failed to fetch Ludopedia auth status:', err);
  }
  return getInitialLudopediaConfig();
}

export async function fetchOAuthUrl(): Promise<string> {
  const res = await fetch(buildApiUrl('/api/auth/url'), {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  const data = (await res.json()) as { url?: string; error?: string };
  if (!res.ok || !data.url) {
    throw new Error(data.error || 'Falha ao obter URL de autorização da Ludopedia.');
  }
  return data.url;
}

export async function logoutLudopedia(): Promise<void> {
  const res = await fetch(buildApiUrl('/api/auth/logout'), {
    method: 'POST',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Erro ao desconectar conta da Ludopedia.');
  }
}

export async function testLudopediaConnection(): Promise<{
  id_usuario: number;
  usuario: string;
  thumb?: string;
}> {
  const res = await fetch(buildApiUrl('/api/ludopedia/me'), {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.error || 'Falha ao autenticar com a API da Ludopedia.');
  }

  return data;
}

export async function searchGames(
  query: string,
  page: number = 1,
  type: string = '',
): Promise<{ total: number; jogos: LudopediaGame[] }> {
  const url = new URL(buildApiUrl('/api/ludopedia/jogos'), window.location.origin);
  if (query) url.searchParams.append('search', query);
  url.searchParams.append('page', page.toString());
  if (type) url.searchParams.append('tp_jogo', type);

  const res = await fetch(url.toString(), {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.error || 'Erro ao buscar jogos na base da Ludopedia.');
  }

  return data;
}

export async function getGameDetails(id: number): Promise<LudopediaGame> {
  const res = await fetch(buildApiUrl(`/api/ludopedia/jogos/${id}`), {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.error || 'Erro ao obter detalhes do jogo na Ludopedia.');
  }

  return data.jogo || data;
}

export async function getUserCollection(
  lista: string = 'colecao',
  tp_jogo: string = 'b',
  search: string = '',
  page: number = 1,
): Promise<{ total: number; qt_base?: number; qt_exp?: number; colecao: LudopediaCollectionItem[] }> {
  const url = new URL(buildApiUrl('/api/ludopedia/colecao'), window.location.origin);
  url.searchParams.append('lista', lista);
  url.searchParams.append('tp_jogo', tp_jogo);
  if (search) url.searchParams.append('search', search);
  url.searchParams.append('page', page.toString());

  const res = await fetch(url.toString(), {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.error || 'Erro ao carregar coleção da Ludopedia.');
  }

  return data;
}
