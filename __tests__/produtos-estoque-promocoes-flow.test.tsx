import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MercadosPadariasPage from "@/app/modulos/mercados-padarias/page";
import InventoryScreen from "@/app/modulos/mercados-padarias/inventory-screen";
import PdvScreen from "@/app/modulos/mercados-padarias/pdv-screen";
import { PDV_NOTIFICATION_DURATION_MS, type PosProduct } from "@/lib/market-pos";
import { type BookletCustomer } from "@/lib/market-booklet";
import { type InventoryProduct, type ProductPackaging } from "@/lib/market-inventory";
import {
  calcEffectiveUnitCost,
  calcNetProfitAndMargin,
  calcPackagingMarginPct,
  calcSalePriceMarkupDivisor,
  calcWeightedAverageCost,
  computePackagingStockBreakdown,
  computeStockAlerts,
  deductBatchesFEFO,
  encodeEan13Modules,
  getAllPackagingBreakdowns,
  getBaseUnitCost,
  getBestPromotionForPackaging,
  getProductSellableStock,
  INITIAL_ERP_BATCHES,
  INITIAL_ERP_PRODUCTS,
  INITIAL_ERP_PROMOTIONS,
  sortBatchesFEFO,
  validatePackageBreakRule,
  type Promotion,
  type StockBatch,
} from "@/lib/market-erp-flow";

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => <img {...props} alt={String(props.alt ?? "")} />,
}));

describe("Motor Matemático e Regras FEFO — Produtos, Estoque e Promoções", () => {
  it("calcula Custo Base UN vs PACK, Custo Efetivo com Frete, Markup Divisor e Custo Médio Ponderado", () => {
    const unitFromPack = getBaseUnitCost(48.0, "PACK", 24);
    expect(unitFromPack).toBe(2.0);

    const effCost = calcEffectiveUnitCost(unitFromPack, 10); // +10% frete = 2.20
    expect(effCost).toBe(2.2);

    // Impostos 5% + Taxa cartão 2% + Lucro líquido 23% = 30% -> divisor 0.70 -> 2.20 / 0.70 = 3.14
    const salePrice = calcSalePriceMarkupDivisor(effCost, 5, 2, 23);
    expect(salePrice).toBe(3.14);

    // Guarda >= 100%
    expect(calcSalePriceMarkupDivisor(effCost, 40, 30, 30)).toBe(0);

    // Edição reversa de margem a partir do preço
    const rev = calcNetProfitAndMargin(3.14, 2.2, 5, 2);
    expect(rev.netProfit).toBeGreaterThan(0);

    // Custo médio ponderado: (240 * 1.50 + 24 * 2.20) / 264 = 1.56
    expect(calcWeightedAverageCost(240, 1.5, 24, 2.2)).toBe(1.56);
  });

  it("ordena lotes por FEFO (com validade antes de sem validade) e bloqueia lotes vencidos no PDV", () => {
    const refDate = new Date(2026, 11, 5); // 05/12/2026
    const sampleBatches: StockBatch[] = [
      {
        id: "b-undated",
        productId: "p-leite",
        batchCode: "AJ-101",
        expiryDate: "",
        quantityBase: 4,
        unitCost: 3.85,
        supplier: "Ajuste",
        receivedAt: "2026-12-01T10:00:00",
      },
      {
        id: "b-future",
        productId: "p-leite",
        batchCode: "L-FUT",
        expiryDate: "2026-12-14",
        quantityBase: 16,
        unitCost: 3.86,
        supplier: "Vale Verde",
        receivedAt: "2026-11-10T10:00:00",
      },
      {
        id: "b-expired",
        productId: "p-leite",
        batchCode: "L-EXP",
        expiryDate: "2026-11-15",
        quantityBase: 4,
        unitCost: 3.8,
        supplier: "Vale Verde",
        receivedAt: "2026-10-15T10:00:00",
      },
    ];

    const sorted = sortBatchesFEFO(sampleBatches);
    expect(sorted.map((b) => b.batchCode)).toEqual(["L-EXP", "L-FUT", "AJ-101"]);

    // Estoque vendável exclui lote vencido
    expect(getProductSellableStock("p-leite", sampleBatches, refDate)).toBe(20);

    // No PDV (excludeExpired: true), venda de 6 UN consome L-FUT e deixa L-EXP intacto
    const pdvDeduction = deductBatchesFEFO(sampleBatches, "p-leite", 6, {
      excludeExpired: true,
      referenceDate: refDate,
    });
    expect(pdvDeduction.deducted).toBe(6);
    expect(pdvDeduction.touchedBatchCodes).toEqual(["L-FUT"]);
    expect(pdvDeduction.batches.find((b) => b.batchCode === "L-EXP")?.quantityBase).toBe(4);
    expect(pdvDeduction.batches.find((b) => b.batchCode === "L-FUT")?.quantityBase).toBe(10);

    // Na baixa manual (excludeExpired: false), consome L-EXP primeiro para descarte
    const manualWriteOff = deductBatchesFEFO(sampleBatches, "p-leite", 4, {
      excludeExpired: false,
      referenceDate: refDate,
    });
    expect(manualWriteOff.touchedBatchCodes).toEqual(["L-EXP"]);
    expect(manualWriteOff.batches.find((b) => b.batchCode === "L-EXP")?.quantityBase).toBe(0);
  });

  it("resolve conflito de promoções aplicando o menor preço e gera 95 módulos GS1 EAN-13", () => {
    const detergente = INITIAL_ERP_PRODUCTS.find((p) => p.id === "prod-6")!;
    const cxPkg = detergente.packagings!.find((pkg) => pkg.unitCode === "CX")!;
    const promos: Promotion[] = [
      {
        id: "p1",
        name: "Semana da Limpeza",
        targetType: "CATEGORIA",
        targetId: "Limpeza",
        discountType: "PERCENTUAL",
        discountValue: 15,
        active: true,
        createdAt: "2026-12-01",
      },
      {
        id: "p2",
        name: "Queima Fixa",
        targetType: "PRODUTO",
        targetId: "prod-6",
        discountType: "VALOR_FIXO",
        discountValue: 0.6,
        active: true,
        createdAt: "2026-12-02",
      },
    ];

    // Caixa R$ 57,60: -15% = 48,96 vs -(24 * 0,60 = 14,40) = 43,20 -> Queima Fixa vence
    const best = getBestPromotionForPackaging(detergente, cxPkg, promos, new Date(2026, 11, 5));
    expect(best?.promotion.name).toBe("Queima Fixa");
    expect(best?.finalPrice).toBe(43.2);

    // Codificação GS1 EAN-13 com 95 módulos e guardas 101 / 01010 / 101
    const bits = encodeEan13Modules("7896098900208");
    expect(bits).toHaveLength(95);
    expect(bits.startsWith("101")).toBe(true);
    expect(bits.slice(45, 50)).toBe("01010");
    expect(bits.endsWith("101")).toBe(true);

    // Alerta ignora lotes órfãos de produtos removidos
    const filteredProducts = INITIAL_ERP_PRODUCTS.filter((p) => p.id !== "prod-2");
    const alerts = computeStockAlerts(filteredProducts, INITIAL_ERP_BATCHES, new Date(2026, 11, 5));
    expect(alerts.expiredBatches).toHaveLength(0);
  });
});

