import type { AdminPlataformaNivel } from '@/lib/auth';
import type {
  AdminConfiguracoesV2,
  CicloCobrancaV2,
  FaturaAdminV2,
  FaturaDetalheAdminV2,
  FilaEmailStatusV2,
  SaveAdminConfiguracoesRequestV2,
  SegmentoCodigoV2,
  StatusEmpresaCodigoV2,
  StatusEmpresaUpdatePermitidoV2,
  StatusFaturaCodigoV2,
  UpdateEmpresaRequestV2,
  VwEmpresaResumoV2,
} from '@/lib/api';

export interface AdminCapabilities {
  canCreateEmpresa: boolean;
  canManageEmpresas: boolean;
  canManagePlanos: boolean;
  canManageConfiguracoes: boolean;
  canManageAssinaturas: boolean;
  canReenviarAcesso: boolean;
  canRegularizarAcessoEmergencial: boolean;
  canOperateFinanceiro: boolean;
  canOperateFilaEmail: boolean;
}

/**
 * Espelha exatamente os @PlatformAdminOnly(...) dos controllers do Backend V2.
 */
export const getAdminCapabilities = (
  nivel?: AdminPlataformaNivel | null,
): AdminCapabilities => {
  const isSuper = nivel === 'superadmin';
  const isCoreAdmin = nivel === 'superadmin' || nivel === 'admin';
  const isSuporte = nivel === 'suporte';
  const isFinanceiro = nivel === 'financeiro';
  const isAnyAdmin = isCoreAdmin || isSuporte || isFinanceiro;

  return {
    canCreateEmpresa: isCoreAdmin,
    canManageEmpresas: isCoreAdmin,
    canManagePlanos: isCoreAdmin,
    canManageConfiguracoes: isCoreAdmin,
    canManageAssinaturas: isCoreAdmin,
    canReenviarAcesso: isCoreAdmin || isSuporte,
    canRegularizarAcessoEmergencial: isSuper,
    canOperateFinanceiro: isCoreAdmin || isFinanceiro,
    canOperateFilaEmail: isAnyAdmin,
  };
};

export const mapAdminNivelLabel = (
  nivel?: AdminPlataformaNivel | null,
): string => {
  switch (nivel) {
    case 'superadmin':
      return 'Superadmin';
    case 'admin':
      return 'Admin';
    case 'suporte':
      return 'Suporte';
    case 'financeiro':
      return 'Financeiro';
    default:
      return 'Administrador';
  }
};

