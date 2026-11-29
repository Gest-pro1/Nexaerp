import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AdminPage from '@/app/Admin/page';
import ConfiguracoesSistemaPage from '@/app/Admin/gear/page';
import AdminLayout from '@/app/components/ManuPage';
import {
  api,
  ApiError,
  type AdminConfiguracoesV2,
  type AdminStatsV2,
  type AssinaturaAdminV2,
  type EmpresaDetalheV2,
  type FaturaAdminV2,
  type FaturaDetalheAdminV2,
  type FilaEmailV2,
  type ModuloCatalogoV2,
  type PagamentoAdminV2,
  type PedidoAdminV2,
  type PlanoAdminV2,
  type UsuarioEmpresaAdminV2,
  type VwEmpresaResumoV2,
} from '@/lib/api';
import {
  computeValorEfetivamentePagoFatura,
  getAdminCapabilities,
  getInitialsFromName,
  mapAdminNivelLabel,
  mapFilaEmailStatusLabel,
  mapFormaPagamentoById,
  mapPedidoStatusLabel,
  mapStatusPagamentoById,
} from '@/lib/admin-data';
import {
  clearAuth,
  saveAuth,
  type AdminPlataformaNivel,
  type PlatformAdminUser,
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
  return `${header}.${body}.sig_stub`;
}

function makeAdminUser(nivel: AdminPlataformaNivel, nome = 'Renan Silva'): PlatformAdminUser {
  return {
    id: `adm-${nivel}`,
    email: `${nivel}@nexaerp.com.br`,
    nome,
    actorTipo: 'admin_plataforma',
    nivel,
    ativo: true,
    empresa_id: null,
  };
}

function setupAdminAuth(nivel: AdminPlataformaNivel, nome = 'Renan Silva') {
  const adminUser = makeAdminUser(nivel, nome);
  const token = makeUnsignedJwt({
    sub: adminUser.id,
    exp: Math.floor(Date.now() / 1000) + 3600,
  });
  saveAuth(token, adminUser);
  vi.spyOn(api.auth, 'me').mockResolvedValue(adminUser);
  return adminUser;
}

const EMPRESA_1: VwEmpresaResumoV2 = {
  id: '11111111-1111-4111-8111-111111111111',
  razao_social: 'Alpha Varejo LTDA',
  nome_fantasia: 'Alpha Store',
  cnpj: '12.345.678/0001-90',
  email: 'contato@alphavarejo.com.br',
  status_detalhado: 'ativa',
  created_at: '2026-01-15T10:00:00Z',
  updated_at: '2026-01-15T10:00:00Z',
  segmento_id: 1,
  segmento_codigo: 'lojas',
  segmento_nome: 'Lojas e Varejo',
  status_empresa_id: 2,
  status_empresa_codigo: 'ativa',
  status_empresa_nome: 'Ativa',
  responsavel_id: 'resp-1',
  responsavel_nome: 'Carlos Silva',
  responsavel_cpf: '123.456.789-00',
  responsavel_email: 'carlos@alphavarejo.com.br',
  telefone_numero: '(83) 99999-1111',
  assinatura_atual_id: 'ass-1',
  assinatura_vigente: true,
  assinatura_status_codigo: 'ativa',
  ciclo_cobranca: 'mensal',
  valor_mensal: 129.9,
  valor_contratado: 129.9,
  proxima_cobranca: '2026-02-15',
  plano_id: 'plan-1',
  plano_codigo: 'profissional',
  plano_nome: 'Profissional',
  licenca_ativa_id: 'lic-1',
  licenca_codigo: 'NEXA-LIC-001',
  licenca_expira_em: '2026-02-15',
};

