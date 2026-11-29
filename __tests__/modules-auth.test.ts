import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  clearAuth,
  getRole,
  getSegmentRouteSlug,
  getToken,
  getUser,
  getUserModule,
  getUserStatus,
  isEmpresaAtiva,
  isPlatformAdmin,
  isTenantUser,
  isValidAuthUserV2,
  normalizeModuleId,
  requiresPasswordChange,
  saveAuth,
  type PlatformAdminUser,
  type TenantUser,
} from '@/lib/auth';

const VALID_TENANT: TenantUser = {
  id: 'usr-1',
  email: 'cliente@loja.com',
  nome: 'Dono Loja',
  actorTipo: 'usuario',
  empresa_id: 'emp-1',
  empresa_status_id: 2,
  empresa_status_codigo: 'ativa',
  segmento_id: 4,
  segmento_codigo: 'saloes',
  perfil_id: 'perf-1',
  perfil_codigo: 'admin_empresa',
  status_usuario_id: 1,
  status_usuario_codigo: 'ativo',
  primeiro_acesso_obrigatorio: false,
  forcar_troca_senha: false,
  status_senha: 'ACTIVE',
};

const VALID_ADMIN: PlatformAdminUser = {
  id: 'adm-1',
  email: 'admin@nexaerp.com',
  nome: 'Superadmin',
  actorTipo: 'admin_plataforma',
  nivel: 'superadmin',
  ativo: true,
  empresa_id: null,
};

describe('Modules & Authentication Logic Tests (V2)', () => {
  beforeEach(() => {
    clearAuth();
  });

  afterEach(() => {
    clearAuth();
  });

  describe('normalizeModuleId and getSegmentRouteSlug', () => {
    it('normalizes retail variants to lojas-varejo', () => {
      expect(normalizeModuleId('lojas')).toBe('lojas-varejo');
      expect(normalizeModuleId('lojas-varejo')).toBe('lojas-varejo');
      expect(normalizeModuleId('Varejo')).toBe('lojas-varejo');
      expect(normalizeModuleId('Loja de Roupas')).toBe('lojas-varejo');
    });

    it('normalizes bar and restaurant variants to bares-restaurantes', () => {
      expect(normalizeModuleId('bares')).toBe('bares-restaurantes');
      expect(normalizeModuleId('bares-restaurantes')).toBe('bares-restaurantes');
      expect(normalizeModuleId('Restaurante')).toBe('bares-restaurantes');
      expect(normalizeModuleId('Bar e Petiscaria')).toBe('bares-restaurantes');
    });

    it('normalizes salon and barbershop variants to saloes-barbearias', () => {
      expect(normalizeModuleId('saloes')).toBe('saloes-barbearias');
      expect(normalizeModuleId('saloes-barbearias')).toBe('saloes-barbearias');
      expect(normalizeModuleId('Barbearia')).toBe('saloes-barbearias');
      expect(normalizeModuleId('Salão de Beleza')).toBe('saloes-barbearias');
    });

    it('normalizes market and bakery variants to mercados-padarias', () => {
      expect(normalizeModuleId('mercados')).toBe('mercados-padarias');
      expect(normalizeModuleId('mercados-padarias')).toBe('mercados-padarias');
      expect(normalizeModuleId('Padaria Central')).toBe('mercados-padarias');
      expect(normalizeModuleId('Supermercado')).toBe('mercados-padarias');
    });

    it('maps closed domain V2 segmento_codigo and rejects others/unknown', () => {
      expect(getSegmentRouteSlug('lojas')).toBe('lojas-varejo');
      expect(getSegmentRouteSlug('mercados')).toBe('mercados-padarias');
      expect(getSegmentRouteSlug('bares')).toBe('bares-restaurantes');
      expect(getSegmentRouteSlug('saloes')).toBe('saloes-barbearias');
      expect(getSegmentRouteSlug('outros')).toBeNull();
      expect(getSegmentRouteSlug(null)).toBeNull();
    });
  });

  describe('Token-only storage & anti-tampering', () => {
    it('never persists user or module in localStorage and ignores tampered localStorage values', () => {
      localStorage.setItem(
        'nexaerp_user',
        JSON.stringify({ id: 'fake', role: 'admin', tipo_negocio: 'mercados' }),
      );
      localStorage.setItem('nexaerp_user_module', 'mercados-padarias');

      expect(getUser()).toBeNull();
      expect(getRole()).toBeNull();
      expect(getUserModule()).toBeNull();
      expect(getUserStatus()).toBeNull();

      saveAuth('jwt_v2_token', VALID_TENANT);

      expect(getToken()).toBe('jwt_v2_token');
      expect(localStorage.getItem('nexaerp_user')).toBeNull();
      expect(localStorage.getItem('nexaerp_user_module')).toBeNull();
      expect(localStorage.getItem('token')).toBeNull();
      expect(localStorage.getItem('access_token')).toBeNull();
      expect(getUserModule()).toBe('saloes-barbearias');
    });
  });

  describe('V2 Actor, Status and Password Predicates', () => {
    it('strictly distinguishes admin_plataforma from usuario empresarial', () => {
      expect(isPlatformAdmin(VALID_ADMIN)).toBe(true);
      expect(isTenantUser(VALID_ADMIN)).toBe(false);
      expect(getRole(VALID_ADMIN)).toBe('superadmin');

      expect(isPlatformAdmin(VALID_TENANT)).toBe(false);
      expect(isTenantUser(VALID_TENANT)).toBe(true);
      expect(getRole(VALID_TENANT)).toBe('admin_empresa');

      expect(
        isValidAuthUserV2({
          id: 'forged',
          role: 'admin',
          actorTipo: 'admin_plataforma',
          ativo: true,
          nivel: 'superadmin',
          empresa_id: 'emp-1',
        }),
      ).toBe(false);
    });

    it('detects pending password change strictly from V2 fields and fails closed on company status', () => {
      expect(requiresPasswordChange(VALID_TENANT)).toBe(false);
      expect(
        requiresPasswordChange({
          ...VALID_TENANT,
          status_senha: 'PENDING_SETUP',
        }),
      ).toBe(true);
      expect(
        requiresPasswordChange({
          ...VALID_TENANT,
          forcar_troca_senha: true,
        }),
      ).toBe(true);
      expect(requiresPasswordChange(VALID_ADMIN)).toBe(false);

      expect(isEmpresaAtiva(VALID_TENANT)).toBe(true);
      expect(getUserStatus(VALID_TENANT)).toBe('ativa');

      expect(
        isEmpresaAtiva({
          ...VALID_TENANT,
          empresa_status_id: 1,
          empresa_status_codigo: 'pendente',
        }),
      ).toBe(false);
      expect(
        isEmpresaAtiva({
          ...VALID_TENANT,
          empresa_status_id: 3,
          empresa_status_codigo: 'suspensa',
        }),
      ).toBe(false);
    });
  });
});
