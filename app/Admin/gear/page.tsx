"use client";
import React, { useState, useEffect, useCallback } from "react";
import AdminLayout from "../../components/ManuPage";
import {
  api,
  type AdminConfigFinanceiroV2,
  type ModuloCatalogoV2,
  type PlanoAdminV2,
  type SegmentoCodigoV2,
} from "@/lib/api";
import { getUser, isPlatformAdmin, type AdminPlataformaNivel } from "@/lib/auth";
import {
  formatCurrency,
  getAdminCapabilities,
  mapAdminNivelLabel,
  sanitizeAdminConfigPayloadV2,
} from "../../../lib/admin-data";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  GlobeAltIcon,
  Square3Stack3DIcon,
  CreditCardIcon,
  CurrencyDollarIcon,
  PuzzlePieceIcon,
  WrenchScrewdriverIcon,
  DevicePhoneMobileIcon,
  CheckIcon,
  TrashIcon,
  PlusIcon,
  LockClosedIcon,
  LinkIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  ChevronDownIcon,
  ShoppingBagIcon,
  ShoppingCartIcon,
  BuildingStorefrontIcon,
  SparklesIcon,
  BookmarkSquareIcon,
  PencilSquareIcon,
} from "@heroicons/react/24/outline";

const Toggle = ({
  checked,
  onChange,
  onColor = "#22c55e",
  ariaLabel,
  disabled = false,
}: {
  checked: boolean;
  onChange: () => void;
  onColor?: string;
  ariaLabel?: string;
  disabled?: boolean;
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    disabled={disabled}
    onClick={onChange}
    className="w-11 h-6 rounded-full relative transition-colors shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
    style={{ backgroundColor: checked ? onColor : "#cbd5e1" }}
  >
    <span
      className="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all"
      style={{ left: checked ? "22px" : "2px" }}
    />
  </button>
);

const LabeledInput = ({
  label,
  placeholder,
  value,
  onChange,
  helper,
  type = "text",
}: {
  label: string;
  placeholder?: string;
  value?: string;
  onChange?: (v: string) => void;
  helper?: string;
  type?: string;
}) => (
  <div>
    <label className="block text-sm font-medium text-gray-700 mb-1.5">{label}</label>
    <input
      type={type}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange?.(e.target.value)}
      className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400"
    />
    {helper && <p className="text-xs text-gray-400 mt-1.5">{helper}</p>}
  </div>
);

const NumberField = ({
  label,
  value,
  suffix,
  onChange,
}: {
  label: string;
  value: string;
  suffix?: string;
  onChange: (v: string) => void;
}) => {
  const step = (dir: 1 | -1) => {
    const num = parseFloat(value.replace(",", ".")) || 0;
    const next = Math.max(0, num + dir);
    onChange(next.toFixed(value.includes(",") ? 2 : 0).replace(".", ","));
  };
  return (
    <div>
      <label className="block text-xs font-semibold text-gray-500 mb-1.5 tracking-wide">
        {label}
      </label>
      <div className="flex items-center border border-gray-200 rounded-md overflow-hidden">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full px-3 py-2 text-sm text-gray-800 focus:outline-none"
        />
        {suffix && <span className="text-xs text-gray-400 pr-2">{suffix}</span>}
        <div className="flex flex-col border-l border-gray-200">
          <button
            type="button"
            onClick={() => step(1)}
            className="px-1.5 hover:bg-gray-50 cursor-pointer"
          >
            <ChevronUpIcon className="w-3 h-3 text-gray-400" />
          </button>
          <button
            type="button"
            onClick={() => step(-1)}
            className="px-1.5 hover:bg-gray-50 border-t border-gray-200 cursor-pointer"
          >
            <ChevronDownIcon className="w-3 h-3 text-gray-400" />
          </button>
        </div>
      </div>
    </div>
  );
};

const secoes = [
  { id: "geral", titulo: "Geral", subtitulo: "Informações básicas", icon: GlobeAltIcon },
  {
    id: "modulos",
    titulo: "Segmentos",
    subtitulo: "Segmentos e módulos",
    icon: Square3Stack3DIcon,
  },
  { id: "planos", titulo: "Planos", subtitulo: "Preços e recursos", icon: CreditCardIcon },
  {
    id: "financeiro",
    titulo: "Financeiro",
    subtitulo: "Regras de cobrança",
    icon: CurrencyDollarIcon,
  },
  {
    id: "integracoes",
    titulo: "Integrações",
    subtitulo: "Gateway Asaas",
    icon: PuzzlePieceIcon,
  },
] as const;

type SecaoId = (typeof secoes)[number]["id"];

const SEGMENTOS_CATALOGO: Array<{
  id: SegmentoCodigoV2;
  titulo: string;
  descricao: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  cor: string;
}> = [
  {
    id: "lojas",
    titulo: "Lojas e Varejo",
    descricao: "Gestão de produtos, estoque e vendas no varejo.",
    icon: ShoppingBagIcon,
    cor: "#22c55e",
  },
  {
    id: "mercados",
    titulo: "Mercados e Padarias",
    descricao: "Controle de balança, validade e reposição de itens.",
    icon: ShoppingCartIcon,
    cor: "#f97316",
  },
  {
    id: "bares",
    titulo: "Bares e Restaurantes",
    descricao: "Comandas, mesas e integração com delivery.",
    icon: BuildingStorefrontIcon,
    cor: "#a855f7",
  },
  {
    id: "saloes",
    titulo: "Salões e Barbearias",
    descricao: "Agenda de horários e controle de comissões.",
    icon: SparklesIcon,
    cor: "#3b82f6",
  },
];

const ASAAS_WEBHOOK_PATH = "/api/pagamentos/webhook/asaas";

type SegmentoState = Record<SegmentoCodigoV2, { disponivel: boolean; manutencao: boolean }>;