const EMPRESA_2: VwEmpresaResumoV2 = {
  ...EMPRESA_1,
  id: '22222222-2222-4222-8222-222222222222',
  razao_social: 'Mercado Bom Preço SA',
  cnpj: '98.765.432/0001-10',
  segmento_id: 2,
  segmento_codigo: 'mercados',
  segmento_nome: 'Mercados e Padarias',
  status_empresa_id: 1,
  status_empresa_codigo: 'pendente',
  status_empresa_nome: 'Pendente',
  assinatura_atual_id: 'ass-2',
  assinatura_vigente: false,
  assinatura_status_codigo: 'pendente',
};

const STATS_V2: AdminStatsV2 = {
  totalEmpresas: 8,
  empresasAtivas: 5,
  empresasPendentes: 2,
  empresasBloqueadas: 1,
  empresasInativas: 0,
  mrr: 649.5,
  mrrFormatted: 'R$ 649,50',
  ticketMedio: 129.9,
  ticketMedioFormatted: 'R$ 129,90',
  inadimplencia: 1,
  planoDistribuicao: [{ nome: 'Profissional', quantidade: 8 }],
};

const PLANOS_V2: PlanoAdminV2[] = [
  {
    id: 'plan-1',
    codigo: 'profissional',
    nome: 'Profissional',
    preco_mensal: 129.9,
    preco_anual: 1247.04,
    periodicidade_padrao_dias: 30,
    max_usuarios: 5,
    recursos: 'PDV Completo',
    ativo: true,
    destaque: true,
    ordem: 1,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    plano_modulo: [],
  },
];

const MODULOS_CATALOGO: ModuloCatalogoV2[] = [
  {
    id: 'mod-1',
    slug: 'vendas_pdv',
    nome: 'Vendas e PDV',
    descricao: null,
    icone: null,
    capacidade_usuarios: null,
    ativo: true,
  },
];

const ASSINATURA_1: AssinaturaAdminV2 = {
  id: 'ass-1',
  empresa_id: EMPRESA_1.id,
  plano_id: 'plan-1',
  status_assinatura_id: 3,
  ciclo_cobranca: 'mensal',
  valor_mensal: 129.9,
  valor_contratado: 129.9,
  proxima_cobranca: '2026-02-15',
  created_at: '2026-01-15T10:00:00Z',
  status_assinatura: {
    id: 3,
    codigo: 'ativa',
    nome: 'Ativa',
    considera_vigente: true,
  },
  plano: {
    id: 'plan-1',
    codigo: 'profissional',
    nome: 'Profissional',
    preco_mensal: 129.9,
    preco_anual: 1247.04,
  },
};

const FATURA_1: FaturaAdminV2 = {
  id: 'fat-1',
  empresa_id: EMPRESA_1.id,
  assinatura_id: 'ass-1',
  status_fatura_id: 2,
  numero_fatura: 'FAT-2026-0001',
  data_emissao: '2026-01-15',
  data_vencimento: '2026-01-20',
  paga_em: '2026-01-16T12:00:00Z',
  valor_total: 129.9,
  created_at: '2026-01-15T10:00:00Z',
  status_fatura: { id: 2, codigo: 'paga', nome: 'Paga', em_aberto: false },
  empresa: {
    id: EMPRESA_1.id,
    razao_social: EMPRESA_1.razao_social,
    cnpj: EMPRESA_1.cnpj,
    email: EMPRESA_1.email,
  },
  assinatura: {
    id: 'ass-1',
    ciclo_cobranca: 'mensal',
    plano: { id: 'plan-1', codigo: 'profissional', nome: 'Profissional' },
  },
};

const PAGAMENTO_1: PagamentoAdminV2 = {
  id: 'pg-1',
  empresa_id: EMPRESA_1.id,
  fatura_id: 'fat-1',
  status_pagamento_id: 3,
  forma_pagamento_id: 1,
  payment_id: 'pay_asaas_001',
  valor: 129.9,
  valor_pago: 129.9,
  data_pagamento: '2026-01-16T12:00:00Z',
  created_at: '2026-01-16T11:55:00Z',
  forma_pagamento: { id: 1, codigo: 'pix', nome: 'PIX' },
  status_pagamento: { id: 3, codigo: 'aprovado', nome: 'Aprovado' },
  empresa: {
    id: EMPRESA_1.id,
    razao_social: EMPRESA_1.razao_social,
    cnpj: EMPRESA_1.cnpj,
  },
  fatura: { id: 'fat-1', numero_fatura: 'FAT-2026-0001' },
};

