import {
  formatExpirationDate,
  getInventoryUnitName,
  parseExpirationDate,
  type InventoryProduct,
  type InventorySupplier,
  type InventoryUnit,
  type ProductPackaging,
} from "@/lib/market-inventory";
import type {
  BestSellingProduct,
  DashboardPeriod,
  DashboardSale,
} from "@/lib/market-dashboard";
import type { BookletCustomer } from "@/lib/market-booklet";
import type { StoreGeneralSettings, SystemOperator } from "@/lib/market-settings";
import type { PosCartItem, PosPaymentMethod } from "@/lib/market-pos";

export type { ProductPackaging };

export type MarketOperationMenuId =
  | "inicio"
  | "pdv"
  | "caixa"
  | "produtos"
  | "estoque"
  | "promocoes"
  | "fornecedores"
  | "caderneta"
  | "configuracoes";

export const VALID_MARKET_MENUS: readonly MarketOperationMenuId[] = [
  "inicio",
  "pdv",
  "caixa",
  "produtos",
  "estoque",
  "promocoes",
  "fornecedores",
  "caderneta",
  "configuracoes",
];

export function isValidMarketMenuId(
  value: string | null | undefined,
): value is MarketOperationMenuId {
  return Boolean(
    value && (VALID_MARKET_MENUS as readonly string[]).includes(value),
  );
}

export interface PersistedCashierMovement {
  id: string;
  type: "withdrawal" | "supply" | "sale";
  amount: number;
  reason: string;
  createdAt: string;
}

export interface PersistedShiftSales {
  cashSales: number;
  pixSales: number;
  cardSales: number;
  bookletSales: number;
  salesCount: number;
}

export interface PersistedCashierClosing {
  id: string;
  closedAt: string;
  shiftTimeRange?: string;
  operatorName: string;
  terminalName?: string;
  initialFund: number;
  totalSales: number;
  expectedDrawer: number;
  physicalCount: number;
  difference: number;
  statusLabel?: "Aberto" | "Fechado";
  notes?: string;
  movements: PersistedCashierMovement[];
}

export type BaseUnit = InventoryUnit;

export type ErpMovementType = "ENTRADA" | "SAIDA" | "AJUSTE";

export type PromotionTargetType = "PRODUTO" | "CATEGORIA";

export type PromotionDiscountType = "PERCENTUAL" | "VALOR_FIXO";

export interface StockBatch {
  id: string;
  productId: string;
  batchCode: string;
  expiryDate: string; // YYYY-MM-DD ou "" para sem validade
  quantityBase: number;
  unitCost: number;
  salePriceAtEntry?: number;
  supplier: string;
  entryBarcode?: string;
  entryPackagingLabel?: string;
  receivedAt: string;
}

export interface ErpStockMovement {
  id: string;
  productId: string;
  productName: string;
  type: ErpMovementType;
  packagingLabel: string;
  unitCode: string;
  factorToBase: number;
  rawQuantity: number;
  baseQuantityDelta: number;
  baseUnit: string;
  unitCost: number;
  salePriceAtEntry?: number;
  totalCost: number;
  supplier: string;
  batchCode: string;
  reason: string;
  operator: string;
  createdAt: string;
}

export interface Promotion {
  id: string;
  name: string;
  targetType: PromotionTargetType;
  targetId: string;
  discountType: PromotionDiscountType;
  discountValue: number;
  active: boolean;
  startDate?: string;
  endDate?: string;
  createdAt: string;
}

export interface StockAlertSummary {
  lowStockProducts: { product: InventoryProduct; sellableStock: number }[];
  nearExpiryBatches: { batch: StockBatch; product: InventoryProduct; daysRemaining: number }[];
  expiredBatches: { batch: StockBatch; product: InventoryProduct; daysRemaining: number }[];
  nearExpiryProductCount: number;
  expiredProductCount: number;
  totalAlertCount: number;
}

export interface PersistedErpState {
  products: InventoryProduct[];
  batches: StockBatch[];
  movements: ErpStockMovement[];
  promotions: Promotion[];
  activeMenu?: MarketOperationMenuId;
  selectedPeriod?: DashboardPeriod;
  inventorySubTab?: "produtos" | "movimentacoes";
  settingsTab?: "general" | "operators";
  suppliers?: InventorySupplier[];
  customers?: BookletCustomer[];
  storeSettings?: StoreGeneralSettings;
  operators?: SystemOperator[];
  currentOperatorId?: string;
  isCashierOpen?: boolean;
  cashierInitialFund?: number;
  cashierOpenedAtTime?: string;
  cashierMovements?: PersistedCashierMovement[];
  cashierClosings?: PersistedCashierClosing[];
  shiftSales?: PersistedShiftSales;
  recordedSales?: DashboardSale[];
  bestSellers?: BestSellingProduct[];
  pdvCart?: PosCartItem[];
  pdvSelectedPayment?: PosPaymentMethod;
}

export const ERP_STORAGE_KEY = "nexa_erp_mercados_flow_v3";

