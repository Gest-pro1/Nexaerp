"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  MagnifyingGlassIcon,
  PencilSquareIcon,
  PlusIcon,
  QrCodeIcon,
  TagIcon,
  TrashIcon,
  ViewColumnsIcon,
} from "@heroicons/react/24/outline";
import { INVENTORY_CATEGORIES, type InventoryProduct, type ProductPackaging } from "@/lib/market-inventory";
import {
  calcPackagingMarginPct,
  calcPackagingRegularPrice,
  computePackagingStockBreakdown,
  ensureProductPackagings,
  getActivePromotionForProduct,
  getBestPromotionForPackaging,
  getProductSellableStock,
  getProductTotalStock,
  type Promotion,
  type StockBatch,
} from "@/lib/market-erp-flow";
import {
  PackagingModal,
  ProductFormModal,
  ProductLabelModal,
} from "./product-modals";

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function formatCurrency(value: number): string {
  return brlFormatter.format(value);
}

export interface ProductsScreenProps {
  products: InventoryProduct[];
  batches: StockBatch[];
  promotions: Promotion[];
  initialSearchQuery?: string;
  onSaveProduct: (product: InventoryProduct, isEdit: boolean) => void;
  onDeleteProduct: (productId: string) => void;
  onAddPackaging: (productId: string, packaging: ProductPackaging) => void;
  onRemovePackaging: (productId: string, packagingId: string) => void;
  onOpenStockEntryForProduct?: (product: InventoryProduct) => void;
}

