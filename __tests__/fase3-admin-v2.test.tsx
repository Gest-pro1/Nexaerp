import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AdminPage from '@/app/Admin/page';
import EstatisticasPage from '@/app/Admin/Estatisticas/page';
import ReceitasPage from '@/app/Admin/Receitas/page';
import ConfiguracoesSistemaPage from '@/app/Admin/gear/page';
import AdminLayout from '@/app/components/ManuPage';
import {
  api,
  ApiError,
  type AdminConfiguracoesV2,
  type AdminStatsV2,
  type EmpresaDetalheV2,
  type FaturaAdminV2,
  type ModuloCatalogoV2,
  type PagamentoAdminV2,
  type PlanoAdminV2,
  type UsuarioEmpresaAdminV2,
  type VwEmpresaResumoV2,
} from '@/lib/api';
import {
  buildEmpresaUpdatePayloadV2,
  buildMonthlyGrowthSeries,
  buildMonthlyRevenueSeries,
  formatDateBR,
  mapStatusEmpresaLabel,
  mapVwEmpresaResumoToAdmin,
  sanitizeAdminConfigPayloadV2,
  summarizeFaturasFinanceiro,
} from '@/lib/admin-data';
import {
  clearAuth,
  saveAuth,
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

const PLATFORM_ADMIN: PlatformAdminUser = {
  id: 'adm-plat-1',
  email: 'admin@nexaerp.com.br',
  nome: 'Admin Global',
  actorTipo: 'admin_plataforma',
  nivel: 'superadmin',
  ativo: true,
  empresa_id: null,
};

const TENANT_LOJAS: TenantUser = {
  id: 'usr-lojas-1',
  email: 'dono@lojas.com.br',
  nome: 'Dono Lojas',
  actorTipo: 'usuario',
  empresa_id: '11111111-1111-4111-8111-111111111111',
  empresa_status_id: 2,
  empresa_status_codigo: 'ativa',
  segmento_id: 1,
  segmento_codigo: 'lojas',
  perfil_id: 'perf-1',
  perfil_codigo: 'admin_empresa',
  status_usuario_id: 1,
  status_usuario_codigo: 'ativo',
  primeiro_acesso_obrigatorio: false,
  forcar_troca_senha: false,
  status_senha: 'ACTIVE',
  permissoes: ['configuracoes.empresa'],
};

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
  segmento_slug: 'Lojas',
  segmento_nome: 'Lojas e Varejo',
  status_empresa_id: 2,
  status_empresa_codigo: 'ativa',
  status_empresa_nome: 'Ativa',
  responsavel_id: 'resp-1',
  responsavel_nome: 'Carlos Silva',
  responsavel_cpf: '123.456.789-00',
  responsavel_email: 'carlos@alphavarejo.com.br',
  telefone_numero: '(83) 99999-1111',
  cep: '58000-000',
  rua: 'Av. Epitácio Pessoa',
  endereco_numero: '100',
  complemento: 'Sala 2',
  bairro: 'Tambaú',
  cidade_nome: 'João Pessoa',
  uf_sigla: 'PB',
  assinatura_atual_id: 'ass-1',
  assinatura_vigente: true,
  assinatura_status_codigo: 'ativa',
  ciclo_cobranca: 'mensal',
  valor_mensal: 129.9,
  valor_contratado: 129.9,
  proxima_cobranca: '2026-02-15',
  plano_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  plano_codigo: 'profissional',
  plano_nome: 'Profissional',
  licenca_ativa_id: 'lic-1',
  licenca_codigo: 'LIC-ALPHA-2026',
  licenca_expira_em: '2026-02-15',
};

const EMPRESA_2: VwEmpresaResumoV2 = {
  ...EMPRESA_1,
  id: '22222222-2222-4222-8222-222222222222',
  razao_social: 'Mercado Bom Preço SA',
  cnpj: '98.765.432/0001-10',
  email: 'contato@bompreco.com.br',
  segmento_id: 2,
  segmento_codigo: 'mercados',
  segmento_nome: 'Mercados e Padarias',
  status_empresa_id: 1,
  status_empresa_codigo: 'pendente',
  status_empresa_nome: 'Pendente',
  assinatura_atual_id: 'ass-2',
  assinatura_vigente: false,
  assinatura_status_codigo: 'pendente',
  created_at: '2026-02-10T10:00:00Z',
};