const LEGACY_ERP_STORAGE_KEYS = [
  "nexa_erp_mercados_flow_v1",
  "nexa_erp_mercados_flow_v2",
];

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function getLocalIsoDate(referenceDate: Date = new Date()): string {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, "0");
  const d = String(referenceDate.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatIsoDateToBr(isoOrBrDate: string): string {
  const trimmed = (isoOrBrDate ?? "").trim();
  if (!trimmed) return "";
  return formatExpirationDate(trimmed);
}

export function toIsoDate(value: string): string {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = parseExpirationDate(trimmed);
  if (!parsed) return "";
  return getLocalIsoDate(parsed);
}

/**
 * Garante que o produto possua ao menos a embalagem base (fator 1) vinculada ao seu EAN principal.
 */
export function ensureProductPackagings(
  product: Pick<InventoryProduct, "id" | "unit" | "barcode" | "salePrice" | "packagings">,
): ProductPackaging[] {
  const existing = Array.isArray(product.packagings) ? product.packagings : [];
  if (existing.length > 0) {
    const hasBase = existing.some((pkg) => pkg.isBase || pkg.factorToBase === 1);
    if (hasBase) return existing;
  }

  const baseUnitCode = product.unit || "UN";
  const basePkg: ProductPackaging = {
    id: `${product.id}-pkg-base`,
    label: getInventoryUnitName(baseUnitCode),
    unitCode: baseUnitCode,
    barcode: product.barcode,
    factorToBase: 1,
    isBase: true,
  };

  return existing.length > 0 ? [basePkg, ...existing] : [basePkg];
}

export function getBaseUnitCost(
  rawCost: number,
  mode: "UN" | "PACK",
  factorToBase: number,
): number {
  if (!Number.isFinite(rawCost) || rawCost < 0) return 0;
  if (mode === "PACK" && Number.isFinite(factorToBase) && factorToBase > 1) {
    return Number((rawCost / factorToBase).toFixed(4));
  }
  return rawCost;
}

export function calcEffectiveUnitCost(
  baseUnitCost: number,
  freightChargesPct: number,
): number {
  if (!Number.isFinite(baseUnitCost) || baseUnitCost < 0) return 0;
  const safeFreight = Number.isFinite(freightChargesPct) ? Math.max(0, freightChargesPct) : 0;
  return round2(baseUnitCost * (1 + safeFreight / 100));
}

export function calcSalePriceMarkupDivisor(
  effectiveCost: number,
  taxPct: number,
  cardFeePct: number,
  netMarginPct: number,
): number {
  if (!Number.isFinite(effectiveCost) || effectiveCost <= 0) return 0;
  const safeTax = Number.isFinite(taxPct) ? Math.max(0, taxPct) : 0;
  const safeCard = Number.isFinite(cardFeePct) ? Math.max(0, cardFeePct) : 0;
  const safeMargin = Number.isFinite(netMarginPct) ? Math.max(0, netMarginPct) : 0;
  const totalDeductionsPct = safeTax + safeCard + safeMargin;
  if (totalDeductionsPct >= 99.9) return 0;
  return round2(effectiveCost / (1 - totalDeductionsPct / 100));
}

export function calcNetProfitAndMargin(
  salePrice: number,
  effectiveCost: number,
  taxPct: number,
  cardFeePct: number,
): {
  taxAndFeeValue: number;
  netProfit: number;
  netMarginPct: number;
  markupPct: number;
} {
  if (!Number.isFinite(salePrice) || salePrice <= 0) {
    return { taxAndFeeValue: 0, netProfit: 0, netMarginPct: 0, markupPct: 0 };
  }
  const safeCost = Number.isFinite(effectiveCost) ? Math.max(0, effectiveCost) : 0;
  const safeTax = Number.isFinite(taxPct) ? Math.max(0, taxPct) : 0;
  const safeCard = Number.isFinite(cardFeePct) ? Math.max(0, cardFeePct) : 0;

  const taxAndFeeValue = round2(salePrice * ((safeTax + safeCard) / 100));
  const netProfit = round2(salePrice - safeCost - taxAndFeeValue);
  const netMarginPct = Number(((netProfit / salePrice) * 100).toFixed(1));
  const markupPct =
    safeCost > 0 ? Number((((salePrice - safeCost) / safeCost) * 100).toFixed(1)) : 0;

  return { taxAndFeeValue, netProfit, netMarginPct, markupPct };
}

export function calcWeightedAverageCost(
  existingStock: number,
  currentCostRef: number,
  addedBase: number,
  newUnitCost: number,
): number {
  const safeExisting = Math.max(0, existingStock);
  const safeAdded = Math.max(0, addedBase);
  const totalStock = safeExisting + safeAdded;
  if (totalStock <= 0) return round2(Math.max(0, newUnitCost));
  const safeCurrentCost = Math.max(0, currentCostRef);
  const safeNewCost = Math.max(0, newUnitCost);
  return round2((safeExisting * safeCurrentCost + safeAdded * safeNewCost) / totalStock);
}

/**
 * Ordenação FEFO: lotes com validade vêm primeiro em ordem ascendente de vencimento;
 * lotes sem validade (ex.: ajuste positivo de contagem) ficam por último em ordem FIFO.
 */
export function sortBatchesFEFO(batches: StockBatch[]): StockBatch[] {
  return [...batches].sort((a, b) => {
    const aExp = toIsoDate(a.expiryDate);
    const bExp = toIsoDate(b.expiryDate);
    if (aExp && bExp) {
      const cmp = aExp.localeCompare(bExp);
      if (cmp !== 0) return cmp;
      return a.receivedAt.localeCompare(b.receivedAt);
    }
    if (aExp && !bExp) return -1;
    if (!aExp && bExp) return 1;
    return a.receivedAt.localeCompare(b.receivedAt);
  });
}

export function getBatchExpiryStatus(
  expiryDate: string,
  referenceDate: Date = new Date(),
): {
  status: "expired" | "near" | "ok" | "none";
  daysRemaining: number | null;
} {
  const iso = toIsoDate(expiryDate);
  if (!iso) return { status: "none", daysRemaining: null };
  const parsed = parseExpirationDate(iso);
  if (!parsed) return { status: "none", daysRemaining: null };

  const refStart = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
  );
  const targetStart = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  const daysRemaining = Math.round(
    (targetStart.getTime() - refStart.getTime()) / (1000 * 60 * 60 * 24),
  );

  if (daysRemaining < 0) return { status: "expired", daysRemaining };
  if (daysRemaining <= 30) return { status: "near", daysRemaining };
  return { status: "ok", daysRemaining };
}

export function getProductTotalStock(productId: string, batches: StockBatch[]): number {
  return batches
    .filter((b) => b.productId === productId && b.quantityBase > 0)
    .reduce((sum, b) => sum + b.quantityBase, 0);
}

export function getProductSellableStock(
  productId: string,
  batches: StockBatch[],
  referenceDate: Date = new Date(),
): number {
  return batches
    .filter((b) => {
      if (b.productId !== productId || b.quantityBase <= 0) return false;
      return getBatchExpiryStatus(b.expiryDate, referenceDate).status !== "expired";
    })
    .reduce((sum, b) => sum + b.quantityBase, 0);
}

export function getProductExpiredStock(
  productId: string,
  batches: StockBatch[],
  referenceDate: Date = new Date(),
): number {
  return batches
    .filter((b) => {
      if (b.productId !== productId || b.quantityBase <= 0) return false;
      return getBatchExpiryStatus(b.expiryDate, referenceDate).status === "expired";
    })
    .reduce((sum, b) => sum + b.quantityBase, 0);
}

/**
 * Baixa FEFO por lote.
 * No PDV (`excludeExpired: true`), nunca vende lotes vencidos.
 * Em baixa manual/ajuste (`excludeExpired: false`), consome também lotes vencidos para descarte/inventário.
 */