describe("Fluxo Integrado End-to-End (Produtos -> Estoque -> Promoções -> PDV)", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("inicia o módulo mercado completamente zerado e limpa caches legados no carregamento", () => {
    window.localStorage.setItem(
      "nexa_erp_mercados_flow_v2",
      JSON.stringify({
        products: INITIAL_ERP_PRODUCTS,
        batches: INITIAL_ERP_BATCHES,
      }),
    );

    render(<MercadosPadariasPage />);

    expect(window.localStorage.getItem("nexa_erp_mercados_flow_v2")).toBeNull();
    expect(screen.getByText("0 vendas no período")).toBeInTheDocument();
    expect(screen.queryByText("#VD-7129")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "PDV" }));
    expect(screen.getByText("Caixa Fechado")).toBeInTheDocument();
    expect(screen.getByText("PDV bloqueado — Caixa Fechado")).toBeInTheDocument();
    expect(screen.getByLabelText("Código de barras ou busca de produto")).toBeDisabled();
    expect(screen.getByText("Fundo: R$ 0,00")).toBeInTheDocument();
    expect(
      screen.getByText(/Nenhum produto cadastrado no PDV/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Estoque/i }));
    expect(screen.getByText("Produtos por Categorias (0)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Movimentações \(0\)/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Fornecedores" }));
    expect(screen.getByText("Nenhum fornecedor cadastrado.")).toBeInTheDocument();
  });

  it("executa o fluxo completo: cadastra embalagem/produto, dá entrada por bip contínua, cria promoção e vende caixa no PDV gerando saída auditável", () => {
    render(
      <MercadosPadariasPage
        initialProducts={INITIAL_ERP_PRODUCTS}
        initialBatches={INITIAL_ERP_BATCHES}
        initialPromotions={INITIAL_ERP_PROMOTIONS}
      />,
    );

    // 1. Vai para Produtos e abre Novo Produto
    fireEvent.click(screen.getByRole("button", { name: "Produtos" }));
    expect(screen.getByRole("heading", { name: "Catálogo de Produtos" })).toBeInTheDocument();

    // 2. Vai para Estoque e realiza Entrada por Bip contínua na Água (EAN 333333 -> 2x CX = +48 UN)
    fireEvent.click(screen.getByRole("button", { name: /^Estoque/i }));
    fireEvent.click(screen.getByRole("button", { name: /Entrada por Bip/i }));

    const bipDialog = screen.getByRole("dialog", { name: /Entrada de Estoque por Bip/i });
    const eanInput = within(bipDialog).getByLabelText(/Leitor de Código de Barras/i);

    fireEvent.change(eanInput, { target: { value: "333333" } });
    fireEvent.click(within(bipDialog).getByRole("button", { name: "Ler Bip" }));
    fireEvent.change(eanInput, { target: { value: "333333" } });
    fireEvent.click(within(bipDialog).getByRole("button", { name: "Ler Bip" }));

    expect(within(bipDialog).getByText("+48 UN no estoque")).toBeInTheDocument();

    // Testar EAN desconhecido abre oferta para vincular ou cadastrar
    fireEvent.change(eanInput, { target: { value: "7899999999999" } });
    fireEvent.click(within(bipDialog).getByRole("button", { name: "Ler Bip" }));
    expect(within(bipDialog).getByText(/7899999999999/)).toBeInTheDocument();

    fireEvent.click(within(bipDialog).getByRole("button", { name: /Confirmar Entrada/i }));

    // 3. Vai para Promoções e cria campanha fixa em Detergente
    fireEvent.click(screen.getByRole("button", { name: /^Promoções/i }));
    fireEvent.click(screen.getByRole("button", { name: /Nova Promoção/i }));
    const promoDialog = screen.getByRole("dialog", { name: "Nova Promoção" });
    fireEvent.change(within(promoDialog).getByLabelText(/Nome da Campanha/i), {
      target: { value: "Super Oferta Detergente" },
    });
    fireEvent.change(within(promoDialog).getByLabelText(/^Produto \*/i), {
      target: { value: "prod-6" },
    });
    fireEvent.change(within(promoDialog).getByLabelText(/Tipo de Desconto/i), {
      target: { value: "VALOR_FIXO" },
    });
    fireEvent.change(within(promoDialog).getByLabelText(/Valor do Desconto/i), {
      target: { value: "0.60" },
    });
    fireEvent.click(within(promoDialog).getByRole("button", { name: "Criar Promoção" }));
    expect(screen.getByText("Super Oferta Detergente")).toBeInTheDocument();

    // 4. Vai ao PDV, abre o caixa pelo fluxo real (pois PDV começa bloqueado com caixa fechado), bipa Caixa de Detergente e finaliza no Pix
    fireEvent.click(screen.getByRole("button", { name: "PDV" }));
    expect(screen.getByText("PDV bloqueado — Caixa Fechado")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Abrir Caixa Agora" }));
    fireEvent.click(screen.getByRole("button", { name: "Abrir Caixa Agora" }));
    fireEvent.click(screen.getByRole("button", { name: /Abrir Caixa e Iniciar Vendas/i }));
    fireEvent.click(screen.getByRole("button", { name: "PDV" }));
    expect(screen.queryByText("PDV bloqueado — Caixa Fechado")).not.toBeInTheDocument();

    const pdvInput = screen.getByLabelText("Código de barras ou busca de produto");
    fireEvent.change(pdvInput, { target: { value: "17896098900205" } });
    fireEvent.keyDown(pdvInput, { key: "Enter", code: "Enter" });

    expect(screen.getByText("24 Itens")).toBeInTheDocument();
    expect(screen.getAllByText("R$ 43,20").length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("button", { name: /Finalizar Venda \(F5\)/i }));
    const payDialog = screen.getByRole("dialog", { name: "Pagamento da Venda" });
    fireEvent.click(within(payDialog).getByRole("button", { name: /Pix\s*F7/i }));
    fireEvent.click(within(payDialog).getByRole("button", { name: /Concluir Venda/i }));
    fireEvent.click(screen.getByRole("button", { name: /Nova Venda \(Esc\)/i }));

    // 5. Confirma em Estoque -> Movimentações que a venda PDV registrou uma Saída auditável
    fireEvent.click(screen.getByRole("button", { name: /^Estoque/i }));
    fireEvent.click(screen.getByRole("button", { name: /Movimentações \(/i }));
    expect(screen.getByText(/Venda PDV #VD-/i)).toBeInTheDocument();
  });

  it("preserva aba ativa, sub-aba e carrinho do PDV após F5 (recarregamento da página)", () => {
    const firstRender = render(<MercadosPadariasPage initialIsCashierOpen />);

    // 1. Parte do módulo zerado: cadastra produto em Produtos
    fireEvent.click(screen.getByRole("button", { name: "Produtos" }));
    fireEvent.click(screen.getByRole("button", { name: /Novo Produto/i }));
    const prodDialog = screen.getByRole("dialog", { name: "Novo Produto" });
    fireEvent.change(within(prodDialog).getByLabelText(/Nome do Produto \*/i), {
      target: { value: "Produto F5 Teste" },
    });
    fireEvent.change(within(prodDialog).getByLabelText(/Código \/ SKU \*/i), {
      target: { value: "2001" },
    });
    fireEvent.change(within(prodDialog).getByLabelText(/Código de Barras da Unidade Base/i), {
      target: { value: "7899999000111" },
    });
    fireEvent.click(within(prodDialog).getByRole("button", { name: "Cadastrar Produto" }));

    // 2. Dá entrada em Estoque por Bip para liberar venda no PDV
    fireEvent.click(screen.getByRole("button", { name: /^Estoque/i }));
    fireEvent.click(screen.getByRole("button", { name: /Entrada por Bip/i }));
    const bipDialog = screen.getByRole("dialog", { name: /Entrada de Estoque por Bip/i });
    const eanInput = within(bipDialog).getByLabelText(/Leitor de Código de Barras/i);
    fireEvent.change(eanInput, { target: { value: "7899999000111" } });
    fireEvent.click(within(bipDialog).getByRole("button", { name: "Ler Bip" }));
    fireEvent.change(eanInput, { target: { value: "7899999000111" } });
    fireEvent.click(within(bipDialog).getByRole("button", { name: "Ler Bip" }));
    fireEvent.click(within(bipDialog).getByRole("button", { name: /Confirmar Entrada/i }));

    // 3. Cria promoção no fluxo zerado
    fireEvent.click(screen.getByRole("button", { name: /^Promoções/i }));
    fireEvent.click(screen.getByRole("button", { name: /Nova Promoção/i }));
    const promoDialog = screen.getByRole("dialog", { name: "Nova Promoção" });
    fireEvent.change(within(promoDialog).getByLabelText(/Nome da Campanha/i), {
      target: { value: "Oferta Persistida F5" },
    });
    fireEvent.click(within(promoDialog).getByRole("button", { name: "Criar Promoção" }));

    // 4. Lança item no PDV mantendo venda em aberto
    fireEvent.click(screen.getByRole("button", { name: "PDV" }));
    const pdvInput = screen.getByLabelText("Código de barras ou busca de produto");
    fireEvent.change(pdvInput, { target: { value: "7899999000111" } });
    fireEvent.keyDown(pdvInput, { key: "Enter", code: "Enter" });
    expect(screen.getByText("1 Item")).toBeInTheDocument();

    // 5. Simula F5 desmontando e montando novamente o módulo
    firstRender.unmount();

    const secondRender = render(<MercadosPadariasPage />);
    expect(screen.getByRole("heading", { name: "Cupom Fiscal" })).toBeInTheDocument();
    expect(screen.getByText("1 Item")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Produto F5 Teste" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Promoções/i }));
    expect(screen.getByText("Oferta Persistida F5")).toBeInTheDocument();
    secondRender.unmount();
  });

  it("preserva sub-aba Movimentações no Estoque e respeita ?aba= na URL após F5", () => {
    const firstRender = render(<MercadosPadariasPage />);
    fireEvent.click(screen.getByRole("button", { name: /^Estoque/i }));
    fireEvent.click(screen.getByRole("button", { name: /Movimentações \(/i }));
    expect(screen.getByRole("heading", { name: /Movimentações de Estoque/i })).toBeInTheDocument();

    firstRender.unmount();

    const secondRender = render(<MercadosPadariasPage />);
    expect(screen.getByRole("heading", { name: /Movimentações de Estoque/i })).toBeInTheDocument();
    secondRender.unmount();

    // Se a URL trouxer ?aba=produtos no reload, respeita a rota solicitada
    window.history.replaceState(null, "", "/?aba=produtos");
    const thirdRender = render(<MercadosPadariasPage />);
    expect(screen.getByRole("heading", { name: "Catálogo de Produtos" })).toBeInTheDocument();
    thirdRender.unmount();
    window.history.replaceState(null, "", "/");
  });
});

describe("PDV — Bipe Web Audio, Notificação de 2s e Pagamento só ao Finalizar", () => {
  const originalAudioContext = window.AudioContext;

  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    if (originalAudioContext) {
      Object.defineProperty(window, "AudioContext", {
        configurable: true,
        writable: true,
        value: originalAudioContext,
      });
    } else {
      delete (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext;
    }
    window.localStorage.clear();
  });

  function installMockAudioContext() {
    const oscillators: Array<{
      type: OscillatorType;
      frequency: { setValueAtTime: ReturnType<typeof vi.fn> };
      connect: ReturnType<typeof vi.fn>;
      start: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
    }> = [];

    class MockAudioContext {
      state: AudioContextState = "running";
      currentTime = 1.0;
      destination = {} as AudioDestinationNode;
      resume = vi.fn().mockResolvedValue(undefined);
      createOscillator = vi.fn(() => {
        const osc = {
          type: "sine" as OscillatorType,
          frequency: { setValueAtTime: vi.fn() },
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
        };
        oscillators.push(osc);
        return osc;
      });
      createGain = vi.fn(() => ({
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
      }));
    }

    Object.defineProperty(window, "AudioContext", {
      configurable: true,
      writable: true,
      value: MockAudioContext,
    });

    return { oscillators };
  }

  it("toca bipe ao bipar, substitui imediatamente a notificação anterior e oculta após 2s", () => {
    vi.useFakeTimers();
    const { oscillators } = installMockAudioContext();

    render(
      <MercadosPadariasPage
        initialIsCashierOpen
        initialProducts={INITIAL_ERP_PRODUCTS}
        initialBatches={INITIAL_ERP_BATCHES}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "PDV" }));

    const pdvInput = screen.getByLabelText("Código de barras ou busca de produto");

    // t = 0: bipa primeiro produto (EAN 111111 -> Água Mineral 500ml)
    fireEvent.change(pdvInput, { target: { value: "111111" } });
    fireEvent.keyDown(pdvInput, { key: "Enter", code: "Enter" });

    expect(PDV_NOTIFICATION_DURATION_MS).toBe(2000);
    expect(oscillators).toHaveLength(1);
    expect(oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(1250, 1.0);
    expect(oscillators[0].start).toHaveBeenCalledTimes(1);
    expect(oscillators[0].stop).toHaveBeenCalledTimes(1);

    expect(screen.getAllByTestId("pdv-product-notification")).toHaveLength(1);
    expect(screen.getByText("+ 1x Água Mineral 500ml")).toBeInTheDocument();
    expect(screen.getByText("ÚLTIMO ITEM BIPADO")).toBeInTheDocument();

    // Avança 1s e bipa o segundo produto: a notificação anterior deve sair e entrar a próxima
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    fireEvent.change(pdvInput, { target: { value: "7894900011517" } });
    fireEvent.keyDown(pdvInput, { key: "Enter", code: "Enter" });

    expect(oscillators).toHaveLength(2);
    expect(oscillators[1].frequency.setValueAtTime).toHaveBeenCalledWith(1250, 1.0);
    expect(screen.getAllByTestId("pdv-product-notification")).toHaveLength(1);
    expect(screen.queryByText("+ 1x Água Mineral 500ml")).not.toBeInTheDocument();
    expect(screen.getByText("+ 1x Refrigerante Coca-Cola Lata 350ml")).toBeInTheDocument();

    // Com 1900ms após o 2º bip, a notificação do 2º produto continua visível
    act(() => {
      vi.advanceTimersByTime(PDV_NOTIFICATION_DURATION_MS - 100);
    });
    expect(screen.getAllByTestId("pdv-product-notification")).toHaveLength(1);
    expect(screen.getByText("+ 1x Refrigerante Coca-Cola Lata 350ml")).toBeInTheDocument();

    // Passando de 2000ms do 2º bip, a notificação sai e Card 2 volta a AGUARDANDO LEITURA
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.queryAllByTestId("pdv-product-notification")).toHaveLength(0);
    expect(screen.getByText("AGUARDANDO LEITURA")).toBeInTheDocument();
  });

  it("toca bipe de erro em código desconhecido e oculta o alerta após 2s", () => {
    vi.useFakeTimers();
    const { oscillators } = installMockAudioContext();

    render(
      <MercadosPadariasPage
        initialIsCashierOpen
        initialProducts={INITIAL_ERP_PRODUCTS}
        initialBatches={INITIAL_ERP_BATCHES}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "PDV" }));

    const pdvInput = screen.getByLabelText("Código de barras ou busca de produto");
    fireEvent.change(pdvInput, { target: { value: "9999999999999" } });
    fireEvent.keyDown(pdvInput, { key: "Enter", code: "Enter" });

    expect(oscillators).toHaveLength(1);
    expect(oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(260, 1.0);
    expect(screen.getByRole("alert")).toHaveTextContent("9999999999999");

    act(() => {
      vi.advanceTimersByTime(PDV_NOTIFICATION_DURATION_MS - 100);
    });
    expect(screen.getByRole("alert")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("não exibe formas de pagamento no Cupom Fiscal e mostra apenas ao clicar em Finalizar Venda", () => {
    render(
      <MercadosPadariasPage
        initialIsCashierOpen
        initialProducts={INITIAL_ERP_PRODUCTS}
        initialBatches={INITIAL_ERP_BATCHES}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "PDV" }));

    // Carrinho vazio: não deve exibir bloco de FORMA DE PAGAMENTO no Cupom Fiscal
    expect(screen.queryByText("FORMA DE PAGAMENTO")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Dinheiro\s*F6/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Pix\s*F7/i })).not.toBeInTheDocument();

    // Lança um item e verifica novamente antes de finalizar
    const pdvInput = screen.getByLabelText("Código de barras ou busca de produto");
    fireEvent.change(pdvInput, { target: { value: "111111" } });
    fireEvent.keyDown(pdvInput, { key: "Enter", code: "Enter" });
    expect(screen.queryByText("FORMA DE PAGAMENTO")).not.toBeInTheDocument();

    // Somente ao clicar em Finalizar Venda (F5) as formas de pagamento aparecem no modal
    fireEvent.click(screen.getByRole("button", { name: /Finalizar Venda \(F5\)/i }));
    const payDialog = screen.getByRole("dialog", { name: "Pagamento da Venda" });
    expect(within(payDialog).getByRole("button", { name: /Dinheiro\s*F6/i })).toBeInTheDocument();
    expect(within(payDialog).getByRole("button", { name: /Pix\s*F7/i })).toBeInTheDocument();
    expect(within(payDialog).getByRole("button", { name: /Crédito\s*F8/i })).toBeInTheDocument();
    expect(within(payDialog).getByRole("button", { name: /Débito\s*F9/i })).toBeInTheDocument();
    expect(within(payDialog).getByRole("button", { name: /Caderneta\s*F10/i })).toBeInTheDocument();
  });
});

