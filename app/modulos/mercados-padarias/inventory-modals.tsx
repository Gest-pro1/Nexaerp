"use client";

import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import {
  ExclamationTriangleIcon,
  PlusIcon,
  QrCodeIcon,
  TrashIcon,
  ViewColumnsIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import {
  getInventoryUnitName,
  INVENTORY_UNITS,
  type InventoryProduct,
  type InventorySupplier,
  type ProductPackaging,
} from "@/lib/market-inventory";
import {
  calcEffectiveUnitCost,
  calcNetProfitAndMargin,
  calcPackagingRegularPrice,
  calcSalePriceMarkupDivisor,
  ensureProductPackagings,
  findProductAndPackagingByBarcode,
  generateBatchCode,
  getBaseUnitCost,
} from "@/lib/market-erp-flow";

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function formatCurrency(value: number): string {
  return brlFormatter.format(value);
}

// ============================================================================
// 1. BarcodeEntryModal (Entrada de Estoque por Bip — Custo + Margem -> Venda)
// ============================================================================

export interface BarcodeEntryConfirmItem {
  productId: string;
  packaging: ProductPackaging;
  rawQuantity: number;
  baseQuantity: number;
  supplier: string;
  batchCode: string;
  expiryDate: string;
  unitCost: number;
  freightChargesPct: number;
  taxPct: number;
  cardFeePct: number;
  netMarginPct: number;
  salePriceUnit: number;
  updatePackagingPrices: boolean;
  note: string;
}

interface ScannedEntryDraft {
  draftId: string;
  product: InventoryProduct;
  packaging: ProductPackaging;
  rawQuantity: number;
  supplier: string;
  batchCode: string;
  expiryDate: string;
  costInputMode: "UN" | "PACK";
  costInputValue: string;
  freightChargesPct: string;
  taxPct: string;
  cardFeePct: string;
  netMarginPct: string;
  salePriceUnit: string;
  updatePackagingPrices: boolean;
}

export interface BarcodeEntryModalProps {
  isOpen: boolean;
  products: InventoryProduct[];
  suppliers: InventorySupplier[];
  initialBarcode?: string;
  onClose: () => void;
  onConfirmEntries: (items: BarcodeEntryConfirmItem[]) => void;
  onRequestLinkUnknownBarcode?: (barcode: string) => void;
  onRequestCreateProductUnknownBarcode?: (barcode: string) => void;
}

export function BarcodeEntryModal({
  isOpen,
  products,
  suppliers,
  initialBarcode = "",
  onClose,
  onConfirmEntries,
  onRequestLinkUnknownBarcode,
  onRequestCreateProductUnknownBarcode,
}: BarcodeEntryModalProps) {
  const titleId = useId();
  const [barcodeInput, setBarcodeInput] = useState("");
  const [continuousMode, setContinuousMode] = useState(true);
  const [defaultSupplier, setDefaultSupplier] = useState("");
  const [generalNote, setGeneralNote] = useState("");
  const [unknownBarcode, setUnknownBarcode] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<ScannedEntryDraft[]>([]);

  const supplierOptions = useMemo(() => {
    const names = suppliers.map((s) => s.name).filter(Boolean);
    return names.length > 0 ? names : ["Fornecedor Padrão"];
  }, [suppliers]);

  useEffect(() => {
    if (!isOpen) return;
    setDrafts([]);
    setUnknownBarcode(null);
    setFormError(null);
    setGeneralNote("");
    setBarcodeInput(initialBarcode);
    setDefaultSupplier(supplierOptions[0] ?? "Fornecedor Padrão");
    if (initialBarcode.trim()) {
      const hit = findProductAndPackagingByBarcode(products, initialBarcode);
      if (hit) {
        setDrafts([buildDraft(hit.product, hit.packaging, supplierOptions[0] ?? "")]);
        setBarcodeInput("");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialBarcode]);

  function buildDraft(
    product: InventoryProduct,
    packaging: ProductPackaging,
    supplierName: string,
  ): ScannedEntryDraft {
    const baseCost = product.unitCost > 0 ? product.unitCost : 1.0;
    const freight = product.freightChargesPct ?? 0;
    const tax = product.taxPct ?? 0;
    const card = product.cardFeePct ?? 0;
    const margin = product.suggestedMargin > 0 ? product.suggestedMargin : 35;
    const effCost = calcEffectiveUnitCost(baseCost, freight);
    const calcSale =
      product.salePrice > 0
        ? product.salePrice
        : calcSalePriceMarkupDivisor(effCost, tax, card, margin);

    const hasSecondaryCustomOverride = ensureProductPackagings(product).some(
      (p) => !p.isBase && p.salePriceOverride !== undefined,
    );

    return {
      draftId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      product,
      packaging,
      rawQuantity: 1,
      supplier: supplierName || product.supplierName || supplierOptions[0] || "Fornecedor Padrão",
      batchCode: generateBatchCode("L"),
      expiryDate: "",
      costInputMode: "UN",
      costInputValue: baseCost.toFixed(2),
      freightChargesPct: String(freight),
      taxPct: String(tax),
      cardFeePct: String(card),
      netMarginPct: String(margin),
      salePriceUnit: calcSale.toFixed(2),
      updatePackagingPrices: !hasSecondaryCustomOverride,
    };
  }

  if (!isOpen) return null;

  const handleScanBarcode = (rawCode: string) => {
    setFormError(null);
    const clean = rawCode.trim();
    if (!clean) return;

    const hit = findProductAndPackagingByBarcode(products, clean);
    if (!hit) {
      setUnknownBarcode(clean);
      return;
    }

    setUnknownBarcode(null);
    setBarcodeInput("");

    setDrafts((curr) => {
      if (continuousMode) {
        const existingIdx = curr.findIndex(
          (d) => d.product.id === hit.product.id && d.packaging.id === hit.packaging.id,
        );
        if (existingIdx !== -1) {
          return curr.map((d, idx) =>
            idx === existingIdx ? { ...d, rawQuantity: d.rawQuantity + 1 } : d,
          );
        }
      }
      return [buildDraft(hit.product, hit.packaging, defaultSupplier), ...curr];
    });
  };

  const updateDraftPricing = (
    draftId: string,
    patch: Partial<
      Pick<
        ScannedEntryDraft,
        | "costInputValue"
        | "freightChargesPct"
        | "taxPct"
        | "cardFeePct"
        | "netMarginPct"
      >
    >,
  ) => {
    setDrafts((curr) =>
      curr.map((d) => {
        if (d.draftId !== draftId) return d;
        const next = { ...d, ...patch };
        const rawCost = Number(next.costInputValue.replace(",", ".")) || 0;
        const baseCost = getBaseUnitCost(rawCost, next.costInputMode, next.packaging.factorToBase);
        const effCost = calcEffectiveUnitCost(baseCost, Number(next.freightChargesPct) || 0);
        const tax = Number(next.taxPct) || 0;
        const card = Number(next.cardFeePct) || 0;
        const margin = Number(next.netMarginPct) || 0;
        const nextSale = calcSalePriceMarkupDivisor(effCost, tax, card, margin);
        return {
          ...next,
          salePriceUnit: nextSale > 0 ? nextSale.toFixed(2) : "0.00",
        };
      }),
    );
  };

  const handleSwitchCostMode = (draftId: string, newMode: "UN" | "PACK") => {
    setDrafts((curr) =>
      curr.map((d) => {
        if (d.draftId !== draftId || d.costInputMode === newMode) return d;
        const factor = Math.max(1, d.packaging.factorToBase);
        const currentVal = Number(d.costInputValue.replace(",", ".")) || 0;
        const convertedVal = newMode === "PACK" ? currentVal * factor : currentVal / factor;
        return {
          ...d,
          costInputMode: newMode,
          costInputValue: convertedVal.toFixed(2),
        };
      }),
    );
  };

  const handleSalePriceChange = (draftId: string, rawSalePrice: string) => {
    setDrafts((curr) =>
      curr.map((d) => {
        if (d.draftId !== draftId) return d;
        const saleVal = Number(rawSalePrice.replace(",", ".")) || 0;
        const rawCost = Number(d.costInputValue.replace(",", ".")) || 0;
        const baseCost = getBaseUnitCost(rawCost, d.costInputMode, d.packaging.factorToBase);
        const effCost = calcEffectiveUnitCost(baseCost, Number(d.freightChargesPct) || 0);
        const metrics = calcNetProfitAndMargin(
          saleVal,
          effCost,
          Number(d.taxPct) || 0,
          Number(d.cardFeePct) || 0,
        );
        return {
          ...d,
          salePriceUnit: rawSalePrice,
          netMarginPct: String(metrics.netMarginPct),
        };
      }),
    );
  };

  const handleConfirm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    if (drafts.length === 0) {
      setFormError("Bipe ao menos um produto antes de confirmar a entrada.");
      return;
    }

    const items: BarcodeEntryConfirmItem[] = [];
    for (const d of drafts) {
      if (!Number.isFinite(d.rawQuantity) || d.rawQuantity <= 0) {
        setFormError(`Informe uma quantidade válida para ${d.product.description}.`);
        return;
      }
      const tax = Math.max(0, Number(d.taxPct) || 0);
      const card = Math.max(0, Number(d.cardFeePct) || 0);
      const margin = Number(d.netMarginPct) || 0;
      if (tax + card + margin >= 100) {
        setFormError(
          `A soma de impostos + taxa cartão + lucro líquido em ${d.product.description} deve ser menor que 100%.`,
        );
        return;
      }
      const rawCost = Number(d.costInputValue.replace(",", ".")) || 0;
      const baseCost = getBaseUnitCost(rawCost, d.costInputMode, d.packaging.factorToBase);
      const effCost = calcEffectiveUnitCost(baseCost, Number(d.freightChargesPct) || 0);
      const salePriceUnit = Number(d.salePriceUnit.replace(",", ".")) || 0;
      if (effCost <= 0 || salePriceUnit <= 0) {
        setFormError(`Informe custo e venda válidos para ${d.product.description}.`);
        return;
      }

      items.push({
        productId: d.product.id,
        packaging: d.packaging,
        rawQuantity: d.rawQuantity,
        baseQuantity: d.rawQuantity * d.packaging.factorToBase,
        supplier: d.supplier.trim() || defaultSupplier,
        batchCode: d.batchCode.trim() || generateBatchCode("L"),
        expiryDate: d.expiryDate.trim(),
        unitCost: effCost,
        freightChargesPct: Math.max(0, Number(d.freightChargesPct) || 0),
        taxPct: tax,
        cardFeePct: card,
        netMarginPct: margin,
        salePriceUnit: Number(salePriceUnit.toFixed(2)),
        updatePackagingPrices: d.updatePackagingPrices,
        note: generalNote.trim() || "Entrada por bip no estoque",
      });
    }

    onConfirmEntries(items);
    onClose();
  };

  // Botões de simulação rápida de bip (exibindo unidade e primeira caixa/fardo)
  const quickSimBarcodes = products.slice(0, 4).flatMap((p) => {
    const pkgs = ensureProductPackagings(p);
    return pkgs.slice(0, 2).map((pkg) => ({
      label: `${p.description.split(" ").slice(0, 2).join(" ")} (${pkg.unitCode} ×${pkg.factorToBase})`,
      barcode: pkg.barcode,
    }));
  });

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
        className="max-h-[92vh] w-full max-w-[880px] overflow-y-auto rounded-[14px] bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="text-[18px] font-bold text-slate-900">
              Entrada de Estoque por Bip (Custo + Margem → Venda)
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Bipe a unidade, pacote (PCT), fardo (FD), kit (KIT), peça (PÇ) ou caixa (CX); a conversão e o markup divisor são automáticos.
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

        <form onSubmit={handleConfirm} className="mt-4 space-y-4">
          {/* Leitor de código de barras + Fornecedor padrão */}
          <div className="rounded-[10px] border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-7">
                <label htmlFor="bip-input" className="block text-[11px] font-semibold text-slate-700">
                  Leitor de Código de Barras (EAN)
                </label>
                <div className="mt-1 flex gap-2">
                  <div className="relative flex-1">
                    <ViewColumnsIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="bip-input"
                      type="text"
                      value={barcodeInput}
                      onChange={(e) => setBarcodeInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleScanBarcode(barcodeInput);
                        }
                      }}
                      placeholder="Bipe ou digite o código da unidade ou caixa..."
                      className="h-[36px] w-full rounded-[8px] border border-slate-300 bg-white pl-9 pr-3 font-mono text-[12px] text-slate-800 focus:border-[#203f9f] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleScanBarcode(barcodeInput)}
                    className="h-[36px] shrink-0 rounded-[8px] bg-[#203f9f] px-4 text-[12px] font-semibold text-white hover:bg-[#153488]"
                  >
                    Ler Bip
                  </button>
                </div>
              </div>

              <div className="sm:col-span-5">
                <label htmlFor="bip-supplier" className="block text-[11px] font-semibold text-slate-700">
                  Fornecedor da Compra
                </label>
                <select
                  id="bip-supplier"
                  value={defaultSupplier}
                  onChange={(e) => setDefaultSupplier(e.target.value)}
                  className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 bg-white px-2.5 text-[12px] text-slate-800"
                >
                  {supplierOptions.map((sup) => (
                    <option key={sup} value={sup}>
                      {sup}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={continuousMode}
                  onChange={(e) => setContinuousMode(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#203f9f]"
                />
                <span>Modo Bip Contínuo (+1 por bip repetido)</span>
              </label>

              <input
                type="text"
                value={generalNote}
                onChange={(e) => setGeneralNote(e.target.value)}
                placeholder="Nota / Observação (ex.: NF 1045)"
                aria-label="Nota ou observação"
                className="h-[32px] w-full rounded-[8px] border border-slate-300 bg-white px-3 text-[11px] text-slate-700 sm:w-[260px]"
              />
            </div>

            {quickSimBarcodes.length > 0 && (
              <div className="border-t border-slate-200 pt-2.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Simular Bip Rápido:
                </span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {quickSimBarcodes.map((sim) => (
                    <button
                      key={`${sim.label}-${sim.barcode}`}
                      type="button"
                      onClick={() => handleScanBarcode(sim.barcode)}
                      className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[10px] font-semibold text-slate-700 hover:border-[#203f9f] hover:text-[#203f9f]"
                    >
                      {sim.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Alerta de EAN desconhecido */}
          {unknownBarcode && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-amber-300 bg-amber-50 p-3.5 text-[12px] text-amber-900">
              <div className="flex items-center gap-2">
                <ExclamationTriangleIcon className="h-5 w-5 shrink-0 text-amber-600" />
                <span>
                  Código <strong className="font-mono">{unknownBarcode}</strong> não encontrado em
                  nenhum produto ou embalagem.
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {onRequestLinkUnknownBarcode && (
                  <button
                    type="button"
                    onClick={() => {
                      const code = unknownBarcode;
                      onClose();
                      onRequestLinkUnknownBarcode(code);
                    }}
                    className="inline-flex h-[30px] items-center gap-1 rounded-[6px] border border-amber-400 bg-white px-2.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    <QrCodeIcon className="h-3.5 w-3.5" />
                    <span>+ Vincular a Produto Existente</span>
                  </button>
                )}
                {onRequestCreateProductUnknownBarcode && (
                  <button
                    type="button"
                    onClick={() => {
                      const code = unknownBarcode;
                      onClose();
                      onRequestCreateProductUnknownBarcode(code);
                    }}
                    className="inline-flex h-[30px] items-center gap-1 rounded-[6px] bg-amber-600 px-2.5 text-[11px] font-semibold text-white hover:bg-amber-700"
                  >
                    <PlusIcon className="h-3.5 w-3.5" />
                    <span>+ Cadastrar Produto</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {formError && (
            <div className="rounded-[8px] border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700">
              {formError}
            </div>
          )}

          {/* Lista de itens bipados */}
          {drafts.length === 0 ? (
            <div className="rounded-[10px] border border-dashed border-slate-300 py-8 text-center text-[12px] text-slate-400">
              Nenhum item bipado nesta sessão. Utilize o leitor acima ou os botões de simulação.
            </div>
          ) : (
            <div className="space-y-3">
              {drafts.map((draft) => {
                const rawCost = Number(draft.costInputValue.replace(",", ".")) || 0;
                const baseUnitCost = getBaseUnitCost(
                  rawCost,
                  draft.costInputMode,
                  draft.packaging.factorToBase,
                );
                const effCost = calcEffectiveUnitCost(
                  baseUnitCost,
                  Number(draft.freightChargesPct) || 0,
                );
                const saleVal = Number(draft.salePriceUnit.replace(",", ".")) || 0;
                const profitMetrics = calcNetProfitAndMargin(
                  saleVal,
                  effCost,
                  Number(draft.taxPct) || 0,
                  Number(draft.cardFeePct) || 0,
                );
                const totalBaseAdded = draft.rawQuantity * draft.packaging.factorToBase;
                const secondaryPkgs = ensureProductPackagings(draft.product).filter(
                  (p) => !p.isBase && p.factorToBase > 1,
                );

                return (
                  <div
                    key={draft.draftId}
                    className="rounded-[10px] border border-slate-200 bg-white p-4 shadow-2xs space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                      <div>
                        <h3 className="text-[13px] font-bold text-slate-900">
                          {draft.product.description}
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Bipado: <strong>{draft.packaging.label}</strong> ({draft.packaging.unitCode}{" "}
                          ×{draft.packaging.factorToBase}) • EAN:{" "}
                          <span className="font-mono">{draft.packaging.barcode}</span> •{" "}
                          <strong className="text-[#203f9f]">
                            +{totalBaseAdded} {draft.product.unit} no estoque
                          </strong>
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remover item ${draft.product.description}`}
                        onClick={() =>
                          setDrafts((curr) => curr.filter((x) => x.draftId !== draft.draftId))
                        }
                        className="rounded p-1 text-rose-500 hover:bg-rose-50"
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Linha 1: Qtd, Unidade/Sigla, Fornecedor, Lote, Validade */}
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600">
                          Qtd ({draft.packaging.unitCode}) *
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={draft.rawQuantity}
                          onChange={(e) =>
                            setDrafts((curr) =>
                              curr.map((x) =>
                                x.draftId === draft.draftId
                                  ? { ...x, rawQuantity: Math.max(1, Number(e.target.value) || 1) }
                                  : x,
                              ),
                            )
                          }
                          className="mt-1 h-[32px] w-full rounded-[6px] border border-slate-300 px-2.5 text-[12px] font-bold text-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600">
                          Unidade / Sigla
                        </label>
                        <select
                          aria-label="Unidade da entrada"
                          value={draft.packaging.unitCode}
                          onChange={(e) => {
                            const nextUnit = e.target.value;
                            setDrafts((curr) =>
                              curr.map((x) =>
                                x.draftId === draft.draftId
                                  ? {
                                      ...x,
                                      packaging: {
                                        ...x.packaging,
                                        unitCode: nextUnit,
                                        label: getInventoryUnitName(nextUnit),
                                      },
                                    }
                                  : x,
                              ),
                            );
                          }}
                          className="mt-1 h-[32px] w-full rounded-[6px] border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-800"
                        >
                          {!INVENTORY_UNITS.some((u) => u.value === draft.packaging.unitCode) && (
                            <option value={draft.packaging.unitCode}>
                              {draft.packaging.unitCode}
                            </option>
                          )}
                          {INVENTORY_UNITS.map((unitOption) => (
                            <option key={unitOption.value} value={unitOption.value}>
                              {unitOption.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600">
                          Fornecedor do Lote *
                        </label>
                        <select
                          value={draft.supplier}
                          onChange={(e) =>
                            setDrafts((curr) =>
                              curr.map((x) =>
                                x.draftId === draft.draftId ? { ...x, supplier: e.target.value } : x,
                              ),
                            )
                          }
                          className="mt-1 h-[32px] w-full rounded-[6px] border border-slate-300 bg-white px-2 text-[11px] text-slate-800"
                        >
                          {supplierOptions.map((sup) => (
                            <option key={sup} value={sup}>
                              {sup}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600">
                          Código do Lote
                        </label>
                        <input
                          type="text"
                          value={draft.batchCode}
                          onChange={(e) =>
                            setDrafts((curr) =>
                              curr.map((x) =>
                                x.draftId === draft.draftId ? { ...x, batchCode: e.target.value } : x,
                              ),
                            )
                          }
                          className="mt-1 h-[32px] w-full rounded-[6px] border border-slate-300 px-2.5 font-mono text-[11px] text-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600">
                          Validade (opcional)
                        </label>
                        <input
                          type="date"
                          value={draft.expiryDate}
                          onChange={(e) =>
                            setDrafts((curr) =>
                              curr.map((x) =>
                                x.draftId === draft.draftId
                                  ? { ...x, expiryDate: e.target.value }
                                  : x,
                              ),
                            )
                          }
                          className="mt-1 h-[32px] w-full rounded-[6px] border border-slate-300 px-2 text-[11px] text-slate-800"
                        />
                      </div>
                    </div>

                    {/* Linha 2: Motor de Custo & Markup Divisor */}
                    <div className="grid grid-cols-2 gap-2.5 rounded-[8px] bg-slate-50 p-3 sm:grid-cols-6">
                      <div className="col-span-2 sm:col-span-1">
                        <div className="flex items-center justify-between">
                          <label className="text-[10px] font-semibold text-slate-600">
                            Custo ({draft.costInputMode === "PACK" ? draft.packaging.unitCode : draft.product.unit}) *
                          </label>
                          {draft.packaging.factorToBase > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                handleSwitchCostMode(
                                  draft.draftId,
                                  draft.costInputMode === "UN" ? "PACK" : "UN",
                                )
                              }
                              className="text-[9px] font-bold text-[#203f9f] underline"
                            >
                              {draft.costInputMode === "UN"
                                ? `Usar ${draft.packaging.unitCode}`
                                : `Usar ${draft.product.unit}`}
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          value={draft.costInputValue}
                          onChange={(e) =>
                            updateDraftPricing(draft.draftId, { costInputValue: e.target.value })
                          }
                          className="mt-1 h-[32px] w-full rounded-[6px] border border-slate-300 bg-white px-2 font-mono text-[12px] text-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600">
                          Frete / Enc. (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="0.5"
                          value={draft.freightChargesPct}
                          onChange={(e) =>
                            updateDraftPricing(draft.draftId, { freightChargesPct: e.target.value })
                          }
                          className="mt-1 h-[32px] w-full rounded-[6px] border border-slate-300 bg-white px-2 text-[12px] text-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600">
                          Impostos (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="0.5"
                          value={draft.taxPct}
                          onChange={(e) =>
                            updateDraftPricing(draft.draftId, { taxPct: e.target.value })
                          }
                          className="mt-1 h-[32px] w-full rounded-[6px] border border-slate-300 bg-white px-2 text-[12px] text-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600">
                          Taxa Cartão (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="0.5"
                          value={draft.cardFeePct}
                          onChange={(e) =>
                            updateDraftPricing(draft.draftId, { cardFeePct: e.target.value })
                          }
                          className="mt-1 h-[32px] w-full rounded-[6px] border border-slate-300 bg-white px-2 text-[12px] text-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600">
                          Lucro Líquido (%) *
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          value={draft.netMarginPct}
                          onChange={(e) =>
                            updateDraftPricing(draft.draftId, { netMarginPct: e.target.value })
                          }
                          className="mt-1 h-[32px] w-full rounded-[6px] border border-slate-300 bg-white px-2 text-[12px] text-slate-800"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600">
                          Venda Unitário ({draft.product.unit})
                        </label>
                        <input
                          type="text"
                          value={draft.salePriceUnit}
                          onChange={(e) => handleSalePriceChange(draft.draftId, e.target.value)}
                          className="mt-1 h-[32px] w-full rounded-[6px] border border-[#203f9f] bg-white px-2 font-mono text-[12px] font-bold text-[#203f9f]"
                        />
                      </div>
                    </div>

                    {/* Resumo financeiro & propagação para embalagens */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                      <div className="flex flex-wrap gap-x-4 gap-y-1">
                        <span>
                          Custo Efetivo:{" "}
                          <strong className="font-mono text-slate-800">
                            {formatCurrency(effCost)}/{draft.product.unit}
                          </strong>
                        </span>
                        <span>
                          Markup:{" "}
                          <strong className="font-mono text-slate-800">
                            +{profitMetrics.markupPct.toFixed(1)}%
                          </strong>
                        </span>
                        <span>
                          Lucro Líq.:{" "}
                          <strong
                            className={`font-mono ${
                              profitMetrics.netProfit >= 0 ? "text-[#008f58]" : "text-rose-600"
                            }`}
                          >
                            {formatCurrency(profitMetrics.netProfit)}/{draft.product.unit}
                          </strong>
                        </span>
                      </div>

                      {secondaryPkgs.length > 0 && (
                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-700">
                          <input
                            type="checkbox"
                            checked={draft.updatePackagingPrices}
                            onChange={(e) =>
                              setDrafts((curr) =>
                                curr.map((x) =>
                                  x.draftId === draft.draftId
                                    ? { ...x, updatePackagingPrices: e.target.checked }
                                    : x,
                                ),
                              )
                            }
                            className="h-3.5 w-3.5 rounded border-slate-300"
                          />
                          <span>
                            Recalcular preços das embalagens (
                            {secondaryPkgs
                              .map(
                                (p) =>
                                  `${p.unitCode}: ${formatCurrency(
                                    draft.updatePackagingPrices
                                      ? saleVal * p.factorToBase
                                      : calcPackagingRegularPrice(draft.product, p),
                                  )}`,
                              )
                              .join(" · ")}
                            )
                          </span>
                        </label>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="h-[36px] rounded-[8px] border border-slate-300 bg-white px-4 text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={drafts.length === 0}
              className="h-[36px] rounded-[8px] bg-[#00a86b] px-5 text-[12px] font-semibold text-white hover:bg-[#008f58] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Confirmar Entrada ({drafts.length} {drafts.length === 1 ? "lote" : "lotes"})
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// 2. StockAdjustModal (Saída Manual / Descarte FEFO ou Ajuste por Contagem)
// ============================================================================

export interface StockAdjustConfirmPayload {
  productId: string;
  mode: "SAIDA" | "AJUSTE";
  quantity: number;
  rawQuantity?: number;
  packaging?: ProductPackaging;
  reason: string;
}

export interface StockAdjustModalProps {
  isOpen: boolean;
  products: InventoryProduct[];
  getCurrentStock: (productId: string) => number;
  initialProductId?: string;
  initialMode?: "SAIDA" | "AJUSTE";
  onClose: () => void;
  onConfirm: (payload: StockAdjustConfirmPayload) => void;
}

export function StockAdjustModal({
  isOpen,
  products,
  getCurrentStock,
  initialProductId = "",
  initialMode = "SAIDA",
  onClose,
  onConfirm,
}: StockAdjustModalProps) {
  const titleId = useId();
  const [mode, setMode] = useState<"SAIDA" | "AJUSTE">(initialMode);
  const [productId, setProductId] = useState("");
  const [packagingId, setPackagingId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    const chosenId = initialProductId || products[0]?.id || "";
    setMode(initialMode);
    setProductId(chosenId);
    const chosenProd = products.find((p) => p.id === chosenId) ?? products[0];
    const pkgs = chosenProd ? ensureProductPackagings(chosenProd) : [];
    const basePkg = pkgs.find((p) => p.isBase || p.factorToBase === 1) ?? pkgs[0];
    setPackagingId(basePkg?.id ?? "");
    const currStock = chosenId ? getCurrentStock(chosenId) : 0;
    setQuantity(initialMode === "AJUSTE" ? String(currStock) : "1");
    setReason("");
  }, [getCurrentStock, initialMode, initialProductId, isOpen, products]);

  if (!isOpen) return null;

  const selectedProduct = products.find((p) => p.id === productId) ?? products[0] ?? null;
  const currentStock = selectedProduct ? getCurrentStock(selectedProduct.id) : 0;
  const availablePackagings = selectedProduct
    ? ensureProductPackagings(selectedProduct)
    : [];
  const selectedPackaging =
    mode === "SAIDA"
      ? availablePackagings.find((p) => p.id === packagingId) ??
        availablePackagings[0] ??
        null
      : null;
  const activeFactor =
    mode === "SAIDA" && selectedPackaging
      ? Math.max(1, selectedPackaging.factorToBase)
      : 1;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!selectedProduct) {
      setError("Selecione um produto.");
      return;
    }

    const parsedQty = Number(quantity);
    if (!Number.isFinite(parsedQty) || parsedQty < 0 || (mode === "SAIDA" && parsedQty <= 0)) {
      setError(
        mode === "SAIDA"
          ? "Informe uma quantidade positiva para baixa."
          : "Informe uma quantidade contada válida (>= 0).",
      );
      return;
    }

    const roundedRaw = Math.round(parsedQty);
    const baseQuantity = mode === "SAIDA" ? roundedRaw * activeFactor : roundedRaw;

    if (mode === "SAIDA" && baseQuantity > currentStock) {
      setError(
        `Quantidade solicitada (${baseQuantity} ${selectedProduct.unit}) superior ao saldo atual (${currentStock} ${selectedProduct.unit}).`,
      );
      return;
    }

    const cleanReason = reason.trim();
    if (!cleanReason) {
      setError("Informe o motivo da movimentação.");
      return;
    }

    onConfirm({
      productId: selectedProduct.id,
      mode,
      quantity: baseQuantity,
      rawQuantity: mode === "SAIDA" ? roundedRaw : undefined,
      packaging: mode === "SAIDA" ? (selectedPackaging ?? undefined) : undefined,
      reason: cleanReason,
    });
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
        className="w-full max-w-[480px] rounded-[14px] bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="text-[18px] font-bold text-slate-900">
              Baixa ou Ajuste de Estoque
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Baixas consomem lotes por FEFO; contagens reconciliam o inventário físico.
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
          <div className="grid grid-cols-2 gap-2 rounded-[8px] bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode("SAIDA");
                setQuantity("1");
              }}
              className={`h-[32px] rounded-[6px] text-[12px] font-semibold transition-colors ${
                mode === "SAIDA" ? "bg-white text-[#203f9f] shadow-2xs" : "text-slate-600"
              }`}
            >
              Saída / Baixa Manual
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("AJUSTE");
                setQuantity(String(currentStock));
              }}
              className={`h-[32px] rounded-[6px] text-[12px] font-semibold transition-colors ${
                mode === "AJUSTE" ? "bg-white text-[#203f9f] shadow-2xs" : "text-slate-600"
              }`}
            >
              Ajuste (Contagem)
            </button>
          </div>

          {error && (
            <div className="rounded-[8px] border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="adj-product" className="block text-[11px] font-semibold text-slate-700">
              Produto
            </label>
            <select
              id="adj-product"
              value={selectedProduct?.id ?? ""}
              onChange={(e) => {
                const nextId = e.target.value;
                setProductId(nextId);
                const nextProd = products.find((p) => p.id === nextId);
                const nextPkgs = nextProd ? ensureProductPackagings(nextProd) : [];
                const nextBase = nextPkgs.find((p) => p.isBase || p.factorToBase === 1) ?? nextPkgs[0];
                setPackagingId(nextBase?.id ?? "");
                if (mode === "AJUSTE") {
                  setQuantity(String(getCurrentStock(nextId)));
                }
              }}
              className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 bg-white px-2.5 text-[12px] text-slate-800"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.description} (Saldo: {getCurrentStock(p.id)} {p.unit})
                </option>
              ))}
            </select>
          </div>

          {mode === "SAIDA" && availablePackagings.length > 1 && (
            <div>
              <label htmlFor="adj-pkg" className="block text-[11px] font-semibold text-slate-700">
                Embalagem da Baixa
              </label>
              <select
                id="adj-pkg"
                value={selectedPackaging?.id ?? ""}
                onChange={(e) => setPackagingId(e.target.value)}
                className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 bg-white px-2.5 text-[12px] text-slate-800"
              >
                {availablePackagings.map((pkg) => (
                  <option key={pkg.id} value={pkg.id}>
                    {pkg.label} ({pkg.unitCode} ×{pkg.factorToBase} {selectedProduct?.unit ?? "UN"})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="adj-qty" className="block text-[11px] font-semibold text-slate-700">
              {mode === "SAIDA"
                ? `Quantidade a Baixar (${selectedPackaging?.unitCode ?? selectedProduct?.unit ?? "UN"}) *`
                : `Nova Quantidade Contada (${selectedProduct?.unit ?? "UN"}) *`}
            </label>
            <input
              id="adj-qty"
              type="number"
              min={mode === "SAIDA" ? 1 : 0}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 px-3 text-[12px] font-bold text-slate-800"
            />
            {mode === "SAIDA" && activeFactor > 1 && (
              <p className="mt-1 text-[10px] font-semibold text-[#203f9f]">
                Baixa automática na Unidade Base:{" "}
                {(Math.max(0, Math.round(Number(quantity) || 0)) * activeFactor)} {selectedProduct?.unit ?? "UN"}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="adj-reason" className="block text-[11px] font-semibold text-slate-700">
              Motivo *
            </label>
            <input
              id="adj-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                mode === "SAIDA"
                  ? "Ex.: Descarte de lote vencido / quebra"
                  : "Ex.: Inventário físico mensal"
              }
              className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 px-3 text-[12px] text-slate-800"
            />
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
              Confirmar Movimentação
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