export function deductBatchesFEFO(
  batches: StockBatch[],
  productId: string,
  qtyToDeduct: number,
  options?: { excludeExpired?: boolean; referenceDate?: Date },
): { batches: StockBatch[]; deducted: number; touchedBatchCodes: string[] } {
  const targetQty = Math.max(0, qtyToDeduct);
  if (targetQty <= 0) {
    return { batches, deducted: 0, touchedBatchCodes: [] };
  }

  const excludeExpired = options?.excludeExpired ?? false;
  const referenceDate = options?.referenceDate ?? new Date();

  const candidateIds = sortBatchesFEFO(
    batches.filter((b) => {
      if (b.productId !== productId || b.quantityBase <= 0) return false;
      if (excludeExpired && getBatchExpiryStatus(b.expiryDate, referenceDate).status === "expired") {
        return false;
      }
      return true;
    }),
  ).map((b) => b.id);

  const deductionsById = new Map<string, number>();
  const touchedBatchCodes: string[] = [];
  let remaining = targetQty;

  for (const id of candidateIds) {
    if (remaining <= 0) break;
    const batch = batches.find((b) => b.id === id);
    if (!batch || batch.quantityBase <= 0) continue;
    const take = Math.min(batch.quantityBase, remaining);
    deductionsById.set(id, take);
    touchedBatchCodes.push(batch.batchCode);
    remaining -= take;
  }

  const updated = batches.map((b) => {
    const take = deductionsById.get(b.id);
    if (!take) return b;
    return { ...b, quantityBase: Math.max(0, b.quantityBase - take) };
  });

  return {
    batches: updated,
    deducted: targetQty - remaining,
    touchedBatchCodes,
  };
}

export function findProductAndPackagingByBarcode(
  products: InventoryProduct[],
  rawBarcode: string,
  options?: { activeOnly?: boolean },
): { product: InventoryProduct; packaging: ProductPackaging } | null {
  const clean = (rawBarcode ?? "").trim();
  if (!clean) return null;
  const activeOnly = options?.activeOnly ?? false;

  for (const product of products) {
    if (activeOnly && product.active === false) continue;
    const packagings = ensureProductPackagings(product);
    const matched = packagings.find((pkg) => pkg.barcode.trim() === clean);
    if (matched) {
      return { product, packaging: matched };
    }
  }

  return null;
}

export function isPromotionCurrentlyValid(
  promo: Promotion,
  referenceDate: Date = new Date(),
): boolean {
  if (!promo.active) return false;
  const todayIso = getLocalIsoDate(referenceDate);
  if (promo.startDate && todayIso < promo.startDate) return false;
  if (promo.endDate && todayIso > promo.endDate) return false;
  return true;
}

export function calcDiscountedUnitPrice(baseSalePrice: number, promo: Promotion): number {
  if (!Number.isFinite(baseSalePrice) || baseSalePrice <= 0) return 0;
  if (promo.discountType === "PERCENTUAL") {
    return Math.max(0.01, round2(baseSalePrice * (1 - promo.discountValue / 100)));
  }
  return Math.max(0.01, round2(baseSalePrice - promo.discountValue));
}

export function calcPackagingRegularPrice(
  product: Pick<InventoryProduct, "salePrice">,
  pkg: Pick<ProductPackaging, "factorToBase" | "salePriceOverride">,
): number {
  if (pkg.salePriceOverride !== undefined && Number.isFinite(pkg.salePriceOverride) && pkg.salePriceOverride > 0) {
    return round2(pkg.salePriceOverride);
  }
  return round2(product.salePrice * pkg.factorToBase);
}

export interface PackagingStockBreakdown {
  packaging: ProductPackaging;
  fullPackages: number;
  remainderBase: number;
  formatted: string;
}

/**
 * Converte um saldo armazenado na Unidade Base (saldo_base) para a exibição automática
 * em qualquer embalagem múltipla:
 * - Embalagens fechadas: floor(saldo_base / fator_embalagem)
 * - Sobras avulsas: saldo_base % fator_embalagem
 */
export function computePackagingStockBreakdown(
  saldoBase: number,
  packaging: ProductPackaging,
  baseUnit: string,
): PackagingStockBreakdown {
  const safeSaldo = Number.isFinite(saldoBase) ? Math.max(0, Math.floor(saldoBase)) : 0;
  const factor = Number.isFinite(packaging.factorToBase) && packaging.factorToBase > 1
    ? Math.floor(packaging.factorToBase)
    : 1;
  const unitLabel = baseUnit || "UN";

  if (factor <= 1) {
    return {
      packaging,
      fullPackages: safeSaldo,
      remainderBase: 0,
      formatted: `${safeSaldo} ${packaging.unitCode || unitLabel}`,
    };
  }

  const fullPackages = Math.floor(safeSaldo / factor);
  const remainderBase = safeSaldo % factor;
  const formatted =
    remainderBase === 0
      ? `${fullPackages} ${packaging.unitCode}`
      : `${fullPackages} ${packaging.unitCode} + ${remainderBase} ${unitLabel}`;

  return {
    packaging,
    fullPackages,
    remainderBase,
    formatted,
  };
}

/**
 * Retorna a visão multi-embalagem ordenada pelo fator de conversão (Unidade Base -> maiores embalagens).
 */
export function getAllPackagingBreakdowns(
  saldoBase: number,
  product: Pick<InventoryProduct, "id" | "unit" | "barcode" | "salePrice" | "packagings">,
): PackagingStockBreakdown[] {
  const packagings = [...ensureProductPackagings(product)].sort(
    (a, b) => a.factorToBase - b.factorToBase,
  );
  return packagings.map((pkg) =>
    computePackagingStockBreakdown(saldoBase, pkg, product.unit || "UN"),
  );
}

/**
 * Calcula a margem (%) independente da embalagem considerando Custo Base × Fator.
 */
export function calcPackagingMarginPct(
  unitCostBase: number,
  packaging: Pick<ProductPackaging, "factorToBase" | "marginPct">,
  regularPrice: number,
): number {
  if (!Number.isFinite(regularPrice) || regularPrice <= 0) {
    return typeof packaging.marginPct === "number" && Number.isFinite(packaging.marginPct)
      ? Number(packaging.marginPct.toFixed(1))
      : 0;
  }
  const safeCost = Number.isFinite(unitCostBase) && unitCostBase > 0 ? unitCostBase : 0;
  const factor = Math.max(1, packaging.factorToBase || 1);
  const pkgCost = safeCost * factor;
  if (pkgCost <= 0) {
    return typeof packaging.marginPct === "number" && Number.isFinite(packaging.marginPct)
      ? Number(packaging.marginPct.toFixed(1))
      : 0;
  }
  return Number((((regularPrice - pkgCost) / regularPrice) * 100).toFixed(1));
}

export interface PackageBreakValidationResult {
  allowed: boolean;
  looseAvailableBase?: number;
  referencePackaging?: ProductPackaging;
  message?: string;
}

/**
 * Regra de Quebra de Embalagem:
 * Quando o produto ou cliente bloqueia abertura de embalagens fechadas, impede vender
 * frações que exigiriam "abrir" uma embalagem imediatamente superior disponível.
 */
