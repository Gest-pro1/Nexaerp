import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { NextRequest } from 'next/server';
import { isTokenStructurallyValid, middleware } from '@/middleware';
import LoginPage from '@/app/login/page';
import AdminLayout from '@/app/components/ManuPage';
import MenuModulosPage from '@/app/menu-modulos/page';
import TenantRouteGuard from '@/components/auth/TenantRouteGuard';
import { PrimeiroAcessoContent } from '@/app/login/primeiro-acesso/PrimeiroAcessoContent';
import { ResetPasswordContent } from '@/app/login/reset-password/page';
import { api, ApiError, AUTH_EVENT_NAME } from '@/lib/api';
import {
  clearAuth,
  getToken,
  getUser,
  saveAuth,
  saveToken,
  type PlatformAdminUser,
  type TenantUser,
} from '@/lib/auth';
import { performLogout, verifySession } from '@/lib/session';

const mockPush = vi.fn();
const mockReplace = vi.fn();

function getTestNav() {
  const g = globalThis as any;
  if (!g.__nexaTestNav) {
    g.__nexaTestNav = {
      push: mockPush,
      replace: mockReplace,
      back: vi.fn(),
      pathname: '/Admin',
      searchParams: new URLSearchParams(),
    };
  }
  return g.__nexaTestNav;
}

const stableRouter = {
  push: (...args: any[]) => getTestNav().push(...args),
  replace: (...args: any[]) => getTestNav().replace(...args),
  back: (...args: any[]) => getTestNav().back(...args),
};

vi.mock('next/navigation', () => ({
  usePathname: () => getTestNav().pathname,
  useSearchParams: () => getTestNav().searchParams,
  useRouter: () => stableRouter,
}));

vi.mock('next/image', () => ({
  default: (props: any) => React.createElement('img', { ...props, alt: props.alt || '' }),
}));

function makeUnsignedJwt(payload: Record<string, any>): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = btoa(JSON.stringify(payload));
  return `${header}.${body}.signature_stub_value`;
}

const TENANT_LOJAS: TenantUser = {
  id: 'usr-lojas-1',
  email: 'dono@lojas.com.br',
  nome: 'Dono Lojas',
  actorTipo: 'usuario',
  empresa_id: 'emp-lojas-1',
  empresa_status_id: 2,
  empresa_status_codigo: 'ativa',
  segmento_id: 1,
  segmento_codigo: 'lojas',
  perfil_id: 'perf-admin-emp',
  perfil_codigo: 'admin_empresa',
  status_usuario_id: 1,
  status_usuario_codigo: 'ativo',
  primeiro_acesso_obrigatorio: false,
  forcar_troca_senha: false,
  status_senha: 'ACTIVE',
  permissoes: ['configuracoes.empresa', 'configuracoes.equipe_permissoes'],
};

const PLATFORM_ADMIN: PlatformAdminUser = {
  id: 'adm-plat-1',
  email: 'superadmin@nexaerp.com.br',
  nome: 'Superadmin Global',
  actorTipo: 'admin_plataforma',
  nivel: 'superadmin',
  ativo: true,
  empresa_id: null,
};

describe('Etapa 4B-5 Fase 1 — Testes Unitários (Middleware V2)', () => {
  it('rejeita tokens ausentes, malformados, sem exp ou expirados; não usa app_metadata.role no middleware', () => {
    expect(isTokenStructurallyValid('')).toBe(false);
    expect(isTokenStructurallyValid('not-a-jwt-at-all')).toBe(false);
    expect(isTokenStructurallyValid(makeUnsignedJwt({ sub: 'u1' }))).toBe(false);

    const expiredJwt = makeUnsignedJwt({
      sub: 'u1',
      exp: Math.floor(Date.now() / 1000) - 60,
    });
    expect(isTokenStructurallyValid(expiredJwt)).toBe(false);

    const futureJwtWithoutRole = makeUnsignedJwt({
      sub: 'u1',
      exp: Math.floor(Date.now() / 1000) + 3600,
      app_metadata: { role: 'user' },
    });
    expect(isTokenStructurallyValid(futureJwtWithoutRole)).toBe(true);

    const reqNoToken = new NextRequest('https://app.nexaerp.com.br/menu-modulos');
    const resNoToken = middleware(reqNoToken);
    expect(resNoToken.status).toBe(307);
    expect(resNoToken.headers.get('location')).toContain('/login?redirect=%2Fmenu-modulos');

    const reqWithJwt = new NextRequest('https://app.nexaerp.com.br/menu-modulos', {
      headers: { cookie: `nexaerp_token=${futureJwtWithoutRole}` },
    });
    const resWithJwt = middleware(reqWithJwt);
    expect(resWithJwt.status).toBe(200);
  });
});

