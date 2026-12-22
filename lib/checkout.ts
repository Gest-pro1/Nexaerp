import type {
  CheckoutInfoResponseV2,
  CicloCobrancaV2,
  ModuloCatalogoV2,
  PagamentoCreateResponseV2,
  PagamentoStatusResponseV2,
  PagamentoV2Record,
  PlanoCatalogoPublicoV2,
  PlanoModuloDetalheV2,
  SegmentoCodigoV2,
} from '@/lib/api';

export const VALID_SEGMENTOS: readonly SegmentoCodigoV2[] = [
  'lojas',
  'mercados',
  'bares',
  'saloes',
] as const;

export type PagamentoStatusCanonical =
  | 'pendente'
  | 'processando'
  | 'aprovado'
  | 'recusado'
  | 'cancelado'
  | 'expirado'
  | 'estornado';

export const STATUS_PAGAMENTO_MAP: Record<number, PagamentoStatusCanonical> = {
  1: 'pendente',
  2: 'processando',
  3: 'aprovado',
  4: 'recusado',
  5: 'cancelado',
  6: 'expirado',
  7: 'estornado',
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidSegmentoCodigo(value: string): value is SegmentoCodigoV2 {
  return (VALID_SEGMENTOS as readonly string[]).includes((value || '').trim().toLowerCase());
}

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test((value || '').trim());
}

export function formatCurrencyBrl(value: number, withSpace = true): string {
  const num = Number.isFinite(value) ? value : 0;
  const formatted = num.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return withSpace ? `R$ ${formatted}` : `R$${formatted}`;
}

export function parsePlanoRecursos(recursos?: string | string[] | null): string[] {
  if (Array.isArray(recursos)) {
    return recursos.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof recursos === 'string') {
    return recursos
      .split(/[,•\n]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

export interface PlanDisplayData {
  id: string;
  codigo: string;
  name: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  priceFormatted: {
    Mês: string;
    Ano: string;
  };
  features: string[];
  featuresSummary: string;
  recommended: boolean;
  ordem: number;
  maxUsuarios: number | null;
  modulosInclusos: string[];
  modulosDetalhes: PlanoModuloDetalheV2[];
}

export function buildPlanDisplayData(
  plano: PlanoCatalogoPublicoV2,
  moduloCatalogo: ModuloCatalogoV2[] = [],
): PlanDisplayData {
  const monthlyPrice = Number(plano.preco_mensal) || 0;
  const annualPrice =
    plano.preco_anual !== null && plano.preco_anual !== undefined
      ? Number(plano.preco_anual) || 0
      : monthlyPrice * 12;

  const rawFeatures = parsePlanoRecursos(plano.recursos);
  const catalogBySlug = new Map(moduloCatalogo.map((m) => [m.slug, m]));
  const limites = plano.limites && typeof plano.limites === 'object' ? plano.limites : {};

  const modulosInclusos = Array.isArray(plano.modulos_inclusos)
    ? plano.modulos_inclusos.filter(Boolean)
    : [];

  const modulosDetalhes: PlanoModuloDetalheV2[] =
    Array.isArray(plano.modulos_detalhes) && plano.modulos_detalhes.length > 0
      ? plano.modulos_detalhes
      : modulosInclusos.map((slug) => {
          const found = catalogBySlug.get(slug);
          return {
            id: found?.id || slug,
            slug,
            nome: found?.nome || slug,
          };
        });

  const features = [...rawFeatures];
  const hasUsuarioInfo = rawFeatures.some((item) =>
    item.toLowerCase().includes('usuário') || item.toLowerCase().includes('usuario'),
  );
  const hasNotasInfo = rawFeatures.some((item) =>
    /notas?\s*\/\s*m[êe]s|notas\s+ilimitadas/i.test(item),
  );
  if (!hasUsuarioInfo && typeof plano.max_usuarios === 'number' && plano.max_usuarios > 0) {
    features.push(
      plano.max_usuarios === 1 ? '1 Usuário' : `Até ${plano.max_usuarios} Usuários`,
    );
  }
  if (!hasNotasInfo && limites.max_notas_mes) features.push(`Até ${limites.max_notas_mes} Notas/mês`);
  if (limites.max_lojas) features.push(`Até ${limites.max_lojas} Lojas/Filiais`);
  if (limites.max_produtos) features.push(`Até ${limites.max_produtos} Produtos`);

  const moduleNames = modulosDetalhes.map((m) => m.nome).filter(Boolean);
  const hasExplicitModules =
    moduleNames.length > 0 &&
    moduleNames.every((name) =>
      rawFeatures.some((item) => item.toLowerCase().includes(name.toLowerCase())),
    );
  if (moduleNames.length > 0 && !hasExplicitModules) {
    features.push(`Módulos: ${moduleNames.join(', ')}`);
  }

  const summaryParts: string[] = [];
  if (typeof plano.max_usuarios === 'number' && plano.max_usuarios > 0 && !hasUsuarioInfo) {
    summaryParts.push(
      plano.max_usuarios === 1 ? '1 Usuário' : `Até ${plano.max_usuarios} Usuários`,
    );
  }
  if (!hasNotasInfo && limites.max_notas_mes) summaryParts.push(`Até ${limites.max_notas_mes} Notas/mês`);
  if (limites.max_lojas) summaryParts.push(`Até ${limites.max_lojas} Lojas/Filiais`);
  if (limites.max_produtos) summaryParts.push(`Até ${limites.max_produtos} Produtos`);
  if (rawFeatures.length > 0) {
    summaryParts.push(...rawFeatures);
  }
  if (moduleNames.length > 0 && !hasExplicitModules) {
    summaryParts.push(`Módulos: ${moduleNames.join(', ')}`);
  }

  return {
    id: plano.id,
    codigo: plano.codigo || plano.id,
    name: plano.nome,
    description: plano.descricao || '',
    monthlyPrice,
    annualPrice,
    priceFormatted: {
      Mês: formatCurrencyBrl(monthlyPrice, false),
      Ano: formatCurrencyBrl(annualPrice, true),
    },
    features: features.length > 0 ? features : moduleNames,
    featuresSummary: summaryParts.join(' · ') || moduleNames.join(', ') || 'Plano NexaERP',
    recommended: Boolean(plano.destaque),
    ordem: Number(plano.ordem) || 0,
    maxUsuarios: plano.max_usuarios ?? null,
    modulosInclusos,
    modulosDetalhes,
  };
}

export function normalizeQrCodeSrc(raw?: string | null): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('data:image/')) return trimmed;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return null;
  }
  return `data:image/png;base64,${trimmed}`;
}

