import {
  clearAuth,
  getToken,
  type ActorTipo,
  type AuthUserV2,
  type StatusSenhaV2,
} from '@/lib/auth';

export const AUTH_EVENT_NAME = 'nexaerp:auth-event';

export interface AuthHttpEvent {
  type: 'unauthorized' | 'password_change_required' | 'forbidden';
  status: 401 | 403;
  message: string;
  endpoint: string;
}

export class ApiError extends Error {
  status: number;
  data?: any;
  endpoint?: string;

  constructor(message: string, status: number, data?: any, endpoint?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    this.endpoint = endpoint;
  }
}

export interface LoginResponseV2 {
  access_token: string;
  refresh_token?: string;
  expires_at?: number;
  actorTipo: ActorTipo;
  primeiroAcessoObrigatorio: boolean;
  force_password_change?: boolean;
  status_senha?: StatusSenhaV2;
  message?: string;
  user: AuthUserV2;
}

export interface TokenPasswordChangeResponseV2 {
  success: boolean;
  actorTipo: ActorTipo;
  requiresRelogin: boolean;
  message: string;
}

export interface FirstAccessAuthenticatedResponseV2 {
  success: boolean;
  passwordUpdated: boolean;
  requiresRelogin: boolean;
  sessionRevoked: boolean;
  message: string;
}

export type CicloCobrancaV2 = 'mensal' | 'anual';

export type SegmentoCodigoV2 = 'lojas' | 'mercados' | 'bares' | 'saloes';

export interface PlanoModuloDetalheV2 {
  id: string;
  slug: string;
  nome: string;
}

export interface PlanoCatalogoPublicoV2 {
  id: string;
  codigo: string;
  nome: string;
  descricao: string | null;
  preco_mensal: number;
  preco_anual: number;
  periodicidade_padrao_dias: number;
  max_usuarios: number | null;
  recursos: string | null;
  destaque: boolean;
  ordem: number;
  limites?: Record<string, any>;
  modulos_inclusos: string[];
  modulos_detalhes: PlanoModuloDetalheV2[];
}

export interface ModuloCatalogoV2 {
  id: string;
  slug: string;
  nome: string;
  descricao: string | null;
  icone: string | null;
  capacidade_usuarios: number | null;
  ativo: boolean;
}

export interface SegmentoPublicoV2 {
  id: number;
  codigo: SegmentoCodigoV2;
  slug_rota: string;
  nome: string;
  descricao: string | null;
  icone: string | null;
  disponivel: boolean;
  em_manutencao: boolean;
  ordem: number;
}

export interface PublicConfigV2 {
  manutencaoGlobal: boolean;
  whatsappNotif: boolean;
  emailSuporte: string;
  diasBloqueio: number;
  segmentos: Record<SegmentoCodigoV2, { disponivel: boolean; manutencao: boolean }>;
  segmentosLista?: SegmentoPublicoV2[];
}

export interface CreateCheckoutSessionRequestV2 {
  planoId: string;
  cicloCobranca: CicloCobrancaV2;
  segmentoCodigo: SegmentoCodigoV2;
  clienteNome: string;
  clienteEmail: string;
  clienteCpfCnpj: string;
  clienteTelefone: string;
  metadata?: Record<string, unknown>;
}

export interface CreateCheckoutSessionResponseV2 {
  success: boolean;
  checkoutSessionId: string;
  pedidoId: string;
  empresaId: string | null;
  assinaturaId: string | null;
  valorCalculado: number;
  cicloCobranca: CicloCobrancaV2;
  segmento: {
    id: number;
    codigo: SegmentoCodigoV2;
    nome: string;
  };
  plano: {
    id: string;
    codigo: string;
    nome: string;
  };
}

export interface PedidoSessionResponseV2 {
  id: string;
  checkout_session_id: string;
  empresa_id: string | null;
  assinatura_id: string | null;
  segmento_id: number;
  plano_id: string;
  ciclo_cobranca: CicloCobrancaV2;
  valor_calculado: number;
  status: string;
  created_at: string;
  updated_at: string;
  segmento?: {
    id: number;
    codigo: SegmentoCodigoV2;
    nome: string;
  };
  plano?: {
    id: string;
    codigo: string;
    nome: string;
  };
}

export interface RegisterRequestV2 {
  razaoSocial: string;
  nomeFantasia?: string;
  cnpj: string;
  email: string;
  telefone: string;
  cep: string;
  rua: string;
  numero: string;
  complemento?: string;
  bairro: string;
  uf: string;
  cidade: string;
  responsavelNome: string;
  responsavelCpf: string;
  planoId: string;
  segmentoCodigo: SegmentoCodigoV2;
  cicloCobranca: CicloCobrancaV2;
  checkoutSessionId?: string;
  senha?: string;
}

export type StatusEmpresaCodigoV2 =
  | 'pendente'
  | 'ativa'
  | 'suspensa'
  | 'bloqueada'
  | 'inativa';

export type StatusEmpresaUpdatePermitidoV2 = 'suspensa' | 'bloqueada' | 'inativa';

export type StatusFaturaCodigoV2 =
  | 'aberta'
  | 'paga'
  | 'vencida'
  | 'cancelada'
  | 'estornada';

export type StatusAssinaturaCodigoV2 =
  | 'pendente'
  | 'trial'
  | 'ativa'
  | 'inadimplente'
  | 'suspensa'
  | 'cancelada'
  | 'expirada'
  | 'substituida';

export interface PaginatedResponseV2<T> {
  data: T[];
  total: number;
  page: number;
  totalPages: number;
}