export const getInitialsFromName = (nome?: string | null): string => {
  const parts = String(nome || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

export const mapFilaEmailStatusLabel = (
  status?: FilaEmailStatusV2 | string | null,
): string => {
  switch ((status || '').toUpperCase()) {
    case 'PENDING':
      return 'Pendente';
    case 'PROCESSING':
      return 'Processando';
    case 'SENT':
      return 'Enviado';
    case 'FAILED':
      return 'Falhou';
    case 'DEAD_LETTER':
      return 'Dead Letter';
    default:
      return status || '—';
  }
};

export const mapPedidoStatusLabel = (status?: string | null): string => {
  switch ((status || '').toLowerCase()) {
    case 'pendente':
      return 'Pendente';
    case 'pago':
      return 'Pago';
    case 'cancelado':
      return 'Cancelado';
    case 'expirado':
      return 'Expirado';
    default:
      return status ? status.charAt(0).toUpperCase() + status.slice(1) : '—';
  }
};

export const mapStatusPagamentoById = (id?: number | null): string => {
  switch (id) {
    case 1:
      return 'Pendente';
    case 2:
      return 'Processando';
    case 3:
      return 'Aprovado';
    case 4:
      return 'Recusado';
    case 5:
      return 'Cancelado';
    case 6:
      return 'Expirado';
    case 7:
      return 'Estornado';
    default:
      return '—';
  }
};

export const mapFormaPagamentoById = (id?: number | null): string => {
  switch (id) {
    case 1:
      return 'PIX';
    case 2:
      return 'Cartão de Crédito';
    case 3:
      return 'Cartão de Débito';
    case 4:
      return 'Boleto';
    default:
      return '—';
  }
};

export const STATUS_FATURA_OPTIONS: Array<{ id: string; label: string }> = [
  { id: '', label: 'Status: Todos' },
  { id: '1', label: 'Aberta' },
  { id: '2', label: 'Paga' },
  { id: '3', label: 'Vencida' },
  { id: '4', label: 'Cancelada' },
  { id: '5', label: 'Estornada' },
];

export const ADMIN_DATA_UPDATED_EVENT = 'nexaerp-admin-data-updated';

const COMPANY_AVATAR_COLORS = [
  'bg-black',
  'bg-red-700',
  'bg-blue-600',
  'bg-purple-600',
  'bg-green-600',
  'bg-indigo-600',
] as const;

export type EmpresaAdmin = {
  id: string;
  nome: string;
  nomeFantasia?: string | null;
  cnpj: string;
  plano: string;
  planoId: string | null;
  planoCodigo: string | null;
  cicloCobranca: CicloCobrancaV2 | null;
  segmentoCodigo: SegmentoCodigoV2;
  segmentoNome: string;
  responsavel: string;
  responsavelCpf: string;
  responsavelEmail: string;
  email: string;
  status: StatusEmpresaCodigoV2;
  statusNome: string;
  statusDetalhado?: string | null;
  dataCobranca: string;
  proximaCobrancaIso: string | null;
  valor: string;
  valorMensalNum: number;
  valorContratadoNum: number;
  assinaturaAtualId: string | null;
  assinaturaVigente: boolean;
  assinaturaStatus: string | null;
  licencaCodigo: string | null;
  licencaExpiraEm: string | null;
  createdAt: string;
  cor: string;
  cep?: string;
  rua?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade?: string;
  uf?: string;
  telefone?: string;
};

export const parseCurrency = (value: string | undefined): number => {
  if (!value) return 0;
  const normalized = value
    .replace(/R\$\s*/i, '')
    .replace(/\./g, '')
    .replace(',', '.')
    .trim();
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const formatCurrency = (value: number): string =>
  (Number.isFinite(value) ? value : 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
  });

export const formatDateBR = (iso?: string | null): string => {
  if (!iso) return '—';
  const trimmed = String(iso).trim();
  if (!trimmed) return '—';
  const datePart = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? new Date(`${trimmed}T12:00:00`)
    : new Date(trimmed);
  if (Number.isNaN(datePart.getTime())) return '—';
  return datePart.toLocaleDateString('pt-BR');
};

export const mapStatusEmpresaLabel = (status?: string | null): string => {
  switch ((status || '').toLowerCase()) {
    case 'ativa':
      return 'Ativa';
    case 'pendente':
      return 'Pendente';
    case 'suspensa':
      return 'Suspensa';
    case 'bloqueada':
      return 'Bloqueada';
    case 'inativa':
      return 'Inativa';
    default:
      return status ? status.charAt(0).toUpperCase() + status.slice(1) : 'Desconhecido';
  }
};

export const mapStatusFaturaLabel = (codigo?: string | null): string => {
  switch ((codigo || '').toLowerCase() as StatusFaturaCodigoV2) {
    case 'paga':
      return 'Pago';
    case 'vencida':
      return 'Vencida';
    case 'aberta':
      return 'Em Aberto';
    case 'cancelada':
      return 'Cancelada';
    case 'estornada':
      return 'Estornada';
    default:
      return codigo ? codigo.charAt(0).toUpperCase() + codigo.slice(1) : 'Em Aberto';
  }
};

export const mapVwEmpresaResumoToAdmin = (
  e: VwEmpresaResumoV2,
  index = 0,
): EmpresaAdmin => {
  const valorMensalNum = Number(e.valor_mensal ?? 0);
  const valorContratadoNum = Number(e.valor_contratado ?? 0);

  return {
    id: e.id,
    nome: e.razao_social,
    nomeFantasia: e.nome_fantasia ?? null,
    cnpj: e.cnpj,
    plano: e.plano_nome || e.plano_codigo || 'Sem plano',
    planoId: e.plano_id ?? null,
    planoCodigo: e.plano_codigo ?? null,
    cicloCobranca: e.ciclo_cobranca ?? null,
    segmentoCodigo: e.segmento_codigo,
    segmentoNome: e.segmento_nome || e.segmento_codigo,
    responsavel: e.responsavel_nome || '',
    responsavelCpf: e.responsavel_cpf || '',
    responsavelEmail: e.responsavel_email || e.email || '',
    email: e.email,
    status: e.status_empresa_codigo,
    statusNome: e.status_empresa_nome || mapStatusEmpresaLabel(e.status_empresa_codigo),
    statusDetalhado: e.status_detalhado ?? null,
    dataCobranca: formatDateBR(e.proxima_cobranca),
    proximaCobrancaIso: e.proxima_cobranca ?? null,
    valor: formatCurrency(valorMensalNum),
    valorMensalNum,
    valorContratadoNum,
    assinaturaAtualId: e.assinatura_atual_id ?? null,
    assinaturaVigente: Boolean(e.assinatura_vigente),
    assinaturaStatus: e.assinatura_status_codigo ?? null,
    licencaCodigo: e.licenca_codigo ?? null,
    licencaExpiraEm: e.licenca_expira_em ?? null,
    createdAt: e.created_at || '',
    cor: COMPANY_AVATAR_COLORS[index % COMPANY_AVATAR_COLORS.length],
    cep: e.cep ?? '',
    rua: e.rua ?? '',
    numero: e.endereco_numero ?? '',
    complemento: e.complemento ?? '',
    bairro: e.bairro ?? '',
    cidade: e.cidade_nome ?? '',
    uf: e.uf_sigla ?? 'PB',
    telefone: e.telefone_numero ?? '',
  };
};

const ALLOWED_MANUAL_STATUS = new Set<StatusEmpresaUpdatePermitidoV2>([
  'suspensa',
  'bloqueada',
  'inativa',
]);

export interface EmpresaEditFormInput {
  nome: string;
  nomeFantasia?: string;
  cnpj: string;
  cep: string;
  rua: string;
  numero: string;
  complemento?: string;
  bairro: string;
  cidade: string;
  uf: string;
  responsavel: string;
  responsavelCpf?: string;
  responsavelEmail?: string;
  email: string;
  telefone: string;
  status: StatusEmpresaCodigoV2;
  statusDetalhado?: string;
}

/**
 * Monta payload compatível exclusivamente com UpdateEmpresaDto (PATCH /api/empresas/:id):
 * nunca envia segmento, plano_id, cicloCobranca, senha ou status: 'ativa'.
 */
export const buildEmpresaUpdatePayloadV2 = (
  form: EmpresaEditFormInput,
  originalStatus?: StatusEmpresaCodigoV2,
): UpdateEmpresaRequestV2 => {
  const payload: UpdateEmpresaRequestV2 = {
    razaoSocial: form.nome.trim(),
    ...(form.nomeFantasia !== undefined ? { nomeFantasia: form.nomeFantasia.trim() } : {}),
    cnpj: form.cnpj.trim(),
    cep: form.cep.trim(),
    rua: form.rua.trim(),
    numero: form.numero.trim(),
    ...(form.complemento !== undefined ? { complemento: form.complemento.trim() } : {}),
    bairro: form.bairro.trim(),
    cidade: form.cidade.trim(),
    uf: form.uf.trim().toUpperCase(),
    responsavelNome: form.responsavel.trim(),
    ...(form.responsavelCpf?.trim() ? { responsavelCpf: form.responsavelCpf.trim() } : {}),
    ...(form.responsavelEmail?.trim()
      ? { responsavelEmail: form.responsavelEmail.trim() }
      : {}),
    email: form.email.trim(),
    telefone: form.telefone.trim(),
    ...(form.statusDetalhado?.trim()
      ? { statusDetalhado: form.statusDetalhado.trim() }
      : {}),
  };

  if (
    ALLOWED_MANUAL_STATUS.has(form.status as StatusEmpresaUpdatePermitidoV2) &&
    form.status !== originalStatus
  ) {
    payload.status = form.status as StatusEmpresaUpdatePermitidoV2;
  }

  return payload;
};

/**
 * Garante payload estritamente livre de segredos e sem 'destaque'
 * antes de chamar PUT /api/admin/configuracoes.
 */
export const sanitizeAdminConfigPayloadV2 = (
  raw: Pick<
    AdminConfiguracoesV2,
    'geral' | 'financeiro' | 'ativarLembretes' | 'segmentos'
  > & {
    gateway_pagamento: { ativo?: 'asaas'; sandbox: boolean };
  },
): SaveAdminConfiguracoesRequestV2 => {
  return {
    geral: {
      email: String(raw.geral?.email || '').trim(),
      manutencaoGlobal: Boolean(raw.geral?.manutencaoGlobal),
      whatsappNotif: Boolean(raw.geral?.whatsappNotif),
    },
    financeiro: {
      multaAtraso: String(raw.financeiro?.multaAtraso ?? '2,00'),
      jurosMora: String(raw.financeiro?.jurosMora ?? '1,00'),
      avisarDepois: String(raw.financeiro?.avisarDepois ?? '1'),
      descontoAntecipacao: String(raw.financeiro?.descontoAntecipacao ?? '2,00'),
      avisarAntes: String(raw.financeiro?.avisarAntes ?? '5'),
      reenvioCobranca: String(raw.financeiro?.reenvioCobranca ?? '5'),
      diasBloqueio: String(raw.financeiro?.diasBloqueio ?? '5'),
    },
    ativarLembretes: Boolean(raw.ativarLembretes),
    segmentos: {
      lojas: {
        disponivel: Boolean(raw.segmentos?.lojas?.disponivel ?? true),
        manutencao: Boolean(raw.segmentos?.lojas?.manutencao ?? false),
      },
      mercados: {
        disponivel: Boolean(raw.segmentos?.mercados?.disponivel ?? true),
        manutencao: Boolean(raw.segmentos?.mercados?.manutencao ?? false),
      },
      bares: {
        disponivel: Boolean(raw.segmentos?.bares?.disponivel ?? true),
        manutencao: Boolean(raw.segmentos?.bares?.manutencao ?? false),
      },
      saloes: {
        disponivel: Boolean(raw.segmentos?.saloes?.disponivel ?? true),
        manutencao: Boolean(raw.segmentos?.saloes?.manutencao ?? false),
      },
    },
    gateway_pagamento: {
      ativo: 'asaas',
      sandbox: Boolean(raw.gateway_pagamento?.sandbox),
    },
  };
};

const formatMonthLabel = (ym: string): string => {
  const [year, month] = ym.split('-');
  if (!year || !month) return ym;
  const dt = new Date(Number(year), Number(month) - 1, 1);
  if (Number.isNaN(dt.getTime())) return ym;
  const label = dt.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });
  return label.replace('.', '');
};