export function formatPixExpiration(expiresAt?: string | null): string | null {
  if (!expiresAt) return null;
  const parsed = new Date(expiresAt);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(parsed);
}

export function resolveStatusFromPagamentoRecord(
  record?: Partial<PagamentoV2Record> | null,
): PagamentoStatusCanonical {
  if (!record) return 'pendente';
  if (
    typeof record.status_pagamento_id === 'number' &&
    STATUS_PAGAMENTO_MAP[record.status_pagamento_id]
  ) {
    return STATUS_PAGAMENTO_MAP[record.status_pagamento_id];
  }
  const raw = typeof (record as any).status === 'string' ? (record as any).status.toLowerCase().trim() : '';
  if (
    raw === 'pendente' ||
    raw === 'processando' ||
    raw === 'aprovado' ||
    raw === 'recusado' ||
    raw === 'cancelado' ||
    raw === 'expirado' ||
    raw === 'estornado'
  ) {
    return raw;
  }
  return 'pendente';
}

export type InterpretCreateOutcome =
  | {
      outcome: 'aprovado';
      paymentId: string;
      message: string;
    }
  | {
      outcome: 'pix_pendente';
      paymentId: string;
      copiaECola: string;
      qrCodeSrc: string | null;
      expiresAt: string | null;
      needsPixFetch: boolean;
      message: string;
    }
  | {
      outcome: 'cartao_pendente';
      paymentId: string;
      message: string;
    }
  | {
      outcome: 'expirado';
      paymentId: string;
      message: string;
    }
  | {
      outcome: 'recusado';
      paymentId: string;
      message: string;
    };

