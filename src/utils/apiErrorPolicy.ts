export interface ApiErrorInfo {
  status?: number;
  code?: string;
  message?: string;
}

export type ApiErrorResolution =
  | {
      kind: 'auth_expired';
      message: string;
    }
  | {
      kind: 'iam_blocked';
      message: string;
    }
  | {
      kind: 'generic';
      message: string;
    };

export function resolveSessionApiError(
  err: unknown,
  fallback: string,
): ApiErrorResolution {
  if (err && typeof err === 'object') {
    const info = err as ApiErrorInfo;
    if (info.status === 401) {
      return {
        kind: 'auth_expired',
        message:
          typeof info.message === 'string' && info.message.trim()
            ? info.message
            : 'Sua conexão com a Ludopedia expirou. Reconecte sua conta para sincronizar na nuvem.',
      };
    }
    if (info.code === 'IAM_PERMISSION_REQUIRED') {
      return {
        kind: 'iam_blocked',
        message:
          'Sincronização em nuvem aguardando permissão IAM (roles/datastore.user) no projeto Firebase.',
      };
    }
    if (typeof info.message === 'string' && info.message.trim()) {
      return {
        kind: 'generic',
        message: info.message,
      };
    }
  }

  return {
    kind: 'generic',
    message: fallback,
  };
}