type PlanoItem = {
  id: string;
  codigo: string;
  nome: string;
  precoMensal: number;
  precoAnual: number;
  maxUsuarios: number | null;
  ativo: boolean;
  destaque: boolean;
  recursos: string[];
  moduloIds: string[];
  moduloNomes: string[];
};

const parsePlanoAdminToItem = (p: PlanoAdminV2): PlanoItem => {
  const recursos =
    typeof p.recursos === "string"
      ? p.recursos
          .split(/[,•\n]/)
          .map((r) => r.trim())
          .filter(Boolean)
      : Array.isArray(p.recursos)
        ? (p.recursos as string[])
        : [];

  const moduloIds = (p.plano_modulo || [])
    .map((pm) => pm.modulo_id || pm.modulo?.id || "")
    .filter(Boolean);
  const moduloNomes = (p.plano_modulo || [])
    .map((pm) => pm.modulo?.nome || pm.modulo?.slug || "")
    .filter(Boolean);

  return {
    id: p.id,
    codigo: p.codigo,
    nome: p.nome,
    precoMensal: Number(p.preco_mensal || 0),
    precoAnual: Number(p.preco_anual || 0),
    maxUsuarios: p.max_usuarios ?? null,
    ativo: Boolean(p.ativo),
    destaque: Boolean(p.destaque),
    recursos,
    moduloIds,
    moduloNomes,
  };
};

