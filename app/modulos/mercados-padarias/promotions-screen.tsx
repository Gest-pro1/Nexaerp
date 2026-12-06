"use client";

import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import {
  MagnifyingGlassIcon,
  PencilSquareIcon,
  PlusIcon,
  TagIcon,
  TrashIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { INVENTORY_CATEGORIES, type InventoryProduct } from "@/lib/market-inventory";
import {
  calcDiscountedUnitPrice,
  formatIsoDateToBr,
  isPromotionCurrentlyValid,
  type Promotion,
  type PromotionDiscountType,
  type PromotionTargetType,
} from "@/lib/market-erp-flow";

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function formatCurrency(value: number): string {
  return brlFormatter.format(value);
}

export interface PromotionsScreenProps {
  products: InventoryProduct[];
  promotions: Promotion[];
  onSavePromotion: (promotion: Promotion, isEdit: boolean) => void;
  onTogglePromotion: (promotionId: string) => void;
  onDeletePromotion: (promotionId: string) => void;
}

export default function PromotionsScreen({
  products,
  promotions,
  onSavePromotion,
  onTogglePromotion,
  onDeletePromotion,
}: PromotionsScreenProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [targetFilter, setTargetFilter] = useState<"ALL" | PromotionTargetType>("ALL");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPromo, setEditingPromo] = useState<Promotion | null>(null);
  const [deletingPromo, setDeletingPromo] = useState<Promotion | null>(null);

  const activePromos = useMemo(
    () => promotions.filter((p) => isPromotionCurrentlyValid(p)),
    [promotions],
  );

  const categories = useMemo(() => {
    const set = new Set<string>(INVENTORY_CATEGORIES);
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set);
  }, [products]);

  const metrics = useMemo(() => {
    const prodIds = new Set<string>();
    const catNames = new Set<string>();
    for (const promo of activePromos) {
      if (promo.targetType === "PRODUTO") {
        prodIds.add(promo.targetId);
      } else {
        catNames.add(promo.targetId);
      }
    }
    return {
      activeCount: activePromos.length,
      productOffersCount: prodIds.size,
      categoryDiscountsCount: catNames.size,
    };
  }, [activePromos]);

  const filteredPromotions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return promotions.filter((promo) => {
      if (targetFilter !== "ALL" && promo.targetType !== targetFilter) return false;
      if (!q) return true;
      const targetName =
        promo.targetType === "PRODUTO"
          ? products.find((p) => p.id === promo.targetId)?.description ?? promo.targetId
          : promo.targetId;
      return (
        promo.name.toLowerCase().includes(q) || targetName.toLowerCase().includes(q)
      );
    });
  }, [products, promotions, searchQuery, targetFilter]);

  return (
    <div className="mx-auto max-w-[1280px] space-y-4">
      <div className="-mx-5 -mt-5 mb-2 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4 lg:-mx-6 lg:-mt-6">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight text-[#203f9f]">
            Promoções &amp; Descontos
          </h1>
          <p className="text-[11px] text-slate-500">
            Crie ofertas por produto ou categoria refletidas automaticamente no Catálogo, Etiquetas e PDV.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingPromo(null);
            setIsModalOpen(true);
          }}
          className="inline-flex h-[36px] items-center gap-1.5 rounded-[8px] bg-[#203f9f] px-4 text-[12px] font-semibold text-white hover:bg-[#153488]"
        >
          <PlusIcon className="h-4 w-4" />
          <span>Nova Promoção</span>
        </button>
      </div>

      {/* 3 KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <article className="rounded-[10px] border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <span className="text-[11px] font-semibold text-slate-500">Promoções Ativas</span>
          <p className="mt-1 text-[24px] font-bold text-[#203f9f]">{metrics.activeCount}</p>
        </article>
        <article className="rounded-[10px] border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <span className="text-[11px] font-semibold text-slate-500">Produtos em Oferta</span>
          <p className="mt-1 text-[24px] font-bold text-[#008f58]">
            {metrics.productOffersCount}
          </p>
        </article>
        <article className="rounded-[10px] border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <span className="text-[11px] font-semibold text-slate-500">Categorias com Desconto</span>
          <p className="mt-1 text-[24px] font-bold text-[#ff8d28]">
            {metrics.categoryDiscountsCount}
          </p>
        </article>
      </section>

      {/* Filtros */}
      <section className="flex flex-col gap-3 rounded-[10px] border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar campanha, produto ou categoria..."
            aria-label="Buscar promoções"
            className="h-[36px] w-full rounded-[8px] border border-slate-200 bg-slate-50 pl-9 pr-3 text-[12px] text-slate-800 focus:border-[#203f9f] focus:bg-white focus:outline-none"
          />
        </div>

        <select
          aria-label="Filtrar aplicação da promoção"
          value={targetFilter}
          onChange={(e) => setTargetFilter(e.target.value as "ALL" | PromotionTargetType)}
          className="h-[36px] rounded-[8px] border border-slate-200 bg-white px-3 text-[12px] font-medium text-slate-700"
        >
          <option value="ALL">Todas as Aplicações</option>
          <option value="PRODUTO">Por Produto</option>
          <option value="CATEGORIA">Por Categoria</option>
        </select>
      </section>

      {/* Tabela de Campanhas */}
      <section className="overflow-hidden rounded-[10px] border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-[14px] font-bold text-slate-800">
            Campanhas Promocionais Cadastradas ({filteredPromotions.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-100 bg-[#f8fafc] text-[11px] font-semibold text-slate-600">
                <th className="px-4 py-2.5">Campanha</th>
                <th className="px-3 py-2.5">Aplicação</th>
                <th className="px-3 py-2.5">Desconto</th>
                <th className="px-3 py-2.5">Impacto no Preço</th>
                <th className="px-3 py-2.5">Vigência</th>
                <th className="px-3 py-2.5">Ativa</th>
                <th className="px-4 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[12px]">
              {filteredPromotions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-400">
                    Nenhuma campanha promocional cadastrada.
                  </td>
                </tr>
              ) : (
                filteredPromotions.map((promo) => {
                  const targetProduct =
                    promo.targetType === "PRODUTO"
                      ? products.find((p) => p.id === promo.targetId)
                      : null;
                  const affectedInCategory =
                    promo.targetType === "CATEGORIA"
                      ? products.filter((p) => p.category === promo.targetId)
                      : [];
                  const sampleProd = targetProduct ?? affectedInCategory[0] ?? null;

                  return (
                    <tr key={promo.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-bold text-slate-800">
                        <div className="flex items-center gap-2">
                          <TagIcon className="h-4 w-4 text-[#ff8d28]" />
                          <span>{promo.name}</span>
                        </div>
                      </td>

                      <td className="px-3 py-3 text-slate-600">
                        {promo.targetType === "PRODUTO"
                          ? `Produto: ${targetProduct?.description ?? promo.targetId}`
                          : `Categoria: ${promo.targetId} (${affectedInCategory.length} itens)`}
                      </td>

                      <td className="px-3 py-3 font-mono font-bold text-rose-600">
                        {promo.discountType === "PERCENTUAL"
                          ? `-${promo.discountValue}%`
                          : `-${formatCurrency(promo.discountValue)} / UN`}
                      </td>

                      <td className="px-3 py-3 font-mono text-[11px]">
                        {sampleProd && sampleProd.salePrice > 0 ? (
                          <span>
                            <span className="text-slate-400 line-through">
                              {formatCurrency(sampleProd.salePrice)}
                            </span>{" "}
                            →{" "}
                            <strong className="text-[#008f58]">
                              {formatCurrency(calcDiscountedUnitPrice(sampleProd.salePrice, promo))}
                            </strong>
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>

                      <td className="px-3 py-3 text-[11px] text-slate-500">
                        {!promo.startDate && !promo.endDate
                          ? "Contínua"
                          : `${promo.startDate ? formatIsoDateToBr(promo.startDate) : "Início"} até ${
                              promo.endDate ? formatIsoDateToBr(promo.endDate) : "Indefinido"
                            }`}
                      </td>

                      <td className="px-3 py-3">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={promo.active}
                          aria-label={`Alternar promoção ${promo.name}`}
                          onClick={() => onTogglePromotion(promo.id)}
                          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                            promo.active ? "bg-[#00a86b]" : "bg-slate-300"
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              promo.active ? "translate-x-4" : "translate-x-0.5"
                            }`}
                          />
                        </button>
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Editar promoção ${promo.name}`}
                            onClick={() => {
                              setEditingPromo(promo);
                              setIsModalOpen(true);
                            }}
                            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <PencilSquareIcon className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Excluir promoção ${promo.name}`}
                            onClick={() => setDeletingPromo(promo)}
                            className="rounded-md p-1.5 text-rose-500 hover:bg-rose-50"
                          >
                            <TrashIcon className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <PromotionFormModal
        isOpen={isModalOpen}
        editingPromo={editingPromo}
        products={products}
        categories={categories}
        onClose={() => {
          setIsModalOpen(false);
          setEditingPromo(null);
        }}
        onSave={onSavePromotion}
      />

      {deletingPromo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
          onClick={() => setDeletingPromo(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Excluir Promoção"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[380px] rounded-[14px] bg-white p-6 shadow-2xl"
          >
            <h2 className="text-[16px] font-bold text-slate-900">Excluir Promoção</h2>
            <p className="mt-2 text-[12px] text-slate-600">
              Deseja remover a campanha <strong>{deletingPromo.name}</strong>?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingPromo(null)}
                className="h-[34px] rounded-[8px] border border-slate-300 bg-white px-4 text-[12px] font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeletePromotion(deletingPromo.id);
                  setDeletingPromo(null);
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

interface PromotionFormModalProps {
  isOpen: boolean;
  editingPromo: Promotion | null;
  products: InventoryProduct[];
  categories: string[];
  onClose: () => void;
  onSave: (promo: Promotion, isEdit: boolean) => void;
}

function PromotionFormModal({
  isOpen,
  editingPromo,
  products,
  categories,
  onClose,
  onSave,
}: PromotionFormModalProps) {
  const titleId = useId();
  const [name, setName] = useState("");
  const [targetType, setTargetType] = useState<PromotionTargetType>("PRODUTO");
  const [targetId, setTargetId] = useState("");
  const [discountType, setDiscountType] = useState<PromotionDiscountType>("PERCENTUAL");
  const [discountValue, setDiscountValue] = useState("10");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingPromo) {
      setName(editingPromo.name);
      setTargetType(editingPromo.targetType);
      setTargetId(editingPromo.targetId);
      setDiscountType(editingPromo.discountType);
      setDiscountValue(String(editingPromo.discountValue));
      setStartDate(editingPromo.startDate ?? "");
      setEndDate(editingPromo.endDate ?? "");
    } else {
      setName("");
      setTargetType("PRODUTO");
      setTargetId(products[0]?.id ?? "");
      setDiscountType("PERCENTUAL");
      setDiscountValue("10");
      setStartDate("");
      setEndDate("");
    }
  }, [editingPromo, isOpen, products]);

  if (!isOpen) return null;

  const sampleProduct =
    targetType === "PRODUTO"
      ? products.find((p) => p.id === targetId) ?? null
      : products.find((p) => p.category === targetId) ?? null;

  const parsedValue = Number(discountValue.replace(",", ".")) || 0;
  const simulatedPromo: Promotion = {
    id: editingPromo?.id ?? "preview",
    name: name || "Prévia",
    targetType,
    targetId,
    discountType,
    discountValue: parsedValue,
    active: true,
    createdAt: new Date().toISOString(),
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!name.trim() || !targetId) {
      setError("Informe o nome da campanha e o alvo do desconto.");
      return;
    }
    if (!Number.isFinite(parsedValue) || parsedValue <= 0) {
      setError("Informe um valor de desconto positivo.");
      return;
    }
    if (discountType === "PERCENTUAL" && parsedValue >= 100) {
      setError("O desconto percentual deve ser menor que 100%.");
      return;
    }

    onSave(
      {
        id: editingPromo?.id ?? `promo-${Date.now()}`,
        name: name.trim(),
        targetType,
        targetId,
        discountType,
        discountValue: Number(parsedValue.toFixed(2)),
        active: editingPromo ? editingPromo.active : true,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        createdAt: editingPromo?.createdAt ?? new Date().toISOString(),
      },
      Boolean(editingPromo),
    );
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
        className="w-full max-w-[520px] rounded-[14px] bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="text-[18px] font-bold text-slate-900">
            {editingPromo ? "Editar Promoção" : "Nova Promoção"}
          </h2>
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
          {error && (
            <div className="rounded-[8px] border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="promo-name" className="block text-[11px] font-semibold text-slate-700">
              Nome da Campanha *
            </label>
            <input
              id="promo-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Queima de Estoque"
              className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 px-3 text-[12px] text-slate-800"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="promo-target-type" className="block text-[11px] font-semibold text-slate-700">
                Aplicar Desconto em *
              </label>
              <select
                id="promo-target-type"
                value={targetType}
                onChange={(e) => {
                  const nextType = e.target.value as PromotionTargetType;
                  setTargetType(nextType);
                  setTargetId(
                    nextType === "PRODUTO" ? products[0]?.id ?? "" : categories[0] ?? "",
                  );
                }}
                className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 bg-white px-2.5 text-[12px] text-slate-800"
              >
                <option value="PRODUTO">Produto</option>
                <option value="CATEGORIA">Categoria</option>
              </select>
            </div>

            <div>
              <label htmlFor="promo-target" className="block text-[11px] font-semibold text-slate-700">
                {targetType === "PRODUTO" ? "Produto *" : "Categoria *"}
              </label>
              <select
                id="promo-target"
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 bg-white px-2.5 text-[12px] text-slate-800"
              >
                {targetType === "PRODUTO"
                  ? products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.description}
                      </option>
                    ))
                  : categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="promo-disc-type" className="block text-[11px] font-semibold text-slate-700">
                Tipo de Desconto *
              </label>
              <select
                id="promo-disc-type"
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as PromotionDiscountType)}
                className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 bg-white px-2.5 text-[12px] text-slate-800"
              >
                <option value="PERCENTUAL">Percentual (%)</option>
                <option value="VALOR_FIXO">Valor Fixo (R$ / UN)</option>
              </select>
            </div>

            <div>
              <label htmlFor="promo-disc-val" className="block text-[11px] font-semibold text-slate-700">
                Valor do Desconto *
              </label>
              <input
                id="promo-disc-val"
                type="text"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 px-3 text-[12px] font-bold text-slate-800"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="promo-start" className="block text-[11px] font-semibold text-slate-700">
                Data Início (opcional)
              </label>
              <input
                id="promo-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 px-2.5 text-[12px] text-slate-800"
              />
            </div>
            <div>
              <label htmlFor="promo-end" className="block text-[11px] font-semibold text-slate-700">
                Data Fim (opcional)
              </label>
              <input
                id="promo-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 h-[36px] w-full rounded-[8px] border border-slate-300 px-2.5 text-[12px] text-slate-800"
              />
            </div>
          </div>

          {sampleProduct && sampleProduct.salePrice > 0 && (
            <div className="rounded-[8px] border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[12px] text-emerald-900">
              Simulação do preço promocional ({sampleProduct.description}):{" "}
              <span className="line-through text-slate-500">
                {formatCurrency(sampleProduct.salePrice)}
              </span>{" "}
              →{" "}
              <strong className="font-mono text-[#008f58]">
                {formatCurrency(calcDiscountedUnitPrice(sampleProduct.salePrice, simulatedPromo))}
              </strong>
            </div>
          )}

          <p className="text-[10px] text-slate-400">
            Se houver mais de uma promoção válida para o mesmo item, o sistema aplica automaticamente
            o menor preço final no Catálogo, nas Etiquetas e no PDV.
          </p>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-[36px] rounded-[8px] border border-slate-300 bg-white px-4 text-[12px] font-semibold text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="h-[36px] rounded-[8px] bg-[#203f9f] px-4 text-[12px] font-semibold text-white hover:bg-[#153488]"
            >
              {editingPromo ? "Salvar Promoção" : "Criar Promoção"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