const STATS_V2: AdminStatsV2 = {
  totalEmpresas: 2,
  empresasAtivas: 1,
  empresasPendentes: 1,
  empresasBloqueadas: 0,
  empresasInativas: 0,
  mrr: 129.9,
  mrrFormatted: 'R$ 129,90',
  ticketMedio: 129.9,
  ticketMedioFormatted: 'R$ 129,90',
  inadimplencia: 0,
  planoDistribuicao: [{ nome: 'Profissional', quantidade: 2 }],
};

const PLANOS_V2: PlanoAdminV2[] = [
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    codigo: 'profissional',
    nome: 'Profissional',
    preco_mensal: 129.9,
    preco_anual: 1247.04,
    periodicidade_padrao_dias: 30,
    max_usuarios: 5,
    recursos: 'PDV Completo\nControle Financeiro',
    ativo: true,
    destaque: true,
    ordem: 1,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    plano_modulo: [
      {
        modulo_id: 'mod-1',
        modulo: { id: 'mod-1', slug: 'vendas_pdv', nome: 'Vendas e PDV', ativo: true },
      },
    ],
  },
];

const MODULOS_CATALOGO_V2: ModuloCatalogoV2[] = [
  {
    id: 'mod-1',
    slug: 'vendas_pdv',
    nome: 'Vendas e PDV',
    descricao: 'Frente de caixa',
    icone: null,
    capacidade_usuarios: null,
    ativo: true,
  },
  {
    id: 'mod-2',
    slug: 'estoque',
    nome: 'Gestão de Estoque',
    descricao: 'Controle de estoque',
    icone: null,
    capacidade_usuarios: null,
    ativo: true,
  },
];

const FATURAS_V2: FaturaAdminV2[] = [
  {
    id: 'fat-1',
    empresa_id: EMPRESA_1.id,
    assinatura_id: 'ass-1',
    status_fatura_id: 2,
    numero_fatura: 'FAT-20260115-AAA111',
    data_emissao: '2026-01-15',
    data_vencimento: '2026-01-18',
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
      plano: {
        id: PLANOS_V2[0].id,
        codigo: 'profissional',
        nome: 'Profissional',
      },
    },
  },
  {
    id: 'fat-2',
    empresa_id: EMPRESA_2.id,
    assinatura_id: 'ass-2',
    status_fatura_id: 1,
    numero_fatura: 'FAT-20260210-BBB222',
    data_emissao: '2026-02-10',
    data_vencimento: '2026-02-13',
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
    assinatura: {
      id: 'ass-2',
      ciclo_cobranca: 'mensal',
      plano: {
        id: PLANOS_V2[0].id,
        codigo: 'profissional',
        nome: 'Profissional',
      },
    },
  },
];

const PAGAMENTOS_V2: PagamentoAdminV2[] = [
  {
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
    fatura: { id: 'fat-1', numero_fatura: 'FAT-20260115-AAA111' },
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
    saloes: { disponivel: false, manutencao: true },
  },
  gateway_pagamento: {
    ativo: 'asaas',
    sandbox: true,
    apiKeyConfigurada: true,
  },
};

function setupPlatformAdminAuth() {
  const token = makeUnsignedJwt({
    sub: PLATFORM_ADMIN.id,
    exp: Math.floor(Date.now() / 1000) + 3600,
  });
  saveAuth(token, PLATFORM_ADMIN);
  vi.spyOn(api.auth, 'me').mockResolvedValue(PLATFORM_ADMIN);
}

