import {
  api,
  AUTH_EVENT_NAME,
  isPasswordChangeRequiredMessage,
  type AuthHttpEvent,
} from '@/lib/api';
import {
  clearAuth,
  getSegmentRouteSlug,
  getToken,
  isEmpresaAtiva,
  isPlatformAdmin,
  isTenantUser,
  isValidAuthUserV2,
  requiresPasswordChange,
  setSessionUser,
  type PlatformAdminUser,
  type SegmentoRouteSlug,
  type StatusEmpresaCodigo,
  type TenantUser,
} from '@/lib/auth';

export type SessionValidationResult =
  | { status: 'authenticated_admin'; user: PlatformAdminUser }
  | {
      status: 'authenticated_tenant';
      user: TenantUser;
      segmentRoute: SegmentoRouteSlug | null;
    }
  | { status: 'password_change_required'; user?: TenantUser; message?: string }
  | {
      status: 'company_blocked';
      user?: TenantUser;
      companyStatus?: StatusEmpresaCodigo;
      message?: string;
    }
  | {
      status: 'unauthenticated';
      reason: 'missing_token' | 'expired_or_revoked' | 'invalid_profile' | 'not_found';
      message?: string;
    }
  | { status: 'forbidden'; message?: string }
  | { status: 'error'; message: string };

/**
 * Valida a sessão diretamente junto ao Backend V2 (`GET /api/auth/me`).
 * Nunca confia em dados de usuário ou módulo armazenados no localStorage.
 */
export async function verifySession(
  tokenOverride?: string,
): Promise<SessionValidationResult> {
  const token = tokenOverride?.trim() || getToken();
  if (!token) {
    clearAuth();
    return { status: 'unauthenticated', reason: 'missing_token' };
  }

  try {
    const profile = await api.auth.me(token);

    if (!isValidAuthUserV2(profile)) {
      clearAuth();
      return { status: 'unauthenticated', reason: 'invalid_profile' };
    }

    setSessionUser(profile);

    if (isPlatformAdmin(profile)) {
      return { status: 'authenticated_admin', user: profile };
    }

    if (isTenantUser(profile)) {
      if (requiresPasswordChange(profile)) {
        return { status: 'password_change_required', user: profile };
      }

      if (!isEmpresaAtiva(profile)) {
        return {
          status: 'company_blocked',
          user: profile,
          companyStatus: profile.empresa_status_codigo,
        };
      }

      return {
        status: 'authenticated_tenant',
        user: profile,
        segmentRoute: getSegmentRouteSlug(profile.segmento_codigo),
      };
    }

    clearAuth();
    return { status: 'unauthenticated', reason: 'invalid_profile' };
  } catch (err: any) {
    const status = Number(err?.status || 0);
    const message = typeof err?.message === 'string' ? err.message : '';

    if (status === 401) {
      clearAuth();
      return {
        status: 'unauthenticated',
        reason: 'expired_or_revoked',
        message: message || 'Sessão expirada ou revogada.',
      };
    }

    if (status === 404) {
      clearAuth();
      return {
        status: 'unauthenticated',
        reason: 'not_found',
        message: message || 'Usuário não encontrado.',
      };
    }

    if (status === 403) {
      if (isPasswordChangeRequiredMessage(message)) {
        return {
          status: 'password_change_required',
          message,
        };
      }
      return {
        status: 'forbidden',
        message: message || 'Acesso bloqueado.',
      };
    }

    return {
      status: 'error',
      message: message || 'Não foi possível validar sua sessão.',
    };
  }
}

export async function performLogout(): Promise<{ backendRevoked: boolean }> {
  const token = getToken();
  let backendRevoked = false;

  try {
    if (token) {
      await api.auth.logout(token);
      backendRevoked = true;
    }
  } catch {
    backendRevoked = false;
  } finally {
    clearAuth();
  }

  return { backendRevoked };
}

export function subscribeToAuthEvents(
  handler: (event: AuthHttpEvent) => void,
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const listener = (evt: Event) => {
    const customEvent = evt as CustomEvent<AuthHttpEvent>;
    if (customEvent?.detail) {
      handler(customEvent.detail);
    }
  };

  window.addEventListener(AUTH_EVENT_NAME, listener);
  return () => window.removeEventListener(AUTH_EVENT_NAME, listener);
}