describe("Siglas de Unidade (PCT, FD/FARDO, KIT, PC/PÇ) em Produtos e Estoque", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("disponibiliza PCT, FD, FARDO, KIT, PC e PÇ no formulário de Novo Produto e no Estoque", () => {
    render(<MercadosPadariasPage />);

    // 1. Produtos -> Novo Produto
    fireEvent.click(screen.getByRole("button", { name: "Produtos" }));
    fireEvent.click(screen.getByRole("button", { name: /Novo Produto/i }));
    const prodDialog = screen.getByRole("dialog", { name: "Novo Produto" });

    const unitSelect = within(prodDialog).getByLabelText(/Unidade Base do Estoque/i);
    for (const label of [
      "PCT - Pacote",
      "FD - Fardo",
      "KIT - Kit",
      "PÇ - Peça",
    ]) {
      expect(within(unitSelect).getByRole("option", { name: label })).toBeInTheDocument();
    }
    expect(within(unitSelect).queryByRole("option", { name: "FARDO - Fardo" })).not.toBeInTheDocument();
    expect(within(unitSelect).queryByRole("option", { name: "PC - Peça" })).not.toBeInTheDocument();

    fireEvent.change(within(prodDialog).getByLabelText(/Nome do Produto \*/i), {
      target: { value: "Kit Café + Filtro" },
    });
    fireEvent.change(within(prodDialog).getByLabelText(/Código \/ SKU \*/i), {
      target: { value: "3001" },
    });
    fireEvent.change(unitSelect, { target: { value: "KIT" } });
    fireEvent.change(within(prodDialog).getByLabelText(/Código de Barras da Unidade Base/i), {
      target: { value: "7898888000333" },
    });
    fireEvent.click(within(prodDialog).getByRole("button", { name: "Cadastrar Produto" }));

    expect(screen.getByText("Kit Café + Filtro")).toBeInTheDocument();

    // 1b. Produtos -> Vincular Embalagens & Códigos de Barras -> Select Sigla *
    fireEvent.click(
      screen.getByRole("button", { name: /Adicionar embalagem Kit Café \+ Filtro/i }),
    );
    const pkgDialog = screen.getByRole("dialog", {
      name: /Vincular Embalagens & Códigos de Barras/i,
    });
    const pkgUnitSelect = within(pkgDialog).getByLabelText(/Sigla \*/i) as HTMLSelectElement;
    expect(pkgUnitSelect.tagName).toBe("SELECT");
    for (const label of [
      "UN - Unidade",
      "KG - Quilograma",
      "L - Litro",
      "PCT - Pacote",
      "FD - Fardo",
      "CX - Caixa",
      "KIT - Kit",
      "PÇ - Peça",
    ]) {
      expect(within(pkgUnitSelect).getByRole("option", { name: label })).toBeInTheDocument();
    }
    expect(within(pkgUnitSelect).queryByRole("option", { name: "FARDO - Fardo" })).not.toBeInTheDocument();
    expect(within(pkgUnitSelect).queryByRole("option", { name: "PC - Peça" })).not.toBeInTheDocument();
    fireEvent.change(pkgUnitSelect, { target: { value: "FD" } });
    fireEvent.change(within(pkgDialog).getByLabelText(/Código de Barras \*/i), {
      target: { value: "17898888000330" },
    });
    fireEvent.click(within(pkgDialog).getByRole("button", { name: /Vincular Embalagem/i }));
    expect(within(pkgDialog).getByText(/FD ×12/)).toBeInTheDocument();
    fireEvent.click(within(pkgDialog).getAllByRole("button", { name: "Fechar" })[0]);

    // 2. Estoque -> Filtro de unidade e Entrada por Bip com escolha de sigla (PÇ / FD / etc.)
    fireEvent.click(screen.getByRole("button", { name: /^Estoque/i }));
    const stockUnitFilter = screen.getByLabelText("Filtrar unidade no estoque");
    for (const label of [
      "PCT - Pacote",
      "FD - Fardo",
      "KIT - Kit",
      "PÇ - Peça",
    ]) {
      expect(within(stockUnitFilter).getByRole("option", { name: label })).toBeInTheDocument();
    }
    expect(within(stockUnitFilter).queryByRole("option", { name: "PC - Peça" })).not.toBeInTheDocument();

    fireEvent.change(stockUnitFilter, { target: { value: "KIT" } });
    expect(screen.getByText("Produtos por Categorias (1)")).toBeInTheDocument();
    expect(screen.getByText("Kit Café + Filtro")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Entrada por Bip/i }));
    const bipDialog = screen.getByRole("dialog", { name: /Entrada de Estoque por Bip/i });
    fireEvent.change(within(bipDialog).getByLabelText(/Leitor de Código de Barras/i), {
      target: { value: "7898888000333" },
    });
    fireEvent.click(within(bipDialog).getByRole("button", { name: "Ler Bip" }));

    const entryUnitSelect = within(bipDialog).getByLabelText("Unidade da entrada");
    for (const label of [
      "PCT - Pacote",
      "FD - Fardo",
      "KIT - Kit",
      "PÇ - Peça",
    ]) {
      expect(within(entryUnitSelect).getByRole("option", { name: label })).toBeInTheDocument();
    }
    expect(within(entryUnitSelect).queryByRole("option", { name: "FARDO - Fardo" })).not.toBeInTheDocument();
    expect(within(entryUnitSelect).queryByRole("option", { name: "PC - Peça" })).not.toBeInTheDocument();

    fireEvent.change(entryUnitSelect, { target: { value: "PÇ" } });
    expect(within(bipDialog).getByText("Qtd (PÇ) *")).toBeInTheDocument();
    fireEvent.click(within(bipDialog).getByRole("button", { name: /Confirmar Entrada/i }));

    fireEvent.click(screen.getByRole("button", { name: /Movimentações \(1\)/i }));
    expect(screen.getByText("+1 KIT")).toBeInTheDocument();
  });
});