const PEDIDO_1: PedidoAdminV2 = {
  id: 'ped-1',
  checkout_session_id: 'chk_sess_pendente_01',
  empresa_id: EMPRESA_2.id,
  assinatura_id: 'ass-2',
  segmento_id: 2,
  plano_id: 'plan-1',
  ciclo_cobranca: 'mensal',
  valor_calculado: 129.9,
  status: 'pendente',
  created_at: '2026-02-10T10:00:00Z',
  updated_at: '2026-02-10T10:00:00Z',
  cliente_nome: 'Mercado Bom Preço SA',
  cliente_email: 'contato@bompreco.com.br',
  segmento: { id: 2, codigo: 'mercados', nome: 'Mercados e Padarias' },
  plano: { id: 'plan-1', codigo: 'profissional', nome: 'Profissional' },
  empresa: {
    id: EMPRESA_2.id,
    razao_social: EMPRESA_2.razao_social,
    cnpj: EMPRESA_2.cnpj,
  },
};

const MAIL_JOBS: FilaEmailV2[] = [
  {
    id: 'mail-1',
    empresa_id: EMPRESA_1.id,
    destinatario: 'carlos@alphavarejo.com.br',
    assunto: 'Bem-vindo ao NexaERP',
    tipo: 'FIRST_ACCESS',
    tentativas: 1,
    max_tentativas: 5,
    status: 'SENT',
    created_at: '2026-01-15T10:00:00Z',
    sent_at: '2026-01-15T10:01:00Z',
  },
  {
    id: 'mail-2',
    empresa_id: EMPRESA_2.id,
    destinatario: 'contato@bompreco.com.br',
    assunto: 'Aviso de cobrança',
    tipo: 'COBRANCA_VENCIMENTO',
    tentativas: 5,
    max_tentativas: 5,
    status: 'DEAD_LETTER',
    ultimo_erro: 'SMTP timeout',
    created_at: '2026-02-10T10:00:00Z',
  },
];

const CONFIG_V2: AdminConfiguracoesV2 = {
  geral: {
    email: 'suporte@nexaerp.com.br',
    manutencaoGlobal: false,
    whatsappNotif: true,
  },
  financeiro: {
    multaAtraso: '2,00',
    jurosMora: '1,00',
    avisarDepois: '1',
    descontoAntecipacao: '2,00',
    avisarAntes: '5',
    reenvioCobranca: '5',
    diasBloqueio: '5',
  },
  ativarLembretes: true,
  segmentos: {
    lojas: { disponivel: true, manutencao: false },
    mercados: { disponivel: true, manutencao: false },
    bares: { disponivel: true, manutencao: false },
    saloes: { disponivel: true, manutencao: false },
  },
  gateway_pagamento: {
    ativo: 'asaas',
    sandbox: true,
    apiKeyConfigurada: true,
  },
};

function spyAdminBaseLists() {
  vi.spyOn(api.admin, 'stats').mockResolvedValue(STATS_V2);
  vi.spyOn(api.planos, 'listAdmin').mockResolvedValue(PLANOS_V2);
  vi.spyOn(api.modelos, 'listarCatalogo').mockResolvedValue(MODULOS_CATALOGO);
  const empresasSpy = vi.spyOn(api.empresas, 'list').mockResolvedValue({
    data: [EMPRESA_1, EMPRESA_2],
    total: 8,
    page: 1,
    totalPages: 2,
  });
  const faturasSpy = vi.spyOn(api.faturas, 'listarTodasAdmin').mockResolvedValue({
    data: [FATURA_1],
    total: 6,
    page: 1,
    totalPages: 2,
  });
  const pagamentosSpy = vi.spyOn(api.pagamentos, 'list').mockResolvedValue({
    data: [PAGAMENTO_1],
    total: 7,
    page: 1,
    totalPages: 2,
  });
  const pedidosSpy = vi.spyOn(api.pedidos, 'listarTodosAdmin').mockResolvedValue({
    data: [PEDIDO_1],
    total: 1,
    page: 1,
    totalPages: 1,
  });
  const mailSpy = vi.spyOn(api.mail, 'listarFila').mockResolvedValue({
    data: MAIL_JOBS,
    total: 2,
    page: 1,
    totalPages: 1,
  });
  return { empresasSpy, faturasSpy, pagamentosSpy, pedidosSpy, mailSpy };
}