export interface VwEmpresaResumoV2 {
  id: string;
  razao_social: string;
  nome_fantasia?: string | null;
  cnpj: string;
  email: string;
  status_detalhado?: string | null;
  ativada_em?: string | null;
  desativada_em?: string | null;
  created_at: string;
  updated_at: string;
  segmento_id: number;
  segmento_codigo: SegmentoCodigoV2;
  segmento_slug?: string;
  segmento_nome: string;
  status_empresa_id: number;
  status_empresa_codigo: StatusEmpresaCodigoV2;
  status_empresa_nome: string;
  responsavel_id: string;
  responsavel_nome: string;
  responsavel_cpf: string;
  responsavel_email: string;
  telefone_numero?: string | null;
  tipo_telefone_codigo?: string | null;
  cep?: string | null;
  rua?: string | null;
  endereco_numero?: string | null;
  complemento?: string | null;
  bairro?: string | null;
  cidade_nome?: string | null;
  uf_sigla?: string | null;
  assinatura_atual_id?: string | null;
  assinatura_vigente: boolean;
  assinatura_status_codigo?: StatusAssinaturaCodigoV2 | null;
  ciclo_cobranca?: CicloCobrancaV2 | null;
  valor_mensal?: number | null;
  valor_contratado?: number | null;
  proxima_cobranca?: string | null;
  plano_id?: string | null;
  plano_codigo?: string | null;
  plano_nome?: string | null;
  licenca_ativa_id?: string | null;
  licenca_codigo?: string | null;
  licenca_expira_em?: string | null;
}

export interface VwEmpresaModuloEfetivoV2 {
  empresa_id: string;
  assinatura_id: string;
  assinatura_status: StatusAssinaturaCodigoV2;
  modulo_id: string;
  modulo_slug: string;
  modulo_nome: string;
  modulo_descricao?: string | null;
  modulo_icone?: string | null;
  status_concessao: 'ativo' | 'suspenso' | 'expirado';
  origem: 'plano' | 'adicional' | 'manual';
  concedido_em: string;
  expira_em?: string | null;
}

export type EmpresaDetalheV2 = VwEmpresaResumoV2 & {
  modulos: VwEmpresaModuloEfetivoV2[];
};

export interface UpdateEmpresaRequestV2 {
  razaoSocial?: string;
  nomeFantasia?: string;
  cnpj?: string;
  email?: string;
  telefone?: string;
  tipoTelefoneId?: number;
  cep?: string;
  rua?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade?: string;
  uf?: string;
  responsavelNome?: string;
  responsavelCpf?: string;
  responsavelEmail?: string;
  status?: StatusEmpresaUpdatePermitidoV2;
  statusDetalhado?: string;
}

export interface AdminStatsV2 {
  totalEmpresas: number;
  empresasAtivas: number;
  empresasPendentes: number;
  empresasBloqueadas: number;
  empresasInativas: number;
  mrr: number;
  mrrFormatted: string;
  ticketMedio: number;
  ticketMedioFormatted: string;
  inadimplencia: number;
  planoDistribuicao: Array<{ nome: string; quantidade: number }>;
}

export interface AdminConfigGeralV2 {
  email: string;
  manutencaoGlobal: boolean;
  whatsappNotif: boolean;
}

export interface AdminConfigFinanceiroV2 {
  multaAtraso: string;
  jurosMora: string;
  avisarDepois: string;
  descontoAntecipacao: string;
  avisarAntes: string;
  reenvioCobranca: string;
  diasBloqueio: string;
}

export interface AdminConfiguracoesV2 {
  geral: AdminConfigGeralV2;
  financeiro: AdminConfigFinanceiroV2;
  ativarLembretes: boolean;
  segmentos: Record<SegmentoCodigoV2, { disponivel: boolean; manutencao: boolean }>;
  gateway_pagamento: {
    ativo: 'asaas';
    sandbox: boolean;
    apiKeyConfigurada?: boolean;
  };
}

export interface SaveAdminConfiguracoesRequestV2 {
  geral: AdminConfigGeralV2;
  financeiro: AdminConfigFinanceiroV2;
  ativarLembretes: boolean;
  segmentos: Record<SegmentoCodigoV2, { disponivel: boolean; manutencao: boolean }>;
  gateway_pagamento: {
    ativo: 'asaas';
    sandbox: boolean;
  };
}

export interface PlanoAdminV2 {
  id: string;
  codigo: string;
  nome: string;
  descricao?: string | null;
  preco_mensal: number;
  preco_anual: number;
  periodicidade_padrao_dias: number;
  max_usuarios?: number | null;
  recursos?: string | null;
  ativo: boolean;
  destaque: boolean;
  ordem: number;
  created_at: string;
  updated_at: string;
  plano_modulo?: Array<{
    modulo_id: string;
    modulo?: {
      id: string;
      slug: string;
      nome: string;
      ativo: boolean;
    } | null;
  }>;
}

export interface CreatePlanoRequestV2 {
  codigo?: string;
  nome: string;
  descricao?: string;
  precoMensal: number | string;
  precoAnual?: number | string;
  periodicidadePadraoDias?: number;
  maxUsuarios?: number | null;
  recursos?: string | string[];
  ativo?: boolean;
  destaque?: boolean;
  ordem?: number;
  moduloIds?: string[];
  modulosInclusos?: string[];
}

export interface UpdatePlanoRequestV2 {
  codigo?: string;
  nome?: string;
  descricao?: string;
  precoMensal?: number | string;
  precoAnual?: number | string;
  periodicidadePadraoDias?: number;
  maxUsuarios?: number | null;
  recursos?: string | string[];
  ativo?: boolean;
  destaque?: boolean;
  ordem?: number;
  moduloIds?: string[];
  modulosInclusos?: string[];
}

export interface UsuarioEmpresaAdminV2 {
  id: string;
  empresa_id: string;
  perfil_id: string;
  status_usuario_id: number;
  nome: string;
  email: string;
  primeiro_acesso_obrigatorio: boolean;
  forcar_troca_senha: boolean;
  status_senha: StatusSenhaV2;
  ultimo_login_at?: string | null;
  data_cadastro?: string | null;
  data_desativacao?: string | null;
  perfil?: { id: string; codigo: string; nome: string } | null;
  status_usuario?: { id: number; codigo: string; nome: string } | null;
}

