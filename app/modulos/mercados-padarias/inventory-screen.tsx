"use client";

import { Fragment, useMemo, useState } from "react";
import {
  ArrowDownTrayIcon,
  ArrowsRightLeftIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ExclamationTriangleIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  ViewColumnsIcon,
} from "@heroicons/react/24/outline";
import {
  EMPTY_INVENTORY_PRODUCTS,
  EMPTY_INVENTORY_SUPPLIERS,
  INVENTORY_CATEGORIES,
  INVENTORY_UNITS,
  type InventoryProduct,
  type InventorySupplier,
  type StockMovementRecord,
} from "@/lib/market-inventory";
import {
  computePackagingStockBreakdown,
  computeStockAlerts,
  ensureProductPackagings,
  formatIsoDateToBr,
  getAllPackagingBreakdowns,
  getBatchExpiryStatus,
  getProductSellableStock,
  getProductTotalStock,
  sortBatchesFEFO,
  toIsoDate,
  type ErpStockMovement,
  type StockBatch,
} from "@/lib/market-erp-flow";
import {
  BarcodeEntryModal,
  StockAdjustModal,
  type BarcodeEntryConfirmItem,
  type StockAdjustConfirmPayload,
} from "./inventory-modals";

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function formatCurrency(value: number): string {
  return brlFormatter.format(value);
}