export function validatePackageBreakRule(params: {
  sellableStockBase: number;
  currentInCartBase?: number;
  requestedBaseUnits: number;
  packaging: ProductPackaging;
  product: Pick<InventoryProduct, "id" | "description" | "unit" | "barcode" | "salePrice" | "packagings" | "allowPackageBreak">;
  customerAllowPackageBreak?: boolean;
}): PackageBreakValidationResult {
  const {
    sellableStockBase,
    currentInCartBase = 0,
    requestedBaseUnits,
    packaging,
    product,
    customerAllowPackageBreak,
  } = params;

  const isBreakBlocked =
    product.allowPackageBreak === false || customerAllowPackageBreak === false;

  if (!isBreakBlocked) {
    return { allowed: true };
  }

  const allPkgs = ensureProductPackagings(product);
  const currentFactor = Math.max(1, packaging.factorToBase || 1);
  const largerPkgs = allPkgs
    .filter((pkg) => pkg.factorToBase > currentFactor)
    .sort((a, b) => a.factorToBase - b.factorToBase);

  if (largerPkgs.length === 0) {
    return { allowed: true };
  }

  const refPkg = largerPkgs[0];
  const remainingBase = Math.max(0, Math.floor(sellableStockBase - currentInCartBase));
  const looseAvailableBase = remainingBase % refPkg.factorToBase;
  const requiredRemainder = Math.max(0, Math.floor(requestedBaseUnits)) % refPkg.factorToBase;

  if (requiredRemainder > looseAvailableBase) {
    const unitLabel = product.unit || "UN";
    return {
      allowed: false,
      looseAvailableBase,
      referencePackaging: refPkg,
      message: `Quebra de embalagem bloqueada para "${product.description}": há ${looseAvailableBase} ${unitLabel} avulsa(s) sem abrir ${refPkg.label} (${refPkg.unitCode} ×${refPkg.factorToBase}).`,
    };
  }

  return { allowed: true };
}

export function calcPackagingPromoPrice(
  product: Pick<InventoryProduct, "salePrice">,
  pkg: Pick<ProductPackaging, "factorToBase" | "salePriceOverride">,
  promo: Promotion,
): number {
  const regular = calcPackagingRegularPrice(product, pkg);
  if (regular <= 0) return 0;
  if (promo.discountType === "PERCENTUAL") {
    return Math.max(0.01, round2(regular * (1 - promo.discountValue / 100)));
  }
  const totalFixedDiscount = promo.discountValue * pkg.factorToBase;
  return Math.max(0.01, round2(regular - totalFixedDiscount));
}

export function getMatchingPromotionsForProduct(
  product: Pick<InventoryProduct, "id" | "category">,
  promotions: Promotion[],
  referenceDate: Date = new Date(),
): Promotion[] {
  return promotions.filter((promo) => {
    if (!isPromotionCurrentlyValid(promo, referenceDate)) return false;
    if (promo.targetType === "PRODUTO") return promo.targetId === product.id;
    return promo.targetId === product.category;
  });
}

export function getActivePromotionForProduct(
  product: Pick<InventoryProduct, "id" | "category" | "salePrice">,
  promotions: Promotion[],
  referenceDate: Date = new Date(),
): { promotion: Promotion; finalPrice: number } | null {
  if (!Number.isFinite(product.salePrice) || product.salePrice <= 0) return null;
  const matching = getMatchingPromotionsForProduct(product, promotions, referenceDate);
  let best: { promotion: Promotion; finalPrice: number } | null = null;

  for (const promo of matching) {
    const candidatePrice = calcDiscountedUnitPrice(product.salePrice, promo);
    if (!best || candidatePrice < best.finalPrice) {
      best = { promotion: promo, finalPrice: candidatePrice };
    }
  }

  return best;
}

export function getBestPromotionForPackaging(
  product: Pick<InventoryProduct, "id" | "category" | "salePrice">,
  pkg: Pick<ProductPackaging, "factorToBase" | "salePriceOverride">,
  promotions: Promotion[],
  referenceDate: Date = new Date(),
): { promotion: Promotion; regularPrice: number; finalPrice: number } | null {
  const regularPrice = calcPackagingRegularPrice(product, pkg);
  if (regularPrice <= 0) return null;

  const matching = getMatchingPromotionsForProduct(product, promotions, referenceDate);
  let best: { promotion: Promotion; regularPrice: number; finalPrice: number } | null = null;

  for (const promo of matching) {
    const candidatePrice = calcPackagingPromoPrice(product, pkg, promo);
    if (!best || candidatePrice < best.finalPrice) {
      best = { promotion: promo, regularPrice, finalPrice: candidatePrice };
    }
  }

  return best;
}

export function computeStockAlerts(
  products: InventoryProduct[],
  batches: StockBatch[],
  referenceDate: Date = new Date(),
): StockAlertSummary {
  const productMap = new Map(products.map((p) => [p.id, p]));

  const lowStockProducts = products
    .map((product) => ({
      product,
      sellableStock: getProductSellableStock(product.id, batches, referenceDate),
    }))
    .filter(({ product, sellableStock }) => product.minStock > 0 && sellableStock <= product.minStock);

  const nearExpiryBatches: StockAlertSummary["nearExpiryBatches"] = [];
  const expiredBatches: StockAlertSummary["expiredBatches"] = [];
  const nearProductIds = new Set<string>();
  const expiredProductIds = new Set<string>();

  for (const batch of batches) {
    if (batch.quantityBase <= 0) continue;
    const product = productMap.get(batch.productId);
    if (!product) continue;

    const exp = getBatchExpiryStatus(batch.expiryDate, referenceDate);
    if (exp.status === "expired" && exp.daysRemaining !== null) {
      expiredBatches.push({ batch, product, daysRemaining: exp.daysRemaining });
      expiredProductIds.add(product.id);
    } else if (exp.status === "near" && exp.daysRemaining !== null) {
      nearExpiryBatches.push({ batch, product, daysRemaining: exp.daysRemaining });
      nearProductIds.add(product.id);
    }
  }

  return {
    lowStockProducts,
    nearExpiryBatches,
    expiredBatches,
    nearExpiryProductCount: nearProductIds.size,
    expiredProductCount: expiredProductIds.size,
    totalAlertCount:
      lowStockProducts.length + nearExpiryBatches.length + expiredBatches.length,
  };
}

export function syncProductsFromBatches(
  products: InventoryProduct[],
  batches: StockBatch[],
  referenceDate: Date = new Date(),
): InventoryProduct[] {
  return products.map((product) => {
    const activeBatches = sortBatchesFEFO(
      batches.filter((b) => b.productId === product.id && b.quantityBase > 0),
    );
    const total = activeBatches.reduce((sum, b) => sum + b.quantityBase, 0);
    const earliestDated = activeBatches.find((b) => Boolean(toIsoDate(b.expiryDate)));
    const nextExpiry = earliestDated
      ? formatIsoDateToBr(earliestDated.expiryDate)
      : product.expirationDate;

    void referenceDate;
    return {
      ...product,
      currentStock: total,
      expirationDate: nextExpiry,
    };
  });
}

