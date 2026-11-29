"use client";
import React, { useEffect, useState } from "react";
import AdminLayout from "../../components/ManuPage";
import {
  Area,
  AreaChart,
  CartesianGrid,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  CheckCircleIcon,
  ClockIcon,
  ExclamationCircleIcon,
  CreditCardIcon,
  CalendarIcon,
  EllipsisHorizontalIcon,
} from "@heroicons/react/24/outline";
import {
  api,
  type AdminStatsV2,
  type FaturaAdminV2,
  type PagamentoAdminV2,
  type StatusFaturaCodigoV2,
} from "@/lib/api";
import {
  buildMonthlyRevenueSeries,
  formatCurrency,
  formatDateBR,
  mapStatusFaturaLabel,
  summarizeFaturasFinanceiro,
} from "../../../lib/admin-data";

const PeriodBadge = ({ children }: { children: React.ReactNode }) => (
  <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground border rounded-md px-3 py-1.5">
    <CalendarIcon className="w-3.5 h-3.5" />
    {children}
  </span>
);

const StatusBadge = ({ codigo }: { codigo?: StatusFaturaCodigoV2 | string | null }) => {
  const norm = (codigo || "aberta").toLowerCase();
  const styles: Record<string, string> = {
    paga: "bg-emerald-100 text-emerald-700",
    vencida: "bg-red-100 text-red-600",
    aberta: "bg-amber-100 text-amber-700",
    cancelada: "bg-gray-100 text-gray-600",
    estornada: "bg-purple-100 text-purple-700",
  };
  return (
    <span
      className={`inline-flex px-3 py-1 rounded-full text-xs font-semibold ${
        styles[norm] || "bg-gray-100 text-gray-700"
      }`}
    >
      {mapStatusFaturaLabel(norm)}
    </span>
  );
};

const ProgressBar = ({ value, color }: { value: number; color: string }) => (
  <div className="h-1.5 w-full rounded-full bg-gray-100 overflow-hidden">
    <div
      className="h-full rounded-full"
      style={{ width: `${Math.min(100, Math.max(0, value))}%`, backgroundColor: color }}
    />
  </div>
);

const CompanyAvatar = ({ letter, color }: { letter: string; color: string }) => (
  <div
    className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
    style={{ backgroundColor: color }}
  >
    {letter}
  </div>
);

const evolucaoConfig = {
  recebido: {
    label: "Recebido",
    color: "#4c1d95",
  },
  vencido: {
    label: "Vencido",
    color: "#ef4444",
  },
} satisfies ChartConfig;

