import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function parseJwtPayload(token: string): Record<string, any> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const json = atob(padded);
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function isTokenStructurallyValid(token?: string): boolean {
  if (!token || token.trim().length < 16) return false;
  const payload = parseJwtPayload(token.trim());
  if (!payload) return false;
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    return false;
  }
  return payload.exp * 1000 > Date.now();
}

/**
 * Pré-checagem estrutural na borda (apenas presença e expiração nominal de token).
 * A autorização definitiva (actorTipo, status de empresa, primeiro acesso e sessão ativa)
 * ocorre no Backend V2 (`GET /api/auth/me` e guards de rota). Não lê `app_metadata.role`.
 */
export function middleware(request: NextRequest) {
  const token =
    request.cookies.get('nexaerp_token')?.value ||
    request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');

  const pathname = request.nextUrl.pathname;
  const isProtectedRoute =
    pathname.startsWith('/Admin') ||
    pathname.startsWith('/menu-modulos') ||
    pathname.startsWith('/modulos');

  if (isProtectedRoute && !isTokenStructurallyValid(token)) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/Admin/:path*', '/menu-modulos/:path*', '/modulos/:path*'],
};