function formatDateTimeBr(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export interface InventoryScreenProps {
  initialProducts?: InventoryProduct[];
  products?: InventoryProduct[];
  batches?: StockBatch[];
  movements?: ErpStockMovement[];
  initialSuppliers?: InventorySupplier[];
  suppliers?: InventorySupplier[];
  operatorName?: string;
  referenceDate?: Date;
  activeTab?: "produtos" | "movimentacoes";
  onActiveTabChange?: (tab: "produtos" | "movimentacoes") => void;
  initialOpenBarcodeEntry?: boolean;
  onConfirmBarcodeEntries?: (items: BarcodeEntryConfirmItem[]) => void;
  onConfirmStockAdjust?: (payload: StockAdjustConfirmPayload) => void;
  onRequestLinkUnknownBarcode?: (barcode: string) => void;
  onRequestCreateProductUnknownBarcode?: (barcode: string) => void;
  // Props legados mantidos por compatibilidade de interface
  onSaveProduct?: (product: InventoryProduct, isEdit: boolean) => void;
  onDeleteProduct?: (productId: string) => void;
  onMoveStock?: (updatedProduct: InventoryProduct, movement: StockMovementRecord) => void;
  onSaveSupplier?: (supplier: InventorySupplier, isEdit: boolean) => void;
}

const PRODUCTS_PER_PAGE = 6;
const MOVEMENTS_PER_PAGE = 6;

export default function InventoryScreen({
  initialProducts = EMPTY_INVENTORY_PRODUCTS,
  products: controlledProducts,
  batches: controlledBatches,
  movements: controlledMovements,
  initialSuppliers = EMPTY_INVENTORY_SUPPLIERS,
  suppliers: controlledSuppliers,
  operatorName = "Carlos Mendes",
  referenceDate,
  activeTab: controlledActiveTab,
  onActiveTabChange,
  initialOpenBarcodeEntry = false,
  onConfirmBarcodeEntries,
  onConfirmStockAdjust,
  onRequestLinkUnknownBarcode,
  onRequestCreateProductUnknownBarcode,
  onSaveProduct,
  onMoveStock,
}: InventoryScreenProps) {
  const [localProducts, setLocalProducts] = useState<InventoryProduct[]>(initialProducts);
  const products = controlledProducts ?? localProducts;
  const suppliers = controlledSuppliers ?? initialSuppliers;

  // Fallback local de lotes/movimentações quando usado isoladamente em testes
  const [localBatches, setLocalBatches] = useState<StockBatch[]>(() =>
    initialProducts
      .filter((p) => p.currentStock > 0)
      .map((p, idx) => ({
        id: `bat-local-${idx + 1}`,
        productId: p.id,
        batchCode: `L-${p.code || idx + 1}`,
        expiryDate: toIsoDate(p.expirationDate),
        quantityBase: p.currentStock,
        unitCost: p.unitCost,
        salePriceAtEntry: p.salePrice,
        supplier: p.supplierName || "Fornecedor Padrão",
        receivedAt: new Date().toISOString(),
      })),
  );
  const [localMovements, setLocalMovements] = useState<ErpStockMovement[]>([]);

  const batches = controlledBatches ?? localBatches;
  const movements = controlledMovements ?? localMovements;

  const [localActiveTab, setLocalActiveTab] = useState<"produtos" | "movimentacoes">("produtos");
  const activeTab = controlledActiveTab ?? localActiveTab;
  const setActiveTab = (tab: "produtos" | "movimentacoes") => {
    if (!controlledActiveTab) setLocalActiveTab(tab);
    onActiveTabChange?.(tab);
  };
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [selectedUnit, setSelectedUnit] = useState("ALL");
  const [packagingViewUnit, setPackagingViewUnit] = useState("BASE");
  const [expandedProductIds, setExpandedProductIds] = useState<string[]>([]);
  const [prodPage, setProdPage] = useState(1);
  const [movPage, setMovPage] = useState(1);

  const [isBarcodeModalOpen, setIsBarcodeModalOpen] = useState(initialOpenBarcodeEntry);
  const [adjustModalState, setAdjustModalState] = useState<{
    open: boolean;
    productId: string;
    mode: "SAIDA" | "AJUSTE";
  }>({ open: false, productId: "", mode: "SAIDA" });

  const refDate = useMemo(() => referenceDate ?? new Date(), [referenceDate]);

  const alerts = useMemo(
    () => computeStockAlerts(products, batches, refDate),
    [batches, products, refDate],
  );

  const categories = useMemo(() => {
    const set = new Set<string>(INVENTORY_CATEGORIES);
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set);
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== "ALL" && p.category !== selectedCategory) return false;
      if (selectedUnit !== "ALL" && p.unit !== selectedUnit) return false;
      if (!q) return true;
      const pkgs = ensureProductPackagings(p);
      const prodBatches = batches.filter((b) => b.productId === p.id && b.quantityBase > 0);
      return (
        p.description.toLowerCase().includes(q) ||
        (p.code ?? "").toLowerCase().includes(q) ||
        p.supplierName.toLowerCase().includes(q) ||
        pkgs.some((pkg) => pkg.barcode.toLowerCase().includes(q)) ||
        prodBatches.some(
          (b) =>
            b.batchCode.toLowerCase().includes(q) ||
            b.supplier.toLowerCase().includes(q),
        )
      );
    });
  }, [batches, products, searchQuery, selectedCategory, selectedUnit]);

  const totalProdPages = Math.max(1, Math.ceil(filteredProducts.length / PRODUCTS_PER_PAGE));
  const safeProdPage = Math.min(prodPage, totalProdPages);
  const paginatedProducts = filteredProducts.slice(
    (safeProdPage - 1) * PRODUCTS_PER_PAGE,
    safeProdPage * PRODUCTS_PER_PAGE,
  );

  const filteredMovements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return movements.filter((m) => {
      if (!q) return true;
      return (
        m.productName.toLowerCase().includes(q) ||
        m.supplier.toLowerCase().includes(q) ||
        m.batchCode.toLowerCase().includes(q) ||
        m.reason.toLowerCase().includes(q)
      );
    });
  }, [movements, searchQuery]);

  const totalMovPages = Math.max(1, Math.ceil(filteredMovements.length / MOVEMENTS_PER_PAGE));
  const safeMovPage = Math.min(movPage, totalMovPages);
  const paginatedMovements = filteredMovements.slice(
    (safeMovPage - 1) * MOVEMENTS_PER_PAGE,
    safeMovPage * MOVEMENTS_PER_PAGE,
  );

  const toggleExpand = (productId: string) => {
    setExpandedProductIds((curr) =>
      curr.includes(productId) ? curr.filter((id) => id !== productId) : [...curr, productId],
    );
  };

  const renderPaginationFooter = (
    currentPage: number,
    totalPagesCount: number,
    visibleCount: number,
    totalCount: number,
    onChangePage: (nextPage: number) => void,
  ) => (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3 text-[11px] text-slate-500">
      <span>
        Página {currentPage} de {totalPagesCount} • Exibindo {visibleCount} de {totalCount}
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={currentPage <= 1}
          onClick={() => onChangePage(Math.max(1, currentPage - 1))}
          className="h-7 rounded border border-slate-200 px-3 font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Anterior
        </button>
        <button
          type="button"
          disabled={currentPage >= totalPagesCount}
          onClick={() => onChangePage(Math.min(totalPagesCount, currentPage + 1))}
          className="h-7 rounded bg-[#203f9f] px-3 font-semibold text-white transition-colors hover:bg-[#153488] disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
        >
          Próximo
        </button>
      </div>
    </div>
  );

  const handleLocalBarcodeConfirm = (items: BarcodeEntryConfirmItem[]) => {
    if (onConfirmBarcodeEntries) {
      onConfirmBarcodeEntries(items);
      return;
    }

    const newBatches: StockBatch[] = [];
    const newMovs: ErpStockMovement[] = [];
    let nextProds = [...products];

    for (const item of items) {
      const target = nextProds.find((p) => p.id === item.productId);
      if (!target) continue;
      const nowIso = new Date().toISOString();
      newBatches.push({
        id: `bat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: item.productId,
        batchCode: item.batchCode,
        expiryDate: item.expiryDate,
        quantityBase: item.baseQuantity,
        unitCost: item.unitCost,
        salePriceAtEntry: item.salePriceUnit,
        supplier: item.supplier,
        entryBarcode: item.packaging.barcode,
        entryPackagingLabel: item.packaging.label,
        receivedAt: nowIso,
      });
      newMovs.push({
        id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: item.productId,
        productName: target.description,
        type: "ENTRADA",
        packagingLabel: item.packaging.label,
        unitCode: item.packaging.unitCode,
        factorToBase: item.packaging.factorToBase,
        rawQuantity: item.rawQuantity,
        baseQuantityDelta: item.baseQuantity,
        baseUnit: target.unit,
        unitCost: item.unitCost,
        salePriceAtEntry: item.salePriceUnit,
        totalCost: Number((item.baseQuantity * item.unitCost).toFixed(2)),
        supplier: item.supplier,
        batchCode: item.batchCode,
        reason: item.note,
        operator: operatorName,
        createdAt: nowIso,
      });
      const updatedProd: InventoryProduct = {
        ...target,
        currentStock: target.currentStock + item.baseQuantity,
        unitCost: item.unitCost,
        salePrice: item.salePriceUnit,
        suggestedMargin: item.netMarginPct,
      };
      nextProds = nextProds.map((p) => (p.id === updatedProd.id ? updatedProd : p));
      onSaveProduct?.(updatedProd, true);
    }

    setLocalBatches((curr) => [...curr, ...newBatches]);
    setLocalMovements((curr) => [...newMovs, ...curr]);
    if (!controlledProducts) setLocalProducts(nextProds);
  };

  const handleLocalAdjustConfirm = (payload: StockAdjustConfirmPayload) => {
    if (onConfirmStockAdjust) {
      onConfirmStockAdjust(payload);
      return;
    }

    const target = products.find((p) => p.id === payload.productId);
    if (!target) return;
    const prevStock = getProductTotalStock(target.id, batches);
    const nextStock =
      payload.mode === "SAIDA"
        ? Math.max(0, prevStock - payload.quantity)
        : Math.max(0, payload.quantity);
    const delta = nextStock - prevStock;
    const updatedProd = { ...target, currentStock: nextStock };
    if (!controlledProducts) {
      setLocalProducts((curr) => curr.map((p) => (p.id === target.id ? updatedProd : p)));
    }
    onMoveStock?.(updatedProd, {
      id: `mov-${Date.now()}`,
      productId: target.id,
      productName: target.description,
      type: payload.mode === "SAIDA" ? "exit" : "adjustment",
      quantity: Math.abs(delta),
      unitCost: target.unitCost,
      reason: payload.reason,
      createdAt: new Date().toISOString(),
      previousStock: prevStock,
      newStock: nextStock,
    });
  };

  return (
    <div className="mx-auto max-w-[1280px] space-y-4">
      {/* Sub-header */}
      <div className="-mx-5 -mt-5 mb-2 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4 lg:-mx-6 lg:-mt-6">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight text-[#203f9f]">
            Gestão de Estoque
          </h1>
          <p className="text-[11px] text-slate-500">
            Controle por lotes (FEFO), entrada rápida por bip com markup divisor e histórico de movimentações.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={products.length === 0}
            onClick={() =>
              setAdjustModalState({
                open: true,
                productId: products[0]?.id ?? "",
                mode: "SAIDA",
              })
            }
            className="inline-flex h-[36px] items-center gap-1.5 rounded-[8px] border border-slate-300 bg-white px-3.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ArrowsRightLeftIcon className="h-4 w-4" />
            <span>Baixa / Ajuste</span>
          </button>

          <button
            type="button"
            onClick={() => setIsBarcodeModalOpen(true)}
            className="inline-flex h-[36px] items-center gap-1.5 rounded-[8px] bg-[#203f9f] px-4 text-[12px] font-semibold text-white shadow-xs hover:bg-[#153488]"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Entrada por Bip</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <article className="rounded-[10px] border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <span className="text-[11px] font-semibold text-slate-500">Itens Cadastrados</span>
          <p className="mt-1 text-[24px] font-bold text-[#203f9f]">{products.length}</p>
        </article>

        <article className="rounded-[10px] border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <span className="text-[11px] font-semibold text-slate-500">Estoque Baixo</span>
          <p className="mt-1 text-[24px] font-bold text-amber-600">
            {alerts.lowStockProducts.length}
          </p>
        </article>

        <article className="rounded-[10px] border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <span className="text-[11px] font-semibold text-slate-500">Validade Próxima</span>
          <p className="mt-1 text-[24px] font-bold text-[#ff8d28]">
            {alerts.nearExpiryProductCount}
          </p>
          <span className="text-[10px] text-slate-400">Vencendo em até 30 dias</span>
        </article>

        <article className="rounded-[10px] border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <span className="text-[11px] font-semibold text-slate-500">Produtos Vencidos</span>
          <p className="mt-1 text-[24px] font-bold text-rose-600">
            {alerts.expiredProductCount}
          </p>
          <span className="text-[10px] font-medium text-rose-500">
            {alerts.expiredProductCount > 0 ? "Remover do balcão" : "Nenhum item vencido"}
          </span>
        </article>
      </section>

      {/* Filtros + Sub-abas */}
      <section className="flex flex-col gap-3 rounded-[10px] border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setMovPage(1);
              }}
              placeholder="Buscar produto, fornecedor, lote, SKU ou EAN..."
              aria-label="Buscar no estoque"
              className="h-[36px] w-full rounded-[8px] border border-slate-200 bg-slate-50 pl-9 pr-3 text-[12px] text-slate-800 focus:border-[#203f9f] focus:bg-white focus:outline-none"
            />
          </div>

          {activeTab === "produtos" && (
            <>
              <select
                aria-label="Filtrar categoria no estoque"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="h-[36px] rounded-[8px] border border-slate-200 bg-white px-3 text-[12px] font-medium text-slate-700"
              >
                <option value="ALL">Todas as Categorias</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar unidade no estoque"
                value={selectedUnit}
                onChange={(e) => setSelectedUnit(e.target.value)}
                className="h-[36px] rounded-[8px] border border-slate-200 bg-white px-3 text-[12px] font-medium text-slate-700"
              >
                <option value="ALL">Todas as Unidades</option>
                {INVENTORY_UNITS.map((unitOption) => (
                  <option key={unitOption.value} value={unitOption.value}>
                    {unitOption.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Visão de embalagem no estoque"
                value={packagingViewUnit}
                onChange={(e) => setPackagingViewUnit(e.target.value)}
                className="h-[36px] rounded-[8px] border border-[#203f9f]/30 bg-blue-50/40 px-3 text-[12px] font-semibold text-[#203f9f]"
              >
                <option value="BASE">Visão: Unidade Base</option>
                {INVENTORY_UNITS.map((unitOption) => (
                  <option key={unitOption.value} value={unitOption.value}>
                    Visão: {unitOption.label}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>

        <div className="inline-flex rounded-[8px] border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setActiveTab("produtos")}
            className={`h-[28px] rounded-[6px] px-3 text-[12px] font-semibold transition-colors ${
              activeTab === "produtos" ? "bg-white text-[#203f9f] shadow-2xs" : "text-slate-600"
            }`}
          >
            Produtos
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("movimentacoes")}
            className={`h-[28px] rounded-[6px] px-3 text-[12px] font-semibold transition-colors ${
              activeTab === "movimentacoes"
                ? "bg-white text-[#203f9f] shadow-2xs"
                : "text-slate-600"
            }`}
          >
            Movimentações ({movements.length})
          </button>
        </div>
      </section>

      {/* Aba Produtos (Lotes FEFO) */}
      {activeTab === "produtos" ? (
        <section className="overflow-hidden rounded-[10px] border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
            <h2 className="text-[14px] font-bold text-slate-800">
              Produtos por Categorias ({filteredProducts.length})
            </h2>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-400">
                Expanda a linha para visualizar lotes e validades (FEFO)
              </span>
              <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                Máx. {PRODUCTS_PER_PAGE} linhas por página
              </span>
            </div>
          </div>

          <div
            data-testid="inventory-products-scroll"
            className="max-h-[380px] overflow-x-auto overflow-y-auto"
          >
            <table className="w-full min-w-[880px] border-collapse text-left">
              <thead className="sticky top-0 z-10 bg-[#f8fafc]">
                <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-600">
                  <th className="w-10 px-3 py-2.5" aria-label="Expandir" />
                  <th className="px-3 py-2.5">Produto / Código</th>
                  <th className="px-3 py-2.5">Categoria</th>
                  <th className="px-3 py-2.5">Custo Médio</th>
                  <th className="px-3 py-2.5">Saldo Total</th>
                  <th className="px-3 py-2.5">Próx. Validade (FEFO)</th>
                  <th className="px-4 py-2.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[12px]">
                {paginatedProducts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-[12px] text-slate-400">
                      Nenhum produto cadastrado no estoque.
                    </td>
                  </tr>
                ) : (
                  paginatedProducts.map((product) => {
                    const isExpanded = expandedProductIds.includes(product.id);
                    const prodBatches = sortBatchesFEFO(
                      batches.filter((b) => b.productId === product.id && b.quantityBase > 0),
                    );
                    const totalStock = getProductTotalStock(product.id, batches);
                    const sellableStock = getProductSellableStock(product.id, batches, refDate);
                    const isLow = product.minStock > 0 && sellableStock <= product.minStock;
                    const earliestDated = prodBatches.find((b) => Boolean(toIsoDate(b.expiryDate)));
                    const earliestExp = earliestDated
                      ? getBatchExpiryStatus(earliestDated.expiryDate, refDate)
                      : { status: "none" as const, daysRemaining: null };
                    const allBreakdowns = getAllPackagingBreakdowns(totalStock, product);
                    const secondaryBreakdowns = allBreakdowns.filter(
                      (b) => b.packaging.factorToBase > 1,
                    );
                    const preferredViewBreakdown =
                      packagingViewUnit !== "BASE"
                        ? allBreakdowns.find(
                            (b) => b.packaging.unitCode.toUpperCase() === packagingViewUnit,
                          ) ?? null
                        : null;

                    return (
                      <Fragment key={product.id}>
                        <tr className="hover:bg-slate-50/70">
                          <td className="px-3 py-3">
                            <button
                              type="button"
                              aria-label={`Ver lotes de ${product.description}`}
                              onClick={() => toggleExpand(product.id)}
                              className="flex h-6 w-6 items-center justify-center rounded border border-slate-200 text-slate-500 hover:bg-slate-100"
                            >
                              {isExpanded ? (
                                <ChevronDownIcon className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRightIcon className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </td>

                          <td className="px-3 py-3">
                            <span className="block font-bold text-slate-800">
                              {product.description}
                            </span>
                            <span className="font-mono text-[10px] text-slate-400">
                              SKU {product.code || "—"} • {prodBatches.length} lote(s) ativo(s)
                            </span>
                          </td>

                          <td className="px-3 py-3 text-slate-600">{product.category}</td>

                          <td className="px-3 py-3 font-mono font-semibold text-slate-700">
                            {product.unitCost > 0 ? formatCurrency(product.unitCost) : "—"}
                          </td>

                          <td className="px-3 py-3">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-800">
                                {totalStock} {product.unit}
                              </span>
                              {isLow && (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                  Baixo
                                </span>
                              )}
                            </div>
                            {preferredViewBreakdown && (
                              <span className="mt-0.5 block font-mono text-[11px] font-bold text-[#203f9f]">
                                {preferredViewBreakdown.formatted} ({totalStock} {product.unit})
                              </span>
                            )}
                            {secondaryBreakdowns.length > 0 && (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {secondaryBreakdowns.map((bd) => (
                                  <span
                                    key={bd.packaging.id}
                                    className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-slate-600"
                                  >
                                    {bd.formatted}
                                  </span>
                                ))}
                              </div>
                            )}
                            <span className="mt-0.5 block text-[10px] text-slate-400">
                              Vendável: {sellableStock} {product.unit} (Mín: {product.minStock})
                            </span>
                          </td>

                          <td className="px-3 py-3">
                            {!earliestDated ? (
                              <span className="text-[11px] text-slate-400">Sem validade</span>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[11px] text-slate-700">
                                  {formatIsoDateToBr(earliestDated.expiryDate)}
                                </span>
                                {earliestExp.status === "expired" && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                                    <ExclamationTriangleIcon className="h-3 w-3" />
                                    Vencido
                                  </span>
                                )}
                                {earliestExp.status === "near" && (
                                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                    {earliestExp.daysRemaining}d
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setIsBarcodeModalOpen(true)}
                                className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-slate-200 bg-white px-2 text-[11px] font-semibold text-[#203f9f] hover:bg-blue-50"
                              >
                                <ArrowDownTrayIcon className="h-3.5 w-3.5" />
                                <span>Entrada</span>
                              </button>
                              <button
                                type="button"
                                aria-label={`Registrar saída ou perda ${product.description}`}
                                onClick={() =>
                                  setAdjustModalState({
                                    open: true,
                                    productId: product.id,
                                    mode: "SAIDA",
                                  })
                                }
                                className="h-7 rounded-[6px] border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                Saída
                              </button>
                              <button
                                type="button"
                                aria-label={`Ajuste por contagem ${product.description}`}
                                onClick={() =>
                                  setAdjustModalState({
                                    open: true,
                                    productId: product.id,
                                    mode: "AJUSTE",
                                  })
                                }
                                className="h-7 rounded-[6px] border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                Ajuste
                              </button>
                            </div>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-slate-50/80">
                            <td colSpan={7} className="px-6 py-3 space-y-2.5">
                              <div className="flex flex-wrap items-center gap-2 rounded-[8px] border border-slate-200 bg-white px-3 py-2 text-[11px]">
                                <span className="font-bold text-slate-700">
                                  Visão Multi-Embalagem do Saldo:
                                </span>
                                {allBreakdowns.map((bd) => (
                                  <span
                                    key={bd.packaging.id}
                                    className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                                      bd.packaging.isBase
                                        ? "bg-slate-100 text-slate-700"
                                        : "bg-blue-50 text-[#203f9f]"
                                    }`}
                                  >
                                    {bd.packaging.label} (×{bd.packaging.factorToBase}):{" "}
                                    <strong>{bd.formatted}</strong>
                                  </span>
                                ))}
                              </div>

                              <div className="overflow-hidden rounded-[8px] border border-slate-200 bg-white">
                                {prodBatches.length === 0 ? (
                                  <p className="p-4 text-center text-[11px] text-slate-400">
                                    Nenhum lote com saldo positivo para este produto.
                                  </p>
                                ) : (
                                  <table className="w-full text-left text-[11px]">
                                    <thead>
                                      <tr className="border-b border-slate-100 bg-slate-50 text-slate-500">
                                        <th className="px-3 py-2 font-semibold">Lote</th>
                                        <th className="px-3 py-2 font-semibold">Validade</th>
                                        <th className="px-3 py-2 font-semibold">Fornecedor</th>
                                        <th className="px-3 py-2 font-semibold">Custo Unit.</th>
                                        <th className="px-3 py-2 font-semibold">Venda (Entrada)</th>
                                        <th className="px-3 py-2 font-semibold">Saldo no Lote</th>
                                        <th className="px-3 py-2 font-semibold">Recebido em</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {prodBatches.map((batch) => {
                                        const exp = getBatchExpiryStatus(batch.expiryDate, refDate);
                                        const secondaryPkg = ensureProductPackagings(product).find(
                                          (p) => !p.isBase && p.factorToBase > 1,
                                        );
                                        const packEquiv =
                                          secondaryPkg && secondaryPkg.factorToBase > 1
                                            ? computePackagingStockBreakdown(
                                                batch.quantityBase,
                                                secondaryPkg,
                                                product.unit,
                                              ).formatted
                                            : null;

                                        return (
                                          <tr key={batch.id}>
                                            <td className="px-3 py-2 font-mono font-bold text-slate-800">
                                              {batch.batchCode}
                                            </td>
                                            <td className="px-3 py-2">
                                              {!toIsoDate(batch.expiryDate) ? (
                                                <span className="text-slate-400">Sem validade</span>
                                              ) : (
                                                <span className="inline-flex items-center gap-1.5 font-mono">
                                                  <span>{formatIsoDateToBr(batch.expiryDate)}</span>
                                                  {exp.status === "expired" && (
                                                    <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold text-rose-700">
                                                      Vencido
                                                    </span>
                                                  )}
                                                  {exp.status === "near" && (
                                                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
                                                      Próx. ({exp.daysRemaining}d)
                                                    </span>
                                                  )}
                                                </span>
                                              )}
                                            </td>
                                            <td className="px-3 py-2 text-slate-600">{batch.supplier}</td>
                                            <td className="px-3 py-2 font-mono">
                                              {formatCurrency(batch.unitCost)}
                                            </td>
                                            <td className="px-3 py-2 font-mono text-[#203f9f]">
                                              {batch.salePriceAtEntry
                                                ? formatCurrency(batch.salePriceAtEntry)
                                                : "—"}
                                            </td>
                                            <td className="px-3 py-2 font-bold text-slate-800">
                                              {batch.quantityBase} {product.unit}
                                              {packEquiv && (
                                                <span className="ml-1.5 font-normal text-slate-400">
                                                  ({packEquiv})
                                                </span>
                                              )}
                                            </td>
                                            <td className="px-3 py-2 text-slate-500">
                                              {formatDateTimeBr(batch.receivedAt)}
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {renderPaginationFooter(
            safeProdPage,
            totalProdPages,
            paginatedProducts.length,
            filteredProducts.length,
            setProdPage,
          )}
        </section>
      ) : (
        /* Aba Movimentações (6 linhas por página com barra de rolagem vertical e paginação) */
        <section className="overflow-hidden rounded-[10px] border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
            <h2 className="text-[14px] font-bold text-slate-800">
              Movimentações de Estoque ({filteredMovements.length})
            </h2>
            <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
              Máx. {MOVEMENTS_PER_PAGE} linhas por página
            </span>
          </div>

          <div
            data-testid="inventory-movements-scroll"
            className="max-h-[340px] overflow-x-auto overflow-y-auto"
          >
            <table className="w-full min-w-[860px] border-collapse text-left">
              <thead className="sticky top-0 z-10 bg-[#f8fafc]">
                <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-600">
                  <th className="px-4 py-2.5">Data</th>
                  <th className="px-3 py-2.5">Produto</th>
                  <th className="px-3 py-2.5">Tipo</th>
                  <th className="px-3 py-2.5">Fornecedor</th>
                  <th className="px-3 py-2.5">Quantidade</th>
                  <th className="px-3 py-2.5">Custo</th>
                  <th className="px-4 py-2.5">Motivo / Operador</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[12px]">
                {paginatedMovements.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-slate-400">
                      Nenhuma movimentação registrada.
                    </td>
                  </tr>
                ) : (
                  paginatedMovements.map((mov) => (
                    <tr key={mov.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                        {formatDateTimeBr(mov.createdAt)}
                      </td>
                      <td className="px-3 py-3">
                        <span className="block font-bold text-slate-800">{mov.productName}</span>
                        <span className="font-mono text-[10px] text-slate-400">
                          Lote: {mov.batchCode || "—"}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            mov.type === "ENTRADA"
                              ? "bg-emerald-100 text-emerald-800"
                              : mov.type === "SAIDA"
                                ? "bg-rose-100 text-rose-700"
                                : "bg-blue-100 text-blue-800"
                          }`}
                        >
                          {mov.type === "ENTRADA"
                            ? "Entrada"
                            : mov.type === "SAIDA"
                              ? "Saída"
                              : "Ajuste"}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-slate-600">{mov.supplier}</td>
                      <td className="px-3 py-3 font-mono font-bold">
                        <span
                          className={
                            mov.baseQuantityDelta >= 0 ? "text-[#008f58]" : "text-rose-600"
                          }
                        >
                          {mov.baseQuantityDelta >= 0
                            ? `+${mov.baseQuantityDelta}`
                            : mov.baseQuantityDelta}{" "}
                          {mov.baseUnit}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-700">
                        {formatCurrency(mov.unitCost)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="block text-slate-700">{mov.reason}</span>
                        <span className="text-[10px] text-slate-400">
                          Op: {mov.operator || operatorName}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {renderPaginationFooter(
            safeMovPage,
            totalMovPages,
            paginatedMovements.length,
            filteredMovements.length,
            setMovPage,
          )}
        </section>
      )}

      {/* Modais */}
      <BarcodeEntryModal
        isOpen={isBarcodeModalOpen}
        products={products}
        suppliers={suppliers}
        onClose={() => setIsBarcodeModalOpen(false)}
        onConfirmEntries={handleLocalBarcodeConfirm}
        onRequestLinkUnknownBarcode={onRequestLinkUnknownBarcode}
        onRequestCreateProductUnknownBarcode={onRequestCreateProductUnknownBarcode}
      />

      <StockAdjustModal
        isOpen={adjustModalState.open}
        products={products}
        getCurrentStock={(id) => getProductTotalStock(id, batches)}
        initialProductId={adjustModalState.productId}
        initialMode={adjustModalState.mode}
        onClose={() => setAdjustModalState((curr) => ({ ...curr, open: false }))}
        onConfirm={handleLocalAdjustConfirm}
      />
    </div>
  );
}