export interface AssinaturaAdminV2 {
  id: string;
  empresa_id: string;
  plano_id: string;
  status_assinatura_id: number;
  ciclo_cobranca: CicloCobrancaV2;
  valor_mensal: number;
  valor_contratado: number;
  data_inicio?: string | null;
  data_fim?: string | null;
  proxima_cobranca?: string | null;
  created_at: string;
  status_assinatura?: {
    id: number;
    codigo: StatusAssinaturaCodigoV2;
    nome: string;
    considera_vigente: boolean;
  } | null;
  plano?: {
    id: string;
    codigo: string;
    nome: string;
    preco_mensal: number;
    preco_anual: number;
  } | null;
  assinatura_modulo?: Array<{
    id: string;
    modulo_id: string;
    status: string;
    origem: string;
    expira_em?: string | null;
    modulo?: { id: string; slug: string; nome: string } | null;
  }>;
}

export interface LicencaAdminV2 {
  id: string;
  empresa_id: string;
  assinatura_id?: string | null;
  chave_licenca: string;
  data_emissao?: string | null;
  data_expiracao?: string | null;
  status_licenca_id: number;
  created_at: string;
  status_licenca?: {
    id: number;
    codigo: string;
    nome: string;
    valida: boolean;
  } | null;
}

export interface AssinaturasEmpresaAdminResponseV2 {
  empresaId: string;
  assinaturas: AssinaturaAdminV2[];
  licencas: LicencaAdminV2[];
}

export interface FaturaAdminV2 {
  id: string;
  empresa_id: string;
  assinatura_id: string;
  pedido_id?: string | null;
  status_fatura_id: number;
  numero_fatura: string;
  referencia_externa?: string | null;
  competencia_inicio?: string | null;
  competencia_fim?: string | null;
  data_emissao: string;
  data_vencimento: string;
  paga_em?: string | null;
  cancelada_em?: string | null;
  valor_total: number;
  observacao?: string | null;
  created_at: string;
  status_fatura?: {
    id: number;
    codigo: StatusFaturaCodigoV2;
    nome: string;
    em_aberto?: boolean;
  } | null;
  empresa?: {
    id: string;
    razao_social: string;
    cnpj: string;
    email: string;
  } | null;
  assinatura?: {
    id: string;
    ciclo_cobranca: CicloCobrancaV2;
    plano?: { id: string; codigo: string; nome: string } | null;
  } | null;
}

export interface EmitirFaturaRequestV2 {
  assinaturaId: string;
  empresaId?: string;
  pedidoId?: string;
  valorTotal: number;
  dataVencimento: string;
  dataEmissao?: string;
  competenciaInicio?: string;
  competenciaFim?: string;
  numeroFatura?: string;
  referenciaExterna?: string;
  observacao?: string;
}

export interface FaturaPagamentoResumoV2 {
  id: string;
  payment_id?: string | null;
  codigo_transacao?: string | null;
  status_pagamento_id: number;
  forma_pagamento_id?: number | null;
  valor_pago?: number | null;
  data_pagamento?: string | null;
  created_at: string;
}

export type FaturaDetalheAdminV2 = FaturaAdminV2 & {
  pagamento?: FaturaPagamentoResumoV2[];
};

export type RegularizacaoAdminAcaoV2 =
  | 'AUTORIZAR_NOVA_DEFINICAO_SENHA'
  | 'REDEFINIR_SENHA_EMERGENCIAL'
  | 'ENCERRAR_VIGILANCIA_AUDITADA';

export interface RegularizarAcessoAdminRequestV2 {
  acao: RegularizacaoAdminAcaoV2;
  motivo: string;
  senhaEmergencial?: string;
  tokenId?: string;
}

export interface RegularizarAcessoAdminResponseV2 {
  ok: boolean;
  code?: string;
  message?: string;
  [key: string]: unknown;
}

export type FilaEmailStatusV2 =
  | 'PENDING'
  | 'PROCESSING'
  | 'SENT'
  | 'FAILED'
  | 'DEAD_LETTER';

export interface FilaEmailV2 {
  id: string;
  empresa_id?: string | null;
  destinatario: string;
  assunto: string;
  tipo: string;
  dados?: Record<string, unknown> | null;
  tentativas: number;
  max_tentativas: number;
  proxima_tentativa?: string | null;
  status: FilaEmailStatusV2;
  ultimo_erro?: string | null;
  created_at: string;
  sent_at?: string | null;
}

export interface PagamentoAdminV2 {
  id: string;
  empresa_id: string;
  fatura_id?: string | null;
  pedido_id?: string | null;
  forma_pagamento_id?: number | null;
  status_pagamento_id: number;
  payment_id?: string | null;
  codigo_transacao?: string | null;
  valor: number;
  valor_pago?: number | null;
  data_pagamento?: string | null;
  created_at: string;
  forma_pagamento?: { id: number; codigo: string; nome: string } | null;
  status_pagamento?: { id: number; codigo: string; nome: string } | null;
  empresa?: { id: string; razao_social: string; cnpj: string } | null;
  fatura?: { id: string; numero_fatura: string; status_fatura_id?: number } | null;
}

export interface PedidoAdminV2 {
  id: string;
  checkout_session_id: string;
  empresa_id?: string | null;
  assinatura_id?: string | null;
  segmento_id: number;
  plano_id: string;
  ciclo_cobranca: CicloCobrancaV2;
  valor_calculado: number;
  status: string;
  created_at: string;
  updated_at: string;
  cliente_nome?: string | null;
  cliente_email?: string | null;
  segmento?: { id: number; codigo: SegmentoCodigoV2; nome: string } | null;
  plano?: { id: string; codigo: string; nome: string } | null;
  empresa?: { id: string; razao_social: string; cnpj: string } | null;
}