export default function ProductsScreen({
  products,
  batches,
  promotions,
  initialSearchQuery = "",
  onSaveProduct,
  onDeleteProduct,
  onAddPackaging,
  onRemovePackaging,
  onOpenStockEntryForProduct,
}: ProductsScreenProps) {
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [expandedProductIds, setExpandedProductIds] = useState<string[]>([]);

  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<InventoryProduct | null>(null);

  const [packagingModalProductId, setPackagingModalProductId] = useState<string | null>(null);
  const [labelModalProductId, setLabelModalProductId] = useState<string | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<InventoryProduct | null>(null);

  useEffect(() => {
    if (initialSearchQuery) {
      setSearchQuery(initialSearchQuery);
    }
  }, [initialSearchQuery]);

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
      if (!q) return true;
      const pkgs = ensureProductPackagings(p);
      return (
        p.description.toLowerCase().includes(q) ||
        (p.code ?? "").toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        pkgs.some((pkg) => pkg.barcode.toLowerCase().includes(q))
      );
    });
  }, [products, searchQuery, selectedCategory]);

  const nextSkuNumber = useMemo(() => {
    const maxCode = products.reduce((max, p) => {
      const n = Number(p.code);
      return Number.isFinite(n) && n > max ? n : max;
    }, 1000);
    return maxCode + 1;
  }, [products]);

  const toggleExpand = (productId: string) => {
    setExpandedProductIds((curr) =>
      curr.includes(productId) ? curr.filter((id) => id !== productId) : [...curr, productId],
    );
  };

  return (
    <div className="mx-auto max-w-[1280px] space-y-4">
      {/* Cabeçalho da tela */}
      <div className="-mx-5 -mt-5 mb-2 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4 lg:-mx-6 lg:-mt-6">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight text-[#203f9f]">
            Catálogo de Produtos
          </h1>
          <p className="text-[11px] text-slate-500">
            Cadastre itens na unidade base, vincule fardos/caixas (EANs) e gere etiquetas de gôndola.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingProduct(null);
            setIsProductModalOpen(true);
          }}
          className="inline-flex h-[36px] items-center gap-1.5 rounded-[8px] bg-[#203f9f] px-4 text-[12px] font-semibold text-white shadow-xs transition-colors hover:bg-[#153488]"
        >
          <PlusIcon className="h-4 w-4" />
          <span>Novo Produto</span>
        </button>
      </div>

      {/* Filtros */}
      <section className="flex flex-col gap-3 rounded-[10px] border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por nome, código SKU ou bipar EAN da unidade/caixa..."
            aria-label="Buscar produtos no catálogo"
            className="h-[36px] w-full rounded-[8px] border border-slate-200 bg-slate-50 pl-9 pr-3 text-[12px] text-slate-800 placeholder:text-slate-400 focus:border-[#203f9f] focus:bg-white focus:outline-none"
          />
        </div>

        <select
          aria-label="Filtrar categoria"
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="h-[36px] rounded-[8px] border border-slate-200 bg-white px-3 text-[12px] font-medium text-slate-700 focus:border-[#203f9f] focus:outline-none"
        >
          <option value="ALL">Todas as Categorias</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </section>

      {/* Tabela principal */}
      <section className="overflow-hidden rounded-[10px] border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-[14px] font-bold text-slate-800">
            Produtos &amp; Embalagens Vinculadas ({filteredProducts.length})
          </h2>
          <span className="text-[11px] text-slate-400">
            Clique na seta para expandir códigos de fardo/caixa
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-100 bg-[#f8fafc] text-[11px] font-semibold text-slate-600">
                <th className="w-10 px-3 py-2.5" aria-label="Expandir" />
                <th className="px-3 py-2.5">Código</th>
                <th className="px-3 py-2.5">Descrição</th>
                <th className="px-3 py-2.5">Categoria</th>
                <th className="px-3 py-2.5">Último Custo</th>
                <th className="px-3 py-2.5">Venda Unit.</th>
                <th className="px-3 py-2.5">Saldo (Estoque)</th>
                <th className="px-4 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[12px]">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-[12px] text-slate-400">
                    Nenhum produto encontrado para os filtros informados.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((product) => {
                  const isExpanded = expandedProductIds.includes(product.id);
                  const pkgs = ensureProductPackagings(product);
                  const totalStock = getProductTotalStock(product.id, batches);
                  const sellableStock = getProductSellableStock(product.id, batches);
                  const isLow = product.minStock > 0 && sellableStock <= product.minStock;
                  const activePromo = getActivePromotionForProduct(product, promotions);

                  return (
                    <Fragment key={product.id}>
                      <tr className="hover:bg-slate-50/70">
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            aria-label={`Expandir embalagens de ${product.description}`}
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

                        <td className="px-3 py-3 font-mono">
                          <span className="block font-bold text-slate-800">{product.code || "—"}</span>
                          <span className="text-[10px] text-slate-400">Base: {product.unit}</span>
                        </td>

                        <td className="px-3 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-slate-800">{product.description}</span>
                            {product.active === false && (
                              <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                                Inativo
                              </span>
                            )}
                            {product.allowPackageBreak === false && (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                Sem quebra
                              </span>
                            )}
                          </div>
                          <span className="mt-0.5 block font-mono text-[10px] text-slate-400">
                            EAN: {product.barcode} • {pkgs.length} embalagen(s)
                          </span>
                        </td>

                        <td className="px-3 py-3 text-slate-600">{product.category}</td>

                        <td className="px-3 py-3 font-mono font-semibold text-slate-700">
                          {product.unitCost > 0 ? formatCurrency(product.unitCost) : "A definir"}
                        </td>

                        <td className="px-3 py-3 font-mono">
                          {product.salePrice <= 0 ? (
                            <span className="text-[11px] text-slate-400">Sem preço</span>
                          ) : activePromo ? (
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-[#008f58]">
                                  {formatCurrency(activePromo.finalPrice)}
                                </span>
                                <span className="inline-flex items-center gap-0.5 rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold text-rose-700">
                                  <TagIcon className="h-2.5 w-2.5" />
                                  {activePromo.promotion.discountType === "PERCENTUAL"
                                    ? `-${activePromo.promotion.discountValue}%`
                                    : `-${formatCurrency(activePromo.promotion.discountValue)}`}
                                </span>
                              </div>
                              <span className="text-[10px] text-slate-400 line-through">
                                {formatCurrency(product.salePrice)}
                              </span>
                            </div>
                          ) : (
                            <span className="font-bold text-[#203f9f]">
                              {formatCurrency(product.salePrice)}
                            </span>
                          )}
                        </td>

                        <td className="px-3 py-3">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`font-bold ${
                                isLow ? "text-amber-600" : "text-slate-800"
                              }`}
                            >
                              {totalStock} {product.unit}
                            </span>
                            {isLow && (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                Baixo
                              </span>
                            )}
                          </div>
                          <span className="block text-[10px] text-slate-400">
                            Mín: {product.minStock} {product.unit}
                          </span>
                        </td>

                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              title="Adicionar nova embalagem (Fardo/Caixa)"
                              aria-label={`Adicionar embalagem ${product.description}`}
                              onClick={() => setPackagingModalProductId(product.id)}
                              className="rounded-md p-1.5 text-slate-600 hover:bg-blue-50 hover:text-[#203f9f]"
                            >
                              <QrCodeIcon className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              title="Gerar etiqueta de gôndola"
                              aria-label={`Gerar etiqueta ${product.description}`}
                              onClick={() => setLabelModalProductId(product.id)}
                              className="rounded-md p-1.5 text-slate-600 hover:bg-amber-50 hover:text-amber-700"
                            >
                              <TagIcon className="h-4 w-4" />
                            </button>
                            {onOpenStockEntryForProduct && (
                              <button
                                type="button"
                                title="Dar entrada no estoque por bip"
                                aria-label={`Dar entrada por bip ${product.description}`}
                                onClick={() => onOpenStockEntryForProduct(product)}
                                className="rounded-md p-1.5 text-slate-600 hover:bg-emerald-50 hover:text-[#008f58]"
                              >
                                <ViewColumnsIcon className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              title="Editar produto"
                              aria-label={`Editar produto ${product.description}`}
                              onClick={() => {
                                setEditingProduct(product);
                                setIsProductModalOpen(true);
                              }}
                              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <PencilSquareIcon className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              title="Excluir produto"
                              aria-label={`Excluir produto ${product.description}`}
                              onClick={() => setDeletingProduct(product)}
                              className="rounded-md p-1.5 text-rose-500 hover:bg-rose-50 hover:text-rose-700"
                            >
                              <TrashIcon className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={8} className="px-6 py-3">
                            <div className="overflow-hidden rounded-[8px] border border-slate-200 bg-white">
                              <table className="w-full text-left text-[11px]">
                                <thead>
                                  <tr className="border-b border-slate-100 bg-slate-50 text-slate-500">
                                    <th className="px-3 py-2 font-semibold">Embalagem</th>
                                    <th className="px-3 py-2 font-semibold">Sigla</th>
                                    <th className="px-3 py-2 font-semibold">Fator de Conversão</th>
                                    <th className="px-3 py-2 font-semibold">Saldo Equivalente</th>
                                    <th className="px-3 py-2 font-semibold">Código de Barras (EAN)</th>
                                    <th className="px-3 py-2 font-semibold">Preço / Margem</th>
                                    <th className="px-3 py-2 text-right font-semibold">Remover</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {pkgs.map((pkg) => {
                                    const regPrice = calcPackagingRegularPrice(product, pkg);
                                    const bestPromo = getBestPromotionForPackaging(
                                      product,
                                      pkg,
                                      promotions,
                                    );
                                    const finalPrice = bestPromo ? bestPromo.finalPrice : regPrice;
                                    const breakdown = computePackagingStockBreakdown(
                                      totalStock,
                                      pkg,
                                      product.unit,
                                    );
                                    const pkgMargin = calcPackagingMarginPct(
                                      product.unitCost,
                                      pkg,
                                      regPrice,
                                    );

                                    return (
                                      <tr key={pkg.id}>
                                        <td className="px-3 py-2 font-semibold text-slate-800">
                                          {pkg.label}
                                          {pkg.isBase && (
                                            <span className="ml-2 rounded bg-blue-50 px-1.5 py-0.5 text-[9px] font-bold text-[#203f9f]">
                                              Base
                                            </span>
                                          )}
                                        </td>
                                        <td className="px-3 py-2 font-mono">{pkg.unitCode}</td>
                                        <td className="px-3 py-2 font-mono">
                                          ×{pkg.factorToBase} {product.unit}
                                        </td>
                                        <td className="px-3 py-2 font-mono font-semibold text-[#203f9f]">
                                          {breakdown.formatted}
                                        </td>
                                        <td className="px-3 py-2 font-mono text-slate-600">
                                          {pkg.barcode}
                                        </td>
                                        <td className="px-3 py-2 font-mono font-bold text-slate-800">
                                          {product.salePrice <= 0 && !pkg.salePriceOverride ? (
                                            "—"
                                          ) : (
                                            <div>
                                              {bestPromo && finalPrice < regPrice ? (
                                                <span>
                                                  <span className="text-[#008f58]">
                                                    {formatCurrency(finalPrice)}
                                                  </span>{" "}
                                                  <span className="text-[10px] font-normal text-slate-400 line-through">
                                                    {formatCurrency(regPrice)}
                                                  </span>
                                                </span>
                                              ) : (
                                                <span>{formatCurrency(regPrice)}</span>
                                              )}
                                              {pkgMargin !== 0 && (
                                                <span className="block text-[10px] font-normal text-slate-500">
                                                  Margem: {pkgMargin}%
                                                </span>
                                              )}
                                            </div>
                                          )}
                                        </td>
                                        <td className="px-3 py-2 text-right">
                                          {!pkg.isBase ? (
                                            <button
                                              type="button"
                                              aria-label={`Remover ${pkg.label}`}
                                              onClick={() => onRemovePackaging(product.id, pkg.id)}
                                              className="rounded p-1 text-rose-500 hover:bg-rose-50"
                                            >
                                              <TrashIcon className="h-3.5 w-3.5" />
                                            </button>
                                          ) : (
                                            <span className="text-[10px] text-slate-400">Obrigatória</span>
                                          )}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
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
      </section>

      {/* Modais */}
      <ProductFormModal
        isOpen={isProductModalOpen}
        editingProduct={editingProduct}
        nextSkuNumber={nextSkuNumber}
        onClose={() => {
          setIsProductModalOpen(false);
          setEditingProduct(null);
        }}
        onSave={onSaveProduct}
        onRequestAddPackaging={(prod) => setPackagingModalProductId(prod.id)}
      />

      <PackagingModal
        isOpen={Boolean(packagingModalProductId)}
        products={products}
        initialProductId={packagingModalProductId ?? ""}
        onClose={() => setPackagingModalProductId(null)}
        onAddPackaging={onAddPackaging}
        onRemovePackaging={onRemovePackaging}
      />

      <ProductLabelModal
        isOpen={Boolean(labelModalProductId)}
        products={products}
        promotions={promotions}
        initialProductId={labelModalProductId ?? ""}
        onClose={() => setLabelModalProductId(null)}
      />

      {/* Confirmação de Exclusão */}
      {deletingProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
          onClick={() => setDeletingProduct(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Excluir Produto"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[400px] rounded-[14px] bg-white p-6 shadow-2xl"
          >
            <h2 className="text-[16px] font-bold text-slate-900">Excluir Produto</h2>
            <p className="mt-2 text-[12px] text-slate-600">
              Tem certeza que deseja excluir <strong>{deletingProduct.description}</strong> e seus
              lotes associados?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingProduct(null)}
                className="h-[34px] rounded-[8px] border border-slate-300 bg-white px-4 text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteProduct(deletingProduct.id);
                  setDeletingProduct(null);
                }}
                className="h-[34px] rounded-[8px] bg-rose-600 px-4 text-[12px] font-semibold text-white hover:bg-rose-700"
              >
                Confirmar Exclusão
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
