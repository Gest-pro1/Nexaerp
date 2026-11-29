import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import MenuModulosPage from '@/app/menu-modulos/page';
import { api, ApiError } from '@/lib/api';
import { clearAuth, saveToken, type PlatformAdminUser, type TenantUser } from '@/lib/auth';

vi.mock('next/image', () => ({
  default: (props: any) => <img {...props} alt={props.alt || ''} />,
}));

const mockPush = vi.fn();
const mockReplace = vi.fn();

function getTestNav() {
  const g = globalThis as any;
  if (!g.__nexaTestNav) {
    g.__nexaTestNav = {
      push: mockPush,
      replace: mockReplace,
      back: vi.fn(),
      pathname: '/menu-modulos',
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

const BARES_TENANT: TenantUser = {
  id: 'usr_1',
  email: 'cliente@restaurante.com',
  nome: 'Gestor Restaurante',
  actorTipo: 'usuario',
  empresa_id: 'emp_123',
  empresa_status_id: 2,
  empresa_status_codigo: 'ativa',
  segmento_id: 3,
  segmento_codigo: 'bares',
  perfil_id: 'perf_1',
  perfil_codigo: 'admin_empresa',
  status_usuario_id: 1,
  status_usuario_codigo: 'ativo',
  primeiro_acesso_obrigatorio: false,
  forcar_troca_senha: false,
  status_senha: 'ACTIVE',
  permissoes: ['configuracoes.empresa'],
};

describe('MenuModulosPage Component Tests (V2 Authoritative Session)', () => {
  beforeEach(() => {
    clearAuth();
    mockPush.mockClear();
    mockReplace.mockClear();
    const nav = getTestNav();
    nav.push = mockPush;
    nav.replace = mockReplace;
    nav.pathname = '/menu-modulos';
    nav.searchParams = new URLSearchParams();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    clearAuth();
    vi.restoreAllMocks();
  });

  it('validates session via /api/auth/me, ignores localStorage tampering, and pre-selects authorized segment', async () => {
    saveToken('valid-tenant-jwt');
    localStorage.setItem('nexaerp_user_module', 'mercados-padarias');

    vi.spyOn(api.auth, 'me').mockResolvedValueOnce(BARES_TENANT);

    render(<MenuModulosPage />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /login realizado!/i })).toBeInTheDocument();
    });

    const radioBares = screen.getByDisplayValue('bares-restaurantes') as HTMLInputElement;
    const radioMercados = screen.getByDisplayValue('mercados-padarias') as HTMLInputElement;

    expect(radioBares).toBeChecked();
    expect(radioMercados).toBeDisabled();
    expect(screen.getByRole('button', { name: /acessar painel/i })).toBeInTheDocument();

    fireEvent.click(radioMercados);
    expect(radioBares).toBeChecked();
    expect(radioMercados).not.toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: /acessar painel/i }));
    expect(mockPush).toHaveBeenCalledWith('/modulos/bares-restaurantes');
  });

  it('renders all four ERP segment cards visually while protecting selection', async () => {
    saveToken('valid-tenant-jwt');
    vi.spyOn(api.auth, 'me').mockResolvedValueOnce(BARES_TENANT);

    render(<MenuModulosPage />);

    await waitFor(() => {
      expect(screen.getByText(/lojas e varejo/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/bares e restaurantes/i)).toBeInTheDocument();
    expect(screen.getByText(/salões e barbearias/i)).toBeInTheDocument();
    expect(screen.getByText(/mercados e padarias/i)).toBeInTheDocument();
  });

  it('blocks access and redirects to /login when unauthenticated or token expired', async () => {
    saveToken('expired-jwt');
    vi.spyOn(api.auth, 'me').mockRejectedValueOnce(new ApiError('Token inválido ou expirado', 401));

    render(<MenuModulosPage />);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/login?reason=session_expired');
    });
    expect(screen.queryByRole('heading', { name: /login realizado!/i })).not.toBeInTheDocument();
  });

  it('redirects pending first-access tenant to /login/primeiro-acesso?mode=authenticated', async () => {
    saveToken('pending-jwt');
    vi.spyOn(api.auth, 'me').mockResolvedValueOnce({
      ...BARES_TENANT,
      forcar_troca_senha: true,
      status_senha: 'PENDING_SETUP',
    });

    render(<MenuModulosPage />);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith(
        '/login/primeiro-acesso?mode=authenticated&email=cliente%40restaurante.com',
      );
    });
  });

  it('redirects platform admin away from /menu-modulos to /Admin', async () => {
    saveToken('admin-jwt');
    const adminUser: PlatformAdminUser = {
      id: 'adm-1',
      email: 'admin@nexaerp.com',
      nome: 'Admin',
      actorTipo: 'admin_plataforma',
      nivel: 'superadmin',
      ativo: true,
      empresa_id: null,
    };
    vi.spyOn(api.auth, 'me').mockResolvedValueOnce(adminUser);

    render(<MenuModulosPage />);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/Admin');
    });
  });
});
