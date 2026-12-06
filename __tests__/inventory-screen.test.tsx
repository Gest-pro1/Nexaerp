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
});