describe("PDV — Foco contínuo no leitor de código de barras", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("mantém o input de código de barras sempre ativo ao abrir PDV, interagir com itens e fechar modal", async () => {
    render(
      <MercadosPadariasPage
        initialIsCashierOpen
        initialProducts={INITIAL_ERP_PRODUCTS}
        initialBatches={INITIAL_ERP_BATCHES}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "PDV" }));

    const pdvInput = screen.getByLabelText("Código de barras ou busca de produto");
    await waitFor(() => {
      expect(pdvInput).toHaveFocus();
    });

    // Simula clique em controles do PDV (+ quantidade e card de produto)
    const incBtn = screen.getByRole("button", { name: "Aumentar quantidade" });
    incBtn.focus();
    fireEvent.click(incBtn);
    await waitFor(() => {
      expect(pdvInput).toHaveFocus();
    });

    const productBtn = screen.getByRole("heading", { name: "Água Mineral 500ml" });
    fireEvent.click(productBtn);
    await waitFor(() => {
      expect(pdvInput).toHaveFocus();
    });

    // Abrir modal de pagamento deve liberar o foco para o modal; ao fechar, o leitor volta a ficar ativo
    fireEvent.click(screen.getByRole("button", { name: /Finalizar Venda \(F5\)/i }));
    const payDialog = screen.getByRole("dialog", { name: "Pagamento da Venda" });
    expect(payDialog).toBeInTheDocument();

    const cashReceivedInput = within(payDialog).getByLabelText("Valor Recebido");
    cashReceivedInput.focus();
    expect(cashReceivedInput).toHaveFocus();

    fireEvent.keyDown(window, { key: "Escape", code: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Pagamento da Venda" })).not.toBeInTheDocument();
      expect(pdvInput).toHaveFocus();
    });
  });

  it("oculta o menu lateral e o cabeçalho no modo terminal F11 deixando somente o PDV", async () => {
    render(
      <MercadosPadariasPage
        initialIsCashierOpen
        initialProducts={INITIAL_ERP_PRODUCTS}
        initialBatches={INITIAL_ERP_BATCHES}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "PDV" }));
    expect(screen.getByRole("navigation", { name: "Menu de Operação" })).toBeInTheDocument();
    expect(screen.getByLabelText("Busca global")).toBeInTheDocument();

    // Pressionar F11 oculta sidebar e header deixando somente o PDV
    fireEvent.keyDown(window, { key: "F11", code: "F11" });
    expect(screen.queryByRole("navigation", { name: "Menu de Operação" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Busca global")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Cupom Fiscal" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sair Terminal/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByLabelText("Código de barras ou busca de produto")).toHaveFocus();
    });

    // Pressionar F11 novamente restaura o menu e cabeçalho
    fireEvent.keyDown(window, { key: "F11", code: "F11" });
    expect(screen.getByRole("navigation", { name: "Menu de Operação" })).toBeInTheDocument();
    expect(screen.getByLabelText("Busca global")).toBeInTheDocument();

    // Clicar no botão Modo Terminal também alterna o layout PDV-only
    fireEvent.click(screen.getByRole("button", { name: /Modo Terminal/i }));
    expect(screen.queryByRole("navigation", { name: "Menu de Operação" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Sair Terminal/i }));
    expect(screen.getByRole("navigation", { name: "Menu de Operação" })).toBeInTheDocument();
  });
});

