"use client";
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AdminLayout from "../../components/ManuPage";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  RadialBar,
  RadialBarChart,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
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
  ShieldCheckIcon,
  Cog6ToothIcon,
  CreditCardIcon,
  UserPlusIcon,
  CurrencyDollarIcon,
  UsersIcon,
  ArrowTrendingUpIcon,
  ExclamationTriangleIcon,
  CalendarIcon,
} from "@heroicons/react/24/outline";
import { api, type AdminStatsV2, type FaturaAdminV2 } from "@/lib/api";
import {
  buildMonthlyGrowthSeries,
  buildMonthlyRevenueSeries,
  formatCurrency,
  mapVwEmpresaResumoToAdmin,
  type EmpresaAdmin,
} from "../../../lib/admin-data";

const PeriodBadge = ({ children }: { children: React.ReactNode }) => (
  <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground border rounded-md px-3 py-1.5">
    <CalendarIcon className="w-3.5 h-3.5" />
    {children}
  </span>
);

const crescimentoConfig = {
  assinantes: {
    label: "Assinantes",
    color: "#3b82f6",
  },
} satisfies ChartConfig;

const mmrConfig = {
  recebido: {
    label: "Recebido",
    color: "#22c55e",
  },
  vencido: {
    label: "Vencido",
    color: "#ef4444",
  },
} satisfies ChartConfig;

const planosConfig = {
  value: {
    label: "Clientes",
  },
} satisfies ChartConfig;

