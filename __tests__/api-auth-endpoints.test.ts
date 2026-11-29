import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  api,
  ApiError,
  AUTH_EVENT_NAME,
  getApiBase,
  type AuthHttpEvent,
} from '@/lib/api';
import { clearAuth, isTenantUser, saveAuth, type TenantUser } from '@/lib/auth';

const TENANT_FIXTURE: TenantUser = {
  id: 'usr-v2-1',
  email: 'gestor@empresa.com.br',
  nome: 'Gestor V2',
  actorTipo: 'usuario',
  empresa_id: 'emp-v2-1',
  empresa_status_id: 2,
  empresa_status_codigo: 'ativa',
  segmento_id: 1,
  segmento_codigo: 'lojas',
  perfil_id: 'perf-1',
  perfil_codigo: 'admin_empresa',
  status_usuario_id: 1,
  status_usuario_codigo: 'ativo',
  primeiro_acesso_obrigatorio: false,
  forcar_troca_senha: false,
  status_senha: 'ACTIVE',
  permissoes: ['configuracoes.empresa'],
};

describe('API Auth Endpoints Configuration (V2)', () => {
  const originalEnv = process.env.NEXT_PUBLIC_API_URL;

  beforeEach(() => {
    clearAuth();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    clearAuth();
    process.env.NEXT_PUBLIC_API_URL = originalEnv;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('normalizes getApiBase correctly across different URL variations', () => {
    process.env.NEXT_PUBLIC_API_URL = 'https://api.nexaerp.com.br';
    expect(getApiBase()).toBe('https://api.nexaerp.com.br/api');

    process.env.NEXT_PUBLIC_API_URL = 'https://api.nexaerp.com.br/';
    expect(getApiBase()).toBe('https://api.nexaerp.com.br/api');

    process.env.NEXT_PUBLIC_API_URL = 'https://api.nexaerp.com.br/api';
    expect(getApiBase()).toBe('https://api.nexaerp.com.br/api');

    process.env.NEXT_PUBLIC_API_URL = 'https://api.nexaerp.com.br/api/';
    expect(getApiBase()).toBe('https://api.nexaerp.com.br/api');

    process.env.NEXT_PUBLIC_API_URL = 'https://api.nexaerp.com.br/api/auth/login';
    expect(getApiBase()).toBe('https://api.nexaerp.com.br/api');

    delete process.env.NEXT_PUBLIC_API_URL;
    expect(getApiBase()).toBe('https://api.nexaerp.com.br/api');
  });

  it('calls /auth/login and returns V2 LoginResponse without requiring legacy fields', async () => {
    const mockResponse = {
      access_token: 'v2-jwt-token-123',
      actorTipo: 'usuario' as const,
      primeiroAcessoObrigatorio: false,
      user: TENANT_FIXTURE,
    };

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => mockResponse,
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await api.auth.login('gestor@empresa.com.br', 'SenhaSegura@123');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, options] = fetchMock.mock.calls[0];

    expect(calledUrl).toBe('https://api.nexaerp.com.br/api/auth/login');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({
      email: 'gestor@empresa.com.br',
      senha: 'SenhaSegura@123',
    });
    expect(result.actorTipo).toBe('usuario');
    expect(isTenantUser(result.user)).toBe(true);
    if (isTenantUser(result.user)) {
      expect(result.user.segmento_codigo).toBe('lojas');
    }
  });

  it('calls /auth/me with Bearer token from nexaerp_token and no-store cache', async () => {
    saveAuth('my-v2-auth-token-xyz');

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => TENANT_FIXTURE,
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await api.auth.me();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, options] = fetchMock.mock.calls[0];

    expect(calledUrl).toBe('https://api.nexaerp.com.br/api/auth/me');
    expect(options.method).toBe('GET');
    expect(options.cache).toBe('no-store');
    expect(options.headers).toMatchObject({
      'Content-Type': 'application/json',
      Authorization: 'Bearer my-v2-auth-token-xyz',
    });
    expect(result.actorTipo).toBe('usuario');
    expect(result.empresa_id).toBe('emp-v2-1');
  });

  it('calls /auth/primeiro-acesso with strict PrimeiroAcessoDto payload', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        success: true,
        actorTipo: 'usuario',
        requiresRelogin: true,
        message: 'Senha definitiva definida com sucesso!',
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await api.auth.primeiroAcesso({
      token: 'tok-primeiro-acesso-123',
      email: 'gestor@empresa.com.br',
      novaSenha: 'NovaSenhaForte@2026',
      confirmarNovaSenha: 'NovaSenhaForte@2026',
    });

    const [calledUrl, options] = fetchMock.mock.calls[0];
    expect(calledUrl).toBe('https://api.nexaerp.com.br/api/auth/primeiro-acesso');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({
      token: 'tok-primeiro-acesso-123',
      novaSenha: 'NovaSenhaForte@2026',
      confirmarNovaSenha: 'NovaSenhaForte@2026',
      email: 'gestor@empresa.com.br',
    });
    expect(res.requiresRelogin).toBe(true);
  });

  it('calls /auth/first-access/change-password with strict FirstAccessAuthenticatedDto', async () => {
    saveAuth('pending-session-jwt');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        success: true,
        passwordUpdated: true,
        requiresRelogin: true,
        sessionRevoked: true,
        message: 'Senha definitiva definida com sucesso.',
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await api.auth.firstAccessChangePassword({
      senhaAtual: 'SenhaInicial@123',
      novaSenha: 'NovaSenhaForte@2026',
      confirmarNovaSenha: 'NovaSenhaForte@2026',
    });

    const [calledUrl, options] = fetchMock.mock.calls[0];
    expect(calledUrl).toBe(
      'https://api.nexaerp.com.br/api/auth/first-access/change-password',
    );
    expect(options.method).toBe('POST');
    expect(options.headers).toMatchObject({
      Authorization: 'Bearer pending-session-jwt',
    });
    expect(JSON.parse(options.body)).toEqual({
      senhaAtual: 'SenhaInicial@123',
      novaSenha: 'NovaSenhaForte@2026',
      confirmarNovaSenha: 'NovaSenhaForte@2026',
    });
    expect(res.requiresRelogin).toBe(true);
  });

  it('calls /auth/logout with Authorization Bearer token', async () => {
    saveAuth('active-session-jwt');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ success: true, message: 'Logout realizado' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await api.auth.logout();
    const [calledUrl, options] = fetchMock.mock.calls[0];
    expect(calledUrl).toBe('https://api.nexaerp.com.br/api/auth/logout');
    expect(options.method).toBe('POST');
    expect(options.headers).toMatchObject({
      Authorization: 'Bearer active-session-jwt',
    });
    expect(res.success).toBe(true);
  });

  it('never falls back silently from localhost:8080 to production on network error', async () => {
    process.env.NEXT_PUBLIC_API_URL = 'http://localhost:8080/api';
    const networkErr = new TypeError('Failed to fetch');
    const fetchMock = vi.fn().mockRejectedValue(networkErr);
    vi.stubGlobal('fetch', fetchMock);

    await expect(api.auth.me('tok-local')).rejects.toThrow('Failed to fetch');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8080/api/auth/me');
  });

  it('clears local auth and emits global unauthorized event on 401', async () => {
    saveAuth('revoked-jwt-token', TENANT_FIXTURE);

    const events: AuthHttpEvent[] = [];
    const listener = (e: Event) => {
      events.push((e as CustomEvent<AuthHttpEvent>).detail);
    };
    window.addEventListener(AUTH_EVENT_NAME, listener);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({
          message: 'Sessão revogada ou expirada',
          statusCode: 401,
        }),
      }),
    );

    try {
      await expect(api.auth.me()).rejects.toBeInstanceOf(ApiError);
      expect(localStorage.getItem('nexaerp_token')).toBeNull();
      expect(events).toEqual([
        expect.objectContaining({
          type: 'unauthorized',
          status: 401,
          message: 'Sessão revogada ou expirada',
        }),
      ]);
    } finally {
      window.removeEventListener(AUTH_EVENT_NAME, listener);
    }
  });

  it('emits password_change_required on 403 of pending first access without wiping token', async () => {
    saveAuth('pending-pwd-jwt', TENANT_FIXTURE);

    const events: AuthHttpEvent[] = [];
    const listener = (e: Event) => {
      events.push((e as CustomEvent<AuthHttpEvent>).detail);
    };
    window.addEventListener(AUTH_EVENT_NAME, listener);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        json: async () => ({
          message:
            'Acesso restrito: conclua o primeiro acesso e a definição da sua senha definitiva antes de utilizar o ERP.',
          statusCode: 403,
        }),
      }),
    );

    try {
      await expect(api.empresas.list()).rejects.toMatchObject({ status: 403 });
      expect(localStorage.getItem('nexaerp_token')).toBe('pending-pwd-jwt');
      expect(events[0]?.type).toBe('password_change_required');
    } finally {
      window.removeEventListener(AUTH_EVENT_NAME, listener);
    }
  });
});