describe('Etapa 4B-5 Fase 3 — Testes Unitários (lib/admin-data.ts)', () => {
  it('mapeia VwEmpresaResumoV2 para EmpresaAdmin sem perder segmento, UUID, plano e status V2', () => {
    const mapped = mapVwEmpresaResumoToAdmin(EMPRESA_1, 0);
    expect(mapped.id).toBe(EMPRESA_1.id);
    expect(mapped.status).toBe('ativa');
    expect(mapped.segmentoCodigo).toBe('lojas');
    expect(mapped.segmentoNome).toBe('Lojas e Varejo');
    expect(mapped.plano).toBe('Profissional');
    expect(mapped.responsavelCpf).toBe('123.456.789-00');
    expect(mapped.valorMensalNum).toBe(129.9);
  });

  it('buildEmpresaUpdatePayloadV2 preserva imutabilidade de segmento/plano/senha e bloqueia status "ativa"', () => {
    const payloadSame = buildEmpresaUpdatePayloadV2(
      {
        nome: 'Alpha Atualizada LTDA',
        cnpj: '12.345.678/0001-90',
        cep: '58000-000',
        rua: 'Rua B',
        numero: '200',
        bairro: 'Centro',
        cidade: 'João Pessoa',
        uf: 'pb',
        responsavel: 'Carlos Silva',
        email: 'novo@alpha.com.br',
        telefone: '(83) 98888-0000',
        status: 'ativa',
      },
      'pendente',
    );

    expect((payloadSame as any).segmentoCodigo).toBeUndefined();
    expect((payloadSame as any).plano_id).toBeUndefined();
    expect((payloadSame as any).senha).toBeUndefined();
    expect(payloadSame.status).toBeUndefined();
    expect(payloadSame.uf).toBe('PB');

    const payloadSuspend = buildEmpresaUpdatePayloadV2(
      {
        nome: 'Alpha Atualizada LTDA',
        cnpj: '12.345.678/0001-90',
        cep: '58000-000',
        rua: 'Rua B',
        numero: '200',
        bairro: 'Centro',
        cidade: 'João Pessoa',
        uf: 'PB',
        responsavel: 'Carlos Silva',
        email: 'novo@alpha.com.br',
        telefone: '(83) 98888-0000',
        status: 'suspensa',
      },
      'ativa',
    );
    expect(payloadSuspend.status).toBe('suspensa');
  });

  it('sanitizeAdminConfigPayloadV2 remove gatewayKeys, segredos e destaque antes de enviar ao backend', () => {
    const dirty: any = {
      ...CONFIG_V2,
      destaque: { 'plan-1': true },
      gateway_pagamento: {
        ativo: 'asaas',
        sandbox: false,
        apiKeyConfigurada: true,
        gatewayKeys: { asaas: { chave1: '$aact_secret_key' } },
      },
    };
    const clean = sanitizeAdminConfigPayloadV2(dirty);
    expect((clean as any).destaque).toBeUndefined();
    expect((clean.gateway_pagamento as any).gatewayKeys).toBeUndefined();
    expect((clean.gateway_pagamento as any).apiKeyConfigurada).toBeUndefined();
    expect(clean.gateway_pagamento).toEqual({ ativo: 'asaas', sandbox: false });
  });

  it('agrega crescimento mensal, séries financeiras e resumo de faturas sem dados fabricados', () => {
    const growth = buildMonthlyGrowthSeries([
      { createdAt: EMPRESA_1.created_at, status: 'ativa' },
      { createdAt: EMPRESA_2.created_at, status: 'pendente' },
    ]);
    expect(growth).toHaveLength(2);
    expect(growth[0].assinantes).toBe(1);
    expect(growth[1].assinantes).toBe(2);

    const rev = buildMonthlyRevenueSeries(FATURAS_V2);
    expect(rev).toHaveLength(2);
    expect(rev[0].recebido).toBe(129.9);
    expect(rev[1].aberto).toBe(129.9);

    const resumo = summarizeFaturasFinanceiro(FATURAS_V2);
    expect(resumo.receitaPaga).toBe(129.9);
    expect(resumo.aReceber).toBe(129.9);
    expect(resumo.vencido).toBe(0);
    expect(resumo.taxaRecebimento).toBe(50);

    expect(formatDateBR(null)).toBe('—');
    expect(mapStatusEmpresaLabel('suspensa')).toBe('Suspensa');
  });
});