const Receita = () => {
  const [faturas, setFaturas] = useState<FaturaAdminV2[]>([]);
  const [pagamentos, setPagamentos] = useState<PagamentoAdminV2[]>([]);
  const [stats, setStats] = useState<AdminStatsV2 | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const carregarDados = async () => {
      try {
        setLoading(true);
        setErrorMsg(null);

        const [statsRes, faturasRes, pagamentosRes] = await Promise.allSettled([
          api.admin.stats(),
          api.faturas.listarTodasAdmin({ limit: 100 }),
          api.pagamentos.list({ limit: 100 }),
        ]);

        const errs: string[] = [];

        if (statsRes.status === "fulfilled" && statsRes.value) {
          setStats(statsRes.value);
        } else if (statsRes.status === "rejected") {
          errs.push(statsRes.reason?.message || "Falha ao carregar métricas.");
        }

        if (faturasRes.status === "fulfilled" && Array.isArray(faturasRes.value?.data)) {
          setFaturas(faturasRes.value.data);
        } else if (faturasRes.status === "rejected") {
          errs.push(faturasRes.reason?.message || "Falha ao carregar faturas.");
        }

        if (pagamentosRes.status === "fulfilled" && Array.isArray(pagamentosRes.value?.data)) {
          setPagamentos(pagamentosRes.value.data);
        }

        if (errs.length > 0) {
          setErrorMsg(errs.join(" | "));
        }
      } catch (err: any) {
        setErrorMsg(err?.message || "Erro ao carregar dados financeiros.");
      } finally {
        setLoading(false);
      }
    };

    carregarDados();
  }, []);

  const resumo = summarizeFaturasFinanceiro(faturas);
  const evolucaoData = buildMonthlyRevenueSeries(faturas);
  const mrrAtual = stats?.mrr ?? 0;

  const pagamentosAprovadosCount = pagamentos.filter((p) => {
    const code = (p.status_pagamento?.codigo || "").toLowerCase();
    return code === "aprovado" || code === "pago";
  }).length;

  const periodoAtualLabel = new Date().toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });

  const kpiCards = [
    {
      titulo: "Receita Confirmada",
      valor: formatCurrency(resumo.receitaPaga),
      icon: CheckCircleIcon,
      bgColor: "bg-orange-500",
      percentual: `${pagamentosAprovadosCount} pagamento(s) aprovado(s)`,
    },
    {
      titulo: "A Receber",
      valor: formatCurrency(resumo.aReceber),
      icon: ClockIcon,
      bgColor: "bg-fuchsia-600",
      percentual: "Faturas em aberto no sistema",
    },
    {
      titulo: "Inadimplência",
      valor: formatCurrency(resumo.vencido),
      icon: ExclamationCircleIcon,
      bgColor: "bg-indigo-500",
      percentual: "Faturas com status vencido",
    },
    {
      titulo: "MRR Atual",
      valor: stats?.mrrFormatted ?? formatCurrency(mrrAtual),
      icon: CreditCardIcon,
      bgColor: "bg-cyan-500",
      percentual: "Receita mensal recorrente (Backend V2)",
    },
  ];

  const baseTotal = resumo.receitaPaga + resumo.aReceber + resumo.vencido;
  const saudeFinanceira = [
    {
      titulo: "Taxa de Recebimento",
      variacao: `${resumo.taxaRecebimento}% liquidado`,
      descricao: "Faturas pagas sobre cobráveis",
      valor: `${resumo.taxaRecebimento}%`,
      progresso: resumo.taxaRecebimento,
      cor: "#4338ca",
    },
    {
      titulo: "Entradas Confirmadas",
      variacao: `${faturas.filter((f) => f.status_fatura?.codigo === "paga").length} fatura(s)`,
      descricao: "Somatório real de faturas pagas",
      valor: formatCurrency(resumo.receitaPaga),
      progresso: baseTotal ? Math.round((resumo.receitaPaga / baseTotal) * 100) : 0,
      cor: "#22c55e",
    },
    {
      titulo: "Faturas Vencidas",
      variacao: `${faturas.filter((f) => f.status_fatura?.codigo === "vencida").length} fatura(s)`,
      descricao: "Pendências em atraso",
      valor: formatCurrency(resumo.vencido),
      progresso: baseTotal ? Math.round((resumo.vencido / baseTotal) * 100) : 0,
      cor: "#ef4444",
    },
    {
      titulo: "Ticket Médio (MRR)",
      variacao: `${stats?.empresasAtivas ?? 0} empresa(s) ativa(s)`,
      descricao: "Metas/custos não possuem API V2",
      valor: stats?.ticketMedioFormatted ?? formatCurrency(0),
      progresso: mrrAtual > 0 ? 100 : 0,
      cor: "#3b82f6",
    },
  ];

  const avatarPalette = ["#2563eb", "#7c3aed", "#059669", "#d97706", "#dc2626"];
  const mensalidades = faturas.map((fatura, idx) => {
    const nomeEmpresa = fatura.empresa?.razao_social || fatura.empresa_id;
    return {
      id: fatura.id,
      empresa: nomeEmpresa,
      letra: nomeEmpresa.charAt(0).toUpperCase() || "E",
      cor: avatarPalette[idx % avatarPalette.length],
      plano: `${fatura.numero_fatura}${fatura.assinatura?.plano?.nome ? ` · ${fatura.assinatura.plano.nome}` : ""}`,
      vencimento: formatDateBR(fatura.data_vencimento),
      valor: formatCurrency(Number(fatura.valor_total || 0)),
      statusCodigo: fatura.status_fatura?.codigo || "aberta",
    };
  });

  return (
    <AdminLayout>
      <div className="min-h-screen bg-gray-50 p-8">
        <div className="max-w-7xl mx-auto">
          {/* Título */}
          <div className="mb-8 flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-blue-700">Dashboard Financeiro</h1>
              <p className="text-gray-600">
                Acompanhamento real de faturas e recebimentos da plataforma V2
              </p>
            </div>
            {loading && <span className="text-xs text-gray-500">Carregando...</span>}
          </div>

          {errorMsg && (
            <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {errorMsg}
            </div>
          )}

          {/* KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            {kpiCards.map((card, index) => {
              const Icon = card.icon;
              return (
                <div
                  key={index}
                  className={`${card.bgColor} relative rounded-xl p-6 text-white shadow-lg hover:shadow-xl transition-shadow`}
                >
                  <div className="absolute top-5 right-5 w-9 h-9 rounded-lg bg-white/20 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-medium opacity-90 pr-10">{card.titulo}</p>
                  <p className="text-3xl font-bold mt-2 tracking-tight">{card.valor}</p>
                  <p className="text-xs mt-3 opacity-80">{card.percentual}</p>
                </div>
              );
            })}
          </div>

          {/* Evolução Receita x Vencidos + Saúde Financeira */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-indigo-900">
                  Evolução de Faturamento (Recebido x Vencido)
                </CardTitle>
                <div className="flex items-center gap-4">
                  <span className="text-xs text-gray-400">
                    Custos operacionais indisponíveis na API V2
                  </span>
                  <PeriodBadge>{periodoAtualLabel}</PeriodBadge>
                </div>
              </CardHeader>
              <CardContent>
                {evolucaoData.length > 0 ? (
                  <ChartContainer config={evolucaoConfig} className="h-[280px] w-full">
                    <AreaChart
                      accessibilityLayer
                      data={evolucaoData}
                      margin={{ left: 12, right: 12, top: 20 }}
                    >
                      <CartesianGrid vertical={false} />
                      <XAxis dataKey="mes" tickLine={false} axisLine={false} tickMargin={8} />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(value) => formatCurrency(Number(value))}
                      />
                      <ChartTooltip
                        cursor={false}
                        content={<ChartTooltipContent indicator="line" />}
                      />
                      <Area
                        dataKey="vencido"
                        type="natural"
                        fill="none"
                        stroke="var(--color-vencido)"
                        strokeWidth={2}
                      />
                      <Area
                        dataKey="recebido"
                        type="natural"
                        fill="var(--color-recebido)"
                        fillOpacity={0.08}
                        stroke="var(--color-recebido)"
                        strokeWidth={3}
                      />
                    </AreaChart>
                  </ChartContainer>
                ) : (
                  <div className="flex h-[280px] items-center justify-center text-sm text-gray-500">
                    Nenhuma fatura registrada para gerar evolução mensal.
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Saúde Financeira</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                {saudeFinanceira.map((item, index) => (
                  <div key={index}>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-sm font-medium text-gray-800">{item.titulo}</span>
                      <span className="text-xs font-medium text-emerald-600">
                        {item.variacao}
                      </span>
                    </div>
                    <ProgressBar value={item.progresso} color={item.cor} />
                    <div className="flex items-center justify-between mt-1.5">
                      <span className="text-xs text-gray-400">{item.descricao}</span>
                      <span className="text-xs font-semibold text-gray-900">{item.valor}</span>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          {/* Últimas Mensalidades (Faturas Reais) */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle>Últimas Mensalidades</CardTitle>
              <button
                type="button"
                aria-label="Opções de mensalidades"
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-accent transition-colors"
              >
                <EllipsisHorizontalIcon className="w-5 h-5 text-gray-500" />
              </button>
            </CardHeader>
            <CardContent className="p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-400 text-xs">
                    <th className="font-medium px-6 py-2">Empresa</th>
                    <th className="font-medium px-6 py-2">Fatura / Plano</th>
                    <th className="font-medium px-6 py-2">Vencimento</th>
                    <th className="font-medium px-6 py-2">Valor</th>
                    <th className="font-medium px-6 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {mensalidades.map((item, index) => (
                    <tr key={item.id} className={index % 2 === 1 ? "bg-gray-50" : "bg-white"}>
                      <td className="px-6 py-3">
                        <div className="flex items-center gap-3">
                          <CompanyAvatar letter={item.letra} color={item.cor} />
                          <span className="font-medium text-gray-800">{item.empresa}</span>
                        </div>
                      </td>
                      <td className="px-6 py-3 text-gray-600">{item.plano}</td>
                      <td className="px-6 py-3 text-gray-600">{item.vencimento}</td>
                      <td className="px-6 py-3 text-gray-800 font-medium">{item.valor}</td>
                      <td className="px-6 py-3">
                        <StatusBadge codigo={item.statusCodigo} />
                      </td>
                    </tr>
                  ))}
                  {mensalidades.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-6 py-8 text-center text-sm text-gray-500">
                        Nenhuma fatura encontrada no Backend V2.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      </div>
    </AdminLayout>
  );
};

export default Receita;