export function generateBatchCode(prefix = "L", referenceDate: Date = new Date()): string {
  const mm = String(referenceDate.getMonth() + 1).padStart(2, "0");
  const dd = String(referenceDate.getDate()).padStart(2, "0");
  const rnd = String(Math.floor(10 + Math.random() * 90));
  return prefix === "AJ" ? `AJ-${dd}${rnd}` : `${prefix}-${mm}${dd}-${rnd}`;
}

// Tabelas GS1 EAN-13 (L, G, R) + mapeamento de paridade do primeiro dígito
const EAN_PARITY_MAP: Record<string, string> = {
  "0": "LLLLLL",
  "1": "LLGLGG",
  "2": "LLGGLG",
  "3": "LLGGGL",
  "4": "LGLLGG",
  "5": "LGGLLG",
  "6": "LGGGLL",
  "7": "LGLGLG",
  "8": "LGLGGL",
  "9": "LGGLGL",
};

const EAN_L_CODES = [
  "0001101", "0011001", "0010011", "0111101", "0100011",
  "0110001", "0101111", "0111011", "0110111", "0001011",
];

const EAN_G_CODES = [
  "0100111", "0110011", "0011011", "0100001", "0011101",
  "0111001", "0000101", "0010001", "0001001", "0010111",
];

const EAN_R_CODES = [
  "1110010", "1100110", "1101100", "1000010", "1011100",
  "1001110", "1010000", "1000100", "1001000", "1110100",
];

/**
 * Gera string binária de 95 módulos reais no padrão GS1 EAN-13 (guardas 101 / 01010 / 101)
 * para códigos numéricos de 13 dígitos; para códigos curtos customizados gera fallback determinístico.
 */
export function encodeEan13Modules(rawCode: string): string {
  const clean = (rawCode ?? "").trim();
  if (/^\d{13}$/.test(clean)) {
    const first = clean[0];
    const parity = EAN_PARITY_MAP[first] ?? "LLLLLL";
    let bits = "101";
    for (let i = 1; i <= 6; i += 1) {
      const digit = Number(clean[i]);
      bits += parity[i - 1] === "G" ? EAN_G_CODES[digit] : EAN_L_CODES[digit];
    }
    bits += "01010";
    for (let i = 7; i <= 12; i += 1) {
      const digit = Number(clean[i]);
      bits += EAN_R_CODES[digit];
    }
    bits += "101";
    return bits;
  }

  let bits = "101";
  const padded = (clean || "000000").padEnd(6, "0").slice(0, 12);
  for (let i = 0; i < padded.length; i += 1) {
    const code = padded.charCodeAt(i);
    if (i === Math.floor(padded.length / 2)) bits += "01010";
    const idx = code % 10;
    bits += i < padded.length / 2 ? EAN_L_CODES[idx] : EAN_R_CODES[idx];
  }
  bits += "101";
  return bits;
}

// ============================================================================
// Seed Data inicial integrado para Fluxo Produtos -> Estoque -> Promoções -> PDV
// ============================================================================

export const INITIAL_ERP_SUPPLIERS: InventorySupplier[] = [
  {
    id: "sup-1",
    name: "Bebidas Sul Atacado",
    document: "12.345.678/0001-90",
    representative: "Carlos Alberto",
    contact: "(83) 99911-2233",
    email: "pedidos@bebidassul.com.br",
    city: "João Pessoa",
    state: "PB",
    notes: "Entregas às terças e sextas.",
    accentColor: "#203f9f",
  },
  {
    id: "sup-2",
    name: "Distribuidora Central Alimentos",
    document: "23.456.789/0001-12",
    representative: "Mariana Costa",
    contact: "(83) 99822-3344",
    email: "comercial@centralalimentos.com.br",
    city: "Campina Grande",
    state: "PB",
    notes: "Mercearia e grãos em geral.",
    accentColor: "#008f58",
  },
  {
    id: "sup-3",
    name: "Ambev Distribuidora Direta",
    document: "34.567.890/0001-34",
    representative: "Ricardo Souza",
    contact: "(83) 99733-4455",
    email: "vendas@ambevdireta.com.br",
    city: "João Pessoa",
    state: "PB",
    notes: "Refrigerantes e bebidas em fardo.",
    accentColor: "#0066ff",
  },
  {
    id: "sup-4",
    name: "Laticínios Vale Verde",
    document: "45.678.901/0001-56",
    representative: "Fernanda Lima",
    contact: "(83) 99644-5566",
    email: "logistica@valeverdelaticinios.com.br",
    city: "Patos",
    state: "PB",
    notes: "Controle rigoroso de validade (FEFO).",
    accentColor: "#16a34a",
  },
  {
    id: "sup-5",
    name: "Atacadão Comercial",
    document: "56.789.012/0001-78",
    representative: "Paulo Henrique",
    contact: "(83) 99555-6677",
    email: "atacado@atacadaocomercial.com.br",
    city: "João Pessoa",
    state: "PB",
    notes: "Limpeza, higiene e descartáveis.",
    accentColor: "#ff8d28",
  },
];

