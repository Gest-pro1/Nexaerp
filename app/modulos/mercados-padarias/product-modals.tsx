"use client";

import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import {
  CheckIcon,
  ClipboardDocumentIcon,
  PlusIcon,
  PrinterIcon,
  QrCodeIcon,
  TagIcon,
  TrashIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import {
  generateEan13,
  getInventoryUnitName,
  INVENTORY_CATEGORIES,
  INVENTORY_UNITS,
  type InventoryProduct,
  type InventoryUnit,
  type ProductPackaging,
} from "@/lib/market-inventory";
import {
  calcPackagingRegularPrice,
  encodeEan13Modules,
  ensureProductPackagings,
  getActivePromotionForProduct,
  getBestPromotionForPackaging,
  type BaseUnit,
  type Promotion,
} from "@/lib/market-erp-flow";

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function formatCurrency(value: number): string {
  return brlFormatter.format(value);
}

// ============================================================================
// 1. ProductFormModal (Novo / Editar Produto no Catálogo)
// ============================================================================

export interface ProductFormModalProps {
  isOpen: boolean;
  editingProduct: InventoryProduct | null;
  initialBarcode?: string;
  nextSkuNumber?: number;
  onClose: () => void;
  onSave: (product: InventoryProduct, isEdit: boolean) => void;
  onRequestAddPackaging?: (product: InventoryProduct) => void;
}

export function ProductFormModal({
  isOpen,
  editingProduct,
  initialBarcode = "",
  nextSkuNumber = 1008,
  onClose,
  onSave,
  onRequestAddPackaging,
}: ProductFormModalProps) {
  const titleId = useId();
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [category, setCategory] = useState(INVENTORY_CATEGORIES[0] || "Mercearia");
  const [baseUnit, setBaseUnit] = useState<BaseUnit>("UN");
  const [minStock, setMinStock] = useState("10");
  const [barcode, setBarcode] = useState("");
  const [active, setActive] = useState(true);
  const [allowPackageBreak, setAllowPackageBreak] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    if (editingProduct) {
      setName(editingProduct.description);
      setSku(editingProduct.code ?? "");
      const rawCat = editingProduct.category || INVENTORY_CATEGORIES[0];
      setCategory(rawCat === "Hortifruti" ? "Hortifrúti" : rawCat);
      const matchedUnit = INVENTORY_UNITS.find((u) => u.value === editingProduct.unit)?.value;
      const normalizedUnit: BaseUnit = matchedUnit ?? "UN";
      setBaseUnit(normalizedUnit);
      setMinStock(String(editingProduct.minStock ?? 0));
      setBarcode(editingProduct.barcode || "");
      setActive(editingProduct.active !== false);
      setAllowPackageBreak(editingProduct.allowPackageBreak !== false);
    } else {
      setName("");
      setSku(String(nextSkuNumber));
      setCategory(INVENTORY_CATEGORIES[0] || "Mercearia");
      setBaseUnit("UN");
      setMinStock("10");
      setBarcode(initialBarcode || generateEan13());
      setActive(true);
      setAllowPackageBreak(true);
    }
  }, [editingProduct, initialBarcode, isOpen, nextSkuNumber]);

  if (!isOpen) return null;

  const secondaryPackagings = editingProduct
    ? ensureProductPackagings(editingProduct).filter((p) => !p.isBase && p.factorToBase > 1)
    : [];

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanName = name.trim();
    const cleanSku = sku.trim();
    const cleanBarcode = barcode.trim();
    const parsedMinStock = Math.max(0, Number(minStock) || 0);

    if (!cleanName || !cleanSku) {
      setFormError("Preencha o Nome do Produto e o Código / SKU.");
      return;
    }
    if (!cleanBarcode) {
      setFormError("Informe ou gere o Código de Barras da unidade base.");
      return;
    }

    if (editingProduct) {
      const existingPkgs = ensureProductPackagings(editingProduct).map((pkg) =>
        pkg.isBase || pkg.factorToBase === 1
          ? {
              ...pkg,
              label: getInventoryUnitName(baseUnit),
              unitCode: baseUnit,
              barcode: cleanBarcode,
            }
          : pkg,
      );

      onSave(
        {
          ...editingProduct,
          description: cleanName,
          code: cleanSku,
          category,
          unit: baseUnit as InventoryUnit,
          minStock: parsedMinStock,
          barcode: cleanBarcode,
          active,
          allowPackageBreak,
          packagings: existingPkgs,
        },
        true,
      );
    } else {
      const id = `prod-${Date.now()}`;
      const basePkg: ProductPackaging = {
        id: `pkg-${Date.now()}-un`,
        label: getInventoryUnitName(baseUnit),
        unitCode: baseUnit,
        barcode: cleanBarcode,
        factorToBase: 1,
        isBase: true,
      };
      onSave(
        {
          id,
          code: cleanSku,
          barcode: cleanBarcode,
          description: cleanName,
          category,
          unit: baseUnit as InventoryUnit,
          unitCost: 0,
          suggestedMargin: 35,
          freightChargesPct: 0,
          taxPct: 0,
          cardFeePct: 0,
          salePrice: 0,
          currentStock: 0,
          minStock: parsedMinStock,
          expirationDate: "",
          supplierName: "A definir na entrada",
          active,
          allowPackageBreak,
          packagings: [basePkg],
        },
        false,
      );
    }

    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[540px] rounded-[14px] bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="text-[18px] font-bold text-slate-900">
              {editingProduct ? "Editar Produto no Catálogo" : "Novo Produto"}
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Cadastre a unidade base e o código de barras principal.
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {formError && (
            <div className="rounded-[8px] border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="prod-name" className="block text-[11px] font-semibold text-slate-700">
                Nome do Produto *
              </label>
              <input
                id="prod-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Água Mineral 500ml"
                className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 px-3 text-[12px] text-slate-800 focus:border-[#203f9f] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="prod-sku" className="block text-[11px] font-semibold text-slate-700">
                Código / SKU *
              </label>
              <input
                id="prod-sku"
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="1008"
                className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 px-3 font-mono text-[12px] text-slate-800 focus:border-[#203f9f] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="prod-category" className="block text-[11px] font-semibold text-slate-700">
                Categoria
              </label>
              <select
                id="prod-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 bg-white px-2.5 text-[12px] text-slate-800 focus:border-[#203f9f] focus:outline-none"
              >
                {category && !INVENTORY_CATEGORIES.includes(category) && (
                  <option value={category}>{category}</option>
                )}
                {INVENTORY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prod-base-unit" className="block text-[11px] font-semibold text-slate-700">
                Unidade Base do Estoque
              </label>
              <select
                id="prod-base-unit"
                value={baseUnit}
                onChange={(e) => setBaseUnit(e.target.value as BaseUnit)}
                className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 bg-white px-2.5 text-[12px] text-slate-800 focus:border-[#203f9f] focus:outline-none"
              >
                {INVENTORY_UNITS.map((unitOption) => (
                  <option key={unitOption.value} value={unitOption.value}>
                    {unitOption.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prod-min-stock" className="block text-[11px] font-semibold text-slate-700">
                Estoque Mínimo ({baseUnit})
              </label>
              <input
                id="prod-min-stock"
                type="number"
                min={0}
                value={minStock}
                onChange={(e) => setMinStock(e.target.value)}
                className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 px-3 text-[12px] text-slate-800 focus:border-[#203f9f] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="prod-barcode" className="block text-[11px] font-semibold text-slate-700">
              Código de Barras da Unidade Base (1 {baseUnit}) *
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="prod-barcode"
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="789..."
                className="h-[36px] flex-1 rounded-[8px] border border-slate-300 px-3 font-mono text-[12px] text-slate-800 focus:border-[#203f9f] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setBarcode(generateEan13())}
                className="inline-flex h-[36px] shrink-0 items-center gap-1.5 rounded-[8px] border border-slate-300 bg-slate-50 px-3 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
              >
                <QrCodeIcon className="h-4 w-4 text-[#203f9f]" />
                <span>Gerar EAN</span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-[8px] border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div>
              <p className="text-[12px] font-semibold text-slate-800">
                Produto Ativo para Venda
              </p>
              <p className="text-[10px] text-slate-500">
                Itens inativos não aparecem e não podem ser bipados no PDV.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={active}
              aria-label="Produto Ativo para Venda"
              onClick={() => setActive((prev) => !prev)}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                active ? "bg-[#00a86b]" : "bg-slate-300"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  active ? "translate-x-4" : "translate-x-0.5"
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between rounded-[8px] border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div>
              <p className="text-[12px] font-semibold text-slate-800">
                Permitir Quebra de Embalagem
              </p>
              <p className="text-[10px] text-slate-500">
                Permite abrir fardo/caixa fechada no estoque ao vender unidade avulsa no PDV.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={allowPackageBreak}
              aria-label="Permitir Quebra de Embalagem"
              onClick={() => setAllowPackageBreak((prev) => !prev)}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                allowPackageBreak ? "bg-[#203f9f]" : "bg-slate-300"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  allowPackageBreak ? "translate-x-4" : "translate-x-0.5"
                }`}
              />
            </button>
          </div>

          {editingProduct && (
            <div className="rounded-[8px] border border-slate-200 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-700">
                  Embalagens secundárias vinculadas ({secondaryPackagings.length})
                </span>
                {onRequestAddPackaging && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onRequestAddPackaging(editingProduct);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#203f9f] hover:underline"
                  >
                    <PlusIcon className="h-3.5 w-3.5" />
                    <span>Nova Embalagem</span>
                  </button>
                )}
              </div>
              {secondaryPackagings.length === 0 ? (
                <p className="mt-1 text-[11px] text-slate-400">
                  Nenhuma embalagem secundária (fardo/caixa) vinculada.
                </p>
              ) : (
                <ul className="mt-2 space-y-1">
                  {secondaryPackagings.map((pkg) => (
                    <li
                      key={pkg.id}
                      className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1 text-[11px]"
                    >
                      <span className="font-semibold text-slate-700">
                        {pkg.label} ({pkg.unitCode} ×{pkg.factorToBase})
                      </span>
                      <span className="font-mono text-slate-500">{pkg.barcode}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="rounded-[8px] border border-blue-200 bg-blue-50/70 px-3 py-2 text-[11px] text-blue-900">
            Custo, margem líquida e preço de venda são calculados na{" "}
            <strong>Entrada no Estoque por Bip</strong>.
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-[36px] rounded-[8px] border border-slate-300 bg-white px-4 text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="h-[36px] rounded-[8px] bg-[#203f9f] px-4 text-[12px] font-semibold text-white hover:bg-[#153488]"
            >
              {editingProduct ? "Salvar Alterações" : "Cadastrar Produto"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// 2. PackagingModal (Vincular Embalagens & Códigos de Barras)
// ============================================================================

const PACKAGING_PRESETS: { label: string; unitCode: string; factorToBase: number }[] = [
  { label: "Unidade", unitCode: "UN", factorToBase: 1 },
  { label: "Peça", unitCode: "PÇ", factorToBase: 1 },
  { label: "Pacote c/ 3", unitCode: "PCT", factorToBase: 3 },
  { label: "Pacote c/ 6", unitCode: "PCT", factorToBase: 6 },
  { label: "Fardo c/ 6", unitCode: "FD", factorToBase: 6 },
  { label: "Display c/ 12", unitCode: "DP", factorToBase: 12 },
  { label: "Caixa c/ 12", unitCode: "CX", factorToBase: 12 },
  { label: "Caixa c/ 24", unitCode: "CX", factorToBase: 24 },
  { label: "Caixa c/ 72", unitCode: "CX", factorToBase: 72 },
  { label: "Kit c/ 2", unitCode: "KIT", factorToBase: 2 },
];

export interface PackagingModalProps {
  isOpen: boolean;
  products: InventoryProduct[];
  initialProductId?: string;
  initialBarcode?: string;
  onClose: () => void;
  onAddPackaging: (productId: string, packaging: ProductPackaging) => void;
  onRemovePackaging: (productId: string, packagingId: string) => void;
}

export function PackagingModal({
  isOpen,
  products,
  initialProductId = "",
  initialBarcode = "",
  onClose,
  onAddPackaging,
  onRemovePackaging,
}: PackagingModalProps) {
  const titleId = useId();
  const [productSearch, setProductSearch] = useState("");
  const [selectedProductId, setSelectedProductId] = useState("");
  const [label, setLabel] = useState("Caixa c/ 12");
  const [unitCode, setUnitCode] = useState("CX");
  const [factor, setFactor] = useState("12");
  const [barcode, setBarcode] = useState("");
  const [salePriceOverride, setSalePriceOverride] = useState("");
  const [marginPctInput, setMarginPctInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setProductSearch("");
    setSelectedProductId(initialProductId || products[0]?.id || "");
    setLabel("Caixa c/ 12");
    setUnitCode("CX");
    setFactor("12");
    setBarcode(initialBarcode || generateEan13());
    setSalePriceOverride("");
    setMarginPctInput("");
  }, [initialBarcode, initialProductId, isOpen, products]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.description.toLowerCase().includes(q) ||
        (p.code ?? "").toLowerCase().includes(q) ||
        ensureProductPackagings(p).some((pkg) => pkg.barcode.toLowerCase().includes(q)),
    );
  }, [productSearch, products]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? filteredProducts[0] ?? null,
    [filteredProducts, products, selectedProductId],
  );

  if (!isOpen) return null;

  const existingPackagings = selectedProduct ? ensureProductPackagings(selectedProduct) : [];

  const handleApplyPreset = (preset: (typeof PACKAGING_PRESETS)[number]) => {
    setLabel(preset.label);
    setUnitCode(preset.unitCode);
    setFactor(String(preset.factorToBase));
    if (selectedProduct && selectedProduct.salePrice > 0) {
      const nextPrice = Number((selectedProduct.salePrice * preset.factorToBase).toFixed(2));
      setSalePriceOverride(nextPrice.toFixed(2));
      if (selectedProduct.unitCost > 0) {
        const pkgCost = selectedProduct.unitCost * preset.factorToBase;
        const margin = (((nextPrice - pkgCost) / nextPrice) * 100).toFixed(1);
        setMarginPctInput(margin);
      }
    }
  };

  const handleSalePriceOverrideChange = (rawPrice: string) => {
    setSalePriceOverride(rawPrice);
    const parsedPrice = Number(rawPrice.replace(",", "."));
    const parsedFactor = Math.max(1, Number(factor) || 1);
    if (
      selectedProduct &&
      selectedProduct.unitCost > 0 &&
      Number.isFinite(parsedPrice) &&
      parsedPrice > 0
    ) {
      const pkgCost = selectedProduct.unitCost * parsedFactor;
      const computedMargin = ((parsedPrice - pkgCost) / parsedPrice) * 100;
      setMarginPctInput(computedMargin.toFixed(1));
    }
  };

  const handleMarginPctChange = (rawMargin: string) => {
    setMarginPctInput(rawMargin);
    const parsedMargin = Number(rawMargin.replace(",", "."));
    const parsedFactor = Math.max(1, Number(factor) || 1);
    if (
      selectedProduct &&
      selectedProduct.unitCost > 0 &&
      Number.isFinite(parsedMargin) &&
      parsedMargin < 99.9
    ) {
      const pkgCost = selectedProduct.unitCost * parsedFactor;
      const denom = 1 - parsedMargin / 100;
      if (denom > 0.001) {
        setSalePriceOverride((pkgCost / denom).toFixed(2));
      }
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!selectedProduct) {
      setError("Selecione um produto para vincular a embalagem.");
      return;
    }
    const cleanLabel = label.trim();
    const cleanUnitCode = unitCode.trim().toUpperCase();
    const parsedFactor = Number(factor);
    const cleanBarcode = barcode.trim();

    if (!cleanLabel || !cleanUnitCode || !Number.isFinite(parsedFactor) || parsedFactor < 1) {
      setError("Informe descrição, sigla e fator de conversão (>= 1).");
      return;
    }
    if (!cleanBarcode) {
      setError("Informe ou gere o código de barras desta embalagem.");
      return;
    }

    const duplicated = products.some((prod) =>
      ensureProductPackagings(prod).some((pkg) => pkg.barcode.trim() === cleanBarcode),
    );
    if (duplicated) {
      setError(`O código de barras "${cleanBarcode}" já está vinculado a outro item/embalagem.`);
      return;
    }

    const parsedOverride = Number(salePriceOverride.replace(",", "."));
    const parsedMargin = Number(marginPctInput.replace(",", "."));
    const newPackaging: ProductPackaging = {
      id: `pkg-${Date.now()}`,
      label: cleanLabel,
      unitCode: cleanUnitCode,
      barcode: cleanBarcode,
      factorToBase: Math.round(parsedFactor),
      salePriceOverride:
        Number.isFinite(parsedOverride) && parsedOverride > 0
          ? Number(parsedOverride.toFixed(2))
          : undefined,
      marginPct:
        Number.isFinite(parsedMargin) && parsedMargin !== 0
          ? Number(parsedMargin.toFixed(1))
          : undefined,
      isBase: false,
    };

    onAddPackaging(selectedProduct.id, newPackaging);
    setBarcode(generateEan13());
    setSalePriceOverride("");
    setMarginPctInput("");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-[640px] overflow-y-auto rounded-[14px] bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="text-[18px] font-bold text-slate-900">
              Vincular Embalagens &amp; Códigos de Barras
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Associe fardos e caixas ao produto base com fator automático de conversão.
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="pkg-prod-search" className="block text-[11px] font-semibold text-slate-700">
                Filtrar Produto
              </label>
              <input
                id="pkg-prod-search"
                type="search"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Nome, SKU ou EAN já vinculado..."
                className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 px-3 text-[12px] text-slate-800 focus:border-[#203f9f] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="pkg-prod-select" className="block text-[11px] font-semibold text-slate-700">
                Produto Base *
              </label>
              <select
                id="pkg-prod-select"
                value={selectedProduct?.id ?? ""}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 bg-white px-2.5 text-[12px] text-slate-800 focus:border-[#203f9f] focus:outline-none"
              >
                {filteredProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code ? `[${p.code}] ` : ""}
                    {p.description} ({p.unit})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedProduct && (
            <div className="rounded-[10px] border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-[11px] font-bold text-slate-700">
                Embalagens atuais de {selectedProduct.description}
              </p>
              <ul className="mt-2 space-y-1.5">
                {existingPackagings.map((pkg) => (
                  <li
                    key={pkg.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-slate-200 bg-white px-3 py-1.5 text-[11px]"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-800">{pkg.label}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                        {pkg.unitCode} ×{pkg.factorToBase}
                      </span>
                      {pkg.isBase && (
                        <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-[#203f9f]">
                          Base
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-slate-500">{pkg.barcode}</span>
                      <span className="font-semibold text-slate-800">
                        {formatCurrency(calcPackagingRegularPrice(selectedProduct, pkg))}
                      </span>
                      {!pkg.isBase && (
                        <button
                          type="button"
                          aria-label={`Remover embalagem ${pkg.label}`}
                          onClick={() => onRemovePackaging(selectedProduct.id, pkg.id)}
                          className="rounded p-1 text-rose-500 hover:bg-rose-50"
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <span className="block text-[11px] font-semibold text-slate-700">Presets Rápidos</span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {PACKAGING_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handleApplyPreset(preset)}
                  className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#203f9f] hover:text-[#203f9f]"
                >
                  {preset.label} ({preset.unitCode})
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3 border-t border-slate-200 pt-3">
            {error && (
              <div className="rounded-[8px] border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="pkg-label" className="block text-[11px] font-semibold text-slate-700">
                  Tipo / Descrição *
                </label>
                <input
                  id="pkg-label"
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 px-3 text-[12px] text-slate-800 focus:border-[#203f9f] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="pkg-unit-code" className="block text-[11px] font-semibold text-slate-700">
                  Sigla *
                </label>
                <select
                  id="pkg-unit-code"
                  value={unitCode}
                  onChange={(e) => setUnitCode(e.target.value)}
                  className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 bg-white px-2.5 text-[12px] font-medium text-slate-800 focus:border-[#203f9f] focus:outline-none"
                >
                  {unitCode && !INVENTORY_UNITS.some((u) => u.value === unitCode) && (
                    <option value={unitCode}>{unitCode}</option>
                  )}
                  {INVENTORY_UNITS.map((unitOption) => (
                    <option key={unitOption.value} value={unitOption.value}>
                      {unitOption.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="pkg-factor" className="block text-[11px] font-semibold text-slate-700">
                  Fator ({selectedProduct?.unit ?? "UN"} contidas) *
                </label>
                <input
                  id="pkg-factor"
                  type="number"
                  min={1}
                  value={factor}
                  onChange={(e) => setFactor(e.target.value)}
                  className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 px-3 text-[12px] text-slate-800 focus:border-[#203f9f] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <label htmlFor="pkg-barcode" className="block text-[11px] font-semibold text-slate-700">
                  Código de Barras *
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="pkg-barcode"
                    type="text"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    className="h-[36px] flex-1 rounded-[8px] border border-slate-300 px-3 font-mono text-[12px] text-slate-800 focus:border-[#203f9f] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setBarcode(generateEan13())}
                    className="inline-flex h-[36px] shrink-0 items-center gap-1 rounded-[8px] border border-slate-300 bg-slate-50 px-3 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <QrCodeIcon className="h-4 w-4 text-[#203f9f]" />
                    <span>Gerar EAN</span>
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="pkg-margin" className="block text-[11px] font-semibold text-slate-700">
                  Margem (%)
                </label>
                <input
                  id="pkg-margin"
                  type="text"
                  value={marginPctInput}
                  onChange={(e) => handleMarginPctChange(e.target.value)}
                  placeholder="Ex.: 30.0"
                  className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 px-3 text-[12px] text-slate-800 focus:border-[#203f9f] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="pkg-price" className="block text-[11px] font-semibold text-slate-700">
                  Preço Embalagem (R$)
                </label>
                <input
                  id="pkg-price"
                  type="text"
                  value={salePriceOverride}
                  onChange={(e) => handleSalePriceOverrideChange(e.target.value)}
                  placeholder="Auto (× fator)"
                  className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 px-3 text-[12px] text-slate-800 focus:border-[#203f9f] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="h-[36px] rounded-[8px] border border-slate-300 bg-white px-4 text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                Fechar
              </button>
              <button
                type="submit"
                className="inline-flex h-[36px] items-center gap-1.5 rounded-[8px] bg-[#203f9f] px-4 text-[12px] font-semibold text-white hover:bg-[#153488]"
              >
                <PlusIcon className="h-4 w-4" />
                <span>Vincular Embalagem</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. ProductLabelModal (Gerar Etiqueta de Gôndola / Produto com GS1 EAN-13)
// ============================================================================

function EanBarcodeSvg({ code }: { code: string }) {
  const modules = useMemo(() => encodeEan13Modules(code), [code]);
  const totalWidth = modules.length + 14;

  return (
    <svg
      viewBox={`0 0 ${totalWidth} 38`}
      className="h-11 w-full max-w-[200px]"
      role="img"
      aria-label={`Código de barras ${code}`}
    >
      <rect x={0} y={0} width={totalWidth} height={38} fill="#ffffff" />
      {modules.split("").map((bit, idx) => {
        if (bit !== "1") return null;
        const isGuard =
          idx < 3 ||
          (idx >= 45 && idx <= 49) ||
          idx >= modules.length - 3;
        return (
          <rect
            key={`${idx}-${bit}`}
            x={7 + idx}
            y={2}
            width={1}
            height={isGuard ? 33 : 28}
            fill="#0f172a"
          />
        );
      })}
    </svg>
  );
}

export interface ProductLabelModalProps {
  isOpen: boolean;
  products: InventoryProduct[];
  promotions: Promotion[];
  initialProductId?: string;
  onClose: () => void;
}

export function ProductLabelModal({
  isOpen,
  products,
  promotions,
  initialProductId = "",
  onClose,
}: ProductLabelModalProps) {
  const titleId = useId();
  const [selectedProductId, setSelectedProductId] = useState("");
  const [labelType, setLabelType] = useState<"UNITARIO" | "EMBALAGEM">("UNITARIO");
  const [selectedPkgId, setSelectedPkgId] = useState("");
  const [paperColor, setPaperColor] = useState<"amarela" | "branca">("amarela");
  const [copies, setCopies] = useState(4);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedProductId(initialProductId || products[0]?.id || "");
    setLabelType("UNITARIO");
    setCopies(4);
    setCopied(false);
  }, [initialProductId, isOpen, products]);

  const product = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? products[0] ?? null,
    [products, selectedProductId],
  );

  const packagings = useMemo(
    () => (product ? ensureProductPackagings(product) : []),
    [product],
  );

  const secondaryPackagings = useMemo(
    () => packagings.filter((p) => !p.isBase && p.factorToBase > 1),
    [packagings],
  );

  useEffect(() => {
    if (labelType === "EMBALAGEM" && secondaryPackagings.length > 0) {
      setSelectedPkgId((prev) =>
        secondaryPackagings.some((p) => p.id === prev) ? prev : secondaryPackagings[0].id,
      );
    }
  }, [labelType, secondaryPackagings]);

  if (!isOpen || !product) return null;

  const activePkg =
    labelType === "EMBALAGEM" && secondaryPackagings.length > 0
      ? secondaryPackagings.find((p) => p.id === selectedPkgId) ?? secondaryPackagings[0]
      : packagings.find((p) => p.isBase || p.factorToBase === 1) ?? packagings[0];

  const regularPrice = activePkg
    ? calcPackagingRegularPrice(product, activePkg)
    : product.salePrice;

  const bestPromo = activePkg
    ? getBestPromotionForPackaging(product, activePkg, promotions)
    : null;
  const unitPromo = getActivePromotionForProduct(product, promotions);
  const finalPrice = bestPromo ? bestPromo.finalPrice : regularPrice;
  const hasDiscount = Boolean(bestPromo && finalPrice < regularPrice);

  const handleCopyEan = async () => {
    if (!activePkg) return;
    try {
      await navigator.clipboard?.writeText(activePkg.barcode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const renderLabelCard = (keyIdx?: number) => (
    <div
      key={keyIdx}
      className={`flex flex-col justify-between rounded-[8px] border-2 p-3 ${
        paperColor === "amarela"
          ? "border-amber-400 bg-[#FFF000] text-slate-950"
          : "border-slate-300 bg-white text-slate-950"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[12px] font-extrabold leading-tight">
            {product.description}
          </p>
          <p className="mt-0.5 text-[10px] font-semibold text-slate-700">
            SKU {product.code || "—"} • {activePkg?.label} ({activePkg?.unitCode} ×
            {activePkg?.factorToBase})
          </p>
        </div>
        {hasDiscount && (
          <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-white">
            <TagIcon className="h-2.5 w-2.5" />
            Oferta
          </span>
        )}
      </div>

      <div className="my-2 flex items-end justify-between gap-3">
        <div>
          {hasDiscount && (
            <p className="text-[10px] font-bold text-slate-700 line-through">
              DE {formatCurrency(regularPrice)}
            </p>
          )}
          <p className="font-mono text-[22px] font-black leading-none tracking-tight text-slate-950">
            {formatCurrency(finalPrice)}
          </p>
          {unitPromo && labelType === "UNITARIO" && (
            <p className="mt-0.5 text-[9px] font-bold text-rose-700">
              {unitPromo.promotion.name}
            </p>
          )}
        </div>

        <div className="flex flex-col items-center rounded bg-white px-1.5 py-1">
          <EanBarcodeSvg code={activePkg?.barcode ?? product.barcode} />
          <span className="font-mono text-[9px] font-bold tracking-wider text-slate-900">
            {activePkg?.barcode}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-[580px] overflow-y-auto rounded-[14px] bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="text-[18px] font-bold text-slate-900">
              Gerar Etiqueta de Gôndola / Produto
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Pré-visualização em padrão EAN-13 com aplicação automática de ofertas ativas.
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="lbl-prod" className="block text-[11px] font-semibold text-slate-700">
                Produto
              </label>
              <select
                id="lbl-prod"
                value={product.id}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 bg-white px-2.5 text-[12px] text-slate-800"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.description}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="lbl-type" className="block text-[11px] font-semibold text-slate-700">
                Tipo de Etiqueta
              </label>
              <select
                id="lbl-type"
                value={labelType}
                onChange={(e) => setLabelType(e.target.value as "UNITARIO" | "EMBALAGEM")}
                className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 bg-white px-2.5 text-[12px] text-slate-800"
              >
                <option value="UNITARIO">Unitário (1 {product.unit})</option>
                <option value="EMBALAGEM" disabled={secondaryPackagings.length === 0}>
                  Embalagem ({secondaryPackagings.length} disponíveis)
                </option>
              </select>
            </div>
          </div>

          {labelType === "EMBALAGEM" && secondaryPackagings.length > 0 && (
            <div>
              <label htmlFor="lbl-pkg" className="block text-[11px] font-semibold text-slate-700">
                Embalagem
              </label>
              <select
                id="lbl-pkg"
                value={activePkg?.id ?? ""}
                onChange={(e) => setSelectedPkgId(e.target.value)}
                className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 bg-white px-2.5 text-[12px] text-slate-800"
              >
                {secondaryPackagings.map((pkg) => (
                  <option key={pkg.id} value={pkg.id}>
                    {pkg.label} ({pkg.unitCode} ×{pkg.factorToBase}) — {pkg.barcode}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="lbl-paper" className="block text-[11px] font-semibold text-slate-700">
                Papel da Etiqueta
              </label>
              <select
                id="lbl-paper"
                value={paperColor}
                onChange={(e) => setPaperColor(e.target.value as "amarela" | "branca")}
                className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 bg-white px-2.5 text-[12px] text-slate-800"
              >
                <option value="amarela">Amarela (Gôndola Padrão)</option>
                <option value="branca">Branca (Térmica Simples)</option>
              </select>
            </div>

            <div>
              <label htmlFor="lbl-copies" className="block text-[11px] font-semibold text-slate-700">
                Quantidade de Cópias (1–40)
              </label>
              <input
                id="lbl-copies"
                type="number"
                min={1}
                max={40}
                value={copies}
                onChange={(e) =>
                  setCopies(Math.max(1, Math.min(40, Number(e.target.value) || 1)))
                }
                className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 px-3 text-[12px] text-slate-800"
              />
            </div>
          </div>

          <div className="rounded-[10px] border border-slate-200 bg-slate-50 p-4">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Pré-visualização da Etiqueta
            </p>
            {renderLabelCard()}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleCopyEan}
              className="inline-flex h-[36px] items-center gap-1.5 rounded-[8px] border border-slate-300 bg-white px-3.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              {copied ? (
                <>
                  <CheckIcon className="h-4 w-4 text-[#00a86b]" />
                  <span>EAN Copiado</span>
                </>
              ) : (
                <>
                  <ClipboardDocumentIcon className="h-4 w-4" />
                  <span>Copiar EAN</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => window.print?.()}
              className="inline-flex h-[36px] items-center gap-1.5 rounded-[8px] bg-[#203f9f] px-4 text-[12px] font-semibold text-white hover:bg-[#153488]"
            >
              <PrinterIcon className="h-4 w-4" />
              <span>Imprimir Etiqueta ({copies}x)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Folha oculta apenas para impressão (@media print) */}
      <div id="print-labels-sheet" className="hidden print:grid print:grid-cols-2">
        {Array.from({ length: copies }).map((_, idx) => renderLabelCard(idx))}
      </div>
    </div>
  );
}
