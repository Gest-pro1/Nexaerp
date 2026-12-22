"use client";

import { useState, useEffect, useRef, type ChangeEvent, type FormEvent } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { api } from '@/lib/api';
import {
  buildSucessoUrl,
  formatPixExpiration,
  interpretPagamentoCreateResponse,
  interpretPaymentVerification,
  normalizeQrCodeSrc,
  parsePlanoRecursos,
} from '@/lib/checkout';
import { Suspense } from "react";

type PaymentFormData = {
  cardName: string;
  cardNumber: string;
  expiryDate: string;
  cvv: string;
};

type PaymentErrors = {
  cardName?: string;
  cardNumber?: string;
  expiryDate?: string;
  cvv?: string;
};

interface PaymentNotice {
  tone: "info" | "warning" | "error";
  text: string;
}

function createIdempotencyKey(empresaId: string, metodo: string): string {
  const random =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `chk_${empresaId || "guest"}_${metodo}_${random}`;
}

// ── Icons ──────────────────────────────────────────────────────────────────

function CheckCircle() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" className="shrink-0">
      <circle cx="10" cy="10" r="10" fill="#60A5FA" />
      <path d="M5.5 10.5l3 3 6-6" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PixIcon({ active }: { active: boolean }) {
  return (
    <img
      src="/pix.svg"
      alt="Pix"
      className="w-8 h-8"
      style={{ filter: active ? "brightness(1)" : "grayscale(1) opacity(0.65)" }}
    />
  );
}

function CreditIcon({ active }: { active: boolean }) {
  const color = active ? "#2563EB" : "#9CA3AF";
  return (
    <svg width="26" height="20" viewBox="0 0 28 22" fill="none">
      <rect x="1" y="1" width="26" height="20" rx="3" stroke={color} strokeWidth="2" />
      <rect x="1" y="7" width="26" height="4" fill={color} opacity="0.4" />
      <rect x="4" y="14" width="7" height="2.5" rx="1" fill={color} />
    </svg>
  );
}

function DebitIcon({ active }: { active: boolean }) {
  const color = active ? "#2563EB" : "#9CA3AF";
  return (
    <svg width="26" height="20" viewBox="0 0 28 22" fill="none">
      <rect x="1" y="1" width="26" height="20" rx="3" stroke={color} strokeWidth="2" />
      <rect x="1" y="7" width="26" height="3" fill={color} opacity="0.35" />
      <rect x="4" y="14" width="5" height="2.5" rx="1" fill={color} />
      <rect x="11" y="14" width="3" height="2.5" rx="1" fill={color} opacity="0.5" />
    </svg>
  );
}