export function interpretPagamentoCreateResponse(
  res: PagamentoCreateResponseV2 | null | undefined,
  metodo: string,
): InterpretCreateOutcome {
  if (!res) {
    return {
      outcome: 'recusado',
      paymentId: '',
      message: 'Resposta inválida do servidor de pagamentos.',
    };
  }

  const metodoNorm = (metodo || '').toLowerCase().trim();
  const isPix = metodoNorm === 'pix';

  if (res.success === false) {
    return {
      outcome: 'recusado',
      paymentId: res.paymentId || res.pagamentoId || '',
      message: res.message || 'Pagamento não autorizado.',
    };
  }

  if (res.idempotent && res.pagamento) {
    const rec = res.pagamento;
    const status = resolveStatusFromPagamentoRecord(rec);
    const paymentId = String(rec.payment_id || res.paymentId || rec.id || '');

    if (status === 'aprovado') {
      return {
        outcome: 'aprovado',
        paymentId,
        message: res.message || 'Pagamento aprovado com sucesso.',
      };
    }
    if (status === 'expirado') {
      return {
        outcome: 'expirado',
        paymentId,
        message: res.message || 'A cobrança anterior expirou. Gere uma nova cobrança.',
      };
    }
    if (status === 'recusado' || status === 'cancelado' || status === 'estornado') {
      return {
        outcome: 'recusado',
        paymentId,
        message: res.message || 'Pagamento recusado ou cancelado.',
      };
    }

    if (isPix) {
      const copiaECola = (rec.pix_copia_cola || '').trim();
      return {
        outcome: 'pix_pendente',
        paymentId,
        copiaECola,
        qrCodeSrc: normalizeQrCodeSrc(rec.pix_qr_code_base64),
        expiresAt: rec.pix_expires_at || null,
        needsPixFetch: !copiaECola,
        message: res.message || 'Cobrança PIX aguardando pagamento.',
      };
    }

    return {
      outcome: 'cartao_pendente',
      paymentId,
      message:
        res.message ||
        'Pagamento em processamento/análise. Verifique o status para acompanhar a confirmação.',
    };
  }

  const paymentId = String(res.paymentId || res.pagamentoId || '');
  const statusNorm = (res.status || '').toLowerCase().trim();

  if (statusNorm === 'aprovado') {
    return {
      outcome: 'aprovado',
      paymentId,
      message: res.message || 'Pagamento aprovado com sucesso.',
    };
  }

  if (statusNorm === 'expirado') {
    return {
      outcome: 'expirado',
      paymentId,
      message: res.message || 'Cobrança expirada. Gere um novo pagamento.',
    };
  }

  if (statusNorm === 'recusado' || statusNorm === 'cancelado' || statusNorm === 'estornado') {
    return {
      outcome: 'recusado',
      paymentId,
      message: res.message || 'Pagamento recusado ou cancelado.',
    };
  }

  if (isPix || res.pix) {
    const copiaECola = (res.pix?.copiaECola || '').trim();
    return {
      outcome: 'pix_pendente',
      paymentId,
      copiaECola,
      qrCodeSrc: normalizeQrCodeSrc(res.pix?.qrCodeBase64),
      expiresAt: res.pix?.expiresAt || null,
      needsPixFetch: !copiaECola,
      message: res.message || 'Cobrança PIX gerada.',
    };
  }

  // Política conservadora: cartão sem status explícito 'aprovado' nunca é assumido como aprovado
  return {
    outcome: 'cartao_pendente',
    paymentId,
    message:
      res.message ||
      'Pagamento enviado para análise no gateway. Verifique o status para acompanhar a confirmação.',
  };
}

export type VerifiedPaymentState =
  | 'aprovado'
  | 'pendente'
  | 'expirado'
  | 'recusado'
  | 'bloqueada';

export function interpretPaymentVerification(
  statusRes?: Partial<PagamentoStatusResponseV2> | null,
  checkoutInfo?: Partial<CheckoutInfoResponseV2> | null,
): VerifiedPaymentState {
  if (checkoutInfo?.bloqueada === true) {
    return 'bloqueada';
  }

  const statusNorm = (statusRes?.status || '').toLowerCase().trim();
  const empresaStatusNorm = (checkoutInfo?.status || '').toLowerCase().trim();

  if (
    statusRes?.pago === true ||
    statusNorm === 'aprovado' ||
    checkoutInfo?.jaPago === true ||
    empresaStatusNorm === 'ativa' ||
    empresaStatusNorm === 'active'
  ) {
    return 'aprovado';
  }

  if (statusRes?.expirado === true || statusNorm === 'expirado') {
    return 'expirado';
  }

  if (statusNorm === 'recusado' || statusNorm === 'cancelado' || statusNorm === 'estornado') {
    return 'recusado';
  }

  return 'pendente';
}

export function buildPaymentUrl(params: {
  empresaId?: string;
  checkoutId?: string;
  provider?: 'basesys';
  faturaId?: string;
  pedidoId?: string;
  assinaturaId?: string;
  checkoutSessionId?: string;
  modulo?: string;
}): string {
  const query = new URLSearchParams();
  if (params.provider) query.set('provider', params.provider);
  if (params.checkoutId) query.set('checkoutId', params.checkoutId);
  if (params.empresaId) query.set('empresaId', params.empresaId);
  if (params.faturaId) query.set('faturaId', params.faturaId);
  if (params.pedidoId) query.set('pedidoId', params.pedidoId);
  if (params.assinaturaId) query.set('assinaturaId', params.assinaturaId);
  if (params.checkoutSessionId) query.set('checkoutSessionId', params.checkoutSessionId);
  if (params.modulo) query.set('modulo', params.modulo);
  return `/payment?${query.toString()}`;
}

export function buildSucessoUrl(params: {
  empresaId?: string;
  paymentId?: string;
  checkoutSessionId?: string;
  plan?: string;
  frequency?: string;
  company?: string;
  email?: string;
  modulo?: string;
  planoGratuito?: boolean;
}): string {
  const query = new URLSearchParams();
  if (params.empresaId) query.set('empresaId', params.empresaId);
  if (params.paymentId) query.set('paymentId', params.paymentId);
  if (params.checkoutSessionId) query.set('checkoutSessionId', params.checkoutSessionId);
  if (params.plan) query.set('plan', params.plan);
  if (params.frequency) query.set('frequency', params.frequency);
  if (params.company) query.set('company', params.company);
  if (params.email) query.set('email', params.email);
  if (params.modulo) query.set('modulo', params.modulo);
  if (params.planoGratuito) query.set('planoGratuito', 'true');
  return `/payment/sucesso?${query.toString()}`;
}

export function resolveCicloCobranca(isAnnual: boolean): CicloCobrancaV2 {
  return isAnnual ? 'anual' : 'mensal';
}