export interface RegisterResponseV2 {
  success: boolean;
  empresaId: string;
  userId: string;
  assinaturaId: string | null;
  licencaId: string | null;
  pedidoId: string | null;
  faturaId: string | null;
  planoGratuito: boolean;
  primeiroAcessoObrigatorio: boolean;
  message: string;
}

export interface CheckoutInfoResponseV2 {
  success: boolean;
  empresaId: string;
  razaoSocial: string;
  email: string;
  status: string;
  jaPago: boolean;
  bloqueada: boolean;
  message?: string;
  faturaId?: string | null;
  assinaturaId?: string | null;
  plano?: {
    id: string;
    nome: string;
    cicloCobranca: CicloCobrancaV2;
    valor: number;
    valorFormatado: string;
    recursos: string[];
  };
}

export interface CreatePagamentoRequestV2 {
  empresaId: string;
  metodo: 'credit' | 'debit' | 'credito' | 'debito' | 'pix' | 'boleto';
  faturaId?: string;
  pedidoId?: string;
  assinaturaId?: string;
  cardName?: string;
  cardNumber?: string;
  expiryDate?: string;
  cvv?: string;
}

export interface PagamentoV2Record {
  id: string;
  payment_id: string | null;
  codigo_transacao?: string | null;
  status_pagamento_id: number;
  metodo_pagamento_id?: number;
  valor?: number;
  pix_copia_cola?: string | null;
  pix_qr_code_base64?: string | null;
  pix_expires_at?: string | null;
  data_pagamento?: string | null;
  [key: string]: unknown;
}

export interface PagamentoCreateResponseV2 {
  success: boolean;
  idempotent?: boolean;
  pagamentoId?: string;
  paymentId?: string;
  codigoTransacao?: string;
  faturaId?: string | null;
  status?: string;
  gateway?: string;
  pix?: {
    copiaECola: string;
    qrCodeBase64: string | null;
    expiresAt: string | null;
  };
  pagamento?: PagamentoV2Record;
  ativacao?: unknown;
  message?: string;
}

export interface PagamentoStatusResponseV2 {
  paymentId: string;
  codigoTransacao?: string;
  status: string;
  pago?: boolean;
  expirado?: boolean;
  valorPago?: number | null;
  dataPagamento?: string | null;
}

export interface FetchApiOptions extends RequestInit {
  skipAuthHandling?: boolean;
}

export function isPasswordChangeRequiredMessage(message: string): boolean {
  const normalized = (message || '').toLowerCase();
  return (
    normalized.includes('primeiro acesso') ||
    normalized.includes('senha definitiva') ||
    normalized.includes('troca obrigat')
  );
}

function emitAuthEvent(detail: AuthHttpEvent): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') {
    return;
  }
  window.dispatchEvent(new CustomEvent<AuthHttpEvent>(AUTH_EVENT_NAME, { detail }));
}

export const getBaseSysApiBase = () => {
  const raw = process.env.NEXT_PUBLIC_BASESYS_API_URL;
  if (raw && raw !== 'undefined') {
    return raw.trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname)) {
    return 'http://127.0.0.1:3002';
  }
  return process.env.NODE_ENV === 'production'
    ? 'https://basesys-api.shardweb.app'
    : 'http://127.0.0.1:3002';
};

function mapPlanoBaseSysToPublicoV2(p: any): PlanoCatalogoPublicoV2 {
  const valorMensal = Number(p?.preco_mensal ?? p?.valor_mensal ?? 0);
  const valorAnualRaw = p?.preco_anual ?? p?.valor_anual;
  const valorAnual =
    valorAnualRaw !== null && valorAnualRaw !== undefined && String(valorAnualRaw) !== ''
      ? Number(valorAnualRaw)
      : 0;
  const modulosInclusos: string[] = Array.isArray(p?.modulos_inclusos)
    ? p.modulos_inclusos
    : Array.isArray(p?.modulos_slugs)
      ? p.modulos_slugs
      : [];
  const modulosDetalhes: PlanoModuloDetalheV2[] = Array.isArray(p?.modulos_detalhes)
    ? p.modulos_detalhes
    : modulosInclusos.map((slug) => ({ id: slug, slug, nome: slug }));
  return {
    id: String(p.id),
    codigo: String(p.codigo || p.id),
    nome: String(p.nome || ''),
    descricao: p.descricao ?? null,
    preco_mensal: Number.isFinite(valorMensal) ? valorMensal : 0,
    preco_anual: Number.isFinite(valorAnual) ? valorAnual : 0,
    periodicidade_padrao_dias: 30,
    max_usuarios: p.max_usuarios ?? null,
    recursos: p.recursos ?? null,
    destaque: Boolean(p.destaque),
    ordem: Number(p.ordem ?? 0) || 0,
    limites: p.limites && typeof p.limites === 'object' && !Array.isArray(p.limites) ? p.limites : {},
    modulos_inclusos: modulosInclusos,
    modulos_detalhes: modulosDetalhes,
  };
}

export const getApiBase = () => {
  const raw = process.env.NEXT_PUBLIC_API_URL;
  let url = (raw && raw !== 'undefined' ? raw : 'https://api.nexaerp.com.br/api').trim();
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    url = `https://${url}`;
  }
  url = url.replace(/\/+$/, '');
  url = url.replace(/\/auth(\/.*)?$/, '');
  if (!url.endsWith('/api')) {
    url = `${url}/api`;
  }
  return url;
};

export const API_BASE = getApiBase();