function SSLIcon() {
  return (
    <svg width="14" height="16" viewBox="0 0 16 18" fill="none">
      <path d="M8 1L14 4v5c0 3.5-2.5 6.5-6 7.5C2.5 15.5 0 12.5 0 9V4L8 1z" fill="rgba(255,255,255,0.8)" />
      <path d="M4.5 9l2 2 4-4" stroke="#1E40AF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}


// ── Payment Content ────────────────────────────────────────────────────────

function PaymentContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;

  const empresaId = searchParams.get("empresaId") || "";
  const checkoutId = searchParams.get("checkoutId") || "";
  const provider = searchParams.get("provider") || "";
  const isBaseSysCheckout = Boolean(checkoutId && (provider === "basesys" || !empresaId));
  const modulo = searchParams.get("modulo") || "";
  const urlFaturaId = searchParams.get("faturaId") || "";
  const urlPedidoId = searchParams.get("pedidoId") || "";
  const urlAssinaturaId = searchParams.get("assinaturaId") || "";
  const urlCheckoutSessionId = searchParams.get("checkoutSessionId") || "";

  // Estados populados via fonte confiável do backend (eliminando fallbacks fakes de cobrança)
  const [checkoutLoading, setCheckoutLoading] = useState(true);
  const [planName, setPlanName] = useState<string>("");
  const [frequency, setFrequency] = useState<string>("Mês");
  const [price, setPrice] = useState<string>("");
  const [companyName, setCompanyName] = useState<string>("");
  const [companyEmail, setCompanyEmail] = useState<string>("");
  const [faturaId, setFaturaId] = useState<string>(urlFaturaId);
  const [pedidoId, setPedidoId] = useState<string>(urlPedidoId);
  const [assinaturaId, setAssinaturaId] = useState<string>(urlAssinaturaId);
  const [features, setFeatures] = useState<string[]>([]);

  // Chave de idempotência estável por método de pagamento (evita duplicidade em retry sem colidir entre métodos)
  const methodKeysRef = useRef<Record<string, string>>({});
  const getMethodKey = (metodo: string) => {
    if (!methodKeysRef.current[metodo]) {
      methodKeysRef.current[metodo] = createIdempotencyKey(checkoutId || empresaId, metodo);
    }
    return methodKeysRef.current[metodo];
  };
  const rotateMethodKey = (metodo: string) => {
    methodKeysRef.current[metodo] = createIdempotencyKey(checkoutId || empresaId, metodo);
  };
  const readBaseSysToken = () => {
    if (!checkoutId || typeof window === "undefined") return "";
    try {
      return window.sessionStorage.getItem(`basesys_nexa_checkout_token:${checkoutId}`) || "";
    } catch {
      return "";
    }
  };

  const [paymentMethod, setPaymentMethod] = useState("credit");
  const [formData, setFormData] = useState<PaymentFormData>({ cardName: "", cardNumber: "", expiryDate: "", cvv: "" });
  const [errors, setErrors] = useState<PaymentErrors>({});
  const [isLoading, setIsLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [dynamicPixCode, setDynamicPixCode] = useState<string>("");
  const [dynamicQrImage, setDynamicQrImage] = useState<string | null>(null);
  const [pixExpiresAt, setPixExpiresAt] = useState<string | null>(null);
  const [pixPaymentId, setPixPaymentId] = useState<string>("");
  const [pixGerado, setPixGerado] = useState<boolean>(false);
  const [cardPendingPaymentId, setCardPendingPaymentId] = useState<string>("");
  const [paymentNotice, setPaymentNotice] = useState<PaymentNotice | null>(null);

  useEffect(() => {
    // Modo BaseSys checkout (autoridade comercial central)
    if (isBaseSysCheckout) {
      const token = readBaseSysToken();
      if (!checkoutId || !token) {
        routerRef.current.replace("/register");
        return;
      }
      let isMounted = true;
      setCheckoutLoading(true);
      api.basesysCheckout
        .consultarCheckoutNexa(checkoutId, token)
        .then((info) => {
          if (!isMounted) return;
          if (info.status === "pago" && info.fatura_status === "pago") {
            routerRef.current.replace(
              buildSucessoUrl({
                checkoutSessionId: info.checkout_id,
                plan: info.plano?.nome,
                frequency: info.ciclo_cobranca === "anual" ? "Ano" : "Mês",
                company: info.empresa?.razao_social,
                email: info.empresa?.email,
                modulo: modulo || undefined,
              }),
            );
            return;
          }
          if (info.status === "cancelado" || info.status === "expirado") {
            routerRef.current.replace("/register");
            return;
          }
          setCompanyName(info.empresa?.razao_social || "");
          setCompanyEmail(info.empresa?.email || "");
          setPlanName(info.plano?.nome || "");
          setFrequency(info.ciclo_cobranca === "anual" ? "Ano" : "Mês");
          setPrice(
            Number(info.valor || 0).toLocaleString("pt-BR", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            }),
          );
          setFeatures(parsePlanoRecursos(info.plano?.recursos));
          if (info.pix?.copia_e_cola) {
            setDynamicPixCode(info.pix.copia_e_cola);
            setDynamicQrImage(normalizeQrCodeSrc(info.pix.qr_code_base64));
            setPixExpiresAt(info.pix.expira_em);
            setPixGerado(true);
            setPaymentMethod("pix");
          }
          setCheckoutLoading(false);
        })
        .catch(() => {
          if (!isMounted) return;
          routerRef.current.replace("/register");
        });
      return () => {
        isMounted = false;
      };
    }

    // 1. Guard imediato: se empresaId não vier na URL, redireciona imediatamente para o cadastro
    if (!empresaId || !empresaId.trim()) {
      routerRef.current.replace("/register");
      return;
    }

    let isMounted = true;
    setCheckoutLoading(true);

    // 2. Consulta fonte confiável no backend para carregar plano, valor e dados da empresa
    const sessionPromise =
      urlCheckoutSessionId && typeof api.pedidos?.obterPorSession === "function"
        ? api.pedidos.obterPorSession(urlCheckoutSessionId).catch(() => null)
        : Promise.resolve(null);

    Promise.all([api.pagamentos.getCheckoutInfo(empresaId), sessionPromise])
      .then(([info, sessionInfo]) => {
        if (!isMounted) return;

        // Se a empresa já estiver com pagamento confirmado / ativa
        if (info.jaPago || info.status === "ativa" || info.status === "ACTIVE") {
          routerRef.current.replace(
            buildSucessoUrl({
              empresaId,
              checkoutSessionId: urlCheckoutSessionId || undefined,
              plan: info.plano?.nome,
              company: info.razaoSocial,
              email: info.email,
              modulo: modulo || undefined,
            }),
          );
          return;
        }

        // Se a conta estiver suspensa ou bloqueada
        if (info.bloqueada) {
          routerRef.current.replace("/");
          return;
        }

        setCompanyName(info.razaoSocial || "");
        setCompanyEmail(info.email || "");
        setPlanName(info.plano?.nome || "");

        const cicloRaw = String(
          info.plano?.cicloCobranca || (info.plano as any)?.tipoPlano || "",
        )
          .toLowerCase()
          .trim();
        setFrequency(cicloRaw === "anual" ? "Ano" : "Mês");
        setPrice(info.plano?.valorFormatado || "");
        setFeatures(parsePlanoRecursos(info.plano?.recursos));

        if (info.faturaId) setFaturaId(info.faturaId);
        if (info.assinaturaId) setAssinaturaId(info.assinaturaId);
        else if (sessionInfo?.assinatura_id) setAssinaturaId(sessionInfo.assinatura_id);
        if (sessionInfo?.id) setPedidoId(sessionInfo.id);

        setCheckoutLoading(false);
      })
      .catch((err: any) => {
        if (!isMounted) return;
        console.error("Erro ao carregar dados do checkout:", err);
        routerRef.current.replace("/register");
      });

    return () => {
      isMounted = false;
    };
  }, [empresaId, modulo, urlCheckoutSessionId]);

  const formatCardNumber = (v: string) => v.replace(/\D/g, "").slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 ");
  const formatExpiry = (v: string) => {
    const c = v.replace(/\D/g, "");
    return c.length <= 2 ? c : `${c.slice(0, 2)}/${c.slice(2, 4)}`;
  };

  const handleMethodSelect = (nextMethod: string) => {
    setPaymentMethod(nextMethod);
    setPaymentNotice(null);
    if (nextMethod !== "pix") {
      setCardPendingPaymentId("");
    }
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    const fieldName = name as keyof PaymentFormData;
    let v = value;
    if (fieldName === "cardNumber") v = formatCardNumber(value);
    if (fieldName === "expiryDate") v = formatExpiry(value);
    if (fieldName === "cvv") v = value.replace(/\D/g, "").slice(0, 3);
    setFormData((p) => ({ ...p, [fieldName]: v }));
    if (errors[fieldName]) setErrors((p) => ({ ...p, [fieldName]: "" }));
  };

  const validate = () => {
    const e: PaymentErrors = {};
    if (!formData.cardName.trim()) e.cardName = "Nome é obrigatório";
    if (formData.cardNumber.replace(/\s/g, "").length !== 16) e.cardNumber = "Número deve ter 16 dígitos";
    if (!/^\d{2}\/\d{2}$/.test(formData.expiryDate)) e.expiryDate = "Use MM/AA";
    if (formData.cvv.length !== 3) e.cvv = "CVV deve ter 3 dígitos";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const verifyCurrentPayment = async (targetPaymentId: string, kind: "pix" | "card") => {
    if (isLoading) return;
    setIsLoading(true);
    setPaymentNotice(null);

    try {
      if (isBaseSysCheckout) {
        const token = readBaseSysToken();
        if (!token) throw new Error("Token de checkout ausente. Reinicie o cadastro.");
        const st = await api.basesysCheckout.consultarCheckoutNexa(checkoutId, token);
        if (st.status === "pago" && st.fatura_status === "pago") {
          router.push(
            buildSucessoUrl({
              checkoutSessionId: checkoutId,
              paymentId: targetPaymentId || undefined,
              plan: planName,
              frequency,
              company: companyName,
              email: companyEmail,
              modulo: modulo || undefined,
            }),
          );
          return;
        }
        if (st.status === "cancelado" || st.status === "expirado") {
          setPaymentNotice({
            tone: "error",
            text: "A cobrança expirou ou foi cancelada. Reinicie o cadastro.",
          });
          return;
        }
        setPaymentNotice({
          tone: "info",
          text:
            kind === "pix"
              ? "Pagamento PIX aguardando confirmação bancária via webhook do Asaas na BaseSys."
              : "Pagamento em análise no Asaas. A ativação ocorre exclusivamente após confirmação do gateway.",
        });
        return;
      }

      let pixStatus = null;
      if (targetPaymentId && typeof api.pagamentos.consultarStatusPix === "function") {
        pixStatus = await api.pagamentos.consultarStatusPix(targetPaymentId).catch(() => null);
      }

      let checkoutStatus = null;
      const statusPreCheck = interpretPaymentVerification(pixStatus, null);
      if (statusPreCheck === "pendente" || !pixStatus) {
        checkoutStatus = await api.pagamentos.getCheckoutInfo(empresaId);
      }

      const verifiedState = interpretPaymentVerification(pixStatus, checkoutStatus);

      if (verifiedState === "aprovado") {
        router.push(
          buildSucessoUrl({
            empresaId,
            paymentId: targetPaymentId || undefined,
            checkoutSessionId: urlCheckoutSessionId || undefined,
            plan: planName,
            frequency,
            company: companyName,
            email: companyEmail,
            modulo: modulo || undefined,
          }),
        );
        return;
      }

      if (verifiedState === "bloqueada") {
        setPaymentNotice({
          tone: "error",
          text: checkoutStatus?.message || "Esta conta encontra-se suspensa ou bloqueada.",
        });
        router.replace("/");
        return;
      }

      if (verifiedState === "expirado") {
        rotateMethodKey(kind === "pix" ? "pix" : paymentMethod);
        if (kind === "pix") {
          setPixGerado(false);
          setDynamicPixCode("");
          setDynamicQrImage(null);
          setPixExpiresAt(null);
          setPixPaymentId("");
        } else {
          setCardPendingPaymentId("");
        }
        setPaymentNotice({
          tone: "warning",
          text:
            kind === "pix"
              ? "A cobrança PIX expirou. Clique abaixo para gerar um novo QR Code oficial."
              : "A autorização anterior expirou. Tente confirmar o pagamento novamente.",
        });
        return;
      }

      if (verifiedState === "recusado") {
        rotateMethodKey(kind === "pix" ? "pix" : paymentMethod);
        if (kind === "pix") {
          setPixGerado(false);
          setDynamicPixCode("");
          setDynamicQrImage(null);
          setPixExpiresAt(null);
          setPixPaymentId("");
        } else {
          setCardPendingPaymentId("");
        }
        setPaymentNotice({
          tone: "error",
          text: "Pagamento recusado ou cancelado pelo gateway. Gere uma nova cobrança ou escolha outro método.",
        });
        return;
      }

      setPaymentNotice({
        tone: "info",
        text:
          kind === "pix"
            ? "Pagamento PIX ainda aguardando confirmação bancária no Asaas. Assim que concluir o pagamento, clique novamente para verificar."
            : "Pagamento ainda em análise pelo gateway. Aguarde alguns instantes e verifique novamente.",
      });
    } catch (err: any) {
      setPaymentNotice({
        tone: "error",
        text: err?.message || "Não foi possível consultar o status do pagamento.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validate()) return;
    await processPayment();
  };

  const processPayment = async () => {
    if (isLoading) return;

    // Se a cobrança PIX já foi gerada, consulta status real no backend antes de qualquer redirecionamento
    if (paymentMethod === "pix" && pixGerado) {
      await verifyCurrentPayment(pixPaymentId, "pix");
      return;
    }

    setIsLoading(true);
    setPaymentNotice(null);

    try {
      if (isBaseSysCheckout) {
        const token = readBaseSysToken();
        if (!token) throw new Error("Token de checkout ausente. Reinicie o cadastro.");
        const [mes = "", ano = ""] = formData.expiryDate.split("/");
        const payRes = await api.basesysCheckout.pagarCheckoutNexa(
          checkoutId,
          token,
          getMethodKey(paymentMethod),
          paymentMethod === "pix"
            ? { metodo: "pix" }
            : {
                metodo: "cartao",
                cartao: {
                  holderName: formData.cardName.trim(),
                  number: formData.cardNumber.replace(/\s/g, ""),
                  expiryMonth: mes.trim(),
                  expiryYear: ano.trim().length === 2 ? `20${ano.trim()}` : ano.trim(),
                  ccv: formData.cvv.trim(),
                },
              },
        );
        if (paymentMethod === "pix" && payRes.pix?.copia_e_cola) {
          setPixPaymentId(payRes.payment_id || "");
          setDynamicPixCode(payRes.pix.copia_e_cola);
          setDynamicQrImage(normalizeQrCodeSrc(payRes.pix.qr_code_base64));
          setPixExpiresAt(payRes.pix.expira_em);
          setPixGerado(true);
          return;
        }
        setCardPendingPaymentId(payRes.payment_id || "");
        setPaymentNotice({
          tone: "info",
          text: "Cobrança registrada no Asaas! A ativação será confirmada automaticamente pelo webhook.",
        });
        return;
      }

      const res = await api.pagamentos.create(
        {
          empresaId,
          metodo: paymentMethod as "credit" | "debit" | "pix",
          ...(faturaId ? { faturaId } : {}),
          ...(pedidoId ? { pedidoId } : {}),
          ...(assinaturaId ? { assinaturaId } : {}),
          ...(paymentMethod !== "pix"
            ? {
                cardName: formData.cardName.trim(),
                cardNumber: formData.cardNumber.replace(/\s/g, ""),
                expiryDate: formData.expiryDate,
                cvv: formData.cvv,
              }
            : {}),
        },
        getMethodKey(paymentMethod),
      );

      const interpreted = interpretPagamentoCreateResponse(res, paymentMethod);

      if (interpreted.outcome === "aprovado") {
        router.push(
          buildSucessoUrl({
            empresaId,
            paymentId: interpreted.paymentId || undefined,
            checkoutSessionId: urlCheckoutSessionId || undefined,
            plan: planName,
            frequency,
            company: companyName,
            email: companyEmail,
            modulo: modulo || undefined,
          }),
        );
        return;
      }

      if (interpreted.outcome === "pix_pendente") {
        let finalPixId = interpreted.paymentId;
        let finalCopiaECola = interpreted.copiaECola;
        let finalQrSrc = interpreted.qrCodeSrc;
        let finalExpiresAt = interpreted.expiresAt;

        if (interpreted.needsPixFetch && typeof api.pagamentos.iniciarPix === "function") {
          const pixFallback = await api.pagamentos.iniciarPix({
            empresaId,
            ...(faturaId ? { faturaId } : {}),
            ...(pedidoId ? { pedidoId } : {}),
          });
          finalPixId = pixFallback?.paymentId || finalPixId;
          finalCopiaECola = pixFallback?.pix?.copiaECola || finalCopiaECola;
          finalQrSrc = normalizeQrCodeSrc(pixFallback?.pix?.qrCodeBase64) || finalQrSrc;
          finalExpiresAt = pixFallback?.pix?.expiresAt || finalExpiresAt;
        }

        if (!finalCopiaECola) {
          rotateMethodKey("pix");
          setPaymentNotice({
            tone: "error",
            text: "Não foi possível obter os dados da cobrança PIX. Tente gerar novamente.",
          });
          return;
        }

        setPixPaymentId(finalPixId);
        setDynamicPixCode(finalCopiaECola);
        setDynamicQrImage(finalQrSrc);
        setPixExpiresAt(finalExpiresAt);
        setPixGerado(true);
        return;
      }

      if (interpreted.outcome === "cartao_pendente") {
        setCardPendingPaymentId(interpreted.paymentId || "");
        setPaymentNotice({
          tone: "info",
          text: interpreted.message,
        });
        return;
      }

      if (interpreted.outcome === "expirado") {
        rotateMethodKey(paymentMethod);
        setPixGerado(false);
        setDynamicPixCode("");
        setDynamicQrImage(null);
        setPixExpiresAt(null);
        setPixPaymentId("");
        setPaymentNotice({
          tone: "warning",
          text: interpreted.message,
        });
        return;
      }

      rotateMethodKey(paymentMethod);
      setPaymentNotice({
        tone: "error",
        text: interpreted.message,
      });
    } catch (err: any) {
      rotateMethodKey(paymentMethod);
      setPaymentNotice({
        tone: "error",
        text: err?.message || "Erro ao processar pagamento.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (!empresaId && !isBaseSysCheckout) {
    return null;
  }

  if (checkoutLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600 font-semibold">Validando dados da assinatura...</p>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-linear-to-b from-blue-600 to-blue-800">
        <div className="text-center">
          <div className="mb-8 flex justify-center">
            <div className="w-20 h-20 border-4 border-white border-t-transparent rounded-full animate-spin"></div>
          </div>
          <h2 className="text-3xl font-bold text-white mb-2">Processando pagamento...</h2>
          <p className="text-blue-100 text-lg">Por favor, aguarde</p>
        </div>
      </div>
    );
  }

  const copyPix = () => {
    if (!dynamicPixCode) return;
    navigator.clipboard?.writeText(dynamicPixCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const inputBase = "w-full min-w-0 h-12 px-4 py-3 border rounded-xl text-sm outline-none transition focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 bg-white text-gray-900 placeholder:text-gray-400";
  const inputClass = (field: keyof PaymentErrors) => `${inputBase} ${errors[field] ? "border-red-400 bg-red-50" : "border-gray-200"}`;
  const pixExpiresFormatted = formatPixExpiration(pixExpiresAt);

  return (
    <div className="min-h-screen flex bg-gray-50">

      {/* ── SIDEBAR — fixed, left ── */}
      <aside className="hidden lg:flex flex-col justify-between fixed top-0 left-0 h-screen w-[25%] p-10 z-10"
        style={{ background: "linear-gradient(160deg, #1E3FA0 0%, #1E40AF 70%, #1C3D9E 100%)" }}>
        <div className="flex flex-col gap-8">

          {/* Logo */}
          <div className="flex items-center gap-3   px-3 mb-6 h-23">
            <img src="/nova-logo.svg" alt="Logo Gest Pro" width={400}  />
          </div>

          {/* Company */}
          <div>
            <h1 className="text-white font-extrabold text-3xl mb-3">Empresa</h1>
            <p className="text-blue-200 font-semibold text-sm ">{companyName}</p>
          </div>

          {/* Plan card */}
          <div className="rounded-2xl p-5  w-80" style={{ background: "rgba(255,255,255,0.13)", border: "1px solid rgba(255,255,255,0.22)" }}>
            <p className="text-blue-200 text-xs font-bold uppercase tracking-widest mb-1">Plano Selecionado</p>
            <p className="text-white font-extrabold text-xl leading-tight">{planName}</p>
            <p className="text-blue-200 text-xs font-semibold mb-4">/{frequency}</p>
            <div className="border-t border-white/20 pt-4">
              <p className="text-blue-200 text-xs font-bold uppercase tracking-widest mb-1">Total a pagar:</p>
              <p className="text-white font-extrabold text-2xl">{price}</p>
            </div>
          </div>

          {/* Features */}
          <ul className="flex flex-col gap-3">
            {features.map((f: string, i: number) => (
              <li key={i} className="flex items-center gap-3 text-blue-100 font-semibold text-sm">
                <CheckCircle />
                {f}
              </li>
            ))}
          </ul>
        </div>

        {/* Footer */}
        <div className="border-t border-white/20 pt-6">
          <p className="text-white/50 text-lg font-semibold leading-relaxed mb-3">
            Ao finalizar, você concorda com nossos termos de serviço
          </p>
          <div className="flex items-center gap-2">
            <SSLIcon />
            <span className="text-blue-200 text-lg font-bold">Ambiente seguro e criptografado</span>
          </div>
        </div>
      </aside>

      {/* ── GHOST spacer so flex content shifts right ── */}
      <div className="hidden lg:block shrink-0 w-[15%] " aria-hidden="true" />

      {/* ── MAIN CONTENT — scrollable ── */}
      <div className="flex-1 flex flex-col min-h-screen bg-gray-50 overflow-y-auto">
        <div className="flex-1 flex flex-col justify-center px-4 py-10 md:px-8 lg:px-12 max-w-5xl w-full mx-auto">

          {/* Back */}
          <button
            onClick={() => router.back()}
            className="inline-flex items-center gap-2 text-[#969696] font-bold text-lg mb-8 w-fit hover:text-blue-800 transition cursor-pointer">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor" className="size-6">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
            </svg>
            Voltar
          </button>

          <h1 className="text-3xl font-extrabold text-gray-900 mb-1">Forma de Pagamento</h1>
          <p className="text-gray-500 text-lg font-medium mb-8">Escolha como deseja ativar sua licença Nexa ERP</p>

          {/* Method selector */}
          <div className="grid grid-cols-3 gap-3 mb-7" >
            {[
              { id: "credit", label: "Crédito", Icon: CreditIcon },
              { id: "debit", label: "Débito", Icon: DebitIcon },
              { id: "pix", label: "Pix", Icon: PixIcon },
            ].map(({ id, label, Icon }) => {
              const active = paymentMethod === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleMethodSelect(id)}
                  className={`flex flex-col items-center gap-2 py-4 rounded-xl border-2 font-bold text-sm transition-all ${
                    active
                      ? "border-blue-600 bg-blue-50 text-blue-600"
                      : "border-gray-200 bg-white text-gray-500 hover:border-gray-300"
                  }`}
                >
                  <Icon active={active} />
                  {label}
                </button>
              );
            })}
          </div>

          {paymentNotice && (
            <div
              role={paymentNotice.tone === "error" ? "alert" : "status"}
              className={`rounded-xl border p-4 mb-5 text-sm font-semibold ${
                paymentNotice.tone === "error"
                  ? "border-red-200 bg-red-50 text-red-700"
                  : paymentNotice.tone === "warning"
                  ? "border-amber-200 bg-amber-50 text-amber-800"
                  : "border-blue-200 bg-blue-50 text-blue-800"
              }`}
            >
              {paymentNotice.text}
            </div>
          )}

          {/* Credit / Debit form */}
          {(paymentMethod === "credit" || paymentMethod === "debit") && (
            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">Número do Cartão *</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2">
                    <CreditIcon active={true} />
                  </span>
                  <input
                    type="text"
                    name="cardNumber"
                    value={formData.cardNumber}
                    onChange={handleChange}
                    placeholder="0000 0000 0000 0000"
                    maxLength={19}
                    className={`${inputClass("cardNumber")} pl-14 font-medium tracking-widest text-base`}
                  />
                </div>
                {errors.cardNumber && <p className="text-red-500 text-xs mt-1">{errors.cardNumber}</p>}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">Vencimento *</label>
                  <input
                    type="text"
                    name="expiryDate"
                    value={formData.expiryDate}
                    onChange={handleChange}
                    placeholder="MM/AA"
                    maxLength={5}
                    className={inputClass("expiryDate") + " font-medium tracking-widest text-base"}
                  />
                  {errors.expiryDate && <p className="text-red-500 text-xs mt-1">{errors.expiryDate}</p>}
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">CVC *</label>
                  <input
                    type="text"
                    name="cvv"
                    value={formData.cvv}
                    onChange={handleChange}
                    placeholder="123"
                    maxLength={3}
                    className={inputClass("cvv") + " font-medium tracking-widest text-base"}
                  />
                  {errors.cvv && <p className="text-red-500 text-xs mt-1">{errors.cvv}</p>}
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">Nome no Cartão *</label>
                <input
                  type="text"
                  name="cardName"
                  value={formData.cardName}
                  onChange={handleChange}
                  placeholder="Como está no cartão"
                  className={inputClass("cardName") + " font-medium tracking-widest text-base"}
                />
                {errors.cardName && <p className="text-red-500 text-xs mt-1">{errors.cardName}</p>}
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-4 rounded-xl text-white font-extrabold text-base flex items-center justify-center gap-2 transition mt-1"
                style={{ background: isLoading ? "#93C5FD" : "#1D4ED8", cursor: isLoading ? "not-allowed" : "pointer" }}
              >
                {isLoading ? "Processando..." : "Confirmar Pagamento →"}
              </button>

              {cardPendingPaymentId && (
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => verifyCurrentPayment(cardPendingPaymentId, "card")}
                  className="w-full py-3 rounded-xl border-2 border-blue-600 bg-white text-blue-700 font-bold text-sm hover:bg-blue-50 transition cursor-pointer"
                >
                  Verificar status do pagamento
                </button>
              )}
            </form>
          )}

          {/* PIX */}
          {paymentMethod === "pix" && (
            <div className="flex flex-col gap-4">
              {pixGerado && dynamicPixCode ? (
                <div className="border border-gray-200 rounded-2xl p-8 bg-white text-center">
                  {dynamicQrImage && (
                    <div className="inline-block bg-white p-2 rounded-xl shadow-sm ">
                      <img
                        src={dynamicQrImage}
                        alt="QR Code PIX"
                        className="w-44 h-44 block object-contain"
                      />
                    </div>
                  )}
                  <p className="font-bold text-gray-800 text-base mb-2">Escaneie o QR Code</p>
                  <p className="text-gray-500 text-sm font-semibold leading-relaxed mb-3">
                    Aponte a câmera do seu banco para o código acima<br />para pagar via PIX no Asaas.
                  </p>
                  {pixExpiresFormatted && (
                    <p className="text-xs font-semibold text-amber-700 mb-4">
                      Válido até: {pixExpiresFormatted}
                    </p>
                  )}
                  <div className="flex items-center gap-3 border border-gray-200 rounded-xl px-4 py-3 bg-gray-50">
                    <span className="flex-1 text-xs font-mono text-gray-500 truncate">{dynamicPixCode}</span>
                    <button
                      type="button"
                      onClick={copyPix}
                      className="shrink-0 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2 rounded-lg transition flex items-center gap-1 cursor-pointer"
                    >
                      📋 {copied ? "Copiado!" : "Copiar Chave"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="border border-gray-200 rounded-2xl p-8 bg-white text-center">
                  <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-blue-50">
                    <PixIcon active={true} />
                  </div>
                  <p className="font-bold text-gray-800 text-base mb-2">Pagamento Instantâneo via PIX</p>
                  <p className="text-gray-500 text-sm font-semibold leading-relaxed">
                    Clique no botão abaixo para gerar o QR Code oficial e a chave Copia e Cola do seu plano no Asaas.
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={processPayment}
                disabled={isLoading}
                className="w-full py-4 rounded-xl text-white font-extrabold text-base flex items-center justify-center gap-2 bg-blue-700 hover:bg-blue-800 transition cursor-pointer"
                style={{ background: isLoading ? "#93C5FD" : undefined, cursor: isLoading ? "not-allowed" : "pointer" }}
              >
                {isLoading ? "Processando..." : pixGerado ? "Já realizei o pagamento →" : "Gerar Cobrança PIX Oficial →"}
              </button>
            </div>
          )}

          {/* Footer */}
          <div className="mt-8 pt-6 border-t border-gray-200 justify-center flex items-center gap-3">
              <img src="/cartoes-footer.svg" alt="cartoes" width={200} />
          </div>

        </div>
      </div>
    </div>
  );
}

export default function PaymentPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center min-h-screen text-gray-500">Carregando...</div>}>
      <PaymentContent />
    </Suspense>
  );
}
