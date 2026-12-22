import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import LoginPage from '@/app/login/page';
import ForgotPasswordPage from '@/app/login/forgot-password/page';
import SenhaAltPage from '@/app/login/forgot-password/SenhaAlt/page';
import { ResetPasswordContent } from '@/app/login/reset-password/page';
import { PrimeiroAcessoContent } from '@/app/login/primeiro-acesso/PrimeiroAcessoContent';
import { api } from '@/lib/api';
import {
  clearAuth,
  getToken,
  getUser,
  saveToken,
  type PlatformAdminUser,
  type TenantUser,
} from '@/lib/auth';

const mockPush = vi.fn();
const mockReplace = vi.fn();

function getTestNav() {
  const g = globalThis as any;
  if (!g.__nexaTestNav) {
    g.__nexaTestNav = {
      push: mockPush,
      replace: mockReplace,
      back: vi.fn(),
      pathname: '/login',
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

const ACTIVE_TENANT_USER: TenantUser = {
  id: 'usr-returning',
  email: 'cliente.antigo@empresa.com',
  nome: 'Cliente Ativo',
  actorTipo: 'usuario',
  empresa_id: 'emp-999',
  empresa_status_id: 2,
  empresa_status_codigo: 'ativa',
  segmento_id: 1,
  segmento_codigo: 'lojas',
  perfil_id: 'perf-admin',
  perfil_codigo: 'admin_empresa',
  status_usuario_id: 1,
  status_usuario_codigo: 'ativo',
  primeiro_acesso_obrigatorio: false,
  forcar_troca_senha: false,
  status_senha: 'ACTIVE',
  permissoes: ['configuracoes.empresa'],
};

const PENDING_TENANT_USER: TenantUser = {
  ...ACTIVE_TENANT_USER,
  id: 'usr-new',
  email: 'novo.cliente@empresa.com',
  segmento_id: 3,
  segmento_codigo: 'bares',
  status_usuario_id: 2,
  status_usuario_codigo: 'pendente_primeiro_acesso',
  primeiro_acesso_obrigatorio: true,
  forcar_troca_senha: true,
  status_senha: 'PENDING_SETUP',
};

const PLATFORM_ADMIN_USER: PlatformAdminUser = {
  id: 'adm-global-1',
  email: 'admin@nexaerp.com',
  nome: 'Admin Plataforma',
  actorTipo: 'admin_plataforma',
  nivel: 'superadmin',
  ativo: true,
  empresa_id: null,
};

describe('Unified Login & Access Flow (V2)', () => {
  beforeEach(() => {
    clearAuth();
    mockPush.mockClear();
    mockReplace.mockClear();
    const nav = getTestNav();
    nav.push = mockPush;
    nav.replace = mockReplace;
    nav.pathname = '/login';
    nav.searchParams = new URLSearchParams();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    clearAuth();
    vi.restoreAllMocks();
  });

  it('renders login form properly without visual changes', () => {
    render(<LoginPage />);

    expect(screen.getByRole('heading', { name: /entrar/i })).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/digite seu e-mail/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/digite sua senha/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /entrar no sistema/i })).toBeInTheDocument();
  });

  it('redirects tenant to /login/primeiro-acesso?mode=authenticated when first access is pending', async () => {
    const loginSpy = vi.spyOn(api.auth, 'login').mockResolvedValueOnce({
      primeiroAcessoObrigatorio: true,
      force_password_change: true,
      status_senha: 'PENDING_SETUP',
      access_token: 'pending_jwt_123',
      actorTipo: 'usuario',
      user: PENDING_TENANT_USER,
    });

    render(<LoginPage />);

    fireEvent.change(screen.getByPlaceholderText(/digite seu e-mail/i), {
      target: { value: 'novo.cliente@empresa.com' },
    });
    fireEvent.change(screen.getByPlaceholderText(/digite sua senha/i), {
      target: { value: 'SenhaInicial@123' },
    });

    fireEvent.click(screen.getByRole('button', { name: /entrar no sistema/i }));

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith('novo.cliente@empresa.com', 'SenhaInicial@123');
      expect(mockPush).toHaveBeenCalledWith(
        '/login/primeiro-acesso?mode=authenticated&email=novo.cliente%40empresa.com',
      );
    });
  });

  it('completes first access by email token on /login/primeiro-acesso without asking current password and enforces relogin', async () => {
    getTestNav().searchParams = new URLSearchParams({
      token: 'tok-setup-v2-abc',
      email: 'novo.cliente@empresa.com',
    });

    const primeiroAcessoSpy = vi
      .spyOn(api.auth, 'primeiroAcesso')
      .mockResolvedValueOnce({
        success: true,
        actorTipo: 'usuario',
        requiresRelogin: true,
        message: 'Senha definitiva definida com sucesso! Faça login para acessar o sistema.',
      });

    render(<PrimeiroAcessoContent />);

    expect(
      screen.getByRole('heading', { name: /primeiro acesso · criar senha/i }),
    ).toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/digite sua senha atual/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/digite sua nova senha/i), {
      target: { value: 'NovaSenhaForte@2026' },
    });
    fireEvent.change(screen.getByPlaceholderText(/confirme sua nova senha/i), {
      target: { value: 'NovaSenhaForte@2026' },
    });

    const submitBtn = screen.getByRole('button', { name: /salvar senha definitiva/i });
    expect(submitBtn).not.toBeDisabled();
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(primeiroAcessoSpy).toHaveBeenCalledWith({
        token: 'tok-setup-v2-abc',
        novaSenha: 'NovaSenhaForte@2026',
        confirmarNovaSenha: 'NovaSenhaForte@2026',
        email: 'novo.cliente@empresa.com',
      });
      expect(getToken()).toBeNull();
      expect(getUser()).toBeNull();
      expect(screen.getByRole('heading', { name: /senha definida com sucesso/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /ir para o login/i }));
    expect(mockPush).toHaveBeenCalledWith('/login');
  });

  it('completes authenticated first access via /api/auth/first-access/change-password and clears session for relogin', async () => {
    saveToken('pending_jwt_123');
    getTestNav().searchParams = new URLSearchParams({
      mode: 'authenticated',
      email: 'novo.cliente@empresa.com',
    });

    vi.spyOn(api.auth, 'me').mockResolvedValueOnce(PENDING_TENANT_USER);
    const changePwdSpy = vi
      .spyOn(api.auth, 'firstAccessChangePassword')
      .mockResolvedValueOnce({
        success: true,
        passwordUpdated: true,
        requiresRelogin: true,
        sessionRevoked: true,
        message: 'Senha definitiva definida com sucesso. Faça login novamente para acessar o ERP.',
      });

    render(<PrimeiroAcessoContent />);

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/digite sua senha atual/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/digite sua senha atual/i), {
      target: { value: 'SenhaInicial@123' },
    });
    fireEvent.change(screen.getByPlaceholderText(/digite sua nova senha/i), {
      target: { value: 'NovaSenhaForte@2026' },
    });
    fireEvent.change(screen.getByPlaceholderText(/confirme sua nova senha/i), {
      target: { value: 'NovaSenhaForte@2026' },
    });

    fireEvent.click(screen.getByRole('button', { name: /salvar senha definitiva/i }));

    await waitFor(() => {
      expect(changePwdSpy).toHaveBeenCalledWith({
        senhaAtual: 'SenhaInicial@123',
        novaSenha: 'NovaSenhaForte@2026',
        confirmarNovaSenha: 'NovaSenhaForte@2026',
      });
      expect(getToken()).toBeNull();
      expect(screen.getByRole('heading', { name: /senha definida com sucesso/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /ir para o login/i }));
    expect(mockPush).toHaveBeenCalledWith('/login');
  });

  it('redirects returning tenant with active password directly to /menu-modulos without localStorage user snapshot', async () => {
    vi.spyOn(api.auth, 'login').mockResolvedValueOnce({
      primeiroAcessoObrigatorio: false,
      access_token: 'active_token_999',
      actorTipo: 'usuario',
      user: ACTIVE_TENANT_USER,
    });

    render(<LoginPage />);

    fireEvent.change(screen.getByPlaceholderText(/digite seu e-mail/i), {
      target: { value: 'cliente.antigo@empresa.com' },
    });
    fireEvent.change(screen.getByPlaceholderText(/digite sua senha/i), {
      target: { value: 'MinhaSenhaDefinitiva@2026' },
    });

    fireEvent.click(screen.getByRole('button', { name: /entrar no sistema/i }));

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/menu-modulos');
      expect(localStorage.getItem('nexaerp_token')).toBe('active_token_999');
      expect(localStorage.getItem('nexaerp_user')).toBeNull();
      expect(localStorage.getItem('nexaerp_user_module')).toBeNull();
    });
  });

  it('blocks platform admin (actorTipo=admin_plataforma) on NexaERP login after BaseSys migration', async () => {
    vi.spyOn(api.auth, 'login').mockResolvedValueOnce({
      primeiroAcessoObrigatorio: false,
      access_token: 'fake_admin_token',
      actorTipo: 'admin_plataforma',
      user: PLATFORM_ADMIN_USER,
    });

    render(<LoginPage />);

    fireEvent.change(screen.getByPlaceholderText(/digite seu e-mail/i), {
      target: { value: 'admin@nexaerp.com' },
    });
    fireEvent.change(screen.getByPlaceholderText(/digite sua senha/i), {
      target: { value: 'AdminForte@123' },
    });

    fireEvent.click(screen.getByRole('button', { name: /entrar no sistema/i }));

    await waitFor(() => {
      expect(screen.getByText(/migrado para a plataforma basesys/i)).toBeInTheDocument();
      expect(mockPush).not.toHaveBeenCalledWith('/Admin');
    });
  });

  it('handles forgot password request and reset password sending token and optional email', async () => {
    const forgotSpy = vi.spyOn(api.auth, 'forgotPassword').mockResolvedValueOnce({
      success: true,
      message: 'Se o email existir, instruções de recuperação foram enviadas.',
    });

    render(<ForgotPasswordPage />);

    const emailInput = screen.getByPlaceholderText(/digite seu e-mail/i);
    fireEvent.change(emailInput, { target: { value: 'renan.silva@nexaerp.com.br' } });

    fireEvent.click(screen.getByRole('button', { name: /enviar instruções/i }));

    await waitFor(() => {
      expect(forgotSpy).toHaveBeenCalledWith('renan.silva@nexaerp.com.br');
      expect(mockPush).toHaveBeenCalledWith(
        '/login/forgot-password/SenhaAlt?name=renan.silva%40nexaerp.com.br',
      );
    });

    getTestNav().searchParams = new URLSearchParams({
      token: 'tok_reset_renan_12345',
      email: 'renan.silva@nexaerp.com.br',
    });

    const resetSpy = vi.spyOn(api.auth, 'resetPassword').mockResolvedValueOnce({
      success: true,
      actorTipo: 'usuario',
      requiresRelogin: true,
      message: 'Senha redefinida com sucesso! Faça login com sua nova senha.',
    });

    render(<ResetPasswordContent />);

    expect(screen.getByRole('heading', { name: /redefinir senha/i })).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/digite sua nova senha/i), {
      target: { value: 'RenanForte@2026' },
    });
    fireEvent.change(screen.getByPlaceholderText(/confirme sua nova senha/i), {
      target: { value: 'RenanForte@2026' },
    });

    fireEvent.click(screen.getByRole('button', { name: /redefinir senha/i }));

    await waitFor(() => {
      expect(resetSpy).toHaveBeenCalledWith({
        token: 'tok_reset_renan_12345',
        novaSenha: 'RenanForte@2026',
        confirmarSenha: 'RenanForte@2026',
        email: 'renan.silva@nexaerp.com.br',
      });
      expect(screen.getByRole('heading', { name: /senha alterada com sucesso/i })).toBeInTheDocument();
    });
  });

  it('renders success confirmation copy with recipient email on SenhaAlt', () => {
    getTestNav().searchParams = new URLSearchParams({
      name: 'renan.silva@nexaerp.com.br',
    });

    render(<SenhaAltPage />);

    expect(screen.getByRole('heading', { name: 'E-mail enviado com sucesso!' })).toBeInTheDocument();
    expect(
      screen.getByText(/Enviamos as instruções e o link de redefinição para/i),
    ).toBeInTheDocument();
    expect(screen.getByText('renan.silva@nexaerp.com.br')).toBeInTheDocument();
  });

  it('displays invalid email alert and stays on form when backend rejects non-existent email', async () => {
    mockPush.mockClear();
    const forgotSpy = vi
      .spyOn(api.auth, 'forgotPassword')
      .mockRejectedValueOnce(new Error('E-mail inválido.'));

    render(<ForgotPasswordPage />);

    fireEvent.change(screen.getByPlaceholderText(/digite seu e-mail/i), {
      target: { value: 'naoexiste@nexaerp.com.br' },
    });
    fireEvent.click(screen.getByRole('button', { name: /enviar instruções/i }));

    await waitFor(() => {
      expect(forgotSpy).toHaveBeenCalledWith('naoexiste@nexaerp.com.br');
      expect(screen.getByRole('alert')).toHaveTextContent('E-mail inválido.');
    });
    expect(mockPush).not.toHaveBeenCalled();
  });
});
