import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import PaymentPage from '@/app/payment/page';
import { api } from '@/lib/api';

const mockPush = vi.fn();
const mockReplace = vi.fn();

function getTestNav() {
  const g = globalThis as any;
  if (!g.__nexaTestNav) {
    g.__nexaTestNav = {
      push: mockPush,
      replace: mockReplace,
      back: vi.fn(),
      pathname: '/payment',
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

describe('Payment Guard & Checkout Security Flow (V2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPush.mockReset();
    mockReplace.mockReset();

    const nav = getTestNav();
    nav.pathname = '/payment';
    nav.push = mockPush;
    nav.replace = mockReplace;
    nav.back = vi.fn();
    nav.searchParams = new URLSearchParams();

    vi.spyOn(window, 'alert').mockImplementation(() => {});

    vi.spyOn(api.pagamentos, 'getCheckoutInfo').mockResolvedValue({
      success: true,
      empresaId: 'e0000000-0000-0000-0000-000000000001',
      razaoSocial: 'Padaria Segura LTDA',
      email: 'contato@padariasegura.com.br',
      status: 'pendente',
      jaPago: false,
      bloqueada: false,
      faturaId: 'f0000000-0000-0000-0000-000000000011',
      assinaturaId: 'a0000000-0000-0000-0000-000000000022',
      plano: {
        id: '11111111-1111-4111-8111-111111111111',
        nome: 'Nexa Pro Completo',
        cicloCobranca: 'mensal',
        valor: 199.0,
        valorFormatado: 'R$ 199,00',
        recursos: ['Notas Ilimitadas', 'Gestão de Estoque'],
      },
    });

    vi.spyOn(api.pagamentos, 'consultarStatusPix').mockResolvedValue({
      paymentId: 'pay_1',
      status: 'pendente',
      pago: false,
      expirado: false,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('Redirects immediately to /register when empresaId is missing in URL', async () => {
    getTestNav().searchParams = new URLSearchParams();

    render(<PaymentPage />);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/register');
    });
    expect(api.pagamentos.getCheckoutInfo).not.toHaveBeenCalled();
  });

  it('Fetches and displays real verified data from backend', async () => {
    getTestNav().searchParams = new URLSearchParams(
      'empresaId=e0000000-0000-0000-0000-000000000001',
    );

    render(<PaymentPage />);

    await waitFor(() => {
      expect(api.pagamentos.getCheckoutInfo).toHaveBeenCalledWith(
        'e0000000-0000-0000-0000-000000000001',
      );
      expect(screen.getByText('Padaria Segura LTDA')).toBeInTheDocument();
      expect(screen.getByText('Nexa Pro Completo')).toBeInTheDocument();
      expect(screen.getByText('R$ 199,00')).toBeInTheDocument();
      expect(screen.getByText('/Mês')).toBeInTheDocument();
    });

    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('Redirects when company is already paid / active', async () => {
    getTestNav().searchParams = new URLSearchParams(
      'empresaId=e0000000-0000-0000-0000-000000000002',
    );

    vi.mocked(api.pagamentos.getCheckoutInfo).mockResolvedValueOnce({
      success: true,
      empresaId: 'e0000000-0000-0000-0000-000000000002',
      razaoSocial: 'Empresa Ativa LTDA',
      email: 'ativa@empresa.com.br',
      status: 'ativa',
      jaPago: true,
      bloqueada: false,
      message: 'Assinatura já ativa.',
    });

    render(<PaymentPage />);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith(
        expect.stringContaining('/payment/sucesso?empresaId=e0000000-0000-0000-0000-000000000002'),
      );
    });
  });

  it('Redirects when company is blocked / suspended', async () => {
    getTestNav().searchParams = new URLSearchParams(
      'empresaId=e0000000-0000-0000-0000-000000000003',
    );

    vi.mocked(api.pagamentos.getCheckoutInfo).mockResolvedValueOnce({
      success: false,
      empresaId: 'e0000000-0000-0000-0000-000000000003',
      razaoSocial: 'Empresa Suspensa LTDA',
      email: 'suspensa@empresa.com.br',
      status: 'bloqueada',
      jaPago: false,
      bloqueada: true,
      message:
        'Esta conta encontra-se suspensa ou bloqueada. Entre em contato com o suporte do NexaERP para regularização.',
    });

    render(<PaymentPage />);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/');
    });
  });

  it('Redirects to /register if backend returns error', async () => {
    getTestNav().searchParams = new URLSearchParams(
      'empresaId=e0000000-0000-0000-0000-000000000999',
    );

    vi.mocked(api.pagamentos.getCheckoutInfo).mockRejectedValueOnce(
      new Error('Empresa não encontrada para este checkout.'),
    );

    render(<PaymentPage />);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/register');
    });
  });

  it('Does not show fake PIX QR code before generating official Asaas charge and verifies payment before redirecting', async () => {
    getTestNav().searchParams = new URLSearchParams(
      'empresaId=e0000000-0000-0000-0000-000000000001',
    );

    vi.spyOn(api.pagamentos, 'create').mockResolvedValueOnce({
      success: true,
      message: 'PIX gerado',
      paymentId: 'pay_asaas_123',
      status: 'pendente',
      pix: {
        copiaECola: '00020101021226830014br.gov.bcb.pix2561asaas-oficial',
        qrCodeBase64:
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        expiresAt: '2026-12-01T15:30:00.000Z',
      },
    });

    render(<PaymentPage />);

    await waitFor(() => {
      expect(screen.getByText('Padaria Segura LTDA')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Pix'));

    expect(screen.queryByAltText('QR Code PIX')).not.toBeInTheDocument();
    expect(screen.queryByText(/Copiar Chave/i)).not.toBeInTheDocument();
    expect(screen.getByText('Gerar Cobrança PIX Oficial →')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Gerar Cobrança PIX Oficial →'));

    await waitFor(() => {
      const qrImg = screen.getByAltText('QR Code PIX') as HTMLImageElement;
      expect(qrImg.src).toContain('data:image/png;base64,');
      expect(qrImg.src).not.toContain('qrserver.com');
      expect(
        screen.getByText('00020101021226830014br.gov.bcb.pix2561asaas-oficial'),
      ).toBeInTheDocument();
      expect(screen.getByText(/Válido até:/i)).toBeInTheDocument();
      expect(screen.getByText('Já realizei o pagamento →')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Já realizei o pagamento →'));

    await waitFor(() => {
      expect(api.pagamentos.consultarStatusPix).toHaveBeenCalledWith('pay_asaas_123');
      expect(mockPush).not.toHaveBeenCalled();
    });
  });
});