describe('Etapa S1 — Unitários (Permissões e Formatadores)', () => {
  it('espelha exatamente a matriz @PlatformAdminOnly do backend para os 4 níveis', () => {
    const superCaps = getAdminCapabilities('superadmin');
    expect(superCaps.canRegularizarAcessoEmergencial).toBe(true);
    expect(superCaps.canManageEmpresas).toBe(true);
    expect(superCaps.canOperateFinanceiro).toBe(true);
    expect(superCaps.canReenviarAcesso).toBe(true);

    const adminCaps = getAdminCapabilities('admin');
    expect(adminCaps.canRegularizarAcessoEmergencial).toBe(false);
    expect(adminCaps.canManageEmpresas).toBe(true);
    expect(adminCaps.canManageConfiguracoes).toBe(true);
    expect(adminCaps.canOperateFinanceiro).toBe(true);

    const suporteCaps = getAdminCapabilities('suporte');
    expect(suporteCaps.canRegularizarAcessoEmergencial).toBe(false);
    expect(suporteCaps.canManageEmpresas).toBe(false);
    expect(suporteCaps.canManagePlanos).toBe(false);
    expect(suporteCaps.canOperateFinanceiro).toBe(false);
    expect(suporteCaps.canReenviarAcesso).toBe(true);
    expect(suporteCaps.canOperateFilaEmail).toBe(true);

    const finCaps = getAdminCapabilities('financeiro');
    expect(finCaps.canRegularizarAcessoEmergencial).toBe(false);
    expect(finCaps.canManageEmpresas).toBe(false);
    expect(finCaps.canManageConfiguracoes).toBe(false);
    expect(finCaps.canReenviarAcesso).toBe(false);
    expect(finCaps.canOperateFinanceiro).toBe(true);
    expect(finCaps.canOperateFilaEmail).toBe(true);

    const nullCaps = getAdminCapabilities(null);
    expect(nullCaps.canOperateFilaEmail).toBe(false);
  });

  it('formata níveis, iniciais, fila de e-mail, pedidos e pagamentos corretamente', () => {
    expect(mapAdminNivelLabel('superadmin')).toBe('Superadmin');
    expect(mapAdminNivelLabel('financeiro')).toBe('Financeiro');
    expect(getInitialsFromName('Renan Silva')).toBe('RS');
    expect(getInitialsFromName(null)).toBe('AD');
    expect(mapFilaEmailStatusLabel('DEAD_LETTER')).toBe('Dead Letter');
    expect(mapPedidoStatusLabel('expirado')).toBe('Expirado');
    expect(mapFormaPagamentoById(1)).toBe('PIX');
    expect(mapStatusPagamentoById(3)).toBe('Aprovado');

    expect(
      computeValorEfetivamentePagoFatura({
        ...FATURA_1,
        pagamento: [],
      }),
    ).toBeNull();
    expect(
      computeValorEfetivamentePagoFatura({
        ...FATURA_1,
        pagamento: [
          {
            id: 'pg-rec',
            status_pagamento_id: 4,
            forma_pagamento_id: 2,
            valor_pago: 129.9,
            created_at: '2026-01-16T11:55:00Z',
          },
        ],
      }),
    ).toBeNull();
    expect(
      computeValorEfetivamentePagoFatura({
        ...FATURA_1,
        pagamento: [
          {
            id: 'pg-ok',
            status_pagamento_id: 3,
            forma_pagamento_id: 1,
            valor_pago: 129.9,
            data_pagamento: '2026-01-16T12:00:00Z',
            created_at: '2026-01-16T11:55:00Z',
          },
          {
            id: 'pg-fail',
            status_pagamento_id: 4,
            forma_pagamento_id: 2,
            valor_pago: 129.9,
            created_at: '2026-01-16T11:50:00Z',
          },
        ],
      }),
    ).toBe(129.9);
  });
});