export async function fetchAPI<T>(
  endpoint: string,
  options: FetchApiOptions = {},
): Promise<T> {
  const { skipAuthHandling = false, ...fetchOptions } = options;
  const token = getToken();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(fetchOptions.headers as Record<string, string>),
  };

  if (token && !headers['Authorization'] && !headers['authorization']) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let cleanEndpoint = endpoint.trim();
  let fullUrl: string;
  if (endpoint.startsWith('http://') || endpoint.startsWith('https://')) {
    fullUrl = endpoint;
  } else {
    if (cleanEndpoint.startsWith('/api/')) {
      cleanEndpoint = cleanEndpoint.substring(4);
    } else if (cleanEndpoint.startsWith('api/')) {
      cleanEndpoint = cleanEndpoint.substring(3);
    }
    if (!cleanEndpoint.startsWith('/')) {
      cleanEndpoint = `/${cleanEndpoint}`;
    }
    fullUrl = `${getApiBase()}${cleanEndpoint}`;
  }

  const response = await fetch(fullUrl, {
    ...fetchOptions,
    headers,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: 'Erro de conexão' }));
    const errorMsg = Array.isArray(error?.message)
      ? error.message.join(', ')
      : typeof error?.message === 'string'
        ? error.message
        : error?.error || `Erro ${response.status}`;

    if (!skipAuthHandling) {
      if (response.status === 401) {
        clearAuth();
        emitAuthEvent({
          type: 'unauthorized',
          status: 401,
          message: errorMsg,
          endpoint: cleanEndpoint,
        });
      } else if (response.status === 403) {
        emitAuthEvent({
          type: isPasswordChangeRequiredMessage(errorMsg)
            ? 'password_change_required'
            : 'forbidden',
          status: 403,
          message: errorMsg,
          endpoint: cleanEndpoint,
        });
      }
    }

    throw new ApiError(errorMsg, response.status, error, cleanEndpoint);
  }

  if (
    response.status === 204 ||
    response.headers?.get?.('content-length') === '0'
  ) {
    return undefined as T;
  }

  return response.json();
}