export interface GrowthSeriesPoint {
  mes: string;
  assinantes: number;
  ativas: number;
}

export const buildMonthlyGrowthSeries = (
  empresas: Array<{ createdAt?: string | null; status: StatusEmpresaCodigoV2 }>,
): GrowthSeriesPoint[] => {
  const buckets = new Map<string, { total: number; ativas: number }>();

  for (const emp of empresas) {
    if (!emp.createdAt) continue;
    const dt = new Date(emp.createdAt);
    if (Number.isNaN(dt.getTime())) continue;
    const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const curr = buckets.get(ym) || { total: 0, ativas: 0 };
    curr.total += 1;
    if (emp.status === 'ativa') curr.ativas += 1;
    buckets.set(ym, curr);
  }

  const sortedKeys = Array.from(buckets.keys()).sort().slice(-6);
  let cumulative = 0;
  let cumulativeAtivas = 0;

  return sortedKeys.map((ym) => {
    const bucket = buckets.get(ym)!;
    cumulative += bucket.total;
    cumulativeAtivas += bucket.ativas;
    return {
      mes: formatMonthLabel(ym),
      assinantes: cumulative,
      ativas: cumulativeAtivas,
    };
  });
};

export interface RevenueSeriesPoint {
  mes: string;
  recebido: number;
  aberto: number;
  vencido: number;
  total: number;
}

