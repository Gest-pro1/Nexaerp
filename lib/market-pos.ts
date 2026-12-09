import type { ProductPackaging } from "@/lib/market-inventory";

export type PosPaymentMethod = "cash" | "pix" | "credit" | "debit" | "booklet";

export interface PosProduct {
  id: string;
  code?: string;
  barcode: string;
  name: string;
  category?: string;
  unit?: string;
  unitCost?: number;
  unitPrice: number;
  regularUnitPrice?: number;
  promoLabel?: string;
  stockQuantity: number;
  sellableStockQuantity?: number;
  expiredStockQuantity?: number;
  packagings?: ProductPackaging[];
  allowPackageBreak?: boolean;
  active?: boolean;
}

export interface PosCartItem {
  product: PosProduct;
  quantity: number;
  discount: number;
  promoLabel?: string;
  regularUnitPrice?: number;
}

export interface PosPaymentLaunch {
  id: string;
  method: PosPaymentMethod;
  amount: number;
  installments?: number;
  receivedAmount?: number;
  changeAmount?: number;
  customerId?: string;
  customerName?: string;
}

export interface PosCompletedSale {
  id: string;
  saleCode: string;
  dateTime: string;
  operatorName: string;
  terminalName: string;
  isNonFiscal: boolean;
  items: PosCartItem[];
  subtotal: number;
  discountTotal: number;
  total: number;
  payments: PosPaymentLaunch[];
  protocolNumber: string;
}

export const EMPTY_POS_CART: PosCartItem[] = [];

export const POS_PAYMENT_LABELS: Record<PosPaymentMethod, string> = {
  cash: "Dinheiro",
  pix: "Pix",
  credit: "Cartão de Crédito",
  debit: "Cartão de Débito",
  booklet: "Caderneta",
};

export function formatPosPaymentMethod(method: PosPaymentMethod): string {
  return POS_PAYMENT_LABELS[method] ?? method;
}

export const PDV_NOTIFICATION_DURATION_MS = 2000;

export type PdvBeepKind = "scan" | "error";

let cachedAudioContextEntry: {
  ctor: typeof AudioContext;
  ctx: AudioContext;
} | null = null;

/**
 * Toca um bipe sintetizado via Web Audio API sem depender de arquivos externos.
 * Retorna false de forma segura quando AudioContext não está disponível (ex.: SSR/jsdom).
 */
export function playPdvBeep(kind: PdvBeepKind = "scan"): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  try {
    const win = window as Window & {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const AudioCtxCtor = win.AudioContext ?? win.webkitAudioContext;
    if (!AudioCtxCtor) {
      return false;
    }

    if (
      !cachedAudioContextEntry ||
      cachedAudioContextEntry.ctor !== AudioCtxCtor ||
      cachedAudioContextEntry.ctx.state === "closed"
    ) {
      cachedAudioContextEntry = {
        ctor: AudioCtxCtor,
        ctx: new AudioCtxCtor(),
      };
    }

    const { ctx } = cachedAudioContextEntry;
    if (ctx.state === "suspended") {
      void ctx.resume?.().catch?.(() => {});
    }

    const now = ctx.currentTime ?? 0;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();

    oscillator.connect(gain);
    gain.connect(ctx.destination);

    if (kind === "error") {
      oscillator.type = "triangle";
      oscillator.frequency.setValueAtTime(260, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.18, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      oscillator.start(now);
      oscillator.stop(now + 0.225);
    } else {
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(1250, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.16, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      oscillator.start(now);
      oscillator.stop(now + 0.115);
    }

    return true;
  } catch {
    return false;
  }
}