export const INITIAL_ERP_PRODUCTS: InventoryProduct[] = [
  {
    id: "prod-agua",
    code: "1000",
    barcode: "111111",
    description: "Água Mineral 500ml",
    category: "Bebidas",
    unit: "UN",
    unitCost: 1.5,
    suggestedMargin: 50,
    freightChargesPct: 0,
    taxPct: 0,
    cardFeePct: 0,
    salePrice: 2.25,
    currentStock: 240,
    minStock: 48,
    expirationDate: "15/08/2027",
    supplierId: "sup-1",
    supplierName: "Bebidas Sul Atacado",
    active: true,
    packagings: [
      { id: "pkg-agua-un", label: "Unidade", unitCode: "UN", barcode: "111111", factorToBase: 1, isBase: true },
      { id: "pkg-agua-fd", label: "Fardo c/ 12", unitCode: "FD", barcode: "222222", factorToBase: 12, salePriceOverride: 27.0, isBase: false },
      { id: "pkg-agua-cx", label: "Caixa c/ 24", unitCode: "CX", barcode: "333333", factorToBase: 24, salePriceOverride: 54.0, isBase: false },
    ],
  },
  {
    id: "prod-1",
    code: "1001",
    barcode: "7894900011517",
    description: "Refrigerante Coca-Cola Lata 350ml",
    category: "Bebidas",
    unit: "UN",
    unitCost: 3.15,
    suggestedMargin: 42,
    freightChargesPct: 0,
    taxPct: 0,
    cardFeePct: 0,
    salePrice: 4.5,
    currentStock: 50,
    minStock: 24,
    expirationDate: "18/12/2026",
    supplierId: "sup-3",
    supplierName: "Ambev Distribuidora Direta",
    active: true,
    packagings: [
      { id: "pkg-1-un", label: "Unidade", unitCode: "UN", barcode: "7894900011517", factorToBase: 1, isBase: true },
      { id: "pkg-1-cx", label: "Caixa c/ 12", unitCode: "CX", barcode: "17894900011514", factorToBase: 12, salePriceOverride: 54.0, isBase: false },
    ],
  },
  {
    id: "prod-2",
    code: "1002",
    barcode: "7898215151784",
    description: "Leite Integral UHT Piracanjuba 1L",
    category: "Laticínios & Frios",
    unit: "UN",
    unitCost: 3.85,
    suggestedMargin: 35,
    freightChargesPct: 0,
    taxPct: 0,
    cardFeePct: 0,
    salePrice: 5.29,
    currentStock: 20,
    minStock: 24,
    expirationDate: "15/11/2026",
    supplierId: "sup-4",
    supplierName: "Laticínios Vale Verde",
    active: true,
    packagings: [
      { id: "pkg-2-un", label: "Unidade", unitCode: "UN", barcode: "7898215151784", factorToBase: 1, isBase: true },
      { id: "pkg-2-cx", label: "Caixa c/ 12", unitCode: "CX", barcode: "17898215151781", factorToBase: 12, salePriceOverride: 59.9, isBase: false },
    ],
  },
  {
    id: "prod-3",
    code: "1003",
    barcode: "7894900027013",
    description: "Refrigerante Coca-Cola 2L",
    category: "Bebidas",
    unit: "UN",
    unitCost: 7.2,
    suggestedMargin: 38,
    freightChargesPct: 0,
    taxPct: 0,
    cardFeePct: 0,
    salePrice: 9.99,
    currentStock: 18,
    minStock: 12,
    expirationDate: "28/02/2027",
    supplierId: "sup-1",
    supplierName: "Bebidas Sul Atacado",
    active: true,
    packagings: [
      { id: "pkg-3-un", label: "Unidade", unitCode: "UN", barcode: "7894900027013", factorToBase: 1, isBase: true },
      { id: "pkg-3-fd", label: "Fardo c/ 6", unitCode: "FD", barcode: "17894900027010", factorToBase: 6, salePriceOverride: 56.9, isBase: false },
    ],
  },
  {
    id: "prod-4",
    code: "1004",
    barcode: "7891910000197",
    description: "Açúcar Refinado União 1Kg",
    category: "Mercearia",
    unit: "UN",
    unitCost: 3.9,
    suggestedMargin: 35,
    freightChargesPct: 0,
    taxPct: 0,
    cardFeePct: 0,
    salePrice: 5.29,
    currentStock: 54,
    minStock: 20,
    expirationDate: "15/10/2027",
    supplierId: "sup-2",
    supplierName: "Distribuidora Central Alimentos",
    active: true,
    packagings: [
      { id: "pkg-4-un", label: "Unidade", unitCode: "UN", barcode: "7891910000197", factorToBase: 1, isBase: true },
      { id: "pkg-4-fd", label: "Fardo c/ 10", unitCode: "FD", barcode: "17891910000194", factorToBase: 10, salePriceOverride: 49.9, isBase: false },
    ],
  },
  {
    id: "prod-5",
    code: "1005",
    barcode: "7896089011357",
    description: "Café Torrado e Moído Pilão 500g",
    category: "Mercearia",
    unit: "UN",
    unitCost: 15.1,
    suggestedMargin: 32,
    freightChargesPct: 0,
    taxPct: 0,
    cardFeePct: 0,
    salePrice: 19.9,
    currentStock: 8,
    minStock: 10,
    expirationDate: "30/06/2027",
    supplierId: "sup-2",
    supplierName: "Distribuidora Central Alimentos",
    active: true,
    packagings: [
      { id: "pkg-5-un", label: "Unidade", unitCode: "UN", barcode: "7896089011357", factorToBase: 1, isBase: true },
      { id: "pkg-5-cx", label: "Caixa c/ 10", unitCode: "CX", barcode: "17896089011354", factorToBase: 10, salePriceOverride: 189.0, isBase: false },
    ],
  },
  {
    id: "prod-6",
    code: "1006",
    barcode: "7896098900208",
    description: "Detergente Líquido Ypê Neutro 500ml",
    category: "Limpeza",
    unit: "UN",
    unitCost: 1.85,
    suggestedMargin: 40,
    freightChargesPct: 0,
    taxPct: 0,
    cardFeePct: 0,
    salePrice: 2.59,
    currentStock: 48,
    minStock: 24,
    expirationDate: "01/03/2028",
    supplierId: "sup-5",
    supplierName: "Atacadão Comercial",
    active: true,
    packagings: [
      { id: "pkg-6-un", label: "Unidade", unitCode: "UN", barcode: "7896098900208", factorToBase: 1, isBase: true },
      { id: "pkg-6-cx", label: "Caixa c/ 24", unitCode: "CX", barcode: "17896098900205", factorToBase: 24, salePriceOverride: 57.6, isBase: false },
    ],
  },
  {
    id: "prod-7",
    code: "1007",
    barcode: "7893000394200",
    description: "Óleo de Soja Soya 900ml",
    category: "Mercearia",
    unit: "UN",
    unitCost: 5.3,
    suggestedMargin: 28,
    freightChargesPct: 0,
    taxPct: 0,
    cardFeePct: 0,
    salePrice: 6.79,
    currentStock: 40,
    minStock: 20,
    expirationDate: "20/08/2027",
    supplierId: "sup-2",
    supplierName: "Distribuidora Central Alimentos",
    active: true,
    packagings: [
      { id: "pkg-7-un", label: "Unidade", unitCode: "UN", barcode: "7893000394200", factorToBase: 1, isBase: true },
      { id: "pkg-7-cx", label: "Caixa c/ 20", unitCode: "CX", barcode: "17893000394207", factorToBase: 20, salePriceOverride: 129.0, isBase: false },
    ],
  },
];