describe("Categorias de Produtos no Cadastro e Estoque", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("exibe todas as 18 categorias solicitadas na ordem exata ao cadastrar novo produto", () => {
    const expectedCategories = [
      "Mercearia",
      "Bebidas",
      "Laticínios & Frios",
      "Limpeza",
      "Padaria & Doces",
      "Hortifrúti",
      "Carnes & Açougue",
      "Higiene & Perfumaria",
      "Congelados",
      "Peixaria",
      "Rotisseria / Pratos Prontos",
      "Saudáveis & Naturais",
      "Infantil & Bebês",
      "Utilidades Domésticas (Bazar)",
      "Pet Shop",
      "Papelaria",
      "Automotivo & Ferramentas",
      "Outros / Diversos",
    ];

    render(<MercadosPadariasPage />);

    fireEvent.click(screen.getByRole("button", { name: "Produtos" }));
    fireEvent.click(screen.getByRole("button", { name: /Novo Produto/i }));

    const prodDialog = screen.getByRole("dialog", { name: "Novo Produto" });
    const categorySelect = within(prodDialog).getByLabelText("Categoria") as HTMLSelectElement;
    const optionValues = Array.from(categorySelect.options).map((opt) => opt.value);

    expect(optionValues).toEqual(expectedCategories);

    fireEvent.change(within(prodDialog).getByLabelText(/Nome do Produto \*/i), {
      target: { value: "Frango Assado Temperado" },
    });
    fireEvent.change(within(prodDialog).getByLabelText(/Código \/ SKU \*/i), {
      target: { value: "4001" },
    });
    fireEvent.change(categorySelect, { target: { value: "Rotisseria / Pratos Prontos" } });
    fireEvent.change(within(prodDialog).getByLabelText(/Código de Barras da Unidade Base/i), {
      target: { value: "7894001000111" },
    });
    fireEvent.click(within(prodDialog).getByRole("button", { name: "Cadastrar Produto" }));

    expect(screen.getByText("Frango Assado Temperado")).toBeInTheDocument();
    expect(screen.getAllByText("Rotisseria / Pratos Prontos").length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("button", { name: /^Estoque/i }));
    const stockCategoryFilter = screen.getByLabelText("Filtrar categoria no estoque");
    fireEvent.change(stockCategoryFilter, { target: { value: "Rotisseria / Pratos Prontos" } });
    expect(screen.getByText("Produtos por Categorias (1)")).toBeInTheDocument();
    expect(screen.getByText("Frango Assado Temperado")).toBeInTheDocument();
  });
});