describe('Etapa 4B-5 Fase 3 — Testes com Mocks HTTP/UI (Painel Administrativo V2)', () => {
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

    (globalThis as any).ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  });

  afterEach(() => {
    clearAuth();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('1/2/3. Permite admin_plataforma válido e bloqueia tenant ou usuário não autenticado em /Admin', async () => {
    // 3. Não autenticado redireciona para /login?reason=session_expired
    const { unmount: unmountUnauth } = render(
      <AdminLayout>
        <div>Conteúdo Protegido</div>
      </AdminLayout>,
    );
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith('/login?reason=session_expired'),
    );
    unmountUnauth();

    // 2. Tenant autenticado tentando acessar /Admin é redirecionado fora do painel admin
    mockReplace.mockReset();
    const tenantToken = makeUnsignedJwt({
      sub: TENANT_LOJAS.id,
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    saveAuth(tenantToken, TENANT_LOJAS);
    vi.spyOn(api.auth, 'me').mockResolvedValueOnce(TENANT_LOJAS);

    const { unmount: unmountTenant } = render(
      <AdminLayout>
        <div>Conteúdo Protegido</div>
      </AdminLayout>,
    );
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/menu-modulos'));
    unmountTenant();

    // 1. Admin plataforma válido renderiza o conteúdo
    clearAuth();
    mockReplace.mockReset();
    setupPlatformAdminAuth();
    render(
      <AdminLayout>
        <div>Painel Liberado Admin</div>
      </AdminLayout>,
    );
    expect(await screen.findByText('Painel Liberado Admin')).toBeInTheDocument();
  });

  it('4/5/6/7/8/9/10/12/13. Lista empresas V2, exibe detalhes/módulos/assinaturas/usuários, cria/edita (PATCH) com imutabilidade e faturas reais', async () => {
    setupPlatformAdminAuth();
    vi.spyOn(api.admin, 'stats').mockResolvedValue(STATS_V2);
    vi.spyOn(api.empresas, 'list').mockResolvedValue({
      data: [EMPRESA_1, EMPRESA_2],
      total: 2,
      page: 1,
      totalPages: 1,
    });
    vi.spyOn(api.planos, 'listAdmin').mockResolvedValue(PLANOS_V2);
    vi.spyOn(api.faturas, 'listarTodasAdmin').mockResolvedValue({
      data: FATURAS_V2,
      total: 2,
      page: 1,
      totalPages: 1,
    });
    vi.spyOn(api.pagamentos, 'list').mockResolvedValue({
      data: PAGAMENTOS_V2,
      total: 1,
      page: 1,
      totalPages: 1,
    });
    vi.spyOn(api.pedidos, 'listarTodosAdmin').mockResolvedValue({
      data: [],
      total: 0,
      page: 1,
      totalPages: 1,
    });
    vi.spyOn(api.mail, 'listarFila').mockResolvedValue({
      data: [],
      total: 0,
      page: 1,
      totalPages: 1,
    });
    vi.spyOn(api.modelos, 'listarCatalogo').mockResolvedValue(MODULOS_CATALOGO_V2);

    const detalheSpy = vi.spyOn(api.empresas, 'get').mockResolvedValue({
      ...EMPRESA_1,
      modulos: [
        {
          empresa_id: EMPRESA_1.id,
          assinatura_id: 'ass-1',
          assinatura_status: 'ativa',
          modulo_id: 'mod-1',
          modulo_slug: 'vendas_pdv',
          modulo_nome: 'Vendas e PDV',
          status_concessao: 'ativo',
          origem: 'plano',
          concedido_em: '2026-01-15T10:00:00Z',
        },
      ],
    } as EmpresaDetalheV2);

    const assSpy = vi
      .spyOn(api.assinaturas, 'listarPorEmpresaAdmin')
      .mockResolvedValue({
        empresaId: EMPRESA_1.id,
        assinaturas: [
          {
            id: 'ass-1',
            empresa_id: EMPRESA_1.id,
            plano_id: PLANOS_V2[0].id,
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
              id: PLANOS_V2[0].id,
              codigo: 'profissional',
              nome: 'Profissional',
              preco_mensal: 129.9,
              preco_anual: 1247.04,
            },
          },
        ],
        licencas: [],
      });

    const usersMock: UsuarioEmpresaAdminV2[] = [
      {
        id: 'usr-emp-1',
        empresa_id: EMPRESA_1.id,
        perfil_id: 'perf-1',
        status_usuario_id: 1,
        nome: 'Carlos Silva',
        email: 'carlos@alphavarejo.com.br',
        primeiro_acesso_obrigatorio: true,
        forcar_troca_senha: true,
        status_senha: 'PENDING_SETUP',
        perfil: { id: 'perf-1', codigo: 'admin_empresa', nome: 'Administrador da Empresa' },
        status_usuario: { id: 1, codigo: 'ativo', nome: 'Ativo' },
      },
    ];
    const usersSpy = vi
      .spyOn(api.admin, 'listarUsuariosEmpresa')
      .mockResolvedValue(usersMock);
    const resendSpy = vi
      .spyOn(api.admin, 'reenviarAcessoUsuario')
      .mockResolvedValue({ success: true, emailSent: true, message: 'Link enviado' });
    const concederModSpy = vi
      .spyOn(api.assinaturas, 'adicionarModuloAdmin')
      .mockResolvedValue({
        success: true,
        alreadyGranted: false,
        modulo: { id: 'mod-2', slug: 'estoque', nome: 'Gestão de Estoque' },
      });
    const updateEmpSpy = vi
      .spyOn(api.empresas, 'update')
      .mockResolvedValue({ ...EMPRESA_1, modulos: [] });
    const registerSpy = vi.spyOn(api.auth, 'register').mockResolvedValue({
      success: true,
      empresaId: '33333333-3333-4333-8333-333333333333',
      userId: 'u-3',
      assinaturaId: 'ass-3',
      licencaId: null,
      pedidoId: null,
      faturaId: 'fat-3',
      planoGratuito: false,
      primeiroAcessoObrigatorio: true,
      message: 'Empresa criada com sucesso!',
    });
    const reconciliarSpy = vi.spyOn(api.pagamentos, 'reconciliar').mockResolvedValue({
      success: true,
      reconciliados: 1,
      message: '1 pagamento reconciliado.',
    });

    render(<AdminPage />);

    // 4. Listagem V2 com campos reais
    expect(await screen.findByText('Alpha Varejo LTDA')).toBeInTheDocument();
    expect(screen.getByText(/12\.345\.678\/0001-90/)).toHaveTextContent('Lojas e Varejo');
    expect(screen.getByText('Mercado Bom Preço SA')).toBeInTheDocument();

    // 5, 9, 10, 12. Abrir modal de detalhes (módulos efetivos, assinaturas, usuários e reenvio)
    fireEvent.click(screen.getByLabelText('Detalhes de Alpha Varejo LTDA'));
    await waitFor(() => expect(detalheSpy).toHaveBeenCalledWith(EMPRESA_1.id));
    expect(assSpy).toHaveBeenCalledWith(EMPRESA_1.id);
    expect(usersSpy).toHaveBeenCalledWith(EMPRESA_1.id);
    expect(await screen.findByText(/Vendas e PDV \(plano\)/)).toBeInTheDocument();
    expect(screen.getByText('Administrador da Empresa')).toBeInTheDocument();
    expect(
      screen.getByText(/Gestão global de criação\/edição de perfis e permissões/i),
    ).toBeInTheDocument();

    // Reenviar 1º acesso e conceder módulo adicional na assinatura
    fireEvent.click(screen.getByRole('button', { name: 'Reenviar 1º Acesso' }));
    await waitFor(() => expect(resendSpy).toHaveBeenCalledWith('usr-emp-1'));

    fireEvent.change(screen.getByLabelText('Selecionar módulo para conceder'), {
      target: { value: 'mod-2' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Conceder Módulo' }));
    await waitFor(() =>
      expect(concederModSpy).toHaveBeenCalledWith('ass-1', {
        moduloId: 'mod-2',
        origem: 'manual',
      }),
    );

    const fecharBtns = screen.getAllByRole('button', { name: 'Fechar' });
    fireEvent.click(fecharBtns[fecharBtns.length - 1]);

    // 7/8. Editar empresa via PATCH sem enviar segmento, plano_id ou status: 'ativa'
    fireEvent.click(screen.getByLabelText('Editar Alpha Varejo LTDA'));
    const statusSelect = await screen.findByLabelText('Status da empresa');
    fireEvent.change(statusSelect, { target: { value: 'suspensa' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar Dados' }));

    await waitFor(() => expect(updateEmpSpy).toHaveBeenCalled());
    const [updatedId, updatedPayload] = updateEmpSpy.mock.calls[0];
    expect(updatedId).toBe(EMPRESA_1.id);
    expect(updatedPayload.status).toBe('suspensa');
    expect((updatedPayload as any).segmentoCodigo).toBeUndefined();
    expect((updatedPayload as any).plano_id).toBeUndefined();

    // 6. Criar nova empresa via RegisterRequestV2 completo
    fireEvent.click(screen.getByRole('button', { name: '+ Nova Empresa' }));
    fireEvent.change(screen.getByPlaceholderText('Ex: Minha Empresa LTDA'), {
      target: { value: 'Nova Loja Teste' },
    });
    fireEvent.change(screen.getByPlaceholderText('00.000.000/0001-00'), {
      target: { value: '33.333.333/0001-33' },
    });
    fireEvent.change(screen.getByLabelText('Segmento da empresa'), {
      target: { value: 'bares' },
    });
    fireEvent.change(screen.getByLabelText('Ciclo de cobrança'), {
      target: { value: 'anual' },
    });
    fireEvent.change(screen.getByPlaceholderText('00000-000'), {
      target: { value: '58038-000' },
    });
    fireEvent.change(screen.getByPlaceholderText('Ex: Av. Epitácio Pessoa'), {
      target: { value: 'Rua Nova' },
    });
    fireEvent.change(screen.getByPlaceholderText('100'), {
      target: { value: '50' },
    });
    fireEvent.change(screen.getByPlaceholderText('Ex: Tambaú'), {
      target: { value: 'Centro' },
    });
    fireEvent.change(screen.getByPlaceholderText('Ex: João Pessoa'), {
      target: { value: 'João Pessoa' },
    });
    fireEvent.change(screen.getByPlaceholderText('Ex: Carlos Silva'), {
      target: { value: 'Mariana Costa' },
    });
    fireEvent.change(screen.getByPlaceholderText('000.000.000-00'), {
      target: { value: '111.222.333-44' },
    });
    fireEvent.change(screen.getByPlaceholderText('contato@empresa.com'), {
      target: { value: 'mariana@novaloja.com.br' },
    });
    fireEvent.change(screen.getByPlaceholderText('(83) 99999-9999'), {
      target: { value: '(83) 99999-2222' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar Empresa' }));

    await waitFor(() => expect(registerSpy).toHaveBeenCalled());
    const regArg = registerSpy.mock.calls[0][0];
    expect(regArg.segmentoCodigo).toBe('bares');
    expect(regArg.cicloCobranca).toBe('anual');
    expect(regArg.responsavelCpf).toBe('111.222.333-44');
    expect(regArg.planoId).toBe(PLANOS_V2[0].id);

    // 13. Aba Financeiro e Cobranças com faturas reais e reconciliação
    fireEvent.click(screen.getByRole('button', { name: /Financeiro e Cobranças/i }));
    expect(await screen.findByText('FAT-20260115-AAA111')).toBeInTheDocument();
    expect(screen.getByText('FAT-20260210-BBB222')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Reconciliar Pagamentos/i }));
    await waitFor(() => expect(reconciliarSpy).toHaveBeenCalled());
  });

  it('11/15. Gerencia planos/módulos e configurações do sistema sem enviar gatewayKeys/destaque nem gravar no localStorage', async () => {
    setupPlatformAdminAuth();
    vi.spyOn(api.admin, 'getConfiguracoes').mockResolvedValue(CONFIG_V2);
    vi.spyOn(api.planos, 'listAdmin').mockResolvedValue(PLANOS_V2);
    vi.spyOn(api.modelos, 'listarCatalogo').mockResolvedValue(MODULOS_CATALOGO_V2);
    const saveCfgSpy = vi.spyOn(api.admin, 'salvarConfiguracoes').mockResolvedValue({
      success: true,
      message: 'Salvo no backend V2',
    });
    const testGwSpy = vi.spyOn(api.admin, 'testarGateway').mockResolvedValue({
      success: true,
      gateway: 'asaas',
      resultado: { valido: true, mensagem: 'Asaas conectado com sucesso' },
      message: 'Asaas conectado com sucesso',
    });
    const createPlanoSpy = vi
      .spyOn(api.planos, 'create')
      .mockResolvedValue(PLANOS_V2[0]);
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

    render(<ConfiguracoesSistemaPage />);
    expect(await screen.findByDisplayValue('suporte@nexaerp.com.br')).toBeInTheDocument();

    // Salvar configurações globais -> verifica payload sem gatewayKeys nem destaque e sem localStorage
    fireEvent.click(screen.getByRole('button', { name: /Salvar Alterações/i }));
    await waitFor(() => expect(saveCfgSpy).toHaveBeenCalled());
    const cfgPayload = saveCfgSpy.mock.calls[0][0] as any;
    expect(cfgPayload.destaque).toBeUndefined();
    expect(cfgPayload.gateway_pagamento).toEqual({ ativo: 'asaas', sandbox: true });
    expect(cfgPayload.gateway_pagamento.gatewayKeys).toBeUndefined();
    expect(setItemSpy).not.toHaveBeenCalledWith(
      'nexaerp_system_config',
      expect.anything(),
    );

    // Aba Integrações -> validar gateway transitoriamente
    fireEvent.click(screen.getByRole('button', { name: /Integrações/i }));
    expect(await screen.findByText(/ASAAS_API_KEY configurada/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Validar Credenciais/i }));
    await waitFor(() =>
      expect(testGwSpy).toHaveBeenCalledWith({
        gateway: 'asaas',
        sandbox: true,
      }),
    );

    // Aba Planos -> criar plano com catálogo de módulos
    fireEvent.click(screen.getByRole('button', { name: /Planos/i }));
    expect(await screen.findByText('Profissional')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Criar Plano/i }));
    fireEvent.change(screen.getByPlaceholderText('Ex: Enterprise'), {
      target: { value: 'Enterprise V2' },
    });
    fireEvent.change(screen.getByPlaceholderText('Ex: 399,90'), {
      target: { value: '399,90' },
    });
    const createPlanoBtns = screen.getAllByRole('button', { name: 'Criar Plano' });
    fireEvent.click(createPlanoBtns[createPlanoBtns.length - 1]);

    await waitFor(() => expect(createPlanoSpy).toHaveBeenCalled());
    expect(createPlanoSpy.mock.calls[0][0].precoMensal).toBe(399.9);
  });

  it('13b. EstatisticasPage e ReceitasPage exibem métricas e faturas reais sem valores fabricados', async () => {
    setupPlatformAdminAuth();
    vi.spyOn(api.admin, 'stats').mockResolvedValue(STATS_V2);
    vi.spyOn(api.empresas, 'list').mockResolvedValue({
      data: [EMPRESA_1, EMPRESA_2],
      total: 2,
      page: 1,
      totalPages: 1,
    });
    vi.spyOn(api.faturas, 'listarTodasAdmin').mockResolvedValue({
      data: FATURAS_V2,
      total: 2,
      page: 1,
      totalPages: 1,
    });
    vi.spyOn(api.pagamentos, 'list').mockResolvedValue({
      data: PAGAMENTOS_V2,
      total: 1,
      page: 1,
      totalPages: 1,
    });

    const { unmount } = render(<EstatisticasPage />);
    expect(await screen.findAllByText('R$ 129,90')).not.toHaveLength(0);
    expect(screen.queryByText('Março 2025')).not.toBeInTheDocument();
    expect(screen.queryByText('1-12 Dez, 2025')).not.toBeInTheDocument();
    unmount();

    render(<ReceitasPage />);
    expect(await screen.findByText(/FAT-20260115-AAA111/)).toBeInTheDocument();
    expect(screen.getByText(/FAT-20260210-BBB222/)).toBeInTheDocument();
    expect(screen.queryByText('10/09/2026')).not.toBeInTheDocument();
    expect(screen.queryByText('Margem: 40%')).not.toBeInTheDocument();
  });

  it('14. Trata erros HTTP (400/403/503) sem falso sucesso nem mutação otimista indevida', async () => {
    setupPlatformAdminAuth();
    vi.spyOn(api.admin, 'stats').mockRejectedValue(
      new ApiError('Serviço de métricas indisponível', 503),
    );
    vi.spyOn(api.empresas, 'list').mockResolvedValue({
      data: [EMPRESA_1],
      total: 1,
      page: 1,
      totalPages: 1,
    });
    vi.spyOn(api.planos, 'listAdmin').mockResolvedValue(PLANOS_V2);
    vi.spyOn(api.faturas, 'listarTodasAdmin').mockResolvedValue({
      data: [],
      total: 0,
      page: 1,
      totalPages: 1,
    });
    vi.spyOn(api.pagamentos, 'list').mockResolvedValue({
      data: [],
      total: 0,
      page: 1,
      totalPages: 1,
    });
    vi.spyOn(api.modelos, 'listarCatalogo').mockResolvedValue([]);
    vi.spyOn(api.empresas, 'update').mockRejectedValue(
      new ApiError('Segmento é imutável no Backend V2', 400),
    );

    render(<AdminPage />);
    expect(
      await screen.findByText(/Serviço de métricas indisponível/i),
    ).toBeInTheDocument();

    // Erro 400 ao editar empresa mantém modal aberto e exibe erro real
    fireEvent.click(screen.getByLabelText('Editar Alpha Varejo LTDA'));
    fireEvent.click(await screen.findByRole('button', { name: 'Salvar Dados' }));
    expect(
      await screen.findByText('Segmento é imutável no Backend V2'),
    ).toBeInTheDocument();
    expect(screen.getByText('Editar Empresa')).toBeInTheDocument();
  });
});