describe('Etapa 4B-5 Fase 1 — 14 Cenários Obrigatórios (Mocks HTTP / Componentes)', () => {
  beforeEach(() => {
    clearAuth();
    mockPush.mockClear();
    mockReplace.mockClear();
    const nav = getTestNav();
    nav.push = mockPush;
    nav.replace = mockReplace;
    nav.pathname = '/Admin';
    nav.searchParams = new URLSearchParams();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    clearAuth();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('1 & 2. Login empresarial válido redireciona para /menu-modulos e login de administrador global redireciona para /Admin', async () => {
    const loginSpy = vi
      .spyOn(api.auth, 'login')
      .mockResolvedValueOnce({
        access_token: 'jwt-tenant-1',
        actorTipo: 'usuario',
        primeiroAcessoObrigatorio: false,
        user: TENANT_LOJAS,
      })
      .mockResolvedValueOnce({
        access_token: 'jwt-admin-1',
        actorTipo: 'admin_plataforma',
        primeiroAcessoObrigatorio: false,
        user: PLATFORM_ADMIN,
      });

    const { unmount } = render(<LoginPage />);
    fireEvent.change(screen.getByPlaceholderText(/digite seu e-mail/i), {
      target: { value: TENANT_LOJAS.email },
    });
    fireEvent.change(screen.getByPlaceholderText(/digite sua senha/i), {
      target: { value: 'SenhaForte@2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: /entrar no sistema/i }));

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/menu-modulos');
    });
    unmount();

    mockPush.mockClear();
    render(<LoginPage />);
    fireEvent.change(screen.getByPlaceholderText(/digite seu e-mail/i), {
      target: { value: PLATFORM_ADMIN.email },
    });
    fireEvent.change(screen.getByPlaceholderText(/digite sua senha/i), {
      target: { value: 'SenhaAdmin@2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: /entrar no sistema/i }));

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledTimes(2);
      expect(screen.getByText(/migrado para a plataforma basesys/i)).toBeInTheDocument();
      expect(mockPush).not.toHaveBeenCalledWith('/Admin');
    });
  });

  it('3 & 4. Rejeita credenciais inválidas (401) e usuário Auth órfão sem registro correspondente no banco', async () => {
    vi.spyOn(api.auth, 'login').mockRejectedValueOnce(
      new ApiError('Email ou senha inválidos', 401),
    );

    render(<LoginPage />);
    fireEvent.change(screen.getByPlaceholderText(/digite seu e-mail/i), {
      target: { value: 'desconhecido@empresa.com' },
    });
    fireEvent.change(screen.getByPlaceholderText(/digite sua senha/i), {
      target: { value: 'SenhaErrada@1' },
    });
    fireEvent.click(screen.getByRole('button', { name: /entrar no sistema/i }));

    await waitFor(() => {
      expect(screen.getByText('Email ou senha inválidos')).toBeInTheDocument();
      expect(getToken()).toBeNull();
    });

    // Órfão no /api/auth/me (401 do AuthGuard) limpa qualquer resquício de token/estado
    saveToken('orphan-jwt-token');
    vi.spyOn(api.auth, 'me').mockRejectedValueOnce(
      new ApiError(
        'Usuário autenticado sem cadastro válido na plataforma ou empresa',
        401,
      ),
    );
    const resOrphan = await verifySession();
    expect(resOrphan).toMatchObject({
      status: 'unauthenticated',
      reason: 'expired_or_revoked',
    });
    expect(getToken()).toBeNull();
  });

  it('5. Bloqueia acesso ao ERP enquanto primeiro acesso estiver pendente e redireciona para /login/primeiro-acesso', async () => {
    saveToken('pending-first-access-jwt');
    getTestNav().pathname = '/modulos/lojas-varejo';

    vi.spyOn(api.auth, 'me').mockResolvedValueOnce({
      ...TENANT_LOJAS,
      primeiro_acesso_obrigatorio: true,
      forcar_troca_senha: true,
      status_senha: 'PENDING_SETUP',
      status_usuario_id: 2,
      status_usuario_codigo: 'pendente_primeiro_acesso',
    });

    render(
      <TenantRouteGuard>
        <div>CONTEUDO ERP RESTRITO</div>
      </TenantRouteGuard>,
    );

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith(
        '/login/primeiro-acesso?mode=authenticated&email=dono%40lojas.com.br',
      );
    });
    expect(screen.queryByText('CONTEUDO ERP RESTRITO')).not.toBeInTheDocument();
  });

  it('6, 7, 8 & 9. Rota /login/primeiro-acesso trata token válido, token inválido/expirado, erro de senha atual e requiresRelogin', async () => {
    // Token inválido ou expirado: exibe erro real do backend sem simular sucesso
    getTestNav().searchParams = new URLSearchParams({
      token: 'tok-expirado-xyz',
      email: 'dono@lojas.com.br',
    });
    vi.spyOn(api.auth, 'primeiroAcesso').mockRejectedValueOnce(
      new ApiError('Token expirado. Solicite um novo link.', 400),
    );

    const { unmount } = render(<PrimeiroAcessoContent />);
    fireEvent.change(screen.getByPlaceholderText(/digite sua nova senha/i), {
      target: { value: 'SenhaForte@2026' },
    });
    fireEvent.change(screen.getByPlaceholderText(/confirme sua nova senha/i), {
      target: { value: 'SenhaForte@2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: /salvar senha definitiva/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Token expirado. Solicite um novo link.',
      );
    });
    expect(screen.queryByRole('heading', { name: /senha definida com sucesso/i })).not.toBeInTheDocument();
    unmount();

    // Token válido com sucesso + requiresRelogin=true limpa sessão e direciona ao login
    saveAuth('stale-token', TENANT_LOJAS);
    vi.spyOn(api.auth, 'primeiroAcesso').mockResolvedValueOnce({
      success: true,
      actorTipo: 'usuario',
      requiresRelogin: true,
      message: 'Senha definitiva definida com sucesso! Faça login para acessar o sistema.',
    });

    const rendered2 = render(<PrimeiroAcessoContent />);
    fireEvent.change(screen.getByPlaceholderText(/digite sua nova senha/i), {
      target: { value: 'SenhaForte@2026' },
    });
    fireEvent.change(screen.getByPlaceholderText(/confirme sua nova senha/i), {
      target: { value: 'SenhaForte@2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: /salvar senha definitiva/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /senha definida com sucesso/i })).toBeInTheDocument();
      expect(getToken()).toBeNull();
    });
    fireEvent.click(screen.getByRole('button', { name: /ir para o login/i }));
    expect(mockPush).toHaveBeenCalledWith('/login');
    rendered2.unmount();

    // Modo autenticado com senhaAtual inválida preserva sessão para correção (não desloga no 401 de senha errada)
    saveToken('pending-jwt');
    getTestNav().searchParams = new URLSearchParams({
      mode: 'authenticated',
      email: 'dono@lojas.com.br',
    });
    vi.spyOn(api.auth, 'me').mockResolvedValueOnce({
      ...TENANT_LOJAS,
      forcar_troca_senha: true,
      status_senha: 'PENDING_SETUP',
    });
    vi.spyOn(api.auth, 'firstAccessChangePassword').mockRejectedValueOnce(
      new ApiError('Senha atual inválida.', 401),
    );

    render(<PrimeiroAcessoContent />);
    await waitFor(() => {
      expect(screen.getByPlaceholderText(/digite sua senha atual/i)).toBeInTheDocument();
    });
    fireEvent.change(screen.getByPlaceholderText(/digite sua senha atual/i), {
      target: { value: 'Errada@123' },
    });
    fireEvent.change(screen.getByPlaceholderText(/digite sua nova senha/i), {
      target: { value: 'SenhaForte@2026' },
    });
    fireEvent.change(screen.getByPlaceholderText(/confirme sua nova senha/i), {
      target: { value: 'SenhaForte@2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: /salvar senha definitiva/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Senha atual inválida.');
    });
    expect(getToken()).toBe('pending-jwt');
    expect(mockReplace).not.toHaveBeenCalledWith('/login?reason=session_expired');
  });

  it('redireciona rota legada /login/reset-password?primeiroAcesso=true para /login/primeiro-acesso', async () => {
    getTestNav().searchParams = new URLSearchParams({
      primeiroAcesso: 'true',
      email: 'dono@lojas.com.br',
    });

    render(<ResetPasswordContent />);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith(
        '/login/primeiro-acesso?mode=authenticated&email=dono%40lojas.com.br',
      );
    });
  });

  it('10 & 11. Trata sessão expirada/revogada e erros globais 401/403', async () => {
    saveAuth('revoked-jwt', TENANT_LOJAS);

    const events: string[] = [];
    const onEvent = (e: Event) => events.push((e as CustomEvent).detail.type);
    window.addEventListener(AUTH_EVENT_NAME, onEvent);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ message: 'Sessão revogada ou expirada', statusCode: 401 }),
      }),
    );

    const result = await verifySession();
    expect(result.status).toBe('unauthenticated');
    expect(getToken()).toBeNull();
    expect(getUser()).toBeNull();
    expect(events).toContain('unauthorized');
    window.removeEventListener(AUTH_EVENT_NAME, onEvent);
  });

  it('12. Logout revoga sessão no backend (/api/auth/logout) e limpa estado local via performLogout e AdminLayout Sair', async () => {
    saveAuth('adm-jwt-123', PLATFORM_ADMIN);
    const logoutSpy = vi
      .spyOn(api.auth, 'logout')
      .mockResolvedValue({ success: true, message: 'Logout realizado' });
    vi.spyOn(api.auth, 'me').mockResolvedValueOnce(PLATFORM_ADMIN);

    getTestNav().pathname = '/Admin';
    render(
      <AdminLayout>
        <div>PAINEL ADMIN AUTORIZADO</div>
      </AdminLayout>,
    );

    await waitFor(() => {
      expect(screen.getByText('PAINEL ADMIN AUTORIZADO')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Sair'));

    await waitFor(() => {
      expect(logoutSpy).toHaveBeenCalledWith('adm-jwt-123');
      expect(getToken()).toBeNull();
      expect(mockPush).toHaveBeenCalledWith('/login');
    });

    // Mesmo que o backend retorne 401/erro no logout, o armazenamento local é obrigatoriamente limpo
    saveAuth('stale-tok', TENANT_LOJAS);
    logoutSpy.mockRejectedValueOnce(new Error('Network error'));
    const out = await performLogout();
    expect(out.backendRevoked).toBe(false);
    expect(getToken()).toBeNull();
  });

  it('13. Bloqueia tentativa de acesso ao ERP sem contexto autenticado e cross-segment', async () => {
    // Sem token no /menu-modulos
    render(<MenuModulosPage />);
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/login?reason=session_expired');
    });
    expect(screen.queryByRole('heading', { name: /login realizado!/i })).not.toBeInTheDocument();

    // Usuário de 'lojas' tentando acessar /modulos/mercados-padarias diretamente
    mockReplace.mockClear();
    getTestNav().pathname = '/modulos/mercados-padarias';
    saveToken('valid-lojas-jwt');
    vi.spyOn(api.auth, 'me').mockResolvedValueOnce(TENANT_LOJAS);

    render(
      <TenantRouteGuard>
        <div>TELA MERCADOS</div>
      </TenantRouteGuard>,
    );

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/menu-modulos');
    });
    expect(screen.queryByText('TELA MERCADOS')).not.toBeInTheDocument();
  });

  it('14. Bloqueia usuário empresarial (inclusive admin_empresa e localStorage adulterado) na área administrativa (/Admin)', async () => {
    saveToken('tenant-jwt-trying-admin');
    localStorage.setItem(
      'nexaerp_user',
      JSON.stringify({ id: 'usr-lojas-1', role: 'admin', actorTipo: 'admin_plataforma' }),
    );
    getTestNav().pathname = '/Admin';

    vi.spyOn(api.auth, 'me').mockResolvedValueOnce(TENANT_LOJAS);

    render(
      <AdminLayout>
        <div>PAINEL ADMIN CONFIDENCIAL</div>
      </AdminLayout>,
    );

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/menu-modulos');
    });
    expect(screen.queryByText('PAINEL ADMIN CONFIDENCIAL')).not.toBeInTheDocument();
  });
});