const Estatisticas = () => {
  const router = useRouter();
  const [empresas, setEmpresas] = useState<EmpresaAdmin[]>([]);
  const [faturas, setFaturas] = useState<FaturaAdminV2[]>([]);
  const [stats, setStats] = useState<AdminStatsV2 | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const carregarDados = async () => {
      try {
        setLoading(true);
        setErrorMsg(null);

        const [statsRes, empresasRes, faturasRes] = await Promise.allSettled([
          api.admin.stats(),
          api.empresas.list({ limit: 100 }),
          api.faturas.listarTodasAdmin({ limit: 100 }),
        ]);

        const errs: string[] = [];

        if (statsRes.status === "fulfilled" && statsRes.value) {
          setStats(statsRes.value);
        } else if (statsRes.status === "rejected") {
          errs.push(statsRes.reason?.message || "Erro ao carregar estatísticas.");
        }

        if (empresasRes.status === "fulfilled" && empresasRes.value?.data) {
          setEmpresas(
            empresasRes.value.data.map((e, idx) => mapVwEmpresaResumoToAdmin(e, idx)),
          );
        } else if (empresasRes.status === "rejected") {
          errs.push(empresasRes.reason?.message || "Erro ao carregar empresas.");
        }

        if (faturasRes.status === "fulfilled" && Array.isArray(faturasRes.value?.data)) {
          setFaturas(faturasRes.value.data);
        }

        if (errs.length > 0) {
          setErrorMsg(errs.join(" | "));
        }
      } catch (err: any) {
        setErrorMsg(err?.message || "Falha ao carregar estatísticas V2.");
      } finally {
        setLoading(false);
      }
    };

    carregarDados();
  }, []);

  const totalEmpresas = stats?.totalEmpresas ?? empresas.length;
  const empresasAtivasCount =
    stats?.empresasAtivas ?? empresas.filter((e) => e.status === "ativa").length;
  const empresasPendentesCount =
    stats?.empresasPendentes ?? empresas.filter((e) => e.status === "pendente").length;
  const empresasBloqueadasCount =
    stats?.empresasBloqueadas ??
    empresas.filter((e) => e.status === "bloqueada" || e.status === "suspensa").length;

  const mrrFormatted =
    stats?.mrrFormatted ??
    formatCurrency(
      empresas
        .filter((e) => e.status === "ativa")
        .reduce((total, e) => total + e.valorMensalNum, 0),
    );
  const ticketMedioFormatted =
    stats?.ticketMedioFormatted ??
    formatCurrency(
      empresasAtivasCount
        ? empresas
            .filter((e) => e.status === "ativa")
            .reduce((total, e) => total + e.valorMensalNum, 0) / empresasAtivasCount
        : 0,
    );

  type PlanoData = { name: string; value: number; fill: string };
  const planosPalette = ["#9333EA", "#3B82F6", "#06B6D4", "#F59E0B", "#10B981"];
  const planosData: PlanoData[] = stats?.planoDistribuicao?.length
    ? stats.planoDistribuicao.map((p, idx) => ({
        name: String(p.nome),
        value: Number(p.quantidade) || 0,
        fill: planosPalette[idx % planosPalette.length],
      }))
    : [];

  const crescimentoData = buildMonthlyGrowthSeries(empresas);
  const mmrData = buildMonthlyRevenueSeries(faturas);

  const periodoAtualLabel = new Date().toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });

  const kpiCards = [
    {
      titulo: "MRR (Receita Mensal)",
      valor: mrrFormatted,
      icon: CurrencyDollarIcon,
      bgColor: "bg-orange-500",
      percentual: `${empresasAtivasCount} empresa(s) ativa(s)`,
    },
    {
      titulo: "Assinantes Ativos",
      valor: String(empresasAtivasCount),
      icon: UsersIcon,
      bgColor: "bg-fuchsia-600",
      percentual: `de ${totalEmpresas} cadastrada(s)`,
    },
    {
      titulo: "Ticket Médio",
      valor: ticketMedioFormatted,
      icon: ArrowTrendingUpIcon,
      bgColor: "bg-indigo-500",
      percentual: "Média mensal por empresa ativa",
    },
    {
      titulo: "Solicitações Pendentes",
      valor: String(empresasPendentesCount),
      icon: ExclamationTriangleIcon,
      bgColor: "bg-cyan-500",
      percentual: `${empresasBloqueadasCount} bloqueada(s) · ${stats?.inadimplencia ?? 0} inadimplente(s)`,
    },
  ];

  const acessoRapido = [
    {
      titulo: "Gerenciar Licenças",
      descricao: "Consultar e gerenciar empresas",
      icon: ShieldCheckIcon,
      href: "/Admin",
    },
    {
      titulo: "Configurar Planos",
      descricao: "Alterar preços e módulos",
      icon: Cog6ToothIcon,
      href: "/Admin/gear",
    },
    {
      titulo: "Financeiro",
      descricao: "Ver faturas e pagamentos",
      icon: CreditCardIcon,
      href: "/Admin/Receitas",
    },
    {
      titulo: "Aprovar Cadastros",
      descricao: "Ver fila de pendentes",
      icon: UserPlusIcon,
      href: "/Admin",
    },
  ];

  return (
    <AdminLayout>
      <div className="min-h-screen bg-gray-50 p-8">
        <div className="max-w-7xl mx-auto">
          {/* Título */}
          <div className="mb-8 flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
              <p className="text-gray-600">
                Visão geral real da plataforma baseada nas métricas e registros V2.
              </p>
            </div>
            {loading && <span className="text-xs text-gray-500">Atualizando...</span>}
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

          {/* Gráficos - Primeira Linha */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
            {/* Crescimento de Assinantes */}
            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-row items-start justify-between space-y-0">
                <div>
                  <CardTitle>Crescimento de Assinantes</CardTitle>
                  <CardDescription>
                    Evolução acumulada com base nas datas reais de cadastro
                  </CardDescription>
                </div>
                <PeriodBadge>{periodoAtualLabel}</PeriodBadge>
              </CardHeader>
              <CardContent>
                <div className="mb-4">
                  <p className="text-3xl font-bold text-gray-900">{totalEmpresas}</p>
                  <p className="text-sm text-gray-500">Total cadastrado</p>
                </div>
                {crescimentoData.length > 0 ? (
                  <ChartContainer config={crescimentoConfig} className="h-[280px] w-full">
                    <AreaChart
                      accessibilityLayer
                      data={crescimentoData}
                      margin={{ left: 12, right: 12 }}
                    >
                      <CartesianGrid vertical={false} />
                      <XAxis dataKey="mes" tickLine={false} axisLine={false} tickMargin={8} />
                      <YAxis tickLine={false} axisLine={false} />
                      <ChartTooltip
                        cursor={false}
                        content={<ChartTooltipContent indicator="line" />}
                      />
                      <Area
                        dataKey="assinantes"
                        type="natural"
                        fill="var(--color-assinantes)"
                        fillOpacity={0.15}
                        stroke="var(--color-assinantes)"
                        strokeWidth={3}
                      />
                    </AreaChart>
                  </ChartContainer>
                ) : (
                  <div className="flex h-[280px] items-center justify-center text-sm text-gray-500">
                    Sem registros históricos suficientes para exibir série mensal.
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Clientes por Plano */}
            <Card>
              <CardHeader>
                <CardTitle>Clientes por Plano</CardTitle>
              </CardHeader>
              <CardContent>
                {planosData.length > 0 ? (
                  <>
                    <div className="relative">
                      <ChartContainer config={planosConfig} className="h-[230px] w-full">
                        <RadialBarChart
                          data={planosData}
                          innerRadius="35%"
                          outerRadius="100%"
                          barSize={12}
                          startAngle={90}
                          endAngle={-270}
                        >
                          <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                          <RadialBar
                            background={{ fill: "#f3f4f6" }}
                            dataKey="value"
                            cornerRadius={8}
                          />
                        </RadialBarChart>
                      </ChartContainer>
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <span className="text-2xl font-bold text-gray-900">
                          {totalEmpresas}
                        </span>
                      </div>
                    </div>
                    <div className="mt-4 space-y-2">
                      {planosData.map((plano, index) => (
                        <div key={index} className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: plano.fill }}
                            />
                            <span className="text-sm text-gray-700">{plano.name}</span>
                          </div>
                          <span className="text-sm font-semibold text-gray-900">
                            {plano.value} (
                            {totalEmpresas
                              ? Math.round((plano.value / totalEmpresas) * 100)
                              : 0}
                            %)
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="flex h-[280px] items-center justify-center text-center text-sm text-gray-500">
                    Nenhuma distribuição de planos disponível.
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Gráficos - Segunda Linha */}
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            {/* Movimentação Financeira por Faturas */}
            <Card className="lg:col-span-3">
              <CardHeader className="flex flex-row items-start justify-between space-y-0">
                <div>
                  <CardTitle>Movimentação Financeira</CardTitle>
                  <CardDescription>
                    Valores recebidos e faturas vencidas agrupados por competência real
                  </CardDescription>
                </div>
                <PeriodBadge>{periodoAtualLabel}</PeriodBadge>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-gray-400 mb-2">
                  Baseado em faturas reais emitidas (GET /api/faturas).
                </p>
                {mmrData.length > 0 ? (
                  <ChartContainer config={mmrConfig} className="h-[280px] w-full">
                    <BarChart accessibilityLayer data={mmrData} barGap={4}>
                      <CartesianGrid vertical={false} />
                      <XAxis dataKey="mes" tickLine={false} axisLine={false} tickMargin={8} />
                      <YAxis tickLine={false} axisLine={false} />
                      <ChartTooltip content={<ChartTooltipContent indicator="dot" />} />
                      <Bar
                        dataKey="recebido"
                        fill="var(--color-recebido)"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={18}
                      />
                      <Bar
                        dataKey="vencido"
                        fill="var(--color-vencido)"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={18}
                      />
                    </BarChart>
                  </ChartContainer>
                ) : (
                  <div className="flex h-[280px] items-center justify-center text-sm text-gray-500">
                    Nenhuma fatura registrada para compor série financeira mensal.
                  </div>
                )}
                <div className="flex items-center gap-4 mt-3 text-xs text-gray-600">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#22c55e]" /> Recebido
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#ef4444]" /> Vencido
                  </span>
                </div>
              </CardContent>
            </Card>

            {/* Acesso Rápido */}
            <Card>
              <CardHeader>
                <CardTitle>Acesso Rápido</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {acessoRapido.map((item, index) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={index}
                        type="button"
                        onClick={() => router.push(item.href)}
                        className="w-full rounded-lg p-3 flex items-center gap-3 hover:bg-accent transition-colors text-left cursor-pointer"
                      >
                        <div className="w-10 h-10 rounded-lg bg-blue-500 flex items-center justify-center shrink-0">
                          <Icon className="w-5 h-5 text-white" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-gray-900">{item.titulo}</p>
                          <p className="text-xs text-gray-500">{item.descricao}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
};

export default Estatisticas;