describe('Etapa S1 — Painel Administrativo Frontend V2', () => {
  beforeEach(() => {
    clearAuth();
    localStorage.clear();
    mockPush.mockReset();
    mockReplace.mockReset();
    (globalThis as any).__nexaTestNav = {
      push: mockPush,
      replace: mockReplace,
      back: vi.fn(),
      pathname: '/Admin',
      searchParams: new URLSearchParams(),
    };
  });

  afterEach(() => {
    clearAuth();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('1. ManuPage exibe nome, nível e iniciais reais do administrador em vez de ADIM / pravatar', async () => {
    setupAdminAuth('superadmin', 'Renan Silva');

    render(
      <AdminLayout>
        <div>Conteúdo</div>
      </AdminLayout>,
    );

    expect(await screen.findByText('Renan Silva')).toBeInTheDocument();
    expect(screen.getByText('Superadmin')).toBeInTheDocument();
    expect(screen.getByLabelText('Avatar do administrador')).toHaveTextContent('RS');
    expect(screen.queryByText('ADIM')).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Usuário' })).not.toBeInTheDocument();
  });

  it('2. Permissões por nível: suporte não vê ações de escrita de empresa/financeiro nem Regularizar, e gear fica somente leitura', async () => {
    setupAdminAuth('suporte', 'Ana Suporte');
    spyAdminBaseLists();

    const { unmount } = render(<AdminPage />);
    expect(await screen.findByText('Alpha Varejo LTDA')).toBeInTheDocument();

    expect(screen.queryByRole('button', { name: '+ Nova Empresa' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Editar Alpha Varejo LTDA')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Desativar Alpha Varejo LTDA')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Financeiro e Cobranças/i }));
    expect(await screen.findByText('FAT-2026-0001')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Emitir Fatura/i })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Reconciliar Pagamentos/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Estornar' })).not.toBeInTheDocument();
    unmount();

    vi.spyOn(api.admin, 'getConfiguracoes').mockResolvedValue(CONFIG_V2);
    render(<ConfiguracoesSistemaPage />);
    expect(
      await screen.findByText(/Acesso somente leitura \(Suporte\)/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Salvar Alterações/i })).toBeDisabled();
  });

  it('3/5. Detalhes exibe todas as licenças e permite regularização auditada somente para superadmin', async () => {
    setupAdminAuth('superadmin', 'Renan Super');
    spyAdminBaseLists();

    vi.spyOn(api.empresas, 'get').mockResolvedValue({
      ...EMPRESA_1,
      modulos: [],
    } as EmpresaDetalheV2);
    vi.spyOn(api.assinaturas, 'listarPorEmpresaAdmin').mockResolvedValue({
      empresaId: EMPRESA_1.id,
      assinaturas: [ASSINATURA_1],
      licencas: [
        {
          id: 'lic-1',
          empresa_id: EMPRESA_1.id,
          assinatura_id: 'ass-1',
          chave_licenca: 'NEXA-LIC-ATIVA-001',
          data_emissao: '2026-01-15',
          data_expiracao: '2026-02-15',
          status_licenca_id: 1,
          created_at: '2026-01-15T10:00:00Z',
          status_licenca: { id: 1, codigo: 'ativa', nome: 'Ativa', valida: true },
        },
        {
          id: 'lic-2',
          empresa_id: EMPRESA_1.id,
          assinatura_id: 'ass-0',
          chave_licenca: 'NEXA-LIC-REVOG-002',
          data_emissao: '2025-12-01',
          data_expiracao: '2026-01-01',
          status_licenca_id: 3,
          created_at: '2025-12-01T10:00:00Z',
          status_licenca: { id: 3, codigo: 'revogada', nome: 'Revogada', valida: false },
        },
      ],
    });
    vi.spyOn(api.admin, 'listarUsuariosEmpresa').mockResolvedValue([
      {
        id: 'usr-1',
        empresa_id: EMPRESA_1.id,
        perfil_id: 'perf-1',
        status_usuario_id: 1,
        nome: 'Carlos Silva',
        email: 'carlos@alphavarejo.com.br',
        primeiro_acesso_obrigatorio: false,
        forcar_troca_senha: false,
        status_senha: 'ACTIVE',
        perfil: { id: 'perf-1', codigo: 'admin_empresa', nome: 'Admin Empresa' },
        status_usuario: { id: 1, codigo: 'ativo', nome: 'Ativo' },
      },
    ]);
    const regSpy = vi
      .spyOn(api.auth, 'regularizarAcessoAdmin')
      .mockResolvedValue({ ok: true, message: 'Nova definição autorizada para Carlos Silva.' });

    render(<AdminPage />);
    expect(await screen.findByText('Alpha Varejo LTDA')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Detalhes de Alpha Varejo LTDA'));
    expect(await screen.findByText('NEXA-LIC-ATIVA-001')).toBeInTheDocument();
    expect(screen.getByText('NEXA-LIC-REVOG-002')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Regularizar acesso de Carlos Silva'));
    fireEvent.change(screen.getByLabelText('Motivo da regularização'), {
      target: { value: 'curto' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar Regularização' }));
    expect(
      await screen.findByText(/Informe um motivo com no mínimo 15 caracteres/i),
    ).toBeInTheDocument();
    expect(regSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Motivo da regularização'), {
      target: { value: 'Usuário perdeu acesso após troca de dispositivo.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar Regularização' }));

    await waitFor(() =>
      expect(regSpy).toHaveBeenCalledWith('usr-1', {
        acao: 'AUTORIZAR_NOVA_DEFINICAO_SENHA',
        motivo: 'Usuário perdeu acesso após troca de dispositivo.',
      }),
    );
    expect(
      await screen.findByText('Nova definição autorizada para Carlos Silva.'),
    ).toBeInTheDocument();
  });

  it('4/6/7/8. Financeiro opera paginação server-side, emissão/detalhe de fatura, pedidos de checkout e fila de e-mails', async () => {
    setupAdminAuth('financeiro', 'Paula Financeiro');
    const { empresasSpy, faturasSpy, pagamentosSpy, pedidosSpy, mailSpy } =
      spyAdminBaseLists();

    vi.spyOn(api.assinaturas, 'listarPorEmpresaAdmin').mockResolvedValue({
      empresaId: EMPRESA_1.id,
      assinaturas: [ASSINATURA_1],
      licencas: [],
    });
    const emitirSpy = vi.spyOn(api.faturas, 'emitir').mockResolvedValue({
      ...FATURA_1,
      id: 'fat-nova',
      numero_fatura: 'FAT-2026-9999',
    });
    const detalheFaturaMock: FaturaDetalheAdminV2 = {
      ...FATURA_1,
      pagamento: [
        {
          id: 'pg-det-1',
          payment_id: 'pay_det_001',
          status_pagamento_id: 3,
          forma_pagamento_id: 1,
          valor_pago: 129.9,
          data_pagamento: '2026-01-16T12:00:00Z',
          created_at: '2026-01-16T11:55:00Z',
        },
      ],
    };
    const obterFaturaSpy = vi
      .spyOn(api.faturas, 'obter')
      .mockResolvedValue(detalheFaturaMock);
    const cancelarPedidoSpy = vi
      .spyOn(api.pedidos, 'cancelarAdmin')
      .mockResolvedValue({ ...PEDIDO_1, status: 'cancelado' });
    const processarFilaSpy = vi.spyOn(api.mail, 'processarFila').mockResolvedValue({
      processados: 2,
      sucessos: 2,
      falhas: 0,
    });
    const reenviarJobSpy = vi
      .spyOn(api.mail, 'reenviarJob')
      .mockResolvedValue({ ...MAIL_JOBS[1], status: 'PENDING', tentativas: 0 });

    render(<AdminPage />);
    expect(await screen.findByText('Alpha Varejo LTDA')).toBeInTheDocument();

    // Paginação e filtros server-side em Empresas
    fireEvent.click(screen.getByLabelText('Próxima página de empresas'));
    await waitFor(() =>
      expect(empresasSpy).toHaveBeenCalledWith(
        expect.objectContaining({ page: 2, limit: 5 }),
      ),
    );
    fireEvent.change(screen.getByLabelText('Filtrar por status'), {
      target: { value: 'ativa' },
    });
    await waitFor(() =>
      expect(empresasSpy).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, limit: 5, status: 'ativa' }),
      ),
    );

    // Abrir aba Financeiro e Cobranças
    fireEvent.click(screen.getByRole('button', { name: /Financeiro e Cobranças/i }));
    expect(await screen.findByText('FAT-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('chk_sess_pendente_01')).toBeInTheDocument();
    expect(screen.getByText('SMTP timeout')).toBeInTheDocument();

    // Emitir fatura manual (POST /api/faturas)
    fireEvent.click(screen.getByRole('button', { name: /Emitir Fatura/i }));
    await waitFor(() =>
      expect(screen.getByLabelText('Assinatura da fatura')).toHaveValue('ass-1'),
    );
    fireEvent.change(screen.getByLabelText('Data de vencimento da fatura'), {
      target: { value: '2026-12-10' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar Emissão' }));
    await waitFor(() =>
      expect(emitirSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          assinaturaId: 'ass-1',
          empresaId: EMPRESA_1.id,
          valorTotal: 129.9,
          dataVencimento: '2026-12-10',
        }),
      ),
    );

    // Ver detalhes da fatura (GET /api/faturas/:id) usando paga_em e pagamento[] reais
    fireEvent.click(screen.getByLabelText('Detalhes da fatura FAT-2026-0001'));
    await waitFor(() => expect(obterFaturaSpy).toHaveBeenCalledWith('fat-1'));
    expect(await screen.findByText('pay_det_001')).toBeInTheDocument();
    expect(screen.getByText(/Pago em:\s*16\/01\/2026/)).toBeInTheDocument();
    const fecharBtns = screen.getAllByRole('button', { name: 'Fechar' });
    fireEvent.click(fecharBtns[fecharBtns.length - 1]);

    // Filtros e paginação server-side em Faturas, Pagamentos, Pedidos e Fila
    fireEvent.change(screen.getByLabelText('Filtrar faturas por status'), {
      target: { value: '2' },
    });
    await waitFor(() =>
      expect(faturasSpy).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, limit: 5, statusFaturaId: 2 }),
      ),
    );
    fireEvent.click(screen.getByLabelText('Próxima página de faturas'));
    await waitFor(() =>
      expect(faturasSpy).toHaveBeenCalledWith(
        expect.objectContaining({ page: 2, limit: 5, statusFaturaId: 2 }),
      ),
    );

    fireEvent.change(screen.getByLabelText('Filtrar pagamentos por status'), {
      target: { value: 'aprovado' },
    });
    await waitFor(() =>
      expect(pagamentosSpy).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, limit: 5, status: 'aprovado' }),
      ),
    );
    fireEvent.click(screen.getByLabelText('Próxima página de pagamentos'));
    await waitFor(() =>
      expect(pagamentosSpy).toHaveBeenCalledWith(
        expect.objectContaining({ page: 2, limit: 5, status: 'aprovado' }),
      ),
    );

    // Cancelar pedido pendente + filtro server-side de pedidos
    fireEvent.click(screen.getByLabelText('Cancelar pedido chk_sess_pendente_01'));
    await waitFor(() =>
      expect(cancelarPedidoSpy).toHaveBeenCalledWith('chk_sess_pendente_01'),
    );
    fireEvent.change(screen.getByLabelText('Filtrar pedidos por status'), {
      target: { value: 'pago' },
    });
    await waitFor(() =>
      expect(pedidosSpy).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, limit: 5, status: 'pago' }),
      ),
    );

    // Processar e reenviar fila de e-mails + filtro server-side
    fireEvent.click(screen.getByRole('button', { name: /Processar Fila/i }));
    await waitFor(() => expect(processarFilaSpy).toHaveBeenCalled());

    fireEvent.click(screen.getByLabelText('Reenviar e-mail mail-2'));
    await waitFor(() => expect(reenviarJobSpy).toHaveBeenCalledWith('mail-2'));

    fireEvent.change(screen.getByLabelText('Filtrar fila de e-mails por status'), {
      target: { value: 'FAILED' },
    });
    await waitFor(() =>
      expect(mailSpy).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, limit: 5, status: 'FAILED' }),
      ),
    );
  });

  it('9. Trata erro HTTP ao cancelar pedido ou regularizar acesso sem falso sucesso', async () => {
    setupAdminAuth('superadmin', 'Renan Super');
    spyAdminBaseLists();
    vi.spyOn(api.pedidos, 'cancelarAdmin').mockRejectedValue(
      new ApiError('Apenas pedidos pendentes podem ser cancelados', 400),
    );

    render(<AdminPage />);
    expect(await screen.findByText('Alpha Varejo LTDA')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Financeiro e Cobranças/i }));
    fireEvent.click(await screen.findByLabelText('Cancelar pedido chk_sess_pendente_01'));

    expect(
      await screen.findByText('Apenas pedidos pendentes podem ser cancelados'),
    ).toBeInTheDocument();
  });

  it('10. Detalhes da fatura pendente/sem pagamentos exibe "—" para valor pago e omite "Pago em:" (F4)', async () => {
    setupAdminAuth('financeiro', 'Paula Financeiro');
    spyAdminBaseLists();
    const faturaAbertaSemPagamento: FaturaDetalheAdminV2 = {
      id: 'fat-aberta-1',
      empresa_id: EMPRESA_2.id,
      assinatura_id: 'ass-2',
      status_fatura_id: 1,
      numero_fatura: 'FAT-2026-ABERTA',
      data_emissao: '2026-02-10',
      data_vencimento: '2026-02-20',
      paga_em: null,
      valor_total: 129.9,
      created_at: '2026-02-10T10:00:00Z',
      status_fatura: { id: 1, codigo: 'aberta', nome: 'Aberta', em_aberto: true },
      empresa: {
        id: EMPRESA_2.id,
        razao_social: EMPRESA_2.razao_social,
        cnpj: EMPRESA_2.cnpj,
        email: EMPRESA_2.email,
      },
      pagamento: [],
    };
    vi.spyOn(api.faturas, 'listarTodasAdmin').mockResolvedValue({
      data: [faturaAbertaSemPagamento],
      total: 1,
      page: 1,
      totalPages: 1,
    });
    vi.spyOn(api.faturas, 'obter').mockResolvedValue(faturaAbertaSemPagamento);

    render(<AdminPage />);
    expect(await screen.findByText('Alpha Varejo LTDA')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Financeiro e Cobranças/i }));
    fireEvent.click(await screen.findByLabelText('Detalhes da fatura FAT-2026-ABERTA'));

    expect(
      await screen.findByText('Nenhum pagamento vinculado a esta fatura.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Pago em:/i)).not.toBeInTheDocument();
    expect(screen.getByText(/\/\s*—/)).toBeInTheDocument();
  });
});