export const INITIAL_ERP_BATCHES: StockBatch[] = [
  {
    id: "bat-agua-1",
    productId: "prod-agua",
    batchCode: "L-AG-240",
    expiryDate: "2027-08-15",
    quantityBase: 240,
    unitCost: 1.5,
    salePriceAtEntry: 2.25,
    supplier: "Bebidas Sul Atacado",
    entryBarcode: "333333",
    entryPackagingLabel: "Caixa c/ 24",
    receivedAt: "2026-11-28T10:00:00",
  },
  {
    id: "bat-1",
    productId: "prod-1",
    batchCode: "L-2610A",
    expiryDate: "2026-12-18",
    quantityBase: 14,
    unitCost: 3.1,
    salePriceAtEntry: 4.5,
    supplier: "Ambev Distribuidora Direta",
    entryBarcode: "17894900011514",
    entryPackagingLabel: "Caixa c/ 12",
    receivedAt: "2026-11-01T09:00:00",
  },
  {
    id: "bat-2",
    productId: "prod-1",
    batchCode: "L-2611B",
    expiryDate: "2027-04-20",
    quantityBase: 36,
    unitCost: 3.17,
    salePriceAtEntry: 4.5,
    supplier: "Bebidas Sul Atacado",
    entryBarcode: "17894900011514",
    entryPackagingLabel: "Caixa c/ 12",
    receivedAt: "2026-11-20T14:20:00",
  },
  {
    id: "bat-3",
    productId: "prod-2",
    batchCode: "L-PIR09",
    expiryDate: "2026-11-15",
    quantityBase: 4,
    unitCost: 3.8,
    salePriceAtEntry: 5.29,
    supplier: "Laticínios Vale Verde",
    entryBarcode: "17898215151781",
    entryPackagingLabel: "Caixa c/ 12",
    receivedAt: "2026-10-15T08:30:00",
  },
  {
    id: "bat-4",
    productId: "prod-2",
    batchCode: "L-PIR11",
    expiryDate: "2026-12-14",
    quantityBase: 16,
    unitCost: 3.86,
    salePriceAtEntry: 5.29,
    supplier: "Laticínios Vale Verde",
    entryBarcode: "17898215151781",
    entryPackagingLabel: "Caixa c/ 12",
    receivedAt: "2026-11-10T11:00:00",
  },
  {
    id: "bat-5",
    productId: "prod-3",
    batchCode: "L-CC2L-01",
    expiryDate: "2027-02-28",
    quantityBase: 18,
    unitCost: 7.2,
    salePriceAtEntry: 9.99,
    supplier: "Bebidas Sul Atacado",
    entryBarcode: "17894900027010",
    entryPackagingLabel: "Fardo c/ 6",
    receivedAt: "2026-11-22T15:10:00",
  },
  {
    id: "bat-6",
    productId: "prod-4",
    batchCode: "L-ACU-44",
    expiryDate: "2027-10-15",
    quantityBase: 54,
    unitCost: 3.9,
    salePriceAtEntry: 5.29,
    supplier: "Distribuidora Central Alimentos",
    entryBarcode: "17891910000194",
    entryPackagingLabel: "Fardo c/ 10",
    receivedAt: "2026-11-25T10:40:00",
  },
  {
    id: "bat-7",
    productId: "prod-5",
    batchCode: "L-CAF-88",
    expiryDate: "2027-06-30",
    quantityBase: 8,
    unitCost: 15.1,
    salePriceAtEntry: 19.9,
    supplier: "Distribuidora Central Alimentos",
    entryBarcode: "17896089011354",
    entryPackagingLabel: "Caixa c/ 10",
    receivedAt: "2026-11-06T15:30:00",
  },
  {
    id: "bat-8",
    productId: "prod-6",
    batchCode: "L-YPE-02",
    expiryDate: "2028-03-01",
    quantityBase: 48,
    unitCost: 1.85,
    salePriceAtEntry: 2.59,
    supplier: "Atacadão Comercial",
    entryBarcode: "17896098900205",
    entryPackagingLabel: "Caixa c/ 24",
    receivedAt: "2026-11-18T13:45:00",
  },
  {
    id: "bat-9",
    productId: "prod-7",
    batchCode: "L-SOY-12",
    expiryDate: "2027-08-20",
    quantityBase: 40,
    unitCost: 5.3,
    salePriceAtEntry: 6.79,
    supplier: "Distribuidora Central Alimentos",
    entryBarcode: "17893000394207",
    entryPackagingLabel: "Caixa c/ 20",
    receivedAt: "2026-11-19T16:00:00",
  },
];

export const INITIAL_ERP_MOVEMENTS: ErpStockMovement[] = [
  {
    id: "mov-2",
    productId: "prod-6",
    productName: "Detergente Líquido Ypê Neutro 500ml",
    type: "SAIDA",
    packagingLabel: "Unidade",
    unitCode: "UN",
    factorToBase: 1,
    rawQuantity: 5,
    baseQuantityDelta: -5,
    baseUnit: "UN",
    unitCost: 1.85,
    totalCost: 9.25,
    supplier: "Atacadão Comercial",
    batchCode: "L-YPE-02",
    reason: "Quebra / avaria no depósito",
    operator: "Carlos Mendes",
    createdAt: "2026-12-01T14:20:00",
  },
  {
    id: "mov-3",
    productId: "prod-4",
    productName: "Açúcar Refinado União 1Kg",
    type: "ENTRADA",
    packagingLabel: "Fardo c/ 10",
    unitCode: "FD",
    factorToBase: 10,
    rawQuantity: 2,
    baseQuantityDelta: 20,
    baseUnit: "UN",
    unitCost: 3.9,
    salePriceAtEntry: 5.29,
    totalCost: 78.0,
    supplier: "Distribuidora Central Alimentos",
    batchCode: "L-ACU-44",
    reason: "Reposição por bip",
    operator: "Carlos Mendes",
    createdAt: "2026-11-29T11:15:00",
  },
  {
    id: "mov-5",
    productId: "prod-agua",
    productName: "Água Mineral 500ml",
    type: "ENTRADA",
    packagingLabel: "Caixa c/ 24",
    unitCode: "CX",
    factorToBase: 24,
    rawQuantity: 10,
    baseQuantityDelta: 240,
    baseUnit: "UN",
    unitCost: 1.5,
    salePriceAtEntry: 2.25,
    totalCost: 360.0,
    supplier: "Bebidas Sul Atacado",
    batchCode: "L-AG-240",
    reason: "Compra inicial por bip",
    operator: "Carlos Mendes",
    createdAt: "2026-11-28T10:00:00",
  },
  {
    id: "mov-1",
    productId: "prod-1",
    productName: "Refrigerante Coca-Cola Lata 350ml",
    type: "ENTRADA",
    packagingLabel: "Caixa c/ 12",
    unitCode: "CX",
    factorToBase: 12,
    rawQuantity: 3,
    baseQuantityDelta: 36,
    baseUnit: "UN",
    unitCost: 3.17,
    salePriceAtEntry: 4.5,
    totalCost: 114.12,
    supplier: "Bebidas Sul Atacado",
    batchCode: "L-2611B",
    reason: "Entrada NF 4412",
    operator: "Carlos Mendes",
    createdAt: "2026-11-20T14:20:00",
  },
  {
    id: "mov-6",
    productId: "prod-3",
    productName: "Refrigerante Coca-Cola 2L",
    type: "AJUSTE",
    packagingLabel: "Unidade",
    unitCode: "UN",
    factorToBase: 1,
    rawQuantity: 2,
    baseQuantityDelta: -2,
    baseUnit: "UN",
    unitCost: 7.2,
    totalCost: 14.4,
    supplier: "Bebidas Sul Atacado",
    batchCode: "L-CC2L-01",
    reason: "Contagem mensal de estoque",
    operator: "Carlos Mendes",
    createdAt: "2026-11-18T17:05:00",
  },
  {
    id: "mov-7",
    productId: "prod-2",
    productName: "Leite Integral UHT Piracanjuba 1L",
    type: "ENTRADA",
    packagingLabel: "Caixa c/ 12",
    unitCode: "CX",
    factorToBase: 12,
    rawQuantity: 2,
    baseQuantityDelta: 24,
    baseUnit: "UN",
    unitCost: 3.86,
    salePriceAtEntry: 5.29,
    totalCost: 92.64,
    supplier: "Laticínios Vale Verde",
    batchCode: "L-PIR11",
    reason: "Recebimento refrigerado",
    operator: "Carlos Mendes",
    createdAt: "2026-11-10T11:00:00",
  },
  {
    id: "mov-4",
    productId: "prod-5",
    productName: "Café Torrado e Moído Pilão 500g",
    type: "ENTRADA",
    packagingLabel: "Caixa c/ 10",
    unitCode: "CX",
    factorToBase: 10,
    rawQuantity: 2,
    baseQuantityDelta: 20,
    baseUnit: "UN",
    unitCost: 15.1,
    salePriceAtEntry: 19.9,
    totalCost: 302.0,
    supplier: "Distribuidora Central Alimentos",
    batchCode: "L-CAF-88",
    reason: "Entrada NF 3910",
    operator: "Carlos Mendes",
    createdAt: "2026-11-06T15:30:00",
  },
];