export const api = {
  auth: {
    login: (
      emailOrData: string | { email: string; senha?: string; password?: string },
      maybeSenha?: string,
    ) => {
      let email = '';
      let senha = '';
      if (typeof emailOrData === 'object' && emailOrData !== null) {
        email = emailOrData.email || '';
        senha = emailOrData.senha || emailOrData.password || '';
      } else {
        email = emailOrData || '';
        senha = maybeSenha || '';
      }

      return fetchAPI<LoginResponseV2>('/auth/login', {
        method: 'POST',
        skipAuthHandling: true,
        body: JSON.stringify({ email: email.trim(), senha }),
      });
    },

    me: (tokenOverride?: string) => {
      const options: FetchApiOptions = {
        method: 'GET',
        cache: 'no-store',
      };
      if (tokenOverride) {
        options.headers = {
          Authorization: `Bearer ${tokenOverride.trim()}`,
        };
      }
      return fetchAPI<AuthUserV2>('/auth/me', options);
    },

    primeiroAcesso: (data: {
      token: string;
      novaSenha: string;
      confirmarNovaSenha: string;
      email?: string;
    }) => {
      const payload: {
        token: string;
        novaSenha: string;
        confirmarNovaSenha: string;
        email?: string;
      } = {
        token: data.token.trim(),
        novaSenha: data.novaSenha,
        confirmarNovaSenha: data.confirmarNovaSenha,
      };
      if (data.email && data.email.trim()) {
        payload.email = data.email.trim();
      }
      return fetchAPI<TokenPasswordChangeResponseV2>('/auth/primeiro-acesso', {
        method: 'POST',
        skipAuthHandling: true,
        body: JSON.stringify(payload),
      });
    },

    firstAccessChangePassword: (
      data: {
        senhaAtual: string;
        novaSenha: string;
        confirmarNovaSenha: string;
      },
      tokenOverride?: string,
    ) => {
      const options: FetchApiOptions = {
        method: 'POST',
        skipAuthHandling: true,
        body: JSON.stringify({
          senhaAtual: data.senhaAtual,
          novaSenha: data.novaSenha,
          confirmarNovaSenha: data.confirmarNovaSenha,
        }),
      };
      if (tokenOverride) {
        options.headers = {
          Authorization: `Bearer ${tokenOverride.trim()}`,
        };
      }
      return fetchAPI<FirstAccessAuthenticatedResponseV2>(
        '/auth/first-access/change-password',
        options,
      );
    },

    forgotPassword: (email: string) =>
      fetchAPI<{
        success: boolean;
        message: string;
        email?: string;
        enviadoComSucesso?: boolean;
        redirectUrl?: string;
      }>('/auth/forgot-password', {
        method: 'POST',
        skipAuthHandling: true,
        body: JSON.stringify({ email: email.trim() }),
      }),

    resetPassword: (data: {
      token: string;
      novaSenha: string;
      confirmarSenha: string;
      email?: string;
    }) => {
      const payload: {
        token: string;
        novaSenha: string;
        confirmarSenha: string;
        email?: string;
      } = {
        token: data.token.trim(),
        novaSenha: data.novaSenha,
        confirmarSenha: data.confirmarSenha,
      };
      if (data.email && data.email.trim()) {
        payload.email = data.email.trim();
      }
      return fetchAPI<TokenPasswordChangeResponseV2>('/auth/reset-password', {
        method: 'POST',
        skipAuthHandling: true,
        body: JSON.stringify(payload),
      });
    },

    logout: (tokenOverride?: string) => {
      const options: FetchApiOptions = {
        method: 'POST',
        skipAuthHandling: true,
      };
      if (tokenOverride) {
        options.headers = {
          Authorization: `Bearer ${tokenOverride.trim()}`,
        };
      }
      return fetchAPI<{ success: boolean; message?: string }>('/auth/logout', options);
    },

    register: (data: RegisterRequestV2) =>
      fetchAPI<RegisterResponseV2>('/auth/register', {
        method: 'POST',
        skipAuthHandling: true,
        body: JSON.stringify(data),
      }),

    regularizarAcessoAdmin: (
      usuarioId: string,
      data: RegularizarAcessoAdminRequestV2,
    ) =>
      fetchAPI<RegularizarAcessoAdminResponseV2>(
        `/auth/admin/usuarios/${encodeURIComponent(usuarioId)}/regularizar-acesso`,
        {
          method: 'POST',
          body: JSON.stringify(data),
        },
      ),
  },
  empresas: {
    list: (params?: {
      search?: string;
      status?: string;
      segmento?: string;
      page?: number;
      limit?: number;
    }) => {
      const query = new URLSearchParams();
      if (params?.search) query.set('search', params.search);
      if (params?.status) query.set('status', params.status);
      if (params?.segmento) query.set('segmento', params.segmento);
      if (params?.page) query.set('page', String(params.page));
      if (params?.limit) query.set('limit', String(params.limit));
      const qs = query.toString();
      return fetchAPI<PaginatedResponseV2<VwEmpresaResumoV2>>(
        `/empresas${qs ? `?${qs}` : ''}`,
        { cache: 'no-store' },
      );
    },
    get: (id: string) =>
      fetchAPI<EmpresaDetalheV2>(`/empresas/${encodeURIComponent(id)}`, {
        cache: 'no-store',
      }),
    update: (id: string, data: UpdateEmpresaRequestV2) =>
      fetchAPI<EmpresaDetalheV2>(`/empresas/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      fetchAPI<{ success: boolean; message: string }>(
        `/empresas/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      ),
  },
  planos: {
    list: async (): Promise<PlanoCatalogoPublicoV2[]> => {
      const baseSysUrl = getBaseSysApiBase();
      const response = await fetch(`${baseSysUrl}/api/basesys-public/planos?sistema=nexaerp`, {
        cache: 'no-store',
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          payload?.erro || payload?.message || `Erro HTTP ${response.status} ao carregar planos na BaseSys.`,
        );
      }
      const lista = Array.isArray(payload?.planos) ? payload.planos : Array.isArray(payload) ? payload : [];
      return lista.map(mapPlanoBaseSysToPublicoV2);
    },
    listAdmin: () =>
      fetchAPI<PlanoAdminV2[]>('/planos/admin/todos', {
        cache: 'no-store',
      }),
    get: async (id: string): Promise<PlanoCatalogoPublicoV2> => {
      const baseSysUrl = getBaseSysApiBase();
      const response = await fetch(
        `${baseSysUrl}/api/basesys-public/planos/${encodeURIComponent(id)}?sistema=nexaerp`,
        { cache: 'no-store' },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.plano) {
        throw new Error(
          payload?.erro || payload?.message || `Plano não encontrado ou inativo (HTTP ${response.status}).`,
        );
      }
      return mapPlanoBaseSysToPublicoV2(payload.plano);
    },
    create: (data: CreatePlanoRequestV2) =>
      fetchAPI<PlanoAdminV2>('/planos', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: UpdatePlanoRequestV2) =>
      fetchAPI<PlanoAdminV2>(`/planos/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    atualizarModulos: (
      id: string,
      data: { moduloIds?: string[]; modulosInclusos?: string[] },
    ) =>
      fetchAPI<PlanoAdminV2>(`/planos/${encodeURIComponent(id)}/modulos`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      fetchAPI<{ success?: boolean; message?: string; ativo?: boolean }>(
        `/planos/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      ),
    sync: (planos: CreatePlanoRequestV2[]) =>
      fetchAPI<PlanoAdminV2[]>('/planos/sync', {
        method: 'POST',
        body: JSON.stringify({ planos }),
      }),
  },
  modelos: {
    listarCatalogo: () =>
      fetchAPI<ModuloCatalogoV2[]>('/modelos/catalogo', {
        cache: 'no-store',
        skipAuthHandling: true,
      }),
    listarSegmentos: () =>
      fetchAPI<SegmentoPublicoV2[]>('/modelos/segmentos', {
        cache: 'no-store',
        skipAuthHandling: true,
      }),
  },
  segmentos: {
    list: () =>
      fetchAPI<SegmentoPublicoV2[]>('/segmentos', {
        cache: 'no-store',
        skipAuthHandling: true,
      }),
  },
  assinaturas: {
    listarPorEmpresaAdmin: (empresaId: string) =>
      fetchAPI<AssinaturasEmpresaAdminResponseV2>(
        `/assinaturas/admin/empresa/${encodeURIComponent(empresaId)}`,
        { cache: 'no-store' },
      ),
    obter: (id: string) =>
      fetchAPI<AssinaturaAdminV2>(`/assinaturas/${encodeURIComponent(id)}`, {
        cache: 'no-store',
      }),
    adicionarModuloAdmin: (
      assinaturaId: string,
      data: {
        moduloId?: string;
        moduloSlug?: string;
        origem?: 'adicional' | 'manual';
        expiraEm?: string;
      },
    ) =>
      fetchAPI<{
        success: boolean;
        alreadyGranted?: boolean;
        modulo?: { id: string; slug: string; nome: string };
      }>(`/assinaturas/${encodeURIComponent(assinaturaId)}/modulos`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    cancelarAdmin: (assinaturaId: string, motivo?: string) =>
      fetchAPI<{ success: boolean; message?: string }>(
        `/assinaturas/${encodeURIComponent(assinaturaId)}/cancelar`,
        {
          method: 'POST',
          body: JSON.stringify(motivo ? { motivo } : {}),
        },
      ),
  },
  faturas: {
    listarTodasAdmin: (params?: {
      page?: number;
      limit?: number;
      empresaId?: string;
      statusFaturaId?: number;
    }) => {
      const query = new URLSearchParams();
      if (params?.page) query.set('page', String(params.page));
      if (params?.limit) query.set('limit', String(params.limit));
      if (params?.empresaId) query.set('empresaId', params.empresaId);
      if (params?.statusFaturaId) {
        query.set('statusFaturaId', String(params.statusFaturaId));
      }
      const qs = query.toString();
      return fetchAPI<PaginatedResponseV2<FaturaAdminV2>>(
        `/faturas${qs ? `?${qs}` : ''}`,
        { cache: 'no-store' },
      );
    },
    obter: (id: string) =>
      fetchAPI<FaturaDetalheAdminV2>(`/faturas/${encodeURIComponent(id)}`, {
        cache: 'no-store',
      }),
    emitir: (data: EmitirFaturaRequestV2) =>
      fetchAPI<FaturaAdminV2>('/faturas', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    cancelar: (id: string, motivo?: string) =>
      fetchAPI<{ success?: boolean; message?: string }>(
        `/faturas/${encodeURIComponent(id)}/cancelar`,
        {
          method: 'PATCH',
          body: JSON.stringify(motivo ? { motivo } : {}),
        },
      ),
  },
  pedidos: {
    criarCheckoutSession: (data: CreateCheckoutSessionRequestV2) =>
      fetchAPI<CreateCheckoutSessionResponseV2>('/pedidos/checkout-session', {
        method: 'POST',
        skipAuthHandling: true,
        body: JSON.stringify(data),
      }),
    obterPorSession: (sessionId: string) =>
      fetchAPI<PedidoSessionResponseV2>(
        `/pedidos/session/${encodeURIComponent(sessionId)}`,
        {
          cache: 'no-store',
          skipAuthHandling: true,
        },
      ),
    listarTodosAdmin: (params?: {
      page?: number;
      limit?: number;
      status?: string;
      empresaId?: string;
    }) => {
      const query = new URLSearchParams();
      if (params?.page) query.set('page', String(params.page));
      if (params?.limit) query.set('limit', String(params.limit));
      if (params?.status) query.set('status', params.status);
      if (params?.empresaId) query.set('empresaId', params.empresaId);
      const qs = query.toString();
      return fetchAPI<PaginatedResponseV2<PedidoAdminV2>>(
        `/pedidos/admin${qs ? `?${qs}` : ''}`,
        { cache: 'no-store' },
      );
    },
    cancelarAdmin: (sessionId: string) =>
      fetchAPI<PedidoAdminV2 & { success?: boolean; message?: string }>(
        `/pedidos/session/${encodeURIComponent(sessionId)}/cancelar`,
        { method: 'PATCH' },
      ),
  },
  pagamentos: {
    getCheckoutInfo: (empresaId: string) =>
      fetchAPI<CheckoutInfoResponseV2>(
        `/pagamentos/checkout/${encodeURIComponent(empresaId)}`,
        {
          cache: 'no-store',
          skipAuthHandling: true,
        },
      ),
    consultarStatusPix: (paymentId: string) =>
      fetchAPI<PagamentoStatusResponseV2>(
        `/pagamentos/pix/status/${encodeURIComponent(paymentId)}`,
        {
          cache: 'no-store',
          skipAuthHandling: true,
        },
      ),
    iniciarPix: (data: { empresaId?: string; faturaId?: string; pedidoId?: string }) =>
      fetchAPI<PagamentoCreateResponseV2>('/pagamentos/pix/gerar', {
        method: 'POST',
        skipAuthHandling: true,
        body: JSON.stringify(data),
      }),
    processarCartao: (
      data: {
        empresaId?: string;
        faturaId?: string;
        pedidoId?: string;
        cardName: string;
        cardNumber: string;
        expiryDate: string;
        cvv: string;
        tipo?: 'credit' | 'debit' | 'credito' | 'debito';
      },
      idempotencyKey?: string,
    ) =>
      fetchAPI<PagamentoCreateResponseV2>('/pagamentos/cartao/processar', {
        method: 'POST',
        skipAuthHandling: true,
        headers: idempotencyKey ? { 'x-idempotency-key': idempotencyKey } : undefined,
        body: JSON.stringify(data),
      }),
    create: (data: CreatePagamentoRequestV2, idempotencyKey?: string) =>
      fetchAPI<PagamentoCreateResponseV2>('/pagamentos', {
        method: 'POST',
        skipAuthHandling: true,
        headers: idempotencyKey ? { 'x-idempotency-key': idempotencyKey } : undefined,
        body: JSON.stringify(data),
      }),
    list: (params?: {
      page?: number;
      limit?: number;
      status?: string;
      empresaId?: string;
    }) => {
      const query = new URLSearchParams();
      if (params?.page) query.set('page', String(params.page));
      if (params?.limit) query.set('limit', String(params.limit));
      if (params?.status) query.set('status', params.status);
      if (params?.empresaId) query.set('empresaId', params.empresaId);
      const qs = query.toString();
      return fetchAPI<PaginatedResponseV2<PagamentoAdminV2>>(
        `/pagamentos${qs ? `?${qs}` : ''}`,
        { cache: 'no-store' },
      );
    },
    reconciliar: () =>
      fetchAPI<{
        success?: boolean;
        reconciliados?: number;
        totalVerificados?: number;
        message?: string;
      }>('/pagamentos/reconciliar', {
        method: 'POST',
      }),
    estornar: (id: string, motivo?: string) =>
      fetchAPI<{ success: boolean; message?: string }>(
        `/pagamentos/${encodeURIComponent(id)}/estornar`,
        {
          method: 'POST',
          body: JSON.stringify(motivo ? { motivo } : {}),
        },
      ),
  },
  mail: {
    enviarCobranca: (empresaId: string) =>
      fetchAPI<{ success: boolean; message: string }>(
        `/mail/enviar-cobranca/${encodeURIComponent(empresaId)}`,
        {
          method: 'POST',
        },
      ),
    listarFila: (params?: {
      page?: number;
      limit?: number;
      status?: string;
      empresaId?: string;
    }) => {
      const query = new URLSearchParams();
      if (params?.page) query.set('page', String(params.page));
      if (params?.limit) query.set('limit', String(params.limit));
      if (params?.status) query.set('status', params.status);
      if (params?.empresaId) query.set('empresaId', params.empresaId);
      const qs = query.toString();
      return fetchAPI<PaginatedResponseV2<FilaEmailV2>>(
        `/mail/queue${qs ? `?${qs}` : ''}`,
        { cache: 'no-store' },
      );
    },
    reenviarJob: (jobId: string) =>
      fetchAPI<FilaEmailV2>(`/mail/queue/retry/${encodeURIComponent(jobId)}`, {
        method: 'POST',
      }),
    processarFila: () =>
      fetchAPI<{ processados: number; sucessos: number; falhas: number }>(
        '/mail/queue/process',
        { method: 'POST' },
      ),
  },
  admin: {
    stats: () =>
      fetchAPI<AdminStatsV2>('/admin/stats', { cache: 'no-store' }),
    listarUsuariosEmpresa: (empresaId: string) =>
      fetchAPI<UsuarioEmpresaAdminV2[]>(
        `/admin/empresas/${encodeURIComponent(empresaId)}/usuarios`,
        { cache: 'no-store' },
      ),
    reenviarAcessoUsuario: (usuarioId: string) =>
      fetchAPI<{ success: boolean; emailSent?: boolean; message: string }>(
        `/admin/usuarios/${encodeURIComponent(usuarioId)}/reenviar-acesso`,
        { method: 'POST' },
      ),
    reprocessarAtivacaoEmpresa: (empresaId: string) =>
      fetchAPI<{ success: boolean; ativacao?: unknown; message: string }>(
        `/admin/empresas/${encodeURIComponent(empresaId)}/reprocessar-ativacao`,
        { method: 'POST' },
      ),
    executarRotinaFinanceira: () =>
      fetchAPI<{ success?: boolean; message?: string }>(
        '/admin/financeiro/executar-rotina',
        { method: 'POST' },
      ),
    getConfiguracoes: () =>
      fetchAPI<AdminConfiguracoesV2>('/admin/configuracoes', {
        cache: 'no-store',
      }),
    salvarConfiguracoes: (data: SaveAdminConfiguracoesRequestV2) =>
      fetchAPI<{ success: boolean; message: string }>('/admin/configuracoes', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    testarGateway: (data: {
      gateway: string;
      chave1?: string;
      apiKey?: string;
      sandbox?: boolean;
    }) =>
      fetchAPI<{
        success: boolean;
        gateway: string;
        resultado?: {
          valido: boolean;
          mensagem?: string;
          erro?: string;
          conta?: { saldo?: number; [key: string]: unknown };
        };
        message: string;
      }>('/admin/gateway/validar', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    getPublicConfig: () =>
      fetchAPI<PublicConfigV2>('/configuracoes/public', {
        cache: 'no-store',
        skipAuthHandling: true,
      }),
  },
  basesysCheckout: {
    criarCadastroNexa: async (payload: {
      razao_social: string;
      cnpj: string;
      telefone: string;
      cep: string;
      rua: string;
      numero: string;
      complemento?: string;
      bairro: string;
      uf: string;
      cidade: string;
      responsavel_nome: string;
      responsavel_cpf: string;
      responsavel_email: string;
      segmento_codigo: string;
      plano_id: string;
      ciclo_cobranca: 'mensal' | 'anual';
      valor_esperado?: number;
    }) => {
      const res = await fetch(`${getBaseSysApiBase()}/api/basesys-public/cadastros/nexaerp`, {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          (Array.isArray(data?.erros) ? data.erros.join('\n') : null) ||
          data?.erro ||
          data?.message ||
          `Erro HTTP ${res.status}`;
        throw Object.assign(new Error(msg), {
          status: res.status,
          codigo: data?.codigo || null,
          valor_atual: data?.valor_atual ?? null,
          catalogo_versao: data?.catalogo_versao ?? null,
        });
      }
      return data as {
        checkout_id: string;
        checkout_token: string;
        status: string;
        expira_em: string;
        fatura_id: string;
        assinatura_id: string;
        valor: number;
        ciclo_cobranca: 'mensal' | 'anual';
        segmento_codigo: string;
        plano: { id: string; nome: string; descricao: string | null; recursos: string | null; max_usuarios: number | null; limites?: Record<string, any> };
        empresa: { razao_social: string; email: string };
      };
    },
    consultarCheckoutNexa: async (checkoutId: string, checkoutToken: string) => {
      const res = await fetch(
        `${getBaseSysApiBase()}/api/basesys-public/nexaerp/checkouts/${encodeURIComponent(checkoutId)}`,
        {
          cache: 'no-store',
          headers: { 'X-Checkout-Token': checkoutToken },
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.erro || data?.message || `Erro HTTP ${res.status}`);
      }
      return data as {
        checkout_id: string;
        sistema: 'nexaerp';
        status: string;
        fatura_status: string;
        metodo_pagamento: 'pix' | 'cartao' | null;
        valor: number;
        ciclo_cobranca: 'mensal' | 'anual';
        expira_em: string;
        pago_em: string | null;
        empresa: { razao_social: string; email: string };
        plano: { id: string; nome: string; descricao: string | null; recursos: string | null; max_usuarios: number | null; limites?: Record<string, any> };
        pix: { copia_e_cola: string; qr_code_base64: string | null; expira_em: string | null } | null;
      };
    },
    pagarCheckoutNexa: async (
      checkoutId: string,
      checkoutToken: string,
      idempotencyKey: string,
      payload:
        | { metodo: 'pix' }
        | {
            metodo: 'cartao';
            cartao: { holderName: string; number: string; expiryMonth: string; expiryYear: string; ccv: string };
          },
    ) => {
      const res = await fetch(
        `${getBaseSysApiBase()}/api/basesys-public/nexaerp/checkouts/${encodeURIComponent(checkoutId)}/pagar`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Checkout-Token': checkoutToken,
            'X-Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.erro || data?.message || `Erro HTTP ${res.status}`);
      }
      return data as {
        ok: boolean;
        idempotente?: boolean;
        metodo: 'pix' | 'cartao';
        status: string;
        gateway_status?: string;
        payment_id: string;
        pix?: { copia_e_cola: string; qr_code_base64: string | null; expira_em: string | null };
      };
    },
  },
};
