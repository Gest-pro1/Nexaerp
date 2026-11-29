"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  api,
  type CheckoutInfoResponseV2,
  type PagamentoStatusResponseV2,
  type PedidoSessionResponseV2,
} from "@/lib/api";
import { buildPaymentUrl, interpretPaymentVerification } from "@/lib/checkout";

interface CadastroData {
  razaoSocial?: string;
  email?: string;
}

type StatusView =
  | "verificando"
  | "aprovado"
  | "pendente"
  | "expirado"
  | "recusado"
  | "bloqueada"
  | "erro"
  | "nao_verificado";

export default function SucessoContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const companyName = searchParams.get("company") || "";
  const userEmail = searchParams.get("email") || "";
  const empresaId = searchParams.get("empresaId") || "";
  const paymentId = searchParams.get("paymentId") || "";
  const checkoutSessionId = searchParams.get("checkoutSessionId") || "";
  const modulo = searchParams.get("modulo") || "";

  const [cadastroData, setCadastroData] = useState<CadastroData>({
    razaoSocial: companyName || undefined,
    email: userEmail || undefined,
  });
  const [statusView, setStatusView] = useState<StatusView>("verificando");
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [currentStep, setCurrentStep] = useState(1);

  const verificarConfirmacao = useCallback(async () => {
    setIsLoading(true);
    setStatusView("verificando");
    setStatusMessage("");

    if (!empresaId && !paymentId && !checkoutSessionId) {
      setCadastroData({
        razaoSocial: companyName || undefined,
        email: userEmail || undefined,
      });
      setStatusView("nao_verificado");
      setStatusMessage(
        "Não foi possível identificar o pagamento ou cadastro na URL para verificar a confirmação.",
      );
      setCurrentStep(0);
      setIsLoading(false);
      return;
    }

    const pixPromise = paymentId
      ? api.pagamentos.consultarStatusPix(paymentId)
      : Promise.resolve(null);
    const checkoutPromise = empresaId
      ? api.pagamentos.getCheckoutInfo(empresaId)
      : Promise.resolve(null);
    const sessionPromise =
      checkoutSessionId && typeof api.pedidos?.obterPorSession === "function"
        ? api.pedidos.obterPorSession(checkoutSessionId)
        : Promise.resolve(null);

    const [pixSettled, checkoutSettled, sessionSettled] = await Promise.allSettled([
      pixPromise,
      checkoutPromise,
      sessionPromise,
    ]);

    const pixRes: PagamentoStatusResponseV2 | null =
      pixSettled.status === "fulfilled" ? pixSettled.value : null;
    const checkoutInfo: CheckoutInfoResponseV2 | null =
      checkoutSettled.status === "fulfilled" ? checkoutSettled.value : null;
    const sessionInfo: PedidoSessionResponseV2 | null =
      sessionSettled.status === "fulfilled" ? sessionSettled.value : null;

    setCadastroData({
      razaoSocial: checkoutInfo?.razaoSocial || companyName || undefined,
      email: checkoutInfo?.email || userEmail || undefined,
    });

    const primaryFailed =
      (Boolean(paymentId) && pixSettled.status === "rejected" && (!empresaId || checkoutSettled.status === "rejected")) ||
      (!paymentId && Boolean(empresaId) && checkoutSettled.status === "rejected") ||
      (!paymentId && !empresaId && Boolean(checkoutSessionId) && sessionSettled.status === "rejected");

    if (primaryFailed) {
      const errReason =
        (pixSettled.status === "rejected" && pixSettled.reason) ||
        (checkoutSettled.status === "rejected" && checkoutSettled.reason) ||
        (sessionSettled.status === "rejected" && sessionSettled.reason);
      setStatusView("erro");
      setStatusMessage(
        errReason?.message || "Erro ao consultar a confirmação do pagamento no servidor.",
      );
      setCurrentStep(0);
      setIsLoading(false);
      return;
    }

    if (!pixRes && !checkoutInfo && sessionInfo) {
      const sessStatus = (sessionInfo.status || "").toLowerCase().trim();
      if (sessStatus === "pago" || sessStatus === "aprovado" || sessStatus === "concluido") {
        setStatusView("aprovado");
        setCurrentStep(3);
      } else if (sessStatus === "expirado") {
        setStatusView("expirado");
        setStatusMessage("A sessão de checkout expirou antes da confirmação.");
        setCurrentStep(0);
      } else if (sessStatus === "cancelado" || sessStatus === "recusado") {
        setStatusView("recusado");
        setStatusMessage("Este pedido foi cancelado ou recusado.");
        setCurrentStep(0);
      } else {
        setStatusView("pendente");
        setStatusMessage("Pedido ainda aguardando compensação do pagamento.");
        setCurrentStep(1);
      }
      setIsLoading(false);
      return;
    }

    const verified = interpretPaymentVerification(pixRes, checkoutInfo);
    setStatusView(verified);

    if (verified === "aprovado") {
      setCurrentStep(3);
      setStatusMessage(checkoutInfo?.message || "");
    } else if (verified === "pendente") {
      setCurrentStep(1);
      setStatusMessage(
        "Pagamento ainda aguardando confirmação bancária. Clique em atualizar status para verificar novamente.",
      );
    } else if (verified === "expirado") {
      setCurrentStep(0);
      setStatusMessage("A cobrança expirou antes da confirmação. Gere um novo pagamento.");
    } else if (verified === "bloqueada") {
      setCurrentStep(0);
      setStatusMessage(
        checkoutInfo?.message ||
          "Esta conta encontra-se suspensa ou bloqueada. Entre em contato com o suporte.",
      );
    } else {
      setCurrentStep(0);
      setStatusMessage("O pagamento foi recusado ou cancelado pelo gateway.");
    }

    setIsLoading(false);
  }, [empresaId, paymentId, checkoutSessionId, companyName, userEmail]);

  useEffect(() => {
    verificarConfirmacao();
  }, [verificarConfirmacao]);

  const isAprovado = statusView === "aprovado";
  const isPendente = statusView === "pendente";
  const isExpirado = statusView === "expirado";
  const isVerificando = statusView === "verificando";

  const iconBgClass = isAprovado
    ? "bg-green-100"
    : isExpirado
    ? "bg-amber-100"
    : isPendente || isVerificando
    ? "bg-blue-100"
    : "bg-red-100";

  const iconColorClass = isAprovado
    ? "text-green-500"
    : isExpirado
    ? "text-amber-600"
    : isPendente || isVerificando
    ? "text-[#1f3fbf]"
    : "text-red-500";

  const headline = isVerificando
    ? "Verificando Pagamento..."
    : isAprovado
    ? "Pagamento Confirmado!!"
    : isPendente
    ? "Pagamento em Processamento"
    : isExpirado
    ? "Pagamento Expirado"
    : statusView === "bloqueada"
    ? "Conta Suspensa ou Bloqueada"
    : statusView === "erro"
    ? "Erro ao Verificar Pagamento"
    : statusView === "nao_verificado"
    ? "Confirmação Indisponível"
    : "Pagamento Não Confirmado";

  return (
    <main className="relative min-h-screen font-sans overflow-hidden">
      {/* Logo - Apenas em Desktop - Canto Superior Esquerdo */}
      <div className="absolute top-6 left-6 md:top-8 md:left-8 hidden md:block z-20">
        <img src="/nova-logo.svg" alt="GestPro" width={280} height={80} className="w-64 md:w-72 h-auto" />
      </div>

      {/* Fundo azul topo 50% */}
      <div className="absolute top-0 left-0 right-0 h-1/2 bg-[#1f3fbf]" />
      {/* Fundo cinza baixo 50% */}
      <div className="absolute bottom-0 left-0 right-0 h-1/2 bg-slate-100" />

      {/* Conteúdo */}
      <div className="relative z-10 w-full px-4 sm:px-6 md:px-8 py-4 sm:py-6 md:py-8 lg:py-10 flex flex-col items-center justify-center min-h-screen">
        {/* Card */}
        <div className="w-full max-w-sm sm:max-w-md md:max-w-lg rounded-xl sm:rounded-2xl bg-white shadow-lg sm:shadow-xl p-5 sm:p-6 md:p-8">
          {/* Ícone de status */}
          <div className="mb-4 sm:mb-6 md:mb-8 flex justify-center">
            <div className={`flex h-10 sm:h-12 md:h-14 w-10 sm:w-12 md:w-14 items-center justify-center rounded-full ${iconBgClass}`}>
              {isAprovado ? (
                <svg className={`h-5 sm:h-6 md:h-7 w-5 sm:w-6 md:w-7 ${iconColorClass}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              ) : isPendente || isVerificando ? (
                <svg className={`h-5 sm:h-6 md:h-7 w-5 sm:w-6 md:w-7 ${iconColorClass}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              ) : (
                <svg className={`h-5 sm:h-6 md:h-7 w-5 sm:w-6 md:w-7 ${iconColorClass}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86l-7.5 13A1 1 0 003.65 18.5h16.7a1 1 0 00.86-1.5l-7.5-13a1 1 0 00-1.72 0z" />
                </svg>
              )}
            </div>
          </div>

          {/* Título */}
          <div className="text-center font-medium flex flex-col gap-2 sm:gap-3 md:gap-4 mb-4">
            <h1 className="text-lg sm:text-xl md:text-2xl font-bold text-gray-900">{headline}</h1>
            <p className="text-xs sm:text-sm md:text-sm text-gray-500 px-1">
              {isVerificando ? (
                <>
                  Consultando o status oficial de{" "}
                  <span className="font-semibold text-gray-900">
                    {cadastroData?.razaoSocial || "sua empresa"}
                  </span>
                  ...
                </>
              ) : isAprovado ? (
                <>
                  A empresa{" "}
                  <span className="font-semibold text-gray-900">
                    {cadastroData?.razaoSocial || "sua empresa"}
                  </span>{" "}
                  já está com o acesso liberado.
                </>
              ) : isPendente ? (
                <>
                  A empresa{" "}
                  <span className="font-semibold text-gray-900">
                    {cadastroData?.razaoSocial || "sua empresa"}
                  </span>{" "}
                  ainda aguarda a confirmação do pagamento.
                </>
              ) : (
                statusMessage || "Verifique os detalhes da cobrança antes de tentar novamente."
              )}
            </p>
          </div>

          {/* Status */}
          <div className="flex flex-col gap-2 mb-4 sm:mb-5 md:mb-6 rounded-lg sm:rounded-xl border border-gray-200 p-3 sm:p-4 md:p-5">
            <div className="mb-3 sm:mb-4 md:mb-5 flex items-center gap-2 sm:gap-3">
              <img src="/vectar.svg" alt="logo-vectar" className="w-5 h-5 sm:w-6 sm:h-6" />
              <h2 className="text-base sm:text-lg md:text-xl font-semibold text-gray-900">Status da Ativação</h2>
            </div>

            <div className="flex flex-col">
              {/* Passo 1 */}
              <div className="flex gap-2 sm:gap-3 md:gap-4 font-medium">
                <div className="flex flex-col items-center">
                  <div
                    className={`flex h-3 sm:h-4 md:h-4 w-3 sm:w-4 md:w-4 shrink-0 items-center justify-center rounded-full ${
                      isAprovado
                        ? "bg-green-500"
                        : isPendente || isVerificando
                        ? "bg-[#1f3fbf]"
                        : "bg-red-500"
                    }`}
                  >
                    <div className="h-1 sm:h-1.5 md:h-1.5 w-1 sm:w-1.5 md:w-1.5 rounded-full bg-white" />
                  </div>
                  <div className={`w-px flex-1 my-2 sm:my-3 ${isAprovado ? "bg-green-500" : "bg-gray-200"}`} />
                </div>
                <div className="pb-5 sm:pb-6 md:pb-8">
                  <p className="text-xs sm:text-sm font-medium text-gray-900">Pagamento Recebido</p>
                  <p
                    className={`text-xs ${
                      isAprovado
                        ? "text-green-600"
                        : isPendente || isVerificando
                        ? "text-[#1f3fbf]"
                        : "text-red-600"
                    }`}
                  >
                    {isAprovado
                      ? "Confirmado com sucesso"
                      : isVerificando
                      ? "Consultando gateway..."
                      : isPendente
                      ? "Aguardando confirmação bancária"
                      : isExpirado
                      ? "Cobrança expirada"
                      : "Não confirmado"}
                  </p>
                </div>
              </div>

              {/* Passo 2 */}
              <div className="flex gap-2 sm:gap-3 md:gap-4 font-medium">
                <div className="flex flex-col items-center">
                  <div
                    className={`flex h-3 sm:h-4 md:h-4 w-3 sm:w-4 md:w-4 shrink-0 items-center justify-center rounded-full ${
                      isAprovado ? "bg-green-500" : "border-2 border-gray-300 bg-white"
                    }`}
                  >
                    {isAprovado && <div className="h-1 sm:h-1.5 md:h-1.5 w-1 sm:w-1.5 md:w-1.5 rounded-full bg-white" />}
                  </div>
                  <div className={`w-px flex-1 my-2 sm:my-3 ${currentStep > 2 ? "bg-green-500" : "bg-gray-200"}`} />
                </div>
                <div className="pb-5 sm:pb-6 md:pb-8">
                  <p className={`text-xs sm:text-sm font-medium ${isAprovado ? "text-gray-900" : "text-gray-400"}`}>
                    Configurando Instância
                  </p>
                  <p className={`text-xs ${isAprovado ? "text-green-600" : "text-gray-400"}`}>
                    {isAprovado ? "Ambiente ativado" : "Aguardando confirmação do pagamento"}
                  </p>
                </div>
              </div>

              {/* Passo 3 - sem linha abaixo */}
              <div className="flex gap-2 sm:gap-3 md:gap-4 font-medium">
                <div className="flex flex-col items-center">
                  <div
                    className={`h-3 sm:h-4 md:h-4 w-3 sm:w-4 md:w-4 shrink-0 rounded-full ${
                      currentStep > 2 ? "bg-green-500" : "border-2 border-gray-300 bg-white"
                    } transition-all`}
                  />
                </div>
                <div>
                  <p className={`text-xs sm:text-sm font-medium ${currentStep > 2 ? "text-gray-900" : "text-gray-400"}`}>
                    Liberação de Acesso
                  </p>
                  <p className={`text-xs ${currentStep > 2 ? "text-green-600" : "text-gray-400"}`}>
                    {currentStep > 2 ? "Acesso liberado!" : "Aguardando aprovação"}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Box e-mail */}
          <div className="mb-4 sm:mb-5 md:mb-6 flex flex-col sm:flex-row items-start gap-2 sm:gap-3 md:gap-4 rounded-lg sm:rounded-xl border-2 border-[#1f3fbf]/20 bg-[#1f3fbf]/5 p-3 sm:p-4 md:p-5">
            <div className="flex h-7 sm:h-8 md:h-8 w-7 sm:w-8 md:w-8 shrink-0 items-center justify-center rounded-lg bg-[#1f3fbf]">
              <svg className="h-3.5 sm:h-4 md:h-4 w-3.5 sm:w-4 md:w-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <div className="font-medium w-full">
              <p className="text-xs sm:text-sm font-semibold text-gray-900">Fique atento ao seu e-mail</p>
              {isLoading ? (
                <p className="mt-1 text-xs text-gray-500 leading-relaxed">Verificando dados...</p>
              ) : isAprovado ? (
                <p className="mt-1 text-xs text-gray-500 leading-relaxed">
                  Sua assinatura foi confirmada! Enviamos o{" "}
                  <span className="font-medium text-[#1f3fbf]">link seguro de primeiro acesso</span> para:{" "}
                  <span className="font-medium text-gray-900 break-all">{cadastroData?.email || "seu e-mail cadastrado"}</span>
                </p>
              ) : isPendente ? (
                <p className="mt-1 text-xs text-gray-500 leading-relaxed">
                  Assim que o pagamento for confirmado, enviaremos o{" "}
                  <span className="font-medium text-[#1f3fbf]">link seguro de primeiro acesso</span> para:{" "}
                  <span className="font-medium text-gray-900 break-all">{cadastroData?.email || "seu e-mail cadastrado"}</span>
                </p>
              ) : (
                <p className="mt-1 text-xs text-gray-500 leading-relaxed">
                  {statusMessage || "Acompanhe as instruções acima para concluir a ativação da sua conta."}
                </p>
              )}
            </div>
          </div>

          {/* Botões de Ação */}
          <div className="flex flex-col gap-2.5">
            {isAprovado ? (
              <button
                type="button"
                onClick={() => {
                  router.push(modulo ? `/login?modulo=${encodeURIComponent(modulo)}` : "/login");
                }}
                className="w-full rounded-lg sm:rounded-xl bg-[#1f3fbf] py-2.5 sm:py-3 md:py-3.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#1a35a3] cursor-pointer shadow-md"
              >
                Fazer Login e Acessar Módulo
              </button>
            ) : isPendente ? (
              <>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={verificarConfirmacao}
                  className="w-full rounded-lg sm:rounded-xl bg-[#1f3fbf] py-2.5 sm:py-3 md:py-3.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#1a35a3] cursor-pointer shadow-md disabled:opacity-60"
                >
                  {isLoading ? "Atualizando..." : "Atualizar status"}
                </button>
                {empresaId && (
                  <button
                    type="button"
                    onClick={() =>
                      router.push(
                        buildPaymentUrl({
                          empresaId,
                          checkoutSessionId: checkoutSessionId || undefined,
                          modulo: modulo || undefined,
                        }),
                      )
                    }
                    className="w-full rounded-lg sm:rounded-xl border border-gray-200 bg-white py-2 sm:py-2.5 text-xs sm:text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 cursor-pointer"
                  >
                    Voltar ao pagamento
                  </button>
                )}
              </>
            ) : (isExpirado || statusView === "recusado") && empresaId ? (
              <button
                type="button"
                onClick={() =>
                  router.push(
                    buildPaymentUrl({
                      empresaId,
                      checkoutSessionId: checkoutSessionId || undefined,
                      modulo: modulo || undefined,
                    }),
                  )
                }
                className="w-full rounded-lg sm:rounded-xl bg-[#1f3fbf] py-2.5 sm:py-3 md:py-3.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#1a35a3] cursor-pointer shadow-md"
              >
                Gerar novo pagamento
              </button>
            ) : statusView === "erro" ? (
              <button
                type="button"
                disabled={isLoading}
                onClick={verificarConfirmacao}
                className="w-full rounded-lg sm:rounded-xl bg-[#1f3fbf] py-2.5 sm:py-3 md:py-3.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#1a35a3] cursor-pointer shadow-md disabled:opacity-60"
              >
                Tentar novamente
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => router.push("/")}
              className="w-full rounded-lg sm:rounded-xl border border-gray-200 bg-white py-2 sm:py-2.5 text-xs sm:text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 cursor-pointer"
            >
              Voltar para o Início
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
