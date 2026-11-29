const TOKEN_KEY = 'nexaerp_token';
const LEGACY_STORAGE_KEYS = [
  'token',
  'access_token',
  'nexaerp_user',
  'nexaerp_user_module',
] as const;

export type ActorTipo = 'admin_plataforma' | 'usuario';

export type AdminPlataformaNivel = 'superadmin' | 'admin' | 'suporte' | 'financeiro';

export type StatusEmpresaCodigo =
  | 'pendente'
  | 'ativa'
  | 'suspensa'
  | 'bloqueada'
  | 'inativa';

export type SegmentoCodigo = 'lojas' | 'mercados' | 'bares' | 'saloes';

export type SegmentoRouteSlug =
  | 'lojas-varejo'
  | 'mercados-padarias'
  | 'bares-restaurantes'
  | 'saloes-barbearias';

export type StatusSenhaV2 = 'PENDING_SETUP' | 'ACTIVE' | 'RESET_REQUIRED';

export interface PlatformAdminUser {
  id: string;
  email: string;
  nome: string;
  actorTipo: 'admin_plataforma';
  nivel: AdminPlataformaNivel;
  ativo: true;
  empresa_id: null;
  ultimo_login_at?: string | null;
}

export interface TenantUser {
  id: string;
  email: string;
  nome: string;
  actorTipo: 'usuario';
  empresa_id: string;
  empresa_status_id: number;
  empresa_status_codigo: StatusEmpresaCodigo;
  segmento_id: number;
  segmento_codigo: SegmentoCodigo;
  perfil_id: string;
  perfil_codigo: string;
  status_usuario_id: number;
  status_usuario_codigo: string;
  primeiro_acesso_obrigatorio: boolean;
  forcar_troca_senha: boolean;
  status_senha: StatusSenhaV2;
  permissoes?: string[];
  ultimo_login_at?: string | null;
  empresa?: Record<string, any>;
}

export type AuthUserV2 = PlatformAdminUser | TenantUser;

// Identidade em memória apenas para o ciclo atual de execução; nunca persistida em localStorage.
let inMemorySessionUser: AuthUserV2 | null = null;

function setCookie(name: string, value: string, days: number) {
  if (typeof document === 'undefined') return;
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  const isSecure = typeof window !== 'undefined' && window.location?.protocol === 'https:';
  document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax${isSecure ? '; Secure' : ''}`;
}

function deleteCookie(name: string) {
  if (typeof document === 'undefined') return;
  const isSecure = typeof window !== 'undefined' && window.location?.protocol === 'https:';
  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax${isSecure ? '; Secure' : ''}`;
}

function removeLegacyStorageKeys() {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  for (const key of LEGACY_STORAGE_KEYS) {
    localStorage.removeItem(key);
  }
}

export function isPlatformAdmin(user?: unknown): user is PlatformAdminUser {
  if (!user || typeof user !== 'object') return false;
  const candidate = user as Record<string, unknown>;
  return (
    candidate.actorTipo === 'admin_plataforma' &&
    candidate.ativo === true &&
    typeof candidate.nivel === 'string' &&
    candidate.nivel.trim().length > 0 &&
    candidate.empresa_id === null
  );
}

export function isTenantUser(user?: unknown): user is TenantUser {
  if (!user || typeof user !== 'object') return false;
  const candidate = user as Record<string, unknown>;
  return (
    candidate.actorTipo === 'usuario' &&
    typeof candidate.empresa_id === 'string' &&
    candidate.empresa_id.trim().length > 0
  );
}

export function isValidAuthUserV2(user?: unknown): user is AuthUserV2 {
  return isPlatformAdmin(user) || isTenantUser(user);
}

export function saveToken(token: string): void {
  if (typeof window === 'undefined') return;
  const cleanToken = typeof token === 'string' ? token.trim() : '';
  if (!cleanToken) return;
  removeLegacyStorageKeys();
  localStorage.setItem(TOKEN_KEY, cleanToken);
  setCookie(TOKEN_KEY, cleanToken, 7);
}

export function saveAuth(token: string, user?: AuthUserV2 | null): void {
  if (typeof window === 'undefined') return;
  saveToken(token);
  inMemorySessionUser = isValidAuthUserV2(user) ? user : null;
}

export function setSessionUser(user: AuthUserV2 | null): void {
  inMemorySessionUser = isValidAuthUserV2(user) ? user : null;
}

export function getSessionUser(): AuthUserV2 | null {
  return inMemorySessionUser;
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  const local =
    typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;
  if (local && local.trim()) return local.trim();

  if (typeof document !== 'undefined') {
    const match = document.cookie.match(new RegExp(`(^| )${TOKEN_KEY}=([^;]+)`));
    if (match && match[2]) {
      const decoded = decodeURIComponent(match[2]).trim();
      if (decoded) return decoded;
    }
  }
  return null;
}

