import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import Main from '@/app/components/Main';
import CadastroPage from '@/app/register/page';
import PaymentPage from '@/app/payment/page';
import SucessoContent from '@/app/payment/sucesso/SucessoContent';
import { api, AUTH_EVENT_NAME, ApiError, type PlanoCatalogoPublicoV2 } from '@/lib/api';
import {
  buildPaymentUrl,
  buildPlanDisplayData,
  buildSucessoUrl,
  formatPixExpiration,
  interpretPagamentoCreateResponse,
  interpretPaymentVerification,
  isValidSegmentoCodigo,
  isValidUuid,
  normalizeQrCodeSrc,
} from '@/lib/checkout';
import { saveAuth, getToken, clearAuth, type TenantUser } from '@/lib/auth';

const mockPush = vi.fn();
const mockReplace = vi.fn();

function getTestNav() {
  const g = globalThis as any;
  if (!g.__nexaTestNav) {
    g.__nexaTestNav = {
      push: mockPush,
      replace: mockReplace,
      back: vi.fn(),
      pathname: '/',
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

const PLAN_START_ID = '11111111-1111-4111-8111-111111111111';
const PLAN_PRO_ID = '22222222-2222-4222-8222-222222222222';
const PLAN_FREE_ID = '33333333-3333-4333-8333-333333333333';
const EMPRESA_ID = 'e0000000-0000-4000-8000-000000000101';
const FATURA_ID = 'f0000000-0000-4000-8000-000000000202';
const PEDIDO_ID = 'd0000000-0000-4000-8000-000000000303';
const ASSINATURA_ID = 'a0000000-0000-4000-8000-000000000404';

const MOCK_PLANOS_V2: PlanoCatalogoPublicoV2[] = [
  {
    id: PLAN_START_ID,
    codigo: 'start',
    nome: 'Nexa Start',
    descricao: 'Para quem está começando.',
    preco_mensal: 79.9,
    preco_anual: 799.0,
    periodicidade_padrao_dias: 30,
    max_usuarios: 2,
    recursos: 'PDV Ágil, Controle de Caixa',
    destaque: false,
    ordem: 1,
    modulos_inclusos: ['nexa-padrao'],
    modulos_detalhes: [{ id: 'm1', slug: 'nexa-padrao', nome: 'Nexa Padrão' }],
  },
  {
    id: PLAN_PRO_ID,
    codigo: 'pro',
    nome: 'Nexa Gestão Pro',
    descricao: 'Para operações em expansão.',
    preco_mensal: 149.9,
    preco_anual: 1499.0,
    periodicidade_padrao_dias: 30,
    max_usuarios: 10,
    recursos: 'NF-e / NFC-e, Estoque Multidepósito',
    destaque: true,
    ordem: 2,
    modulos_inclusos: ['nexa-padrao', 'nexa-gestao', 'nexa-fiscal'],
    modulos_detalhes: [
      { id: 'm1', slug: 'nexa-padrao', nome: 'Nexa Padrão' },
      { id: 'm2', slug: 'nexa-gestao', nome: 'Nexa Gestão' },
      { id: 'm3', slug: 'nexa-fiscal', nome: 'Nexa Fiscal' },
    ],
  },
];

function fillValidRegisterForm() {
  fireEvent.change(screen.getByPlaceholderText('Ex: Mercado Silva LTDA'), {
    target: { value: 'Mercado Modelo V2 LTDA' },
  });
  fireEvent.change(screen.getByPlaceholderText('00.000.000/0001-00'), {
    target: { value: '11.222.333/0001-81' },
  });
  fireEvent.change(screen.getByPlaceholderText('(00) 00000-0000'), {
    target: { value: '(11) 99999-8888' },
  });
  fireEvent.change(screen.getByPlaceholderText('00000-000'), {
    target: { value: '01001-000' },
  });
  fireEvent.change(screen.getByPlaceholderText('Ex: Manoel Correia'), {
    target: { value: 'Avenida Paulista' },
  });
  fireEvent.change(screen.getByPlaceholderText('Ex: 123'), {
    target: { value: '1500' },
  });
  fireEvent.change(screen.getByPlaceholderText('Ex: Nova Esperança'), {
    target: { value: 'Bela Vista' },
  });
  fireEvent.change(screen.getByRole('combobox'), {
    target: { value: 'SP' },
  });
  fireEvent.change(screen.getByPlaceholderText('Selecionar cidade'), {
    target: { value: 'São Paulo' },
  });
  fireEvent.change(screen.getByPlaceholderText('Ex: João da Silva'), {
    target: { value: 'Maria Oliveira' },
  });
  fireEvent.change(screen.getByPlaceholderText('000.000.000-00'), {
    target: { value: '529.982.247-25' },
  });
  fireEvent.change(screen.getByPlaceholderText('seuemail@dominio.com'), {
    target: { value: 'maria@mercadomodelo.com.br' },
  });
}

describe('Fase 2 [Testes Unitários] — Regras Puras e Contratos V2 (lib/checkout.ts)', () => {
  it('valida segmentos fechados V2 e rejeita "outros" ou slugs de módulo', () => {
    expect(isValidSegmentoCodigo('lojas')).toBe(true);
    expect(isValidSegmentoCodigo('mercados')).toBe(true);
    expect(isValidSegmentoCodigo('bares')).toBe(true);
    expect(isValidSegmentoCodigo('saloes')).toBe(true);

    expect(isValidSegmentoCodigo('outros')).toBe(false);
    expect(isValidSegmentoCodigo('nexa-padrao')).toBe(false);
    expect(isValidSegmentoCodigo('')).toBe(false);
  });

  it('valida UUID de plano e constrói URLs de checkout e confirmação corretamente', () => {
    expect(isValidUuid(PLAN_PRO_ID)).toBe(true);
    expect(isValidUuid('professional')).toBe(false);

    expect(
      buildPaymentUrl({
        empresaId: EMPRESA_ID,
        faturaId: FATURA_ID,
        pedidoId: PEDIDO_ID,
        assinaturaId: ASSINATURA_ID,
        checkoutSessionId: 'chk_sess_123',
        modulo: 'mercados',
      }),
    ).toBe(
      `/payment?empresaId=${EMPRESA_ID}&faturaId=${FATURA_ID}&pedidoId=${PEDIDO_ID}&assinaturaId=${ASSINATURA_ID}&checkoutSessionId=chk_sess_123&modulo=mercados`,
    );

    expect(
      buildSucessoUrl({
        empresaId: EMPRESA_ID,
        paymentId: 'pay_1',
        planoGratuito: true,
      }),
    ).toBe(`/payment/sucesso?empresaId=${EMPRESA_ID}&paymentId=pay_1&planoGratuito=true`);
  });

  it('mapeia catálogo real respeitando preços, destaque, módulos inclusos e limite de usuários', () => {
    const pro = buildPlanDisplayData(MOCK_PLANOS_V2[1]);

    expect(pro.id).toBe(PLAN_PRO_ID);
    expect(pro.monthlyPrice).toBe(149.9);
    expect(pro.annualPrice).toBe(1499.0);
    expect(pro.recommended).toBe(true);
    expect(pro.maxUsuarios).toBe(10);
    expect(pro.modulosDetalhes.map((m) => m.nome)).toEqual([
      'Nexa Padrão',
      'Nexa Gestão',
      'Nexa Fiscal',
    ]);
    expect(pro.features).toContain('Até 10 Usuários');
    expect(pro.features).toContain('Módulos: Nexa Padrão, Nexa Gestão, Nexa Fiscal');
  });

  it('normaliza QR Code base64 oficial, bloqueia URL externa (qrserver) e formata expiração PIX', () => {
    expect(normalizeQrCodeSrc('AAAA')).toBe('data:image/png;base64,AAAA');
    expect(normalizeQrCodeSrc('data:image/png;base64,BBBB')).toBe(
      'data:image/png;base64,BBBB',
    );
    expect(normalizeQrCodeSrc('https://api.qrserver.com/v1/create-qr-code/?data=x')).toBeNull();
    expect(formatPixExpiration('2026-12-01T15:30:00.000Z')).toBeTruthy();
    expect(formatPixExpiration('data-invalida')).toBeNull();
  });

  it('interpreta resposta de criação de pagamento de forma conservadora sem falso sucesso', () => {
    // Reenvio idempotente PIX pendente sem wrapper `pix`
    const idempPix = interpretPagamentoCreateResponse(
      {
        success: true,
        idempotent: true,
        pagamento: {
          id: 'row-1',
          payment_id: 'pay_idemp_1',
          status_pagamento_id: 1,
          pix_copia_cola: '000201PIX',
          pix_qr_code_base64: 'RAWBASE64',
          pix_expires_at: '2026-12-01T16:00:00.000Z',
        },
      },
      'pix',
    );
    expect(idempPix.outcome).toBe('pix_pendente');
    if (idempPix.outcome === 'pix_pendente') {
      expect(idempPix.paymentId).toBe('pay_idemp_1');
      expect(idempPix.copiaECola).toBe('000201PIX');
      expect(idempPix.qrCodeSrc).toBe('data:image/png;base64,RAWBASE64');
      expect(idempPix.needsPixFetch).toBe(false);
    }

    // Cartão pendente em análise nunca vira aprovado
    const cardPending = interpretPagamentoCreateResponse(
      {
        success: true,
        paymentId: 'pay_card_1',
        status: 'pendente',
        message: 'Em análise',
      },
      'credit',
    );
    expect(cardPending.outcome).toBe('cartao_pendente');

    // Reenvio idempotente expirado
    const idempExpired = interpretPagamentoCreateResponse(
      {
        success: true,
        idempotent: true,
        pagamento: {
          id: 'row-2',
          payment_id: 'pay_exp_2',
          status_pagamento_id: 6,
        },
      },
      'pix',
    );
    expect(idempExpired.outcome).toBe('expirado');
  });

  it('consolida verificação de status V2 entre consultarStatusPix e getCheckoutInfo', () => {
    expect(
      interpretPaymentVerification({ paymentId: 'p1', status: 'aprovado', pago: true }, null),
    ).toBe('aprovado');
    expect(
      interpretPaymentVerification({ paymentId: 'p1', status: 'expirado', expirado: true }, null),
    ).toBe('expirado');
    expect(
      interpretPaymentVerification({ paymentId: 'p1', status: 'recusado', pago: false }, null),
    ).toBe('recusado');
    expect(
      interpretPaymentVerification(
        { paymentId: 'p1', status: 'pendente', pago: false },
        { bloqueada: true },
      ),
    ).toBe('bloqueada');
    expect(
      interpretPaymentVerification({ paymentId: 'p1', status: 'pendente', pago: false }, null),
    ).toBe('pendente');
  });
});

describe('Fase 2 [Mocks HTTP/UI] — Landing, Cadastro, Checkout, Pagamento e Confirmação V2', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPush.mockReset();
    mockReplace.mockReset();

    const nav = getTestNav();
    nav.pathname = '/';
    nav.push = mockPush;
    nav.replace = mockReplace;
    nav.back = vi.fn();
    nav.searchParams = new URLSearchParams();

    clearAuth();

    // Evita rede real ao ViaCEP nos testes de UI
    vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ erro: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    clearAuth();
  });

  it('Landing carrega catálogo real (sem preços/planos hardcoded), exibe módulos e respeita ciclo anual', async () => {
    vi.spyOn(api.planos, 'list').mockResolvedValueOnce(MOCK_PLANOS_V2);

    render(<Main />);

    await waitFor(() => {
      expect(screen.getByText('Nexa Start')).toBeInTheDocument();
      expect(screen.getByText('Nexa Gestão Pro')).toBeInTheDocument();
      expect(screen.getByText('Mais Popular')).toBeInTheDocument();
      expect(
        screen.getByText('Módulos: Nexa Padrão, Nexa Gestão, Nexa Fiscal'),
      ).toBeInTheDocument();
      expect(screen.getByText('R$149,90')).toBeInTheDocument();
    });

    // Alternar para Ano deve usar o preco_anual real (R$ 1.499,00), não * 0.8
    fireEvent.click(screen.getByText('Ano'));
    await waitFor(() => {
      expect(screen.getByText('R$ 1.499,00')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Continuar com este plano'));
    expect(mockPush).toHaveBeenCalledWith(
      `/register?plan=${PLAN_PRO_ID}&frequency=Ano`,
    );
  });

  it('Landing exibe erro real sem inventar planos falsos quando API falha', async () => {
    vi.spyOn(api.planos, 'list').mockRejectedValueOnce(new Error('Catálogo indisponível'));

    render(<Main />);

    await waitFor(() => {
      expect(screen.getByText('Catálogo indisponível')).toBeInTheDocument();
      expect(screen.getByText('Tentar novamente')).toBeInTheDocument();
    });
    expect(screen.queryByText('Standart')).not.toBeInTheDocument();
  });

  it('Cadastro bloqueia envio quando campos obrigatórios estão ausentes sem chamar APIs', async () => {
    vi.spyOn(api.planos, 'list').mockResolvedValueOnce(MOCK_PLANOS_V2);
    vi.spyOn(api.admin, 'getPublicConfig').mockResolvedValueOnce({
      manutencaoGlobal: false,
      whatsappNotif: false,
      emailSuporte: 'suporte@nexaerp.com.br',
      diasBloqueio: 5,
      segmentos: {
        lojas: { disponivel: true, manutencao: false },
        mercados: { disponivel: true, manutencao: false },
        bares: { disponivel: true, manutencao: false },
        saloes: { disponivel: true, manutencao: false },
      },
    });
    const sessionSpy = vi.spyOn(api.pedidos, 'criarCheckoutSession');
    const registerSpy = vi.spyOn(api.auth, 'register');

    render(<CadastroPage />);

    await waitFor(() => {
      expect(screen.getByText('Nexa Gestão Pro')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Finalizar Cadastro/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Razão Social/i);
      expect(screen.getByRole('alert')).toHaveTextContent(/Rua deve ter pelo menos 3 caracteres/i);
    });
    expect(sessionSpy).not.toHaveBeenCalled();
    expect(registerSpy).not.toHaveBeenCalled();
  });

  it('Cadastro desabilita segmentos em manutenção/indisponíveis e bloqueia submissão em manutenção global', async () => {
    vi.spyOn(api.planos, 'list').mockResolvedValueOnce(MOCK_PLANOS_V2);
    vi.spyOn(api.admin, 'getPublicConfig').mockResolvedValueOnce({
      manutencaoGlobal: false,
      whatsappNotif: false,
      emailSuporte: 'suporte@nexaerp.com.br',
      diasBloqueio: 5,
      segmentos: {
        lojas: { disponivel: true, manutencao: true },
        mercados: { disponivel: true, manutencao: false },
        bares: { disponivel: false, manutencao: false },
        saloes: { disponivel: true, manutencao: false },
      },
    });

    render(<CadastroPage />);

    await waitFor(() => {
      expect(screen.getByText('Em Manutenção')).toBeInTheDocument();
      expect(screen.getByText('Indisponível')).toBeInTheDocument();
    });

    const lojasBtn = screen.getByRole('button', { name: /Lojas e Varejo/i });
    const baresBtn = screen.getByRole('button', { name: /Bares e Restaurantes/i });
    expect(lojasBtn).toBeDisabled();
    expect(baresBtn).toBeDisabled();
  });

  it('Cadastro válido cria checkout-session V2, envia register V2 (sem campos legados) e navega ao /payment com IDs', async () => {
    vi.spyOn(api.planos, 'list').mockResolvedValueOnce(MOCK_PLANOS_V2);
    vi.spyOn(api.admin, 'getPublicConfig').mockResolvedValueOnce({
      manutencaoGlobal: false,
      whatsappNotif: false,
      emailSuporte: 'suporte@nexaerp.com.br',
      diasBloqueio: 5,
      segmentos: {
        lojas: { disponivel: true, manutencao: false },
        mercados: { disponivel: true, manutencao: false },
        bares: { disponivel: true, manutencao: false },
        saloes: { disponivel: true, manutencao: false },
      },
    });

    const sessionSpy = vi.spyOn(api.pedidos, 'criarCheckoutSession').mockResolvedValueOnce({
      success: true,
      checkoutSessionId: 'chk_sess_abc',
      pedidoId: PEDIDO_ID,
      empresaId: null,
      assinaturaId: null,
      valorCalculado: 1499.0,
      cicloCobranca: 'anual',
      segmento: { id: 2, codigo: 'mercados', nome: 'Mercados e Padarias' },
      plano: { id: PLAN_PRO_ID, codigo: 'pro', nome: 'Nexa Gestão Pro' },
    });

    const registerSpy = vi.spyOn(api.auth, 'register').mockResolvedValueOnce({
      success: true,
      empresaId: EMPRESA_ID,
      userId: 'u0000000-0000-4000-8000-000000000505',
      assinaturaId: ASSINATURA_ID,
      licencaId: 'l0000000-0000-4000-8000-000000000606',
      pedidoId: PEDIDO_ID,
      faturaId: FATURA_ID,
      planoGratuito: false,
      primeiroAcessoObrigatorio: true,
      message: 'Empresa cadastrada!',
    });

    render(<CadastroPage />);

    await waitFor(() => {
      expect(screen.getByText('Nexa Gestão Pro')).toBeInTheDocument();
      expect(screen.getByText(/Até 10 Usuários · NF-e \/ NFC-e/i)).toBeInTheDocument();
    });

    fillValidRegisterForm();

    // Selecionar segmento 'mercados' e ciclo 'Anual'
    fireEvent.click(screen.getByRole('button', { name: /Mercados e Padarias/i }));
    const switchBtn = screen
      .getAllByRole('button')
      .find((btn) => btn.className.includes('rounded-full') && btn.className.includes('w-11'));
    expect(switchBtn).toBeDefined();
    fireEvent.click(switchBtn!);

    fireEvent.click(screen.getByRole('button', { name: /Finalizar Cadastro/i }));

    await waitFor(() => {
      expect(sessionSpy).toHaveBeenCalledWith({
        planoId: PLAN_PRO_ID,
        cicloCobranca: 'anual',
        segmentoCodigo: 'mercados',
        clienteNome: 'Maria Oliveira',
        clienteEmail: 'maria@mercadomodelo.com.br',
        clienteCpfCnpj: '11.222.333/0001-81',
        clienteTelefone: '(11) 99999-8888',
      });

      const registerArg = registerSpy.mock.calls[0][0] as any;
      expect(registerArg.segmentoCodigo).toBe('mercados');
      expect(registerArg.cicloCobranca).toBe('anual');
      expect(registerArg.planoId).toBe(PLAN_PRO_ID);
      expect(registerArg.checkoutSessionId).toBe('chk_sess_abc');
      expect(registerArg.tipoNegocio).toBeUndefined();
      expect(registerArg.tipoPlano).toBeUndefined();

      expect(mockPush).toHaveBeenCalledWith(
        `/payment?empresaId=${EMPRESA_ID}&faturaId=${FATURA_ID}&pedidoId=${PEDIDO_ID}&assinaturaId=${ASSINATURA_ID}&checkoutSessionId=chk_sess_abc&modulo=mercados`,
      );
    });
  });

  it('Cadastro de plano gratuito (valor 0) pula checkout-session e direciona para /payment/sucesso', async () => {
    vi.spyOn(api.planos, 'list').mockResolvedValueOnce([
      {
        id: PLAN_FREE_ID,
        codigo: 'free',
        nome: 'Plano Gratuito',
        descricao: 'Teste gratuito',
        preco_mensal: 0,
        preco_anual: 0,
        periodicidade_padrao_dias: 30,
        max_usuarios: 1,
        recursos: '1 Usuário',
        destaque: false,
        ordem: 1,
        modulos_inclusos: ['nexa-padrao'],
        modulos_detalhes: [{ id: 'm1', slug: 'nexa-padrao', nome: 'Nexa Padrão' }],
      },
    ]);
    vi.spyOn(api.admin, 'getPublicConfig').mockResolvedValueOnce({
      manutencaoGlobal: false,
      whatsappNotif: false,
      emailSuporte: 'suporte@nexaerp.com.br',
      diasBloqueio: 5,
      segmentos: {
        lojas: { disponivel: true, manutencao: false },
        mercados: { disponivel: true, manutencao: false },
        bares: { disponivel: true, manutencao: false },
        saloes: { disponivel: true, manutencao: false },
      },
    });
    const sessionSpy = vi.spyOn(api.pedidos, 'criarCheckoutSession');
    vi.spyOn(api.auth, 'register').mockResolvedValueOnce({
      success: true,
      empresaId: EMPRESA_ID,
      userId: 'u-free',
      assinaturaId: ASSINATURA_ID,
      licencaId: 'l-free',
      pedidoId: null,
      faturaId: null,
      planoGratuito: true,
      primeiroAcessoObrigatorio: true,
      message: 'Plano gratuito ativado!',
    });

    render(<CadastroPage />);

    await waitFor(() => {
      expect(screen.getByText('Plano Gratuito')).toBeInTheDocument();
    });

    fillValidRegisterForm();
    fireEvent.click(screen.getByRole('button', { name: /Finalizar Cadastro/i }));

    await waitFor(() => {
      expect(sessionSpy).not.toHaveBeenCalled();
      expect(mockPush).toHaveBeenCalledWith(
        expect.stringContaining(`/payment/sucesso?empresaId=${EMPRESA_ID}`),
      );
      expect(mockPush).toHaveBeenCalledWith(expect.stringContaining('planoGratuito=true'));
    });
  });

  it('Cadastro trata erro de pedido conflitante/duplicado e reutiliza checkoutSessionId em retentativa', async () => {
    vi.spyOn(api.planos, 'list').mockResolvedValueOnce(MOCK_PLANOS_V2);
    vi.spyOn(api.admin, 'getPublicConfig').mockResolvedValueOnce({
      manutencaoGlobal: false,
      whatsappNotif: false,
      emailSuporte: 'suporte@nexaerp.com.br',
      diasBloqueio: 5,
      segmentos: {
        lojas: { disponivel: true, manutencao: false },
        mercados: { disponivel: true, manutencao: false },
        bares: { disponivel: true, manutencao: false },
        saloes: { disponivel: true, manutencao: false },
      },
    });

    const sessionSpy = vi
      .spyOn(api.pedidos, 'criarCheckoutSession')
      .mockRejectedValueOnce(new Error('Esta empresa já possui uma assinatura ativa e em dia.'))
      .mockResolvedValueOnce({
        success: true,
        checkoutSessionId: 'chk_reuse_1',
        pedidoId: PEDIDO_ID,
        empresaId: null,
        assinaturaId: null,
        valorCalculado: 149.9,
        cicloCobranca: 'mensal',
        segmento: { id: 1, codigo: 'lojas', nome: 'Lojas e Varejo' },
        plano: { id: PLAN_PRO_ID, codigo: 'pro', nome: 'Nexa Gestão Pro' },
      });

    const registerSpy = vi
      .spyOn(api.auth, 'register')
      .mockRejectedValueOnce(new Error('Erro temporário de rede no cadastro'))
      .mockResolvedValueOnce({
        success: true,
        empresaId: EMPRESA_ID,
        userId: 'u-1',
        assinaturaId: ASSINATURA_ID,
        licencaId: 'l-1',
        pedidoId: PEDIDO_ID,
        faturaId: FATURA_ID,
        planoGratuito: false,
        primeiroAcessoObrigatorio: true,
        message: 'OK',
      });

    render(<CadastroPage />);

    await waitFor(() => {
      expect(screen.getByText('Nexa Gestão Pro')).toBeInTheDocument();
    });

    fillValidRegisterForm();

    // 1ª tentativa: conflito na criação da sessão -> não chama register nem navega
    fireEvent.click(screen.getByRole('button', { name: /Finalizar Cadastro/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/assinatura ativa/i);
    });
    expect(registerSpy).not.toHaveBeenCalled();

    // 2ª tentativa: sessão criada, register falha -> guarda checkoutSessionId
    fireEvent.click(screen.getByRole('button', { name: /Finalizar Cadastro/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Erro temporário de rede/i);
    });
    expect(sessionSpy).toHaveBeenCalledTimes(2);
    expect(registerSpy).toHaveBeenCalledTimes(1);

    // 3ª tentativa: reutiliza chk_reuse_1 sem criar pedido duplicado
    fireEvent.click(screen.getByRole('button', { name: /Finalizar Cadastro/i }));
    await waitFor(() => {
      expect(sessionSpy).toHaveBeenCalledTimes(2);
      expect(registerSpy).toHaveBeenCalledTimes(2);
      expect(mockPush).toHaveBeenCalledWith(
        expect.stringContaining('checkoutSessionId=chk_reuse_1'),
      );
    });
  });

  it('Checkout V2 exibe ciclo anual, envia faturaId/pedidoId/assinaturaId e conclui PIX após confirmação real', async () => {
    getTestNav().searchParams = new URLSearchParams(
      `empresaId=${EMPRESA_ID}&faturaId=${FATURA_ID}&pedidoId=${PEDIDO_ID}&assinaturaId=${ASSINATURA_ID}&checkoutSessionId=chk_s1&modulo=lojas`,
    );

    vi.spyOn(api.pagamentos, 'getCheckoutInfo').mockResolvedValueOnce({
      success: true,
      empresaId: EMPRESA_ID,
      razaoSocial: 'Mercado Modelo V2 LTDA',
      email: 'maria@mercadomodelo.com.br',
      status: 'pendente',
      jaPago: false,
      bloqueada: false,
      faturaId: FATURA_ID,
      assinaturaId: ASSINATURA_ID,
      plano: {
        id: PLAN_PRO_ID,
        nome: 'Nexa Gestão Pro',
        cicloCobranca: 'anual',
        valor: 1499.0,
        valorFormatado: 'R$ 1.499,00',
        recursos: ['Módulo Nexa Gestão'],
      },
    });

    vi.spyOn(api.pedidos, 'obterPorSession').mockResolvedValueOnce({
      id: PEDIDO_ID,
      checkout_session_id: 'chk_s1',
      empresa_id: EMPRESA_ID,
      assinatura_id: ASSINATURA_ID,
      segmento_id: 1,
      plano_id: PLAN_PRO_ID,
      ciclo_cobranca: 'anual',
      valor_calculado: 1499.0,
      status: 'pendente',
      created_at: '2026-11-26T10:00:00.000Z',
      updated_at: '2026-11-26T10:00:00.000Z',
    });

    const createPaySpy = vi.spyOn(api.pagamentos, 'create').mockResolvedValueOnce({
      success: true,
      paymentId: 'pay_pix_v2',
      status: 'pendente',
      pix: {
        copiaECola: '000201010212PIXV2',
        qrCodeBase64: 'QRBASE64PIXV2',
        expiresAt: '2026-12-01T18:00:00.000Z',
      },
    });

    const pixStatusSpy = vi.spyOn(api.pagamentos, 'consultarStatusPix').mockResolvedValueOnce({
      paymentId: 'pay_pix_v2',
      status: 'aprovado',
      pago: true,
      expirado: false,
    });

    render(<PaymentPage />);

    await waitFor(() => {
      expect(screen.getByText('R$ 1.499,00')).toBeInTheDocument();
      expect(screen.getByText('/Ano')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Pix'));
    fireEvent.click(screen.getByText('Gerar Cobrança PIX Oficial →'));

    await waitFor(() => {
      expect(createPaySpy).toHaveBeenCalledWith(
        {
          empresaId: EMPRESA_ID,
          metodo: 'pix',
          faturaId: FATURA_ID,
          pedidoId: PEDIDO_ID,
          assinaturaId: ASSINATURA_ID,
        },
        expect.stringMatching(/^chk_/),
      );
      expect(screen.getByText('000201010212PIXV2')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Já realizei o pagamento →'));

    await waitFor(() => {
      expect(pixStatusSpy).toHaveBeenCalledWith('pay_pix_v2');
      expect(mockPush).toHaveBeenCalledWith(
        expect.stringContaining(`paymentId=pay_pix_v2`),
      );
    });
  });

  it('Checkout V2 trata reenvio idempotente sem falso sucesso e rotaciona x-idempotency-key após expiração PIX', async () => {
    getTestNav().searchParams = new URLSearchParams(`empresaId=${EMPRESA_ID}`);

    vi.spyOn(api.pagamentos, 'getCheckoutInfo').mockResolvedValue({
      success: true,
      empresaId: EMPRESA_ID,
      razaoSocial: 'Loja V2 LTDA',
      email: 'loja@v2.com',
      status: 'pendente',
      jaPago: false,
      bloqueada: false,
      plano: {
        id: PLAN_START_ID,
        nome: 'Nexa Start',
        cicloCobranca: 'mensal',
        valor: 79.9,
        valorFormatado: 'R$ 79,90',
        recursos: ['PDV Ágil'],
      },
    });

    const createSpy = vi
      .spyOn(api.pagamentos, 'create')
      .mockResolvedValueOnce({
        success: true,
        idempotent: true,
        pagamento: {
          id: 'row-idemp',
          payment_id: 'pay_idemp_old',
          status_pagamento_id: 1,
          pix_copia_cola: null,
          pix_qr_code_base64: null,
        },
      })
      .mockResolvedValueOnce({
        success: true,
        paymentId: 'pay_pix_fresh',
        status: 'pendente',
        pix: {
          copiaECola: '000201PIXFRESH',
          qrCodeBase64: 'FRESHQR',
          expiresAt: null,
        },
      });

    const iniciarPixSpy = vi.spyOn(api.pagamentos, 'iniciarPix').mockResolvedValueOnce({
      success: true,
      paymentId: 'pay_idemp_old',
      pix: {
        copiaECola: '000201PIXRECOVERED',
        qrCodeBase64: 'RECQR',
        expiresAt: null,
      },
    });

    vi.spyOn(api.pagamentos, 'consultarStatusPix').mockResolvedValueOnce({
      paymentId: 'pay_idemp_old',
      status: 'expirado',
      pago: false,
      expirado: true,
    });

    render(<PaymentPage />);

    await waitFor(() => {
      expect(screen.getByText('Loja V2 LTDA')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Pix'));
    fireEvent.click(screen.getByText('Gerar Cobrança PIX Oficial →'));

    await waitFor(() => {
      expect(iniciarPixSpy).toHaveBeenCalled();
      expect(screen.getByText('000201PIXRECOVERED')).toBeInTheDocument();
      expect(mockPush).not.toHaveBeenCalled();
    });

    const firstKey = createSpy.mock.calls[0][1];

    // Reconsulta retorna expirado -> limpa PIX e rotaciona chave
    fireEvent.click(screen.getByText('Já realizei o pagamento →'));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/expir/i);
      expect(screen.getByText('Gerar Cobrança PIX Oficial →')).toBeInTheDocument();
    });

    // Gerar nova cobrança deve usar chave nova
    fireEvent.click(screen.getByText('Gerar Cobrança PIX Oficial →'));
    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(2);
      const secondKey = createSpy.mock.calls[1][1];
      expect(secondKey).not.toBe(firstKey);
      expect(screen.getByText('000201PIXFRESH')).toBeInTheDocument();
    });
  });

  it('Checkout V2 não dá falso sucesso em cartão pendente, trata recusa e permite reconsulta até aprovação', async () => {
    getTestNav().searchParams = new URLSearchParams(`empresaId=${EMPRESA_ID}`);

    vi.spyOn(api.pagamentos, 'getCheckoutInfo').mockResolvedValue({
      success: true,
      empresaId: EMPRESA_ID,
      razaoSocial: 'Bar V2 LTDA',
      email: 'bar@v2.com',
      status: 'pendente',
      jaPago: false,
      bloqueada: false,
      plano: {
        id: PLAN_PRO_ID,
        nome: 'Nexa Gestão Pro',
        cicloCobranca: 'mensal',
        valor: 149.9,
        valorFormatado: 'R$ 149,90',
        recursos: ['Estoque'],
      },
    });

    const createSpy = vi
      .spyOn(api.pagamentos, 'create')
      .mockResolvedValueOnce({
        success: false,
        status: 'recusado',
        message: 'Cartão sem limite disponível.',
      })
      .mockResolvedValueOnce({
        success: true,
        paymentId: 'pay_card_analysis',
        status: 'pendente',
        message: 'Pagamento enviado para análise antifraude.',
      });

    const statusSpy = vi
      .spyOn(api.pagamentos, 'consultarStatusPix')
      .mockResolvedValueOnce({
        paymentId: 'pay_card_analysis',
        status: 'aprovado',
        pago: true,
        expirado: false,
      });

    render(<PaymentPage />);

    await waitFor(() => {
      expect(screen.getByText('Bar V2 LTDA')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('0000 0000 0000 0000'), {
      target: { value: '4111111111111111' },
    });
    fireEvent.change(screen.getByPlaceholderText('MM/AA'), {
      target: { value: '12/30' },
    });
    fireEvent.change(screen.getByPlaceholderText('123'), {
      target: { value: '123' },
    });
    fireEvent.change(screen.getByPlaceholderText('Como está no cartão'), {
      target: { value: 'JOAO CARLOS' },
    });

    // 1ª tentativa: recusada -> erro visível, sem push
    fireEvent.click(screen.getByRole('button', { name: /Confirmar Pagamento/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Cartão sem limite disponível.');
      expect(mockPush).not.toHaveBeenCalled();
    });
    const declinedKey = createSpy.mock.calls[0][1];

    // 2ª tentativa: pendente em análise -> rotacionou key, NÃO navega para sucesso, exibe botão verificar status
    fireEvent.click(screen.getByRole('button', { name: /Confirmar Pagamento/i }));
    await waitFor(() => {
      expect(createSpy.mock.calls[1][1]).not.toBe(declinedKey);
      expect(screen.getByRole('status')).toHaveTextContent(/análise/i);
      expect(mockPush).not.toHaveBeenCalled();
    });

    fireEvent.click(screen.getByRole('button', { name: /Verificar status do pagamento/i }));
    await waitFor(() => {
      expect(statusSpy).toHaveBeenCalledWith('pay_card_analysis');
      expect(mockPush).toHaveBeenCalledWith(
        expect.stringContaining('/payment/sucesso?empresaId='),
      );
    });
  });

  it('SucessoContent reflete estados reais (aprovado, pendente->aprovado, expirado e erro) sem chamar api.empresas.get', async () => {
    const empresasGetSpy = vi.spyOn(api.empresas, 'get');
    const pixStatusSpy = vi
      .spyOn(api.pagamentos, 'consultarStatusPix')
      .mockResolvedValueOnce({
        paymentId: 'pay_check_1',
        status: 'pendente',
        pago: false,
        expirado: false,
      })
      .mockResolvedValueOnce({
        paymentId: 'pay_check_1',
        status: 'aprovado',
        pago: true,
        expirado: false,
      })
      .mockResolvedValueOnce({
        paymentId: 'pay_check_exp',
        status: 'expirado',
        pago: false,
        expirado: true,
      })
      .mockRejectedValueOnce(new Error('Falha ao consultar gateway'));

    const checkoutSpy = vi
      .spyOn(api.pagamentos, 'getCheckoutInfo')
      .mockResolvedValue({
        success: true,
        empresaId: EMPRESA_ID,
        razaoSocial: 'Padaria V2 LTDA',
        email: 'padaria@v2.com',
        status: 'pendente',
        jaPago: false,
        bloqueada: false,
      });

    // Cenário 1: Pendente -> Atualizar status -> Aprovado
    getTestNav().searchParams = new URLSearchParams(
      `empresaId=${EMPRESA_ID}&paymentId=pay_check_1`,
    );
    const { unmount } = render(<SucessoContent />);

    await waitFor(() => {
      expect(screen.getByText('Pagamento em Processamento')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Atualizar status/i })).toBeInTheDocument();
    });
    expect(screen.queryByText('Pagamento Confirmado!!')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Atualizar status/i }));
    await waitFor(() => {
      expect(screen.getByText('Pagamento Confirmado!!')).toBeInTheDocument();
      expect(screen.getByText(/link seguro de primeiro acesso/i)).toBeInTheDocument();
    });
    expect(empresasGetSpy).not.toHaveBeenCalled();
    unmount();

    // Cenário 2: Expirado
    getTestNav().searchParams = new URLSearchParams(
      `empresaId=${EMPRESA_ID}&paymentId=pay_check_exp`,
    );
    const view2 = render(<SucessoContent />);
    await waitFor(() => {
      expect(screen.getByText('Pagamento Expirado')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Gerar novo pagamento/i })).toBeInTheDocument();
    });
    view2.unmount();

    // Cenário 3: Falha de API sem falso aprovado
    checkoutSpy.mockRejectedValueOnce(new Error('Servidor indisponível'));
    getTestNav().searchParams = new URLSearchParams(
      `empresaId=${EMPRESA_ID}&paymentId=pay_check_err`,
    );
    render(<SucessoContent />);
    await waitFor(() => {
      expect(screen.getByText('Erro ao Verificar Pagamento')).toBeInTheDocument();
    });
    expect(screen.queryByText('Pagamento Confirmado!!')).not.toBeInTheDocument();
    expect(pixStatusSpy).toHaveBeenCalledTimes(4);
    expect(empresasGetSpy).not.toHaveBeenCalled();
  });

  it('Preserva isolamento da autenticação Fase 1: 401/403 nas rotas públicas de checkout/pagamento não limpam sessão nem disparam evento global', async () => {
    const tenant: TenantUser = {
      id: 'user-tenant-1',
      email: 'admin@empresa.com',
      nome: 'Gestor',
      actorTipo: 'usuario',
      empresa_id: EMPRESA_ID,
      empresa_status_id: 2,
      empresa_status_codigo: 'ativa',
      segmento_id: 1,
      segmento_codigo: 'lojas',
      perfil_id: 'perfil-admin',
      perfil_codigo: 'admin_empresa',
      status_usuario_id: 2,
      status_usuario_codigo: 'ativo',
      primeiro_acesso_obrigatorio: false,
      forcar_troca_senha: false,
      status_senha: 'ACTIVE',
    };
    saveAuth('token_valido_preservado', tenant);

    const authEvents: any[] = [];
    const listener = (e: Event) => authEvents.push((e as CustomEvent).detail);
    window.addEventListener(AUTH_EVENT_NAME, listener);

    vi.mocked(globalThis.fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ message: 'Não autorizado no recurso público' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(api.pagamentos.getCheckoutInfo(EMPRESA_ID)).rejects.toBeInstanceOf(ApiError);

    window.removeEventListener(AUTH_EVENT_NAME, listener);

    expect(getToken()).toBe('token_valido_preservado');
    expect(authEvents).toHaveLength(0);
  });
});