export const INITIAL_ERP_PROMOTIONS: Promotion[] = [
  {
    id: "promo-1",
    name: "Semana da Limpeza",
    targetType: "CATEGORIA",
    targetId: "Limpeza",
    discountType: "PERCENTUAL",
    discountValue: 15,
    active: true,
    createdAt: "2026-11-25T09:00:00",
  },
];

export function loadPersistedErpState(): PersistedErpState | null {
  if (typeof window === "undefined") return null;
  try {
    for (const legacyKey of LEGACY_ERP_STORAGE_KEYS) {
      window.localStorage.removeItem(legacyKey);
    }

    const raw = window.localStorage.getItem(ERP_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedErpState>;
    if (!Array.isArray(parsed.products) || !Array.isArray(parsed.batches)) {
      return null;
    }

    const validMovements = Array.isArray(parsed.movements)
      ? parsed.movements.filter(
          (m) => m && (m.type === "ENTRADA" || m.type === "SAIDA" || m.type === "AJUSTE"),
        )
      : [];

    const sanitizedProducts = parsed.products.map((p) => ({
      ...p,
      packagings: ensureProductPackagings(p),
    }));

    return {
      products: sanitizedProducts,
      batches: parsed.batches,
      movements: validMovements,
      promotions: Array.isArray(parsed.promotions) ? parsed.promotions : [],
      activeMenu: isValidMarketMenuId(parsed.activeMenu) ? parsed.activeMenu : undefined,
      selectedPeriod:
        parsed.selectedPeriod === "today" ||
        parsed.selectedPeriod === "7days" ||
        parsed.selectedPeriod === "30days" ||
        parsed.selectedPeriod === "all"
          ? parsed.selectedPeriod
          : undefined,
      inventorySubTab:
        parsed.inventorySubTab === "produtos" || parsed.inventorySubTab === "movimentacoes"
          ? parsed.inventorySubTab
          : undefined,
      settingsTab:
        parsed.settingsTab === "general" || parsed.settingsTab === "operators"
          ? parsed.settingsTab
          : undefined,
      suppliers: Array.isArray(parsed.suppliers) ? parsed.suppliers : undefined,
      customers: Array.isArray(parsed.customers) ? parsed.customers : undefined,
      storeSettings:
        parsed.storeSettings && typeof parsed.storeSettings === "object"
          ? parsed.storeSettings
          : undefined,
      operators: Array.isArray(parsed.operators) ? parsed.operators : undefined,
      currentOperatorId:
        typeof parsed.currentOperatorId === "string" ? parsed.currentOperatorId : undefined,
      isCashierOpen: typeof parsed.isCashierOpen === "boolean" ? parsed.isCashierOpen : undefined,
      cashierInitialFund:
        typeof parsed.cashierInitialFund === "number" && Number.isFinite(parsed.cashierInitialFund)
          ? parsed.cashierInitialFund
          : undefined,
      cashierOpenedAtTime:
        typeof parsed.cashierOpenedAtTime === "string" ? parsed.cashierOpenedAtTime : undefined,
      cashierMovements: Array.isArray(parsed.cashierMovements)
        ? parsed.cashierMovements
        : undefined,
      cashierClosings: Array.isArray(parsed.cashierClosings) ? parsed.cashierClosings : undefined,
      shiftSales:
        parsed.shiftSales && typeof parsed.shiftSales === "object" ? parsed.shiftSales : undefined,
      recordedSales: Array.isArray(parsed.recordedSales) ? parsed.recordedSales : undefined,
      bestSellers: Array.isArray(parsed.bestSellers) ? parsed.bestSellers : undefined,
      pdvCart: Array.isArray(parsed.pdvCart) ? parsed.pdvCart : undefined,
      pdvSelectedPayment:
        parsed.pdvSelectedPayment === "cash" ||
        parsed.pdvSelectedPayment === "pix" ||
        parsed.pdvSelectedPayment === "credit" ||
        parsed.pdvSelectedPayment === "debit" ||
        parsed.pdvSelectedPayment === "booklet"
          ? parsed.pdvSelectedPayment
          : undefined,
    };
  } catch {
    return null;
  }
}

export function savePersistedErpState(state: PersistedErpState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ERP_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearPersistedErpState(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(ERP_STORAGE_KEY);
    for (const legacyKey of LEGACY_ERP_STORAGE_KEYS) {
      window.localStorage.removeItem(legacyKey);
    }
  } catch {
    // Ignore storage errors
  }
}