/**
 * Soma os valores efetivamente pagos a partir dos registros reais de `pagamento`
 * vinculados à fatura (`status_pagamento_id === 3`, Aprovado). Retorna `null`
 * quando não houver pagamentos aprovados, evitando valores fictícios.
 */
export const computeValorEfetivamentePagoFatura = (
  fatura?: FaturaDetalheAdminV2 | null,
): number | null => {
  const pagamentos = fatura?.pagamento;
  if (!Array.isArray(pagamentos) || pagamentos.length === 0) return null;

  let soma = 0;
  let temAprovado = false;
  for (const pg of pagamentos) {
    if (pg?.status_pagamento_id !== 3) continue;
    if (pg.valor_pago == null) continue;
    const val = Number(pg.valor_pago);
    if (!Number.isFinite(val)) continue;
    soma += val;
    temAprovado = true;
  }

  return temAprovado ? Math.round(soma * 100) / 100 : null;
};

export const buildMonthlyRevenueSeries = (
  faturas: FaturaAdminV2[],
): RevenueSeriesPoint[] => {
  const buckets = new Map<string, { recebido: number; aberto: number; vencido: number }>();

  for (const fat of faturas) {
    const ref = fat.data_vencimento || fat.data_emissao || fat.created_at;
    if (!ref) continue;
    const dt = new Date(/^\d{4}-\d{2}-\d{2}$/.test(ref) ? `${ref}T12:00:00` : ref);
    if (Number.isNaN(dt.getTime())) continue;

    const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const curr = buckets.get(ym) || { recebido: 0, aberto: 0, vencido: 0 };
    const status = (fat.status_fatura?.codigo || '').toLowerCase();
    const valorTotal = Number(fat.valor_total || 0);

    if (status === 'paga') {
      curr.recebido += valorTotal;
    } else if (status === 'vencida') {
      curr.vencido += valorTotal;
    } else if (status === 'aberta') {
      curr.aberto += valorTotal;
    }

    buckets.set(ym, curr);
  }

  return Array.from(buckets.keys())
    .sort()
    .slice(-6)
    .map((ym) => {
      const b = buckets.get(ym)!;
      return {
        mes: formatMonthLabel(ym),
        recebido: Math.round(b.recebido * 100) / 100,
        aberto: Math.round(b.aberto * 100) / 100,
        vencido: Math.round(b.vencido * 100) / 100,
        total: Math.round((b.recebido + b.aberto + b.vencido) * 100) / 100,
      };
    });
};

