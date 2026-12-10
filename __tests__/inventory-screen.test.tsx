import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import MercadosPadariasPage from "@/app/modulos/mercados-padarias/page";
import InventoryScreen from "@/app/modulos/mercados-padarias/inventory-screen";
import {
  calculateSalePrice,
  computeInventoryMetrics,
  generateEan13,
  getExpirationStatus,
} from "@/lib/market-inventory";
import { type ErpStockMovement } from "@/lib/market-erp-flow";

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => <img {...props} alt={String(props.alt ?? "")} />,
}));

describe("InventoryScreen & market-inventory helpers", () => {
  it("opens Produtos and Estoque screens from the Mercados e Padarias module sidebar", () => {
    render(<MercadosPadariasPage />);

    fireEvent.click(screen.getByRole("button", { name: "Produtos" }));
    expect(screen.getByRole("heading", { name: "Catálogo de Produtos" })).toBeVisible();
    expect(screen.getByRole("button", { name: /Novo Produto/i })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: /^Estoque/i }));
    expect(screen.getByRole("heading", { name: "Gestão de Estoque" })).toBeVisible();
    expect(screen.getByRole("button", { name: /Entrada por Bip/i })).toBeVisible();
  });

  it("generates a valid 13-digit EAN-13 barcode and calculates sale price from cost and margin", () => {
    const ean = generateEan13();
    expect(ean).toMatch(/^\d{13}$/);
    expect(calculateSalePrice(5, 35)).toBe(6.75);
  });

  it("renders an empty inventory state by default ready for backend data", () => {
    render(<InventoryScreen />);

    expect(screen.getByRole("heading", { name: "Gestão de Estoque" })).toBeInTheDocument();
    expect(screen.getByText("Produtos por Categorias (0)")).toBeInTheDocument();
    expect(screen.getByText("Nenhum produto cadastrado no estoque.")).toBeInTheDocument();
  });

  it("performs barcode entry and manual FEFO exit updating stock, cost and movements", () => {
    const onSaveProduct = vi.fn();
    const onMoveStock = vi.fn();

    render(
      <InventoryScreen
        initialProducts={[
          {
            id: "prod-1",
            code: "1001",
            barcode: "7891000100103",
            description: "Café Torrado e Moído",
            category: "Mercearia",
            unit: "UN",
            unitCost: 5,
            suggestedMargin: 35,
            salePrice: 7.69,
            currentStock: 20,
            minStock: 25,
            expirationDate: "29/01/2027",
            supplierName: "JDE Brasil",
            active: true,
          },
        ]}
        onSaveProduct={onSaveProduct}
        onMoveStock={onMoveStock}
      />,
    );

    expect(screen.getByText("Café Torrado e Moído")).toBeInTheDocument();
    expect(screen.getByText("Baixo")).toBeInTheDocument();

    // Abrir Entrada por Bip
    fireEvent.click(screen.getByRole("button", { name: /Entrada por Bip/i }));
    const bipDialog = screen.getByRole("dialog", {
      name: /Entrada de Estoque por Bip/i,
    });

    fireEvent.change(within(bipDialog).getByLabelText(/Leitor de Código de Barras/i), {
      target: { value: "7891000100103" },
    });
    fireEvent.click(within(bipDialog).getByRole("button", { name: "Ler Bip" }));
    fireEvent.click(within(bipDialog).getByRole("button", { name: /Confirmar Entrada/i }));

    expect(onSaveProduct).toHaveBeenCalledTimes(1);
    expect(screen.getByText("21 UN")).toBeInTheDocument();

    // Realizar Saída / Baixa Manual
    fireEvent.click(
      screen.getByRole("button", { name: /Registrar saída ou perda Café Torrado e Moído/i }),
    );
    const adjDialog = screen.getByRole("dialog", { name: "Baixa ou Ajuste de Estoque" });
    fireEvent.change(within(adjDialog).getByLabelText(/Motivo/i), {
      target: { value: "Avaria na gôndola" },
    });
    fireEvent.click(within(adjDialog).getByRole("button", { name: "Confirmar Movimentação" }));
    expect(onMoveStock).toHaveBeenCalledTimes(1);
  });

  it("computes expiration statuses and inventory metrics accurately", () => {
    const refDate = new Date(2026, 11, 9); // 09/12/2026
    expect(getExpirationStatus("19/12/2026", refDate)).toMatchObject({
      status: "expiring-soon",
      label: "Vence em 10d",
    });
    expect(getExpirationStatus("01/12/2026", refDate)).toMatchObject({
      status: "expired",
      label: "Vencido !",
    });

    const metrics = computeInventoryMetrics(
      [
        {
          id: "1",
          barcode: "7891000100103",
          description: "Item 1",
          category: "Mercearia",
          unit: "UN",
          unitCost: 5,
          suggestedMargin: 35,
          salePrice: 6.75,
          currentStock: 4,
          minStock: 10,
          expirationDate: "19/12/2026",
          supplierName: "Fornecedor A",
        },
        {
          id: "2",
          barcode: "7891000100104",
          description: "Item 2",
          category: "Bebidas",
          unit: "UN",
          unitCost: 7,
          suggestedMargin: 30,
          salePrice: 9.1,
          currentStock: 20,
          minStock: 10,
          expirationDate: "01/12/2026",
          supplierName: "Fornecedor B",
        },
      ],
      refDate,
    );

    expect(metrics).toEqual({
      totalItems: 2,
      lowStockCount: 1,
      expiringSoonCount: 1,
      expiredCount: 1,
    });
  });

  it("limita Movimentações de Estoque em 6 linhas por página com barra de rolagem vertical e botão Próximo (sem Outras Movimentações)", () => {
    const sampleMovements: ErpStockMovement[] = Array.from({ length: 10 }, (_, idx) => {
      const n = idx + 1;
      const isExit = n % 3 === 0;
      return {
        id: `mov-${n}`,
        productId: `prod-${n}`,
        productName: `Produto Movimentado ${String(n).padStart(2, "0")}`,
        type: isExit ? "SAIDA" : "ENTRADA",
        packagingLabel: "Unidade",
        unitCode: "UN",
        factorToBase: 1,
        rawQuantity: n * 2,
        baseQuantityDelta: isExit ? -(n * 2) : n * 2,
        baseUnit: "UN",
        unitCost: 5 + idx,
        totalCost: (5 + idx) * n * 2,
        supplier: "Fornecedor Padrão",
        batchCode: `L-${n}`,
        reason: isExit ? `Venda PDV #0${n}` : `Entrada por bip #0${n}`,
        operator: "Carlos Mendes",
        createdAt: `2026-12-09T10:${String(n).padStart(2, "0")}:00`,
      };
    });

    render(<InventoryScreen activeTab="movimentacoes" movements={sampleMovements} />);

    // Garante que o painel lateral "Outras Movimentações" foi removido
    expect(screen.queryByText("Outras Movimentações")).not.toBeInTheDocument();

    // Contêiner possui rolagem vertical
    const scrollContainer = screen.getByTestId("inventory-movements-scroll");
    expect(scrollContainer).toHaveClass("overflow-y-auto");

    // Página 1 exibe estritamente 6 linhas na tabela principal
    const table = screen.getByRole("table");
    const tbody = table.querySelector("tbody")!;
    expect(within(tbody).getAllByRole("row")).toHaveLength(6);
    expect(within(tbody).getByText("Produto Movimentado 01")).toBeInTheDocument();
    expect(within(tbody).getByText("Produto Movimentado 06")).toBeInTheDocument();
    expect(within(tbody).queryByText("Produto Movimentado 07")).not.toBeInTheDocument();
    expect(screen.getByText(/Página 1 de 2/i)).toBeInTheDocument();

    // Clicar no botão Próximo vai para a Página 2 com as 4 linhas restantes
    fireEvent.click(screen.getByRole("button", { name: "Próximo" }));
    expect(within(tbody).getAllByRole("row")).toHaveLength(4);
    expect(within(tbody).getByText("Produto Movimentado 07")).toBeInTheDocument();
    expect(within(tbody).getByText("Produto Movimentado 10")).toBeInTheDocument();
    expect(within(tbody).queryByText("Produto Movimentado 01")).not.toBeInTheDocument();
    expect(screen.getByText(/Página 2 de 2/i)).toBeInTheDocument();

    // Clicar em Anterior volta para a Página 1
    fireEvent.click(screen.getByRole("button", { name: "Anterior" }));
    expect(screen.getByText(/Página 1 de 2/i)).toBeInTheDocument();
    expect(within(tbody).getAllByRole("row")).toHaveLength(6);
    expect(within(tbody).getByText("Produto Movimentado 01")).toBeInTheDocument();
  });

  it("limita Produtos no Estoque em 6 linhas por página com barra de rolagem vertical e botão Próximo", () => {
    const sampleProducts = Array.from({ length: 10 }, (_, idx) => {
      const n = idx + 1;
      return {
        id: `prod-pag-${n}`,
        code: `${1000 + n}`,
        barcode: `7891000100${String(n).padStart(3, "0")}`,
        description: `Produto Estoque ${String(n).padStart(2, "0")}`,
        category: "Mercearia",
        unit: "UN" as const,
        unitCost: 4 + idx,
        suggestedMargin: 30,
        salePrice: 6 + idx,
        currentStock: 10 + n,
        minStock: 5,
        expirationDate: "20/12/2027",
        supplierName: "Fornecedor Teste",
        active: true,
      };
    });

    render(<InventoryScreen initialProducts={sampleProducts} />);

    const scrollContainer = screen.getByTestId("inventory-products-scroll");
    expect(scrollContainer).toHaveClass("overflow-y-auto");

    const table = screen.getByRole("table");
    const tbody = table.querySelector("tbody")!;
    expect(within(tbody).getAllByRole("row")).toHaveLength(6);
    expect(within(tbody).getByText("Produto Estoque 01")).toBeInTheDocument();
    expect(within(tbody).getByText("Produto Estoque 06")).toBeInTheDocument();
    expect(within(tbody).queryByText("Produto Estoque 07")).not.toBeInTheDocument();
    expect(screen.getByText(/Página 1 de 2/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Próximo" }));
    expect(within(tbody).getAllByRole("row")).toHaveLength(4);
    expect(within(tbody).getByText("Produto Estoque 07")).toBeInTheDocument();
    expect(within(tbody).getByText("Produto Estoque 10")).toBeInTheDocument();
    expect(within(tbody).queryByText("Produto Estoque 01")).not.toBeInTheDocument();
    expect(screen.getByText(/Página 2 de 2/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Anterior" }));
    expect(screen.getByText(/Página 1 de 2/i)).toBeInTheDocument();
    expect(within(tbody).getAllByRole("row")).toHaveLength(6);
    expect(within(tbody).getByText("Produto Estoque 01")).toBeInTheDocument();
  });
});