const ConfiguracoesSistema = () => {
  const [secaoAtiva, setSecaoAtiva] = useState<SecaoId>("geral");
  const [salvoSucesso, setSalvoSucesso] = useState(false);
  const [erroSalvar, setErroSalvar] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [adminNivel, setAdminNivel] = useState<AdminPlataformaNivel | null>(() => {
    const current = getUser();
    return isPlatformAdmin(current) ? current.nivel : null;
  });

  useEffect(() => {
    const current = getUser();
    if (isPlatformAdmin(current)) {
      setAdminNivel(current.nivel);
      return;
    }
    let mounted = true;
    api.auth
      .me()
      .then((profile) => {
        if (mounted && isPlatformAdmin(profile)) {
          setAdminNivel(profile.nivel);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const caps = getAdminCapabilities(adminNivel);
  const canEditConfig = caps.canManageConfiguracoes;
  const canEditPlanos = caps.canManagePlanos;

  // Geral
  const [email, setEmail] = useState<string>("suporte@nexaerp.com.br");
  const [manutencaoGlobal, setManutencaoGlobal] = useState<boolean>(false);
  const [whatsappNotif, setWhatsappNotif] = useState<boolean>(true);

  // Segmentos
  const [segmentos, setSegmentos] = useState<SegmentoState>({
    lojas: { disponivel: true, manutencao: false },
    mercados: { disponivel: true, manutencao: false },
    bares: { disponivel: true, manutencao: false },
    saloes: { disponivel: true, manutencao: false },
  });

  // Planos & Catálogo de Módulos
  const [planos, setPlanos] = useState<PlanoItem[]>([]);
  const [modulosCatalogo, setModulosCatalogo] = useState<ModuloCatalogoV2[]>([]);

  // Modal de criar plano
  const [mostrarModalPlano, setMostrarModalPlano] = useState(false);
  const [novoPlanoNome, setNovoPlanoNome] = useState("");
  const [novoPlanoPreco, setNovoPlanoPreco] = useState("");
  const [novoPlanoMaxUsuarios, setNovoPlanoMaxUsuarios] = useState("");
  const [novoPlanoPopular, setNovoPlanoPopular] = useState(false);
  const [novoPlanoRecursos, setNovoPlanoRecursos] = useState("");
  const [novoPlanoModuloIds, setNovoPlanoModuloIds] = useState<string[]>([]);

  // Modal de editar plano
  const [modalEditarPlano, setModalEditarPlano] = useState<PlanoItem | null>(null);
  const [editPlanoNome, setEditPlanoNome] = useState("");
  const [editPlanoPreco, setEditPlanoPreco] = useState("");
  const [editPlanoMaxUsuarios, setEditPlanoMaxUsuarios] = useState("");
  const [editPlanoAtivo, setEditPlanoAtivo] = useState(true);
  const [editPlanoPopular, setEditPlanoPopular] = useState(false);
  const [editPlanoRecursos, setEditPlanoRecursos] = useState("");
  const [editPlanoModuloIds, setEditPlanoModuloIds] = useState<string[]>([]);

  // Modal de adicionar recurso
  const [modalRecurso, setModalRecurso] = useState<{
    plano: PlanoItem;
  } | null>(null);
  const [novoRecursoTexto, setNovoRecursoTexto] = useState("");

  // Financeiro
  const [financeiro, setFinanceiro] = useState<AdminConfigFinanceiroV2>({
    multaAtraso: "2,00",
    jurosMora: "1,00",
    avisarDepois: "1",
    descontoAntecipacao: "2,00",
    avisarAntes: "5",
    reenvioCobranca: "5",
    diasBloqueio: "5",
  });
  const [ativarLembretes, setAtivarLembretes] = useState<boolean>(true);

  // Integrações (exclusivo Asaas — chave efêmera apenas para validação transitória)
  const [sandboxAtivo, setSandboxAtivo] = useState<boolean>(true);
  const [apiKeyConfigurada, setApiKeyConfigurada] = useState<boolean>(false);
  const [transientTestKey, setTransientTestKey] = useState<string>("");
  const [validacaoGateway, setValidacaoGateway] = useState<{
    valido?: boolean;
    erro?: string;
    mensagem?: string;
    conta?: { saldo?: number };
  } | null>(null);
  const [testandoGateway, setTestandoGateway] = useState<boolean>(false);
  const [feedbackMensagem, setFeedbackMensagem] = useState<string>("");

  const carregarTudo = useCallback(async () => {
    setLoading(true);
    setErroSalvar(null);

    const [cfgRes, planosRes, modulosRes] = await Promise.allSettled([
      api.admin.getConfiguracoes(),
      api.planos.listAdmin(),
      api.modelos.listarCatalogo(),
    ]);

    const errs: string[] = [];

    if (cfgRes.status === "fulfilled" && cfgRes.value) {
      const cfg = cfgRes.value;
      if (cfg.geral) {
        if (cfg.geral.email) setEmail(cfg.geral.email);
        if (typeof cfg.geral.manutencaoGlobal === "boolean") {
          setManutencaoGlobal(cfg.geral.manutencaoGlobal);
        }
        if (typeof cfg.geral.whatsappNotif === "boolean") {
          setWhatsappNotif(cfg.geral.whatsappNotif);
        }
      }
      if (cfg.financeiro) {
        setFinanceiro((prev) => ({ ...prev, ...cfg.financeiro }));
      }
      if (typeof cfg.ativarLembretes === "boolean") {
        setAtivarLembretes(cfg.ativarLembretes);
      }
      if (cfg.segmentos) {
        setSegmentos((prev) => ({
          lojas: cfg.segmentos.lojas ?? prev.lojas,
          mercados: cfg.segmentos.mercados ?? prev.mercados,
          bares: cfg.segmentos.bares ?? prev.bares,
          saloes: cfg.segmentos.saloes ?? prev.saloes,
        }));
      }
      if (cfg.gateway_pagamento) {
        setSandboxAtivo(Boolean(cfg.gateway_pagamento.sandbox));
        setApiKeyConfigurada(Boolean(cfg.gateway_pagamento.apiKeyConfigurada));
      }
    } else if (cfgRes.status === "rejected") {
      errs.push(cfgRes.reason?.message || "Erro ao carregar configurações.");
    }

    if (planosRes.status === "fulfilled" && Array.isArray(planosRes.value)) {
      setPlanos(planosRes.value.map(parsePlanoAdminToItem));
    } else if (planosRes.status === "rejected") {
      errs.push(planosRes.reason?.message || "Erro ao carregar planos.");
    }

    if (modulosRes.status === "fulfilled" && Array.isArray(modulosRes.value)) {
      setModulosCatalogo(modulosRes.value);
    }

    if (errs.length > 0) {
      setErroSalvar(errs.join(" | "));
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    carregarTudo();
  }, [carregarTudo]);

  const parsePriceInput = (raw: string): number => {
    const cleaned = raw
      .replace(/R\$/gi, "")
      .replace(/\s+/g, "")
      .replace(/\./g, "")
      .replace(",", ".");
    const parsed = Number.parseFloat(cleaned);
    return Number.isFinite(parsed) ? parsed : NaN;
  };

  const handleCriarPlanoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditPlanos) {
      setErroSalvar("Seu nível de acesso não permite criar planos.");
      return;
    }
    setErroSalvar(null);

    if (!novoPlanoNome.trim() || !novoPlanoPreco.trim()) {
      setErroSalvar("Preencha o nome e o preço mensal do plano.");
      return;
    }

    const cleanPrice = parsePriceInput(novoPlanoPreco);
    if (Number.isNaN(cleanPrice) || cleanPrice < 0) {
      setErroSalvar("Preço mensal inválido.");
      return;
    }

    const recursosArray = novoPlanoRecursos
      .split("\n")
      .map((r) => r.trim())
      .filter(Boolean);

    const maxUsersNum = novoPlanoMaxUsuarios.trim()
      ? Number.parseInt(novoPlanoMaxUsuarios.trim(), 10)
      : undefined;

    try {
      await api.planos.create({
        nome: novoPlanoNome.trim(),
        precoMensal: cleanPrice,
        recursos: recursosArray.join("\n"),
        ativo: true,
        destaque: novoPlanoPopular,
        ...(Number.isFinite(maxUsersNum) ? { maxUsuarios: maxUsersNum } : {}),
        ...(novoPlanoModuloIds.length > 0 ? { moduloIds: novoPlanoModuloIds } : {}),
      });

      const refreshed = await api.planos.listAdmin();
      setPlanos(refreshed.map(parsePlanoAdminToItem));

      setNovoPlanoNome("");
      setNovoPlanoPreco("");
      setNovoPlanoMaxUsuarios("");
      setNovoPlanoPopular(false);
      setNovoPlanoRecursos("");
      setNovoPlanoModuloIds([]);
      setMostrarModalPlano(false);
      setSalvoSucesso(true);
    } catch (err: any) {
      setErroSalvar(err?.message || "Erro ao criar plano no Backend V2.");
    }
  };

  const handleAbrirModalEditarPlano = (plano: PlanoItem) => {
    setModalEditarPlano(plano);
    setEditPlanoNome(plano.nome);
    setEditPlanoPreco(plano.precoMensal.toFixed(2).replace(".", ","));
    setEditPlanoMaxUsuarios(plano.maxUsuarios ? String(plano.maxUsuarios) : "");
    setEditPlanoAtivo(plano.ativo);
    setEditPlanoPopular(plano.destaque);
    setEditPlanoRecursos(plano.recursos.join("\n"));
    setEditPlanoModuloIds(plano.moduloIds);
  };

  const handleSalvarEditarPlano = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditPlanos) {
      setErroSalvar("Seu nível de acesso não permite editar planos.");
      return;
    }
    if (!modalEditarPlano || !editPlanoNome.trim() || !editPlanoPreco.trim()) return;
    setErroSalvar(null);

    const cleanPrice = parsePriceInput(editPlanoPreco);
    if (Number.isNaN(cleanPrice) || cleanPrice < 0) {
      setErroSalvar("Preço mensal inválido.");
      return;
    }

    const recursosArray = editPlanoRecursos
      .split("\n")
      .map((r) => r.trim())
      .filter(Boolean);

    const maxUsersNum = editPlanoMaxUsuarios.trim()
      ? Number.parseInt(editPlanoMaxUsuarios.trim(), 10)
      : null;

    try {
      await api.planos.update(modalEditarPlano.id, {
        nome: editPlanoNome.trim(),
        precoMensal: cleanPrice,
        recursos: recursosArray.join("\n"),
        ativo: editPlanoAtivo,
        destaque: editPlanoPopular,
        maxUsuarios: maxUsersNum,
      });

      await api.planos.atualizarModulos(modalEditarPlano.id, {
        moduloIds: editPlanoModuloIds,
      });

      const refreshed = await api.planos.listAdmin();
      setPlanos(refreshed.map(parsePlanoAdminToItem));
      setModalEditarPlano(null);
      setSalvoSucesso(true);
    } catch (err: any) {
      setErroSalvar(err?.message || "Erro ao atualizar plano.");
    }
  };

  const handleAbrirModalRecurso = (plano: PlanoItem) => {
    setModalRecurso({ plano });
    setNovoRecursoTexto("");
  };

  const handleSalvarNovoRecurso = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditPlanos) {
      setErroSalvar("Seu nível de acesso não permite alterar recursos de planos.");
      return;
    }
    if (!modalRecurso || !novoRecursoTexto.trim()) return;
    setErroSalvar(null);

    const novosRecursos = [...modalRecurso.plano.recursos, novoRecursoTexto.trim()];
    try {
      await api.planos.update(modalRecurso.plano.id, {
        recursos: novosRecursos.join("\n"),
      });
      const refreshed = await api.planos.listAdmin();
      setPlanos(refreshed.map(parsePlanoAdminToItem));
      setNovoRecursoTexto("");
      setModalRecurso(null);
      setSalvoSucesso(true);
    } catch (err: any) {
      setErroSalvar(err?.message || "Erro ao adicionar recurso ao plano.");
    }
  };

  const toggleDestaque = async (plano: PlanoItem) => {
    if (!canEditPlanos) {
      setErroSalvar("Seu nível de acesso não permite alterar destaque de planos.");
      return;
    }
    setErroSalvar(null);
    try {
      await api.planos.update(plano.id, {
        destaque: !plano.destaque,
      });
      const refreshed = await api.planos.listAdmin();
      setPlanos(refreshed.map(parsePlanoAdminToItem));
    } catch (err: any) {
      setErroSalvar(
        err?.message || "Erro ao atualizar destaque do plano via PATCH /api/planos/:id.",
      );
    }
  };

  const handleDeletarPlano = async (planoId: string, planoNome: string) => {
    if (!canEditPlanos) {
      setErroSalvar("Seu nível de acesso não permite desativar planos.");
      return;
    }
    setErroSalvar(null);
    if (!confirm(`Deseja realmente desativar o plano "${planoNome}"?`)) return;

    try {
      await api.planos.delete(planoId);
      const refreshed = await api.planos.listAdmin();
      setPlanos(refreshed.map(parsePlanoAdminToItem));
      setSalvoSucesso(true);
    } catch (err: any) {
      setErroSalvar(err?.message || "Erro ao desativar plano.");
    }
  };

  const handleTestarGateway = async () => {
    if (!canEditConfig) {
      setErroSalvar("Seu nível de acesso não permite validar credenciais do gateway.");
      return;
    }
    setTestandoGateway(true);
    setFeedbackMensagem("");
    try {
      const res = await api.admin.testarGateway({
        gateway: "asaas",
        ...(transientTestKey.trim() ? { chave1: transientTestKey.trim() } : {}),
        sandbox: sandboxAtivo,
      });

      if (res?.resultado) {
        setValidacaoGateway(res.resultado);
      }
      setFeedbackMensagem(
        res?.resultado?.mensagem || res?.message || "Teste concluído!",
      );
    } catch (err: any) {
      setValidacaoGateway({ valido: false, erro: err?.message });
      setFeedbackMensagem(`Erro ao testar gateway Asaas: ${err?.message || "falha"}`);
    } finally {
      setTestandoGateway(false);
    }
  };

  const salvarAlteracoes = async () => {
    if (!canEditConfig) {
      setErroSalvar("Seu nível de acesso permite apenas visualização nesta seção.");
      return;
    }
    setErroSalvar(null);
    setSalvoSucesso(false);
    setSaving(true);

    try {
      const payload = sanitizeAdminConfigPayloadV2({
        geral: {
          email,
          manutencaoGlobal,
          whatsappNotif,
        },
        financeiro,
        ativarLembretes,
        segmentos,
        gateway_pagamento: {
          ativo: "asaas",
          sandbox: sandboxAtivo,
        },
      });

      const res = await api.admin.salvarConfiguracoes(payload);
      if (res?.message) {
        setFeedbackMensagem(res.message);
      }
      setSalvoSucesso(true);
      setTimeout(() => setSalvoSucesso(false), 4000);
    } catch (err: any) {
      setErroSalvar(err?.message || "Falha ao salvar configurações no Backend V2.");
    } finally {
      setSaving(false);
    }
  };

  const toggleModuloSelection = (
    id: string,
    selected: string[],
    setter: (next: string[]) => void,
  ) => {
    if (selected.includes(id)) {
      setter(selected.filter((x) => x !== id));
    } else {
      setter([...selected, id]);
    }
  };

  return (
    <AdminLayout>
      <div className="min-h-screen bg-gray-50 p-8">
        <div className="max-w-7xl mx-auto">
          {salvoSucesso && (
            <div className="mb-6 flex items-center justify-between rounded-lg bg-emerald-500 p-4 text-white shadow-lg transition-all">
              <div className="flex items-center gap-2">
                <CheckIcon className="w-5 h-5 font-bold" />
                <span className="font-semibold text-sm">
                  Operação salva no Backend V2 com sucesso!
                </span>
              </div>
            </div>
          )}

          {erroSalvar && (
            <div className="mb-6 flex items-center justify-between rounded-lg bg-red-600 p-4 text-white shadow-lg transition-all">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm">{erroSalvar}</span>
              </div>
              <button
                type="button"
                onClick={() => setErroSalvar(null)}
                className="text-white/80 hover:text-white text-xs font-bold px-2 py-1 bg-red-700 rounded"
              >
                Fechar
              </button>
            </div>
          )}

          {!canEditConfig && adminNivel !== null && (
            <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Acesso somente leitura ({mapAdminNivelLabel(adminNivel)}): apenas administradores
              (admin/superadmin) podem alterar configurações globais, planos ou validar credenciais.
            </div>
          )}

          {/* Título + botão salvar */}
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-2xl font-bold text-blue-700">Configurações do Sistema</h1>
              <p className="text-gray-500 text-sm">
                Gerenciamento de regras globais, segmentos, planos comerciais e gateway Asaas.
              </p>
            </div>
            <button
              type="button"
              disabled={saving || loading || !canEditConfig}
              onClick={salvarAlteracoes}
              className="flex items-center gap-2 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium px-4 py-2 rounded-md transition-colors cursor-pointer"
            >
              <BookmarkSquareIcon className="w-4 h-4" />
              {saving ? "Salvando..." : "Salvar Alterações"}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6 items-start">
            {/* Navegação lateral */}
            <div className="space-y-3">
              {secoes.map((secao) => {
                const Icon = secao.icon;
                const ativo = secaoAtiva === secao.id;
                return (
                  <button
                    key={secao.id}
                    type="button"
                    onClick={() => setSecaoAtiva(secao.id)}
                    className={`w-full flex items-center gap-3 rounded-xl border p-4 text-left transition-colors bg-white ${
                      ativo
                        ? "border-blue-400 ring-1 ring-blue-400 bg-blue-50/50"
                        : "border-gray-200 hover:bg-gray-50"
                    }`}
                  >
                    <div className="w-10 h-10 rounded-full bg-blue-500 flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5 text-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900">{secao.titulo}</p>
                      <p className="text-xs text-gray-400">{secao.subtitulo}</p>
                    </div>
                    <ChevronRightIcon
                      className={`w-4 h-4 shrink-0 ${ativo ? "text-blue-500" : "text-gray-300"}`}
                    />
                  </button>
                );
              })}
            </div>

            {/* Painel de conteúdo */}
            <div>
              {/* GERAL */}
              {secaoAtiva === "geral" && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <GlobeAltIcon className="w-5 h-5 text-gray-500" />
                      Configurações Globais
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <LabeledInput
                      label="E-mail de Suporte"
                      placeholder="Inserir e-mail"
                      value={email}
                      onChange={setEmail}
                      helper="Este e-mail será usado para enviar notificações ao cliente."
                    />

                    <div className="flex items-center justify-between bg-gray-50 rounded-lg p-4">
                      <div className="flex items-center gap-3">
                        <WrenchScrewdriverIcon className="w-5 h-5 text-gray-400" />
                        <div>
                          <p className="text-sm font-semibold text-gray-800">
                            Modo Manutenção Global
                          </p>
                          <p className="text-xs text-gray-400">
                            Bloqueia acesso temporário de todos os clientes ao painel.
                          </p>
                        </div>
                      </div>
                      <Toggle
                        checked={manutencaoGlobal}
                        disabled={!canEditConfig}
                        onChange={() => setManutencaoGlobal((v) => !v)}
                        onColor="#312e81"
                        ariaLabel="Modo Manutenção Global"
                      />
                    </div>

                    <div className="flex items-center justify-between bg-gray-50 rounded-lg p-4">
                      <div className="flex items-center gap-3">
                        <DevicePhoneMobileIcon className="w-5 h-5 text-gray-400" />
                        <div>
                          <p className="text-sm font-semibold text-gray-800">
                            Notificações WhatsApp
                          </p>
                          <p className="text-xs text-gray-400">
                            Enviar alertas automáticos de vencimento e boas-vindas.
                          </p>
                        </div>
                      </div>
                      <Toggle
                        checked={whatsappNotif}
                        disabled={!canEditConfig}
                        onChange={() => setWhatsappNotif((v) => !v)}
                        ariaLabel="Notificações WhatsApp"
                      />
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* SEGMENTOS E CATÁLOGO DE MÓDULOS */}
              {secaoAtiva === "modulos" && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Square3Stack3DIcon className="w-5 h-5 text-gray-500" />
                      Gestão de Segmentos Empresariais
                    </CardTitle>
                    <p className="text-xs text-gray-400 mt-1">
                      Controle quais segmentos estão disponíveis na plataforma. Módulos
                      comerciais são vinculados aos planos na aba &quot;Planos&quot;.
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div>
                      <div className="flex justify-end gap-10 pr-2 mb-2 text-xs font-medium text-gray-400">
                        <span>Disponível</span>
                        <span>Manutenção</span>
                      </div>
                      <div className="space-y-3">
                        {SEGMENTOS_CATALOGO.map((seg) => {
                          const Icon = seg.icon;
                          const estado = segmentos[seg.id] ?? {
                            disponivel: true,
                            manutencao: false,
                          };
                          return (
                            <div
                              key={seg.id}
                              className="flex items-center justify-between bg-gray-50 rounded-lg p-4"
                            >
                              <div className="flex items-center gap-3">
                                <div
                                  className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                                  style={{ backgroundColor: seg.cor }}
                                >
                                  <Icon className="w-5 h-5 text-white" />
                                </div>
                                <div>
                                  <p className="text-sm font-semibold text-gray-800">
                                    {seg.titulo}
                                  </p>
                                  <p className="text-xs text-gray-400">{seg.descricao}</p>
                                </div>
                              </div>
                              <div className="flex items-center gap-8">
                                <Toggle
                                  checked={estado.disponivel}
                                  disabled={!canEditConfig}
                                  ariaLabel={`Disponibilidade ${seg.titulo}`}
                                  onChange={() =>
                                    setSegmentos((prev) => ({
                                      ...prev,
                                      [seg.id]: {
                                        disponivel: !prev[seg.id].disponivel,
                                        manutencao: prev[seg.id].manutencao,
                                      },
                                    }))
                                  }
                                />
                                <Toggle
                                  checked={estado.manutencao}
                                  disabled={!canEditConfig}
                                  ariaLabel={`Manutenção ${seg.titulo}`}
                                  onChange={() =>
                                    setSegmentos((prev) => ({
                                      ...prev,
                                      [seg.id]: {
                                        disponivel: prev[seg.id].disponivel,
                                        manutencao: !prev[seg.id].manutencao,
                                      },
                                    }))
                                  }
                                  onColor="#312e81"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="border-t pt-4">
                      <p className="text-xs font-semibold text-gray-600 mb-2">
                        Catálogo de Módulos Comerciais (somente leitura na API V2):
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {modulosCatalogo.map((m) => (
                          <span
                            key={m.id}
                            className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-800"
                          >
                            {m.nome} ({m.slug})
                          </span>
                        ))}
                        {modulosCatalogo.length === 0 && (
                          <span className="text-xs text-gray-400">
                            Nenhum módulo comercial retornado pelo catálogo.
                          </span>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* PLANOS */}
              {secaoAtiva === "planos" && (
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0">
                    <CardTitle className="flex items-center gap-2">
                      <CreditCardIcon className="w-5 h-5 text-gray-500" />
                      Planos de Assinatura
                    </CardTitle>
                    {canEditPlanos && (
                      <button
                        type="button"
                        onClick={() => setMostrarModalPlano(true)}
                        className="flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
                      >
                        <PlusIcon className="w-4 h-4" />
                        Criar Plano
                      </button>
                    )}
                  </CardHeader>
                  <CardContent>
                    {planos.length === 0 ? (
                      <p className="py-8 text-center text-sm text-gray-500">
                        {loading
                          ? "Carregando planos do Backend V2..."
                          : "Nenhum plano encontrado em GET /api/planos/admin/todos."}
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        {planos.map((plano) => (
                          <div
                            key={plano.id}
                            className={`relative rounded-xl border overflow-hidden flex flex-col ${
                              plano.destaque
                                ? "border-blue-400 ring-1 ring-blue-400"
                                : "border-gray-200"
                            } ${!plano.ativo ? "opacity-60" : ""}`}
                          >
                            {plano.destaque && (
                              <div className="bg-blue-500 text-white text-[11px] font-semibold text-center py-1">
                                MAIS POPULAR
                              </div>
                            )}
                            <div className="p-5 flex flex-col flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <p className="font-semibold text-gray-900">{plano.nome}</p>
                                {!plano.ativo && (
                                  <span className="rounded bg-gray-200 px-2 py-0.5 text-[10px] font-semibold text-gray-700">
                                    INATIVO
                                  </span>
                                )}
                              </div>
                              <p className="text-2xl font-bold text-gray-900 mt-1">
                                {formatCurrency(plano.precoMensal)}
                                <span className="text-sm font-normal text-gray-400"> /mês</span>
                              </p>
                              <p className="text-xs text-gray-400">
                                Anual: {formatCurrency(plano.precoAnual)}
                                {plano.maxUsuarios ? ` · Até ${plano.maxUsuarios} usuários` : ""}
                              </p>

                              {plano.moduloNomes.length > 0 && (
                                <div className="mt-3 flex flex-wrap gap-1">
                                  {plano.moduloNomes.map((nomeMod) => (
                                    <span
                                      key={nomeMod}
                                      className="rounded bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700"
                                    >
                                      {nomeMod}
                                    </span>
                                  ))}
                                </div>
                              )}

                              <p className="text-[11px] font-semibold text-gray-400 mt-4 mb-2 tracking-wide">
                                RECURSOS INCLUÍDOS · {plano.recursos.length} itens
                              </p>
                              <ul className="space-y-2 flex-1">
                                {plano.recursos.map((r, i) => (
                                  <li
                                    key={i}
                                    className="flex items-center gap-2 text-sm text-gray-600"
                                  >
                                    <CheckIcon className="w-4 h-4 text-emerald-500 shrink-0" />
                                    {r}
                                  </li>
                                ))}
                              </ul>
                              {canEditPlanos && (
                                <button
                                  type="button"
                                  onClick={() => handleAbrirModalRecurso(plano)}
                                  className="flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 mt-3 cursor-pointer"
                                >
                                  <PlusIcon className="w-3.5 h-3.5" />
                                  Adicionar Recurso
                                </button>
                              )}
                              <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-100">
                                <div className="flex items-center gap-2">
                                  <Toggle
                                    checked={plano.destaque}
                                    disabled={!canEditPlanos}
                                    ariaLabel={`Destaque ${plano.nome}`}
                                    onChange={() => toggleDestaque(plano)}
                                  />
                                  <span className="text-[11px] font-semibold text-gray-500 tracking-wide">
                                    DESTAQUE
                                  </span>
                                </div>
                                {canEditPlanos && (
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleAbrirModalEditarPlano(plano)}
                                      className="text-gray-400 hover:text-blue-600 cursor-pointer p-1 transition-colors"
                                      title="Editar Plano"
                                    >
                                      <PencilSquareIcon className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeletarPlano(plano.id, plano.nome)}
                                      className="text-gray-300 hover:text-red-500 cursor-pointer p-1 transition-colors"
                                      title="Desativar Plano"
                                    >
                                      <TrashIcon className="w-4 h-4" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Modal de Adicionar Recurso */}
              {modalRecurso && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                  <div className="bg-white rounded-xl p-6 w-full max-w-md shadow-xl">
                    <h3 className="text-lg font-bold text-gray-900 mb-2">Adicionar Recurso</h3>
                    <p className="text-sm text-gray-500 mb-4">
                      Plano:{" "}
                      <span className="font-semibold text-gray-800">
                        {modalRecurso.plano.nome}
                      </span>
                    </p>
                    <form onSubmit={handleSalvarNovoRecurso} className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Nome do Recurso
                        </label>
                        <input
                          type="text"
                          placeholder="Ex: Suporte VIP 24/7"
                          value={novoRecursoTexto}
                          onChange={(e) => setNovoRecursoTexto(e.target.value)}
                          required
                          className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        />
                      </div>
                      <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                        <button
                          type="button"
                          onClick={() => setModalRecurso(null)}
                          className="px-4 py-2 rounded-md border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-md bg-blue-600 text-sm font-medium text-white hover:bg-blue-700"
                        >
                          Adicionar Recurso
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* Modal de Criar Plano */}
              {mostrarModalPlano && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                  <div className="bg-white rounded-xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto shadow-xl">
                    <h3 className="text-lg font-bold text-gray-900 mb-4">Criar Novo Plano</h3>
                    <form onSubmit={handleCriarPlanoSubmit} className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Nome do Plano
                        </label>
                        <input
                          type="text"
                          placeholder="Ex: Enterprise"
                          value={novoPlanoNome}
                          onChange={(e) => setNovoPlanoNome(e.target.value)}
                          required
                          className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Preço Mensal
                          </label>
                          <input
                            type="text"
                            placeholder="Ex: 399,90"
                            value={novoPlanoPreco}
                            onChange={(e) => setNovoPlanoPreco(e.target.value)}
                            required
                            className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Máx. Usuários
                          </label>
                          <input
                            type="number"
                            min={1}
                            placeholder="Opcional"
                            value={novoPlanoMaxUsuarios}
                            onChange={(e) => setNovoPlanoMaxUsuarios(e.target.value)}
                            className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                          />
                        </div>
                      </div>
                      {modulosCatalogo.length > 0 && (
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Módulos Comerciais Inclusos
                          </label>
                          <div className="space-y-1.5 rounded-md border border-gray-200 p-2.5 max-h-32 overflow-y-auto">
                            {modulosCatalogo.map((m) => (
                              <label
                                key={m.id}
                                className="flex items-center gap-2 text-xs text-gray-700"
                              >
                                <input
                                  type="checkbox"
                                  checked={novoPlanoModuloIds.includes(m.id)}
                                  onChange={() =>
                                    toggleModuloSelection(
                                      m.id,
                                      novoPlanoModuloIds,
                                      setNovoPlanoModuloIds,
                                    )
                                  }
                                />
                                <span>{m.nome}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      )}
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Recursos (um por linha)
                        </label>
                        <textarea
                          placeholder="Usuários Ilimitados&#10;Suporte VIP 24h"
                          value={novoPlanoRecursos}
                          onChange={(e) => setNovoPlanoRecursos(e.target.value)}
                          rows={4}
                          className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        />
                      </div>
                      <div className="flex items-center gap-2 pt-2">
                        <Toggle
                          checked={novoPlanoPopular}
                          onChange={() => setNovoPlanoPopular(!novoPlanoPopular)}
                        />
                        <span className="text-sm text-gray-700 font-medium">
                          Marcar como Mais Popular (destaque único)
                        </span>
                      </div>

                      <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                        <button
                          type="button"
                          onClick={() => setMostrarModalPlano(false)}
                          className="px-4 py-2 rounded-md border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-md bg-blue-600 text-sm font-medium text-white hover:bg-blue-700"
                        >
                          Criar Plano
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* Modal de Editar Plano */}
              {modalEditarPlano && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                  <div className="bg-white rounded-xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto shadow-xl">
                    <h3 className="text-lg font-bold text-gray-900 mb-4">Editar Plano</h3>
                    <form onSubmit={handleSalvarEditarPlano} className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Nome do Plano
                        </label>
                        <input
                          type="text"
                          value={editPlanoNome}
                          onChange={(e) => setEditPlanoNome(e.target.value)}
                          required
                          className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Preço Mensal
                          </label>
                          <input
                            type="text"
                            value={editPlanoPreco}
                            onChange={(e) => setEditPlanoPreco(e.target.value)}
                            required
                            className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Máx. Usuários
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={editPlanoMaxUsuarios}
                            onChange={(e) => setEditPlanoMaxUsuarios(e.target.value)}
                            className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                          />
                        </div>
                      </div>
                      {modulosCatalogo.length > 0 && (
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Módulos Comerciais Inclusos
                          </label>
                          <div className="space-y-1.5 rounded-md border border-gray-200 p-2.5 max-h-32 overflow-y-auto">
                            {modulosCatalogo.map((m) => (
                              <label
                                key={m.id}
                                className="flex items-center gap-2 text-xs text-gray-700"
                              >
                                <input
                                  type="checkbox"
                                  checked={editPlanoModuloIds.includes(m.id)}
                                  onChange={() =>
                                    toggleModuloSelection(
                                      m.id,
                                      editPlanoModuloIds,
                                      setEditPlanoModuloIds,
                                    )
                                  }
                                />
                                <span>{m.nome}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      )}
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Recursos (um por linha)
                        </label>
                        <textarea
                          value={editPlanoRecursos}
                          onChange={(e) => setEditPlanoRecursos(e.target.value)}
                          rows={4}
                          className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        />
                      </div>
                      <div className="flex items-center justify-between pt-2">
                        <div className="flex items-center gap-2">
                          <Toggle
                            checked={editPlanoPopular}
                            onChange={() => setEditPlanoPopular(!editPlanoPopular)}
                          />
                          <span className="text-sm text-gray-700 font-medium">
                            Mais Popular
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Toggle
                            checked={editPlanoAtivo}
                            onChange={() => setEditPlanoAtivo(!editPlanoAtivo)}
                          />
                          <span className="text-sm text-gray-700 font-medium">Ativo</span>
                        </div>
                      </div>

                      <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                        <button
                          type="button"
                          onClick={() => setModalEditarPlano(null)}
                          className="px-4 py-2 rounded-md border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-md bg-blue-600 text-sm font-medium text-white hover:bg-blue-700"
                        >
                          Salvar Alterações
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* FINANCEIRO */}
              {secaoAtiva === "financeiro" && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <CurrencyDollarIcon className="w-5 h-5 text-gray-500" />
                      Regras de Cobrança
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="bg-indigo-50 text-indigo-700 text-xs rounded-lg p-3">
                      O sistema gera faturas automaticamente antes do vencimento e envia
                      lembretes via e-mail/WhatsApp quando ativado.
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <NumberField
                        label="MULTA ATRASO (%)"
                        suffix="%"
                        value={financeiro.multaAtraso}
                        onChange={(v) => setFinanceiro((p) => ({ ...p, multaAtraso: v }))}
                      />
                      <NumberField
                        label="JUROS DE MORA (AO MÊS %)"
                        suffix="%"
                        value={financeiro.jurosMora}
                        onChange={(v) => setFinanceiro((p) => ({ ...p, jurosMora: v }))}
                      />
                      <NumberField
                        label="AVISAR DEPOIS DO VENCIMENTO"
                        suffix="DIAS"
                        value={financeiro.avisarDepois}
                        onChange={(v) => setFinanceiro((p) => ({ ...p, avisarDepois: v }))}
                      />
                      <NumberField
                        label="DESCONTO ANTECIPAÇÃO (%)"
                        suffix="%"
                        value={financeiro.descontoAntecipacao}
                        onChange={(v) =>
                          setFinanceiro((p) => ({ ...p, descontoAntecipacao: v }))
                        }
                      />
                      <NumberField
                        label="AVISAR ANTES DE VENCER"
                        suffix="DIAS"
                        value={financeiro.avisarAntes}
                        onChange={(v) => setFinanceiro((p) => ({ ...p, avisarAntes: v }))}
                      />
                      <NumberField
                        label="REENVIO DE COBRANÇA"
                        suffix="DIAS"
                        value={financeiro.reenvioCobranca}
                        onChange={(v) => setFinanceiro((p) => ({ ...p, reenvioCobranca: v }))}
                      />
                    </div>

                    <div className="flex items-end justify-between pt-2">
                      <div className="w-48">
                        <label className="flex items-center gap-1 text-xs font-semibold text-gray-500 mb-1.5 tracking-wide">
                          <LockClosedIcon className="w-3.5 h-3.5" />
                          DIAS P/ BLOQUEIO
                        </label>
                        <input
                          type="text"
                          value={financeiro.diasBloqueio}
                          onChange={(e) =>
                            setFinanceiro((p) => ({ ...p, diasBloqueio: e.target.value }))
                          }
                          className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-gray-600">Ativar Lembretes</span>
                        <Toggle
                          checked={ativarLembretes}
                          disabled={!canEditConfig}
                          onChange={() => setAtivarLembretes((v) => !v)}
                          ariaLabel="Ativar Lembretes"
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* INTEGRAÇÕES */}
              {secaoAtiva === "integracoes" && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <PuzzlePieceIcon className="w-5 h-5 text-gray-500" />
                      Gateway de Pagamento (Asaas)
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                          apiKeyConfigurada
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {apiKeyConfigurada
                          ? "ASAAS_API_KEY configurada no servidor"
                          : "ASAAS_API_KEY não configurada no servidor"}
                      </span>

                      <div className="flex items-center gap-2">
                        <span className="text-sm text-gray-600">Modo Sandbox</span>
                        <Toggle
                          checked={sandboxAtivo}
                          disabled={!canEditConfig}
                          onChange={() => setSandboxAtivo((prev) => !prev)}
                          onColor="#f59e0b"
                          ariaLabel="Modo Sandbox Asaas"
                        />
                      </div>
                    </div>

                    <LabeledInput
                      label="API Key para teste transitório (não armazenada no banco)"
                      type="password"
                      placeholder="Deixe vazio para validar usando ASAAS_API_KEY do servidor"
                      value={transientTestKey}
                      onChange={setTransientTestKey}
                      helper="Por segurança V2, credenciais secretas nunca são persistidas no navegador nem enviadas em PUT /api/admin/configuracoes."
                    />

                    {/* Status de Validação e Botão de Teste */}
                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-semibold text-gray-800 flex items-center gap-2">
                            <span>Status de Validação:</span>
                            {validacaoGateway?.valido ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                Conectado e Validado
                              </span>
                            ) : validacaoGateway?.erro ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                                <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                                Falha na Conexão
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600">
                                Aguardando Teste
                              </span>
                            )}
                          </p>
                          {validacaoGateway?.conta && (
                            <p className="text-xs text-gray-500 mt-1">
                              {typeof validacaoGateway.conta.saldo === "number"
                                ? `Conta Asaas verificada — Saldo: ${formatCurrency(validacaoGateway.conta.saldo)}`
                                : "Conta Asaas conectada"}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={handleTestarGateway}
                          disabled={testandoGateway || !canEditConfig}
                          className="bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 disabled:cursor-not-allowed text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          {testandoGateway ? "Testando..." : "Validar Credenciais"}
                        </button>
                      </div>

                      {feedbackMensagem && (
                        <p
                          className={`text-xs p-2.5 rounded-lg ${
                            validacaoGateway?.valido
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-blue-50 text-blue-700 border border-blue-200"
                          }`}
                        >
                          {feedbackMensagem}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">
                        Webhook URL (Notificações)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={ASAAS_WEBHOOK_PATH}
                          className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm text-gray-500 bg-gray-50 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (navigator.clipboard) {
                              navigator.clipboard.writeText(ASAAS_WEBHOOK_PATH);
                              setFeedbackMensagem(
                                "Webhook URL copiada para a área de transferência.",
                              );
                            }
                          }}
                          title="Copiar URL"
                          className="w-9 h-9 shrink-0 rounded-md border border-gray-200 flex items-center justify-center hover:bg-gray-50 cursor-pointer"
                        >
                          <LinkIcon className="w-4 h-4 text-gray-500" />
                        </button>
                      </div>
                      <p className="text-xs text-gray-400 mt-1.5">
                        Configure esta rota no painel Asaas para receber notificações de
                        pagamento.
                      </p>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
};

export default ConfiguracoesSistema;