export interface FaturasResumoFinanceiro {
  receitaPaga: number;
  aReceber: number;
  vencido: number;
  canceladoEstornado: number;
  totalFaturas: number;
  taxaRecebimento: number;
}

export const summarizeFaturasFinanceiro = (
  faturas: FaturaAdminV2[],
): FaturasResumoFinanceiro => {
  let receitaPaga = 0;
  let aReceber = 0;
  let vencido = 0;
  let canceladoEstornado = 0;

  for (const fat of faturas) {
    const status = (fat.status_fatura?.codigo || '').toLowerCase();
    const total = Number(fat.valor_total || 0);

    if (status === 'paga') {
      receitaPaga += total;
    } else if (status === 'aberta') {
      aReceber += total;
    } else if (status === 'vencida') {
      vencido += total;
    } else if (status === 'cancelada' || status === 'estornada') {
      canceladoEstornado += total;
    }
  }

  const baseCobranca = receitaPaga + aReceber + vencido;
  const taxaRecebimento =
    baseCobranca > 0 ? Math.round((receitaPaga / baseCobranca) * 100) : 0;

  return {
    receitaPaga: Math.round(receitaPaga * 100) / 100,
    aReceber: Math.round(aReceber * 100) / 100,
    vencido: Math.round(vencido * 100) / 100,
    canceladoEstornado: Math.round(canceladoEstornado * 100) / 100,
    totalFaturas: faturas.length,
    taxaRecebimento,
  };
};

export const dispatchAdminDataUpdated = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(ADMIN_DATA_UPDATED_EVENT));
  }
};