export function getUser(): AuthUserV2 | null {
  return inMemorySessionUser;
}

export function hasToken(): boolean {
  return Boolean(getToken());
}

/** @deprecated Indica apenas existência de token no cliente; valide a sessão via `verifySession()`. */
export function isAuthenticated(): boolean {
  return hasToken();
}

export function clearAuth(): void {
  inMemorySessionUser = null;
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    localStorage.removeItem(TOKEN_KEY);
    removeLegacyStorageKeys();
  }
  deleteCookie(TOKEN_KEY);
}

/** Limpeza síncrona de estado local; para revogar no backend use `performLogout()` de `@/lib/session`. */
export function logout(): void {
  clearAuth();
}

export function requiresPasswordChange(source?: unknown): boolean {
  if (!source || typeof source !== 'object') return false;
  const obj = source as Record<string, unknown>;

  if (isPlatformAdmin(obj) || isPlatformAdmin(obj.user)) {
    return false;
  }

  if (
    obj.primeiroAcessoObrigatorio === true ||
    obj.force_password_change === true ||
    (typeof obj.status_senha === 'string' && obj.status_senha !== 'ACTIVE')
  ) {
    return true;
  }

  const target =
    obj.user && typeof obj.user === 'object'
      ? (obj.user as Record<string, unknown>)
      : obj;

  if (isPlatformAdmin(target)) {
    return false;
  }

  return (
    target.primeiro_acesso_obrigatorio === true ||
    target.forcar_troca_senha === true ||
    (typeof target.status_senha === 'string' && target.status_senha !== 'ACTIVE') ||
    target.status_usuario_codigo === 'pendente_primeiro_acesso' ||
    target.status_usuario_id === 2
  );
}

export function isEmpresaAtiva(user?: AuthUserV2 | null): boolean {
  if (!isTenantUser(user)) return false;
  return user.empresa_status_codigo === 'ativa' || user.empresa_status_id === 2;
}

export function getRole(user?: AuthUserV2 | null): string | null {
  const target = user !== undefined ? user : inMemorySessionUser;
  if (isPlatformAdmin(target)) return target.nivel;
  if (isTenantUser(target)) return target.perfil_codigo;
  return null;
}

export function getSegmentRouteSlug(
  segmentoCodigo?: string | null,
): SegmentoRouteSlug | null {
  if (!segmentoCodigo) return null;
  const clean = String(segmentoCodigo).toLowerCase().trim();
  if (clean === 'lojas' || clean === 'lojas-varejo') return 'lojas-varejo';
  if (clean === 'mercados' || clean === 'mercados-padarias') {
    return 'mercados-padarias';
  }
  if (clean === 'bares' || clean === 'bares-restaurantes') {
    return 'bares-restaurantes';
  }
  if (clean === 'saloes' || clean === 'saloes-barbearias') {
    return 'saloes-barbearias';
  }
  return null;
}

export function normalizeModuleId(id?: string | null): string {
  if (!id) return '';
  const lower = String(id)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  if (
    lower.includes('barbearia') ||
    lower.includes('salao') ||
    lower.includes('saloes') ||
    lower.includes('estetica')
  ) {
    return 'saloes-barbearias';
  }
  if (lower.includes('loja') || lower.includes('varejo')) {
    return 'lojas-varejo';
  }
  if (
    lower.includes('bar') ||
    lower.includes('restaurante') ||
    lower.includes('comida') ||
    lower.includes('gastronomia')
  ) {
    return 'bares-restaurantes';
  }
  if (
    lower.includes('mercado') ||
    lower.includes('padaria') ||
    lower.includes('mercearia') ||
    lower.includes('supermercado')
  ) {
    return 'mercados-padarias';
  }
  return lower;
}

export function getUserModule(user?: AuthUserV2 | null): SegmentoRouteSlug | null {
  const target = user !== undefined ? user : inMemorySessionUser;
  if (!isTenantUser(target)) return null;
  return getSegmentRouteSlug(target.segmento_codigo);
}

/** @deprecated Mantido como no-op transitório apenas para não quebrar páginas fora do escopo da Fase 1. */
export function setUserModule(_module: string): void {
  // Proibido persistir módulo manipulável no localStorage na arquitetura V2.
}

export function getUserStatus(
  user?: AuthUserV2 | null,
): StatusEmpresaCodigo | null {
  const target = user !== undefined ? user : inMemorySessionUser;
  if (!isTenantUser(target)) return null;
  return target.empresa_status_codigo ?? null;
}