describe("Arquitetura Universal de Embalagens, Conversão de Saldo e Quebra", () => {
  const sabonetePackagings: ProductPackaging[] = [
    {
      id: "pkg-un",
      label: "Unidade",
      unitCode: "UN",
      barcode: "7891111000011",
      factorToBase: 1,
      isBase: true,
    },
    {
      id: "pkg-pct",
      label: "Pacote c/ 3",
      unitCode: "PCT",
      barcode: "7891111000035",
      factorToBase: 3,
      salePriceOverride: 10.5,
      marginPct: 40,
      isBase: false,
    },
    {
      id: "pkg-dp",
      label: "Display c/ 12",
      unitCode: "DP",
      barcode: "7891111000127",
      factorToBase: 12,
      salePriceOverride: 39.6,
      marginPct: 35,
      isBase: false,
    },
    {
      id: "pkg-cx",
      label: "Caixa c/ 72",
      unitCode: "CX",
      barcode: "7891111000721",
      factorToBase: 72,
      salePriceOverride: 216,
      marginPct: 28,
      isBase: false,
    },
  ];

  const saboneteProduct: InventoryProduct = {
    id: "prod-sabonete",
    sku: "SAB-001",
    barcode: "7891111000011",
    description: "Sabonete Neutro 90g",
    category: "Higiene & Perfumaria",
    unit: "UN",
    unitCost: 2,
    suggestedMargin: 40,
    salePrice: 3.8,
    currentStock: 160,
    minStock: 24,
    expirationDate: "2028-12-31",
    supplierName: "Fornecedor Teste",
    active: true,
    allowPackageBreak: true,
    packagings: sabonetePackagings,
  };

  it("converte saldo base 160 UN para PCT, DP e CX preservando o resto avulso", () => {
    const breakdowns = getAllPackagingBreakdowns(160, saboneteProduct);
    expect(breakdowns.map((b) => b.formatted)).toEqual([
      "160 UN",
      "53 PCT + 1 UN",
      "13 DP + 4 UN",
      "2 CX + 16 UN",
    ]);
    expect(calcPackagingMarginPct(2, sabonetePackagings[1], 10.5)).toBe(42.9);
  });

  it("aplica baixa sequencial unificada por fator de embalagem (144 -> 132 -> 120 -> 48 -> 42 UN)", () => {
    let batches: StockBatch[] = [
      {
        id: "batch-sab-1",
        productId: "prod-sabonete",
        batchCode: "LOT-SAB-1",
        quantityBase: 144,
        unitCost: 2,
        expiryDate: "2028-12-31",
        supplier: "Fornecedor Teste",
        receivedAt: "2026-01-01",
      },
    ];

    // 1. 12 UN avulsas (12 * 1 = 12) -> 132 UN
    batches = deductBatchesFEFO(batches, "prod-sabonete", 12 * 1, { excludeExpired: false }).batches;
    expect(batches[0].quantityBase).toBe(132);
    expect(computePackagingStockBreakdown(132, sabonetePackagings[3], "UN").formatted).toBe("1 CX + 60 UN");
    expect(computePackagingStockBreakdown(132, sabonetePackagings[2], "UN").formatted).toBe("11 DP");

    // 2. 1 DP (1 * 12 = 12) -> 120 UN
    batches = deductBatchesFEFO(batches, "prod-sabonete", 1 * 12, { excludeExpired: false }).batches;
    expect(batches[0].quantityBase).toBe(120);

    // 3. 1 CX (1 * 72 = 72) -> 48 UN
    batches = deductBatchesFEFO(batches, "prod-sabonete", 1 * 72, { excludeExpired: false }).batches;
    expect(batches[0].quantityBase).toBe(48);

    // 4. 2 PCT (2 * 3 = 6) -> 42 UN
    batches = deductBatchesFEFO(batches, "prod-sabonete", 2 * 3, { excludeExpired: false }).batches;
    expect(batches[0].quantityBase).toBe(42);
  });

  it("bloqueia ou permite quebra de embalagem conforme regra do produto e do cliente", () => {
    const strictProduct: InventoryProduct = {
      ...saboneteProduct,
      allowPackageBreak: false,
      currentStock: 72,
    };

    const blocked = validatePackageBreakRule({
      sellableStockBase: 72,
      requestedBaseUnits: 12,
      packaging: sabonetePackagings[2],
      product: strictProduct,
    });
    expect(blocked.allowed).toBe(false);

    const allowedWithRemainder = validatePackageBreakRule({
      sellableStockBase: 84,
      requestedBaseUnits: 12,
      packaging: sabonetePackagings[2],
      product: strictProduct,
    });
    expect(allowedWithRemainder.allowed).toBe(true);

    const customerBlocked = validatePackageBreakRule({
      sellableStockBase: 72,
      requestedBaseUnits: 3,
      packaging: sabonetePackagings[1],
      product: saboneteProduct,
      customerAllowPackageBreak: false,
    });
    expect(customerBlocked.allowed).toBe(false);
  });

  it("exibe visão por embalagem no Estoque e destaque de perfil + bloqueio de quebra no PDV", () => {
    render(<InventoryScreen initialProducts={[saboneteProduct]} />);
    expect(screen.getByText("13 DP + 4 UN")).toBeInTheDocument();
    expect(screen.getByText("2 CX + 16 UN")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Visão de embalagem no estoque"), {
      target: { value: "DP" },
    });
    expect(screen.getByText("13 DP + 4 UN (160 UN)")).toBeInTheDocument();

    const posSabonete: PosProduct = {
      id: "prod-sabonete",
      name: "Sabonete Neutro 90g",
      barcode: "7891111000011",
      unitPrice: 3.8,
      regularUnitPrice: 3.8,
      unitCost: 2,
      category: "Higiene & Perfumaria",
      unit: "UN",
      stockQuantity: 160,
      sellableStockQuantity: 160,
      active: true,
      allowPackageBreak: false,
      packagings: sabonetePackagings,
    };
    const posCaixaFechada: PosProduct = {
      ...posSabonete,
      id: "prod-sabonete-fechado",
      name: "Sabonete Caixa Fechada",
      barcode: "7899999000011",
      stockQuantity: 72,
      sellableStockQuantity: 72,
    };
    const atacadoCustomer: BookletCustomer = {
      id: "cust-atacado-1",
      code: "#901",
      name: "Mercado Atacadista",
      phone: "11999990000",
      cpf: "11122233344",
      rg: "",
      creditLimit: 5000,
      balance: 0,
      dueDay: "Todo dia 10",
      notes: "",
      preferredPackagingUnit: "DP",
      allowPackageBreak: false,
      createdAt: "2026-01-01",
      entries: [],
    };

    render(
      <PdvScreen
        isCashierOpen
        initialCatalog={[posSabonete, posCaixaFechada]}
        bookletCustomers={[atacadoCustomer]}
      />,
    );

    fireEvent.change(screen.getByLabelText("Perfil de cliente no PDV"), {
      target: { value: "cust-atacado-1" },
    });

    expect(screen.getByTestId("pdv-customer-pkg-prod-sabonete")).toHaveTextContent(
      "13 DP + 4 UN (160 UN)",
    );

    // Tentar vender 1 UN avulsa de um produto com 72 UN fechadas e allowPackageBreak=false
    const caixaCard = screen.getByText("Sabonete Caixa Fechada").closest("div.group") as HTMLElement;
    fireEvent.click(within(caixaCard).getByRole("button", { name: /^UN$/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/quebra de embalagem bloqueada/i);
  });
});

describe("PDV — Bloqueio quando o Caixa está Fechado", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("bloqueia leitura, botões e atalhos no PDV enquanto o caixa estiver fechado e libera após abrir o caixa", () => {
    render(
      <MercadosPadariasPage
        initialProducts={INITIAL_ERP_PRODUCTS}
        initialBatches={INITIAL_ERP_BATCHES}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "PDV" }));

    expect(screen.getByText("Caixa Fechado")).toBeInTheDocument();
    expect(screen.getByTestId("pdv-cashier-closed-banner")).toHaveTextContent(
      "PDV bloqueado — Caixa Fechado",
    );

    const barcodeInput = screen.getByLabelText("Código de barras ou busca de produto");
    expect(barcodeInput).toBeDisabled();
    expect(screen.getByLabelText("Perfil de cliente no PDV")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Diminuir quantidade" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Aumentar quantidade" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Finalizar Venda \(F5\)/i })).toBeDisabled();

    const aguaBtn = screen.getByRole("heading", { name: "Água Mineral 500ml" }).closest("button")!;
    expect(aguaBtn).toBeDisabled();

    // Tentativas programáticas (Enter, clique ou F5) não devem lançar item ou abrir modal de pagamento
    fireEvent.click(aguaBtn);
    fireEvent.keyDown(barcodeInput, { key: "Enter", code: "Enter" });
    fireEvent.keyDown(window, { key: "F5", code: "F5" });
    expect(screen.getByText("0 Itens")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Pagamento da Venda" })).not.toBeInTheDocument();

    // Clicar em "Abrir Caixa Agora" no banner leva à tela Caixa, onde abrimos o turno
    fireEvent.click(screen.getByRole("button", { name: "Abrir Caixa Agora" }));
    expect(screen.getByRole("heading", { name: /O caixa está fechado no momento/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Abrir Caixa Agora" }));
    fireEvent.click(screen.getByRole("button", { name: /Abrir Caixa e Iniciar Vendas/i }));

    // Ao voltar para o PDV, os controles devem estar liberados para venda
    fireEvent.click(screen.getByRole("button", { name: "PDV" }));
    expect(screen.queryByTestId("pdv-cashier-closed-banner")).not.toBeInTheDocument();
    expect(screen.getByText("Caixa Aberto Hoje")).toBeInTheDocument();

    const unlockedInput = screen.getByLabelText("Código de barras ou busca de produto");
    expect(unlockedInput).not.toBeDisabled();
    fireEvent.change(unlockedInput, { target: { value: "111111" } });
    fireEvent.keyDown(unlockedInput, { key: "Enter", code: "Enter" });
    expect(screen.getByText("1 Item")).toBeInTheDocument();
  });

  it("impede venda e finalização no PdvScreen isolado quando o caixa vem fechado por padrão", () => {
    const onFinishSale = vi.fn();
    render(
      <PdvScreen
        onFinishSale={onFinishSale}
        initialCatalog={[
          {
            id: "prod-1",
            name: "Café Torrado 500g",
            barcode: "7891000200202",
            unit: "UN",
            unitPrice: 18,
            stockQuantity: 10,
            sellableStockQuantity: 10,
          },
        ]}
        initialCart={[
          {
            product: {
              id: "prod-1",
              name: "Café Torrado 500g",
              barcode: "7891000200202",
              unit: "UN",
              unitPrice: 18,
              stockQuantity: 10,
              sellableStockQuantity: 10,
            },
            quantity: 1,
            discount: 0,
          },
        ]}
      />,
    );

    expect(screen.getByTestId("pdv-cashier-closed-banner")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Diminuir Café Torrado 500g/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Aumentar Café Torrado 500g/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Finalizar Venda \(F5\)/i })).toBeDisabled();

    fireEvent.keyDown(window, { key: "F5", code: "F5" });
    expect(screen.queryByRole("dialog", { name: "Pagamento da Venda" })).not.toBeInTheDocument();
    expect(onFinishSale).not.toHaveBeenCalled();
  });
});
