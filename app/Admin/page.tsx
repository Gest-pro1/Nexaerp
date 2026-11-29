"use client";
import { useState, useEffect, useCallback } from "react";

import AdminLayout from "../components/ManuPage";
import {
  buildEmpresaUpdatePayloadV2,
  computeValorEfetivamentePagoFatura,
  formatCurrency,
  formatDateBR,
  getAdminCapabilities,
  mapFilaEmailStatusLabel,
  mapFormaPagamentoById,
  mapPedidoStatusLabel,
  mapStatusEmpresaLabel,
  mapStatusFaturaLabel,
  mapStatusPagamentoById,
  mapVwEmpresaResumoToAdmin,
  STATUS_FATURA_OPTIONS,
  type EmpresaAdmin,
} from "../../lib/admin-data";
import {
  api,
  type AdminStatsV2,
  type AssinaturaAdminV2,
  type AssinaturasEmpresaAdminResponseV2,
  type CicloCobrancaV2,
  type EmpresaDetalheV2,
  type FaturaAdminV2,
  type FaturaDetalheAdminV2,
  type FilaEmailV2,
  type ModuloCatalogoV2,
  type PagamentoAdminV2,
  type PedidoAdminV2,
  type PlanoAdminV2,
  type RegularizacaoAdminAcaoV2,
  type SegmentoCodigoV2,
  type StatusEmpresaCodigoV2,
  type UsuarioEmpresaAdminV2,
} from "@/lib/api";
import { getUser, isPlatformAdmin, type AdminPlataformaNivel } from "@/lib/auth";

import {
  BuildingOffice2Icon,
  CurrencyDollarIcon,
  TrashIcon,
  PencilIcon,
  EnvelopeIcon,
  XMarkIcon,
  CheckCircleIcon,
  XCircleIcon,
  ClockIcon,
  EyeIcon,
  ArrowPathIcon,
  ExclamationTriangleIcon,
  PauseCircleIcon,
  PlusIcon,
} from "@heroicons/react/24/outline";

const infoCards = [
  { name: "Empresas e Acessos", icon: BuildingOffice2Icon },
  { name: "Financeiro e Cobranças", icon: CurrencyDollarIcon },
];

type Empresa = EmpresaAdmin;

type ModalType =
  | null
  | "mensagem"
  | "editar"
  | "deletar"
  | "criar"
  | "detalhes"
  | "emitirFatura"
  | "detalheFatura";

interface ModalData {
  empresaId: string;
  empresaNome: string;
}

const SEGMENTOS_OPCOES: Array<{ codigo: SegmentoCodigoV2; nome: string }> = [
  { codigo: "lojas", nome: "Lojas e Varejo" },
  { codigo: "mercados", nome: "Mercados e Padarias" },
  { codigo: "bares", nome: "Bares e Restaurantes" },
  { codigo: "saloes", nome: "Salões e Barbearias" },
];

export const ESTADOS_BRASIL = [
  { sigla: "AC", nome: "Acre (AC)" },
  { sigla: "AL", nome: "Alagoas (AL)" },
  { sigla: "AP", nome: "Amapá (AP)" },
  { sigla: "AM", nome: "Amazonas (AM)" },
  { sigla: "BA", nome: "Bahia (BA)" },
  { sigla: "CE", nome: "Ceará (CE)" },
  { sigla: "DF", nome: "Distrito Federal (DF)" },
  { sigla: "ES", nome: "Espírito Santo (ES)" },
  { sigla: "GO", nome: "Goiás (GO)" },
  { sigla: "MA", nome: "Maranhão (MA)" },
  { sigla: "MT", nome: "Mato Grosso (MT)" },
  { sigla: "MS", nome: "Mato Grosso do Sul (MS)" },
  { sigla: "MG", nome: "Minas Gerais (MG)" },
  { sigla: "PA", nome: "Pará (PA)" },
  { sigla: "PB", nome: "Paraíba (PB)" },
  { sigla: "PR", nome: "Paraná (PR)" },
  { sigla: "PE", nome: "Pernambuco (PE)" },
  { sigla: "PI", nome: "Piauí (PI)" },
  { sigla: "RJ", nome: "Rio de Janeiro (RJ)" },
  { sigla: "RN", nome: "Rio Grande do Norte (RN)" },
  { sigla: "RS", nome: "Rio Grande do Sul (RS)" },
  { sigla: "RO", nome: "Rondônia (RO)" },
  { sigla: "RR", nome: "Roraima (RR)" },
  { sigla: "SC", nome: "Santa Catarina (SC)" },
  { sigla: "SP", nome: "São Paulo (SP)" },
  { sigla: "SE", nome: "Sergipe (SE)" },
  { sigla: "TO", nome: "Tocantins (TO)" },
];

type CreateFormState = {
  nome: string;
  nomeFantasia: string;
  cnpj: string;
  planoId: string;
  segmentoCodigo: SegmentoCodigoV2;
  cicloCobranca: CicloCobrancaV2;
  cep: string;
  rua: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
  responsavel: string;
  responsavelCpf: string;
  email: string;
  senha: string;
  telefone: string;
};

type EditFormState = {
  nome: string;
  nomeFantasia: string;
  cnpj: string;
  segmentoNome: string;
  planoNome: string;
  cicloLabel: string;
  cep: string;
  rua: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
  responsavel: string;
  responsavelCpf: string;
  responsavelEmail: string;
  email: string;
  telefone: string;
  status: StatusEmpresaCodigoV2;
  originalStatus: StatusEmpresaCodigoV2;
  statusDetalhado: string;
};

export default function AdminPage() {
  const [selectedCard, setSelectedCard] = useState(0);
  const [notificacoes] = useState(0);
  const [modalType, setModalType] = useState<ModalType>(null);
  const [modalData, setModalData] = useState<ModalData | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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
  const itemsPerPage = 5;

  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [empresasTotal, setEmpresasTotal] = useState(0);
  const [empresasTotalPages, setEmpresasTotalPages] = useState(1);

  const [stats, setStats] = useState<AdminStatsV2 | null>(null);
  const [planosDisponiveis, setPlanosDisponiveis] = useState<PlanoAdminV2[]>([]);
  const [modulosCatalogo, setModulosCatalogo] = useState<ModuloCatalogoV2[]>([]);

  const [faturas, setFaturas] = useState<FaturaAdminV2[]>([]);
  const [faturasTotal, setFaturasTotal] = useState(0);
  const [faturasTotalPages, setFaturasTotalPages] = useState(1);
  const [faturaStatusFilter, setFaturaStatusFilter] = useState("");
  const [faturasPage, setFaturasPage] = useState(1);

  const [pagamentos, setPagamentos] = useState<PagamentoAdminV2[]>([]);
  const [pagamentosTotal, setPagamentosTotal] = useState(0);
  const [pagamentosTotalPages, setPagamentosTotalPages] = useState(1);
  const [pagamentoStatusFilter, setPagamentoStatusFilter] = useState("todos");
  const [pagamentosPage, setPagamentosPage] = useState(1);

  const [pedidos, setPedidos] = useState<PedidoAdminV2[]>([]);
  const [pedidosTotal, setPedidosTotal] = useState(0);
  const [pedidosTotalPages, setPedidosTotalPages] = useState(1);
  const [pedidoStatusFilter, setPedidoStatusFilter] = useState("todos");
  const [pedidosPage, setPedidosPage] = useState(1);
  const [pedidosError, setPedidosError] = useState<string | null>(null);

  const [mailQueue, setMailQueue] = useState<FilaEmailV2[]>([]);
  const [mailTotal, setMailTotal] = useState(0);
  const [mailTotalPages, setMailTotalPages] = useState(1);
  const [mailStatusFilter, setMailStatusFilter] = useState("todos");
  const [mailPage, setMailPage] = useState(1);
  const [mailError, setMailError] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Estado do modal de detalhes V2
  const [detalhesLoading, setDetalhesLoading] = useState(false);
  const [detalhesEmpresa, setDetalhesEmpresa] = useState<EmpresaDetalheV2 | null>(null);
  const [detalhesAssinaturas, setDetalhesAssinaturas] =
    useState<AssinaturasEmpresaAdminResponseV2 | null>(null);
  const [detalhesUsuarios, setDetalhesUsuarios] = useState<UsuarioEmpresaAdminV2[]>([]);
  const [moduloSelecionadoConceder, setModuloSelecionadoConceder] = useState<string>("");

  // Estado de regularização emergencial de acesso (superadmin)
  const [usuarioRegularizar, setUsuarioRegularizar] =
    useState<UsuarioEmpresaAdminV2 | null>(null);
  const [regularizarAcao, setRegularizarAcao] = useState<RegularizacaoAdminAcaoV2>(
    "AUTORIZAR_NOVA_DEFINICAO_SENHA",
  );
  const [regularizarMotivo, setRegularizarMotivo] = useState("");
  const [regularizarSenhaEmergencial, setRegularizarSenhaEmergencial] = useState("");
  const [regularizarTokenId, setRegularizarTokenId] = useState("");

  // Estado de emissão e detalhe de fatura
  const [faturaDetalheLoading, setFaturaDetalheLoading] = useState(false);
  const [faturaDetalhe, setFaturaDetalhe] = useState<FaturaDetalheAdminV2 | null>(null);
  const [emitirFaturaEmpresas, setEmitirFaturaEmpresas] = useState<Empresa[]>([]);
  const [emitirFaturaAssinaturas, setEmitirFaturaAssinaturas] = useState<
    AssinaturaAdminV2[]
  >([]);
  const [emitirFaturaAssinaturasLoading, setEmitirFaturaAssinaturasLoading] =
    useState(false);
  const [emitirFaturaForm, setEmitirFaturaForm] = useState({
    empresaId: "",
    assinaturaId: "",
    valorTotal: "",
    dataVencimento: "",
    observacao: "",
  });

  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [searchTermFinanceiro, setSearchTermFinanceiro] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [segmentoFilter, setSegmentoFilter] = useState("todos");
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    if (!searchTerm) {
      setDebouncedSearchTerm("");
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const carregarBasePainel = useCallback(async () => {
    const [statsRes, planosRes, catalogoRes] = await Promise.allSettled([
      api.admin.stats(),
      api.planos.listAdmin(),
      api.modelos.listarCatalogo(),
    ]);

    const errors: string[] = [];

    if (statsRes.status === "fulfilled" && statsRes.value) {
      setStats(statsRes.value);
    } else if (statsRes.status === "rejected") {
      errors.push(statsRes.reason?.message || "Falha ao carregar métricas.");
    }

    if (planosRes.status === "fulfilled" && Array.isArray(planosRes.value)) {
      setPlanosDisponiveis(planosRes.value);
    }

    if (catalogoRes.status === "fulfilled" && Array.isArray(catalogoRes.value)) {
      setModulosCatalogo(catalogoRes.value);
    }

    return errors;
  }, []);

  const carregarEmpresas = useCallback(
    async (page: number, search: string, status: string, segmento: string) => {
      try {
        const res = await api.empresas.list({
          page,
          limit: itemsPerPage,
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(status !== "todos" ? { status } : {}),
          ...(segmento !== "todos" ? { segmento } : {}),
        });
        const rows = Array.isArray(res?.data) ? res.data : [];
        const offset = (page - 1) * itemsPerPage;
        setEmpresas(rows.map((e, idx) => mapVwEmpresaResumoToAdmin(e, offset + idx)));
        setEmpresasTotal(Number(res?.total ?? rows.length));
        setEmpresasTotalPages(Math.max(1, Number(res?.totalPages || 1)));
        return null;
      } catch (err: any) {
        return err?.message || "Falha ao carregar empresas.";
      }
    },
    [],
  );

  const carregarFaturas = useCallback(
    async (page: number, statusFaturaId: string) => {
      try {
        const res = await api.faturas.listarTodasAdmin({
          page,
          limit: itemsPerPage,
          ...(statusFaturaId ? { statusFaturaId: Number(statusFaturaId) } : {}),
        });
        const rows = Array.isArray(res?.data) ? res.data : [];
        setFaturas(rows);
        setFaturasTotal(Number(res?.total ?? rows.length));
        setFaturasTotalPages(Math.max(1, Number(res?.totalPages || 1)));
        return null;
      } catch (err: any) {
        return err?.message || "Falha ao carregar faturas.";
      }
    },
    [],
  );

  const carregarPagamentos = useCallback(async (page: number, status: string) => {
    try {
      const res = await api.pagamentos.list({
        page,
        limit: itemsPerPage,
        ...(status !== "todos" ? { status } : {}),
      });
      const rows = Array.isArray(res?.data) ? res.data : [];
      setPagamentos(rows);
      setPagamentosTotal(Number(res?.total ?? rows.length));
      setPagamentosTotalPages(Math.max(1, Number(res?.totalPages || 1)));
      return null;
    } catch (err: any) {
      return err?.message || "Falha ao carregar pagamentos.";
    }
  }, []);

  const carregarPedidos = useCallback(async (page: number, status: string) => {
    setPedidosError(null);
    try {
      const res = await api.pedidos.listarTodosAdmin({
        page,
        limit: itemsPerPage,
        ...(status !== "todos" ? { status } : {}),
      });
      const rows = Array.isArray(res?.data) ? res.data : [];
      setPedidos(rows);
      setPedidosTotal(Number(res?.total ?? rows.length));
      setPedidosTotalPages(Math.max(1, Number(res?.totalPages || 1)));
    } catch (err: any) {
      setPedidos([]);
      setPedidosError(err?.message || "Falha ao carregar pedidos de checkout.");
    }
  }, []);

  const carregarFilaEmail = useCallback(async (page: number, status: string) => {
    setMailError(null);
    try {
      const res = await api.mail.listarFila({
        page,
        limit: itemsPerPage,
        ...(status !== "todos" ? { status } : {}),
      });
      const rows = Array.isArray(res?.data) ? res.data : [];
      setMailQueue(rows);
      setMailTotal(Number(res?.total ?? rows.length));
      setMailTotalPages(Math.max(1, Number(res?.totalPages || 1)));
    } catch (err: any) {
      setMailQueue([]);
      setMailError(err?.message || "Falha ao carregar fila de e-mails.");
    }
  }, []);

  const carregarDadosPainel = useCallback(async () => {
    setLoading(true);
    setLoadError(null);

    const [baseErrors, empErr] = await Promise.all([
      carregarBasePainel(),
      carregarEmpresas(currentPage, debouncedSearchTerm, statusFilter, segmentoFilter),
    ]);

    const errors = [...baseErrors];
    if (empErr) errors.push(empErr);

    if (selectedCard === 1) {
      const [fatErr, pagErr] = await Promise.all([
        carregarFaturas(faturasPage, faturaStatusFilter),
        carregarPagamentos(pagamentosPage, pagamentoStatusFilter),
        carregarPedidos(pedidosPage, pedidoStatusFilter),
        carregarFilaEmail(mailPage, mailStatusFilter),
      ]);
      if (fatErr) errors.push(fatErr);
      if (pagErr) errors.push(pagErr);
    }

    if (errors.length > 0) {
      setLoadError(errors.join(" | "));
    }

    setLoading(false);
  }, [
    carregarBasePainel,
    carregarEmpresas,
    carregarFaturas,
    carregarPagamentos,
    carregarPedidos,
    carregarFilaEmail,
    currentPage,
    debouncedSearchTerm,
    statusFilter,
    segmentoFilter,
    selectedCard,
    faturasPage,
    faturaStatusFilter,
    pagamentosPage,
    pagamentoStatusFilter,
    pedidosPage,
    pedidoStatusFilter,
    mailPage,
    mailStatusFilter,
  ]);

  useEffect(() => {
    let active = true;
    carregarBasePainel().then((errs) => {
      if (active && errs.length > 0) {
        setLoadError((prev) => {
          const msg = errs.join(" | ");
          if (!prev) return msg;
          return prev.includes(msg) ? prev : `${prev} | ${msg}`;
        });
      }
    });
    return () => {
      active = false;
    };
  }, [carregarBasePainel]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    carregarEmpresas(currentPage, debouncedSearchTerm, statusFilter, segmentoFilter).then(
      (empErr) => {
        if (!active) return;
        if (empErr) {
          setLoadError((prev) => {
            if (!prev) return empErr;
            return prev.includes(empErr) ? prev : `${prev} | ${empErr}`;
          });
        }
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, [carregarEmpresas, currentPage, debouncedSearchTerm, statusFilter, segmentoFilter]);

  useEffect(() => {
    if (selectedCard !== 1) return;
    carregarFaturas(faturasPage, faturaStatusFilter).then((fatErr) => {
      if (fatErr) {
        setLoadError((prev) => (prev ? `${prev} | ${fatErr}` : fatErr));
      }
    });
  }, [selectedCard, carregarFaturas, faturasPage, faturaStatusFilter]);

  useEffect(() => {
    if (selectedCard !== 1) return;
    carregarPagamentos(pagamentosPage, pagamentoStatusFilter).then((pagErr) => {
      if (pagErr) {
        setLoadError((prev) => (prev ? `${prev} | ${pagErr}` : pagErr));
      }
    });
  }, [selectedCard, carregarPagamentos, pagamentosPage, pagamentoStatusFilter]);

  useEffect(() => {
    if (selectedCard !== 1) return;
    carregarPedidos(pedidosPage, pedidoStatusFilter);
  }, [selectedCard, carregarPedidos, pedidosPage, pedidoStatusFilter]);

  useEffect(() => {
    if (selectedCard !== 1) return;
    carregarFilaEmail(mailPage, mailStatusFilter);
  }, [selectedCard, carregarFilaEmail, mailPage, mailStatusFilter]);

  const emptyCreateForm = (defaultPlanoId = ""): CreateFormState => ({
    nome: "",
    nomeFantasia: "",
    cnpj: "",
    planoId: defaultPlanoId,
    segmentoCodigo: "lojas",
    cicloCobranca: "mensal",
    cep: "",
    rua: "",
    numero: "",
    complemento: "",
    bairro: "",
    cidade: "",
    uf: "PB",
    responsavel: "",
    responsavelCpf: "",
    email: "",
    senha: "",
    telefone: "",
  });

  const emptyEditForm: EditFormState = {
    nome: "",
    nomeFantasia: "",
    cnpj: "",
    segmentoNome: "",
    planoNome: "",
    cicloLabel: "",
    cep: "",
    rua: "",
    numero: "",
    complemento: "",
    bairro: "",
    cidade: "",
    uf: "PB",
    responsavel: "",
    responsavelCpf: "",
    responsavelEmail: "",
    email: "",
    telefone: "",
    status: "pendente",
    originalStatus: "pendente",
    statusDetalhado: "",
  };

  const [editForm, setEditForm] = useState<EditFormState>(emptyEditForm);
  const [createForm, setCreateForm] = useState<CreateFormState>(() => emptyCreateForm());

  const handleCepChange = async (value: string, isEdit: boolean) => {
    const digits = value.replace(/\D/g, "").slice(0, 8);
    const masked = digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;

    if (isEdit) {
      setEditForm((prev) => ({ ...prev, cep: masked }));
    } else {
      setCreateForm((prev) => ({ ...prev, cep: masked }));
    }

    if (digits.length === 8) {
      try {
        const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
        const data = await res.json();
        if (!data.erro) {
          if (isEdit) {
            setEditForm((prev) => ({
              ...prev,
              rua: data.logradouro || prev.rua,
              bairro: data.bairro || prev.bairro,
              cidade: data.localidade || prev.cidade,
              uf: data.uf || prev.uf,
            }));
          } else {
            setCreateForm((prev) => ({
              ...prev,
              rua: data.logradouro || prev.rua,
              bairro: data.bairro || prev.bairro,
              cidade: data.localidade || prev.cidade,
              uf: data.uf || prev.uf,
            }));
          }
        }
      } catch (err) {
        console.debug("Erro ao consultar ViaCEP:", err);
      }
    }
  };

  // KPIs prioritariamente do endpoint real GET /api/admin/stats
  const totalEmpresas = stats?.totalEmpresas ?? empresas.length;
  const licencasAtivas =
    stats?.empresasAtivas ?? empresas.filter((e) => e.status === "ativa").length;
  const mrrFormatted =
    stats?.mrrFormatted ??
    formatCurrency(
      empresas
        .filter((e) => e.status === "ativa")
        .reduce((acc, emp) => acc + emp.valorMensalNum, 0),
    );
  const inadimplencia =
    stats?.inadimplencia ??
    empresas.filter((e) => e.status === "bloqueada" || e.status === "suspensa").length;

  const openModalWithReset = (type: ModalType, data: ModalData | null) => {
    setModalError(null);
    setModalData(data);
    setModalType(type);
  };

  const handleEnviarMensagem = (id: string, nome: string) => {
    openModalWithReset("mensagem", { empresaId: id, empresaNome: nome });
  };

  const confirmarEnvioMensagem = async () => {
    if (!modalData) return;
    setSubmitting(true);
    setModalError(null);
    try {
      const res = await api.mail.enviarCobranca(modalData.empresaId);
      setFeedbackMsg({
        type: "ok",
        text:
          res?.message ||
          `Notificação padronizada de cobrança enviada para ${modalData.empresaNome}.`,
      });
      closeModal();
    } catch (err: any) {
      setModalError(
        err?.message || "Falha ao enviar notificação de cobrança no servidor.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleNovaEmpresa = () => {
    const activePlanos = planosDisponiveis.filter((p) => p.ativo);
    const defaultId = activePlanos[0]?.id || planosDisponiveis[0]?.id || "";
    setCreateForm(emptyCreateForm(defaultId));
    openModalWithReset("criar", null);
  };

  const salvarCriacao = async () => {
    setModalError(null);

    if (
      !createForm.nome.trim() ||
      !createForm.cnpj.trim() ||
      !createForm.email.trim() ||
      !createForm.responsavel.trim() ||
      !createForm.responsavelCpf.trim() ||
      !createForm.telefone.trim() ||
      !createForm.cep.trim() ||
      !createForm.rua.trim() ||
      !createForm.numero.trim() ||
      !createForm.bairro.trim() ||
      !createForm.cidade.trim() ||
      !createForm.uf.trim() ||
      !createForm.planoId
    ) {
      setModalError(
        "Preencha todos os campos obrigatórios (Razão Social, CNPJ, Plano, Segmento, Endereço completo, Responsável, CPF, E-mail e Telefone).",
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.auth.register({
        razaoSocial: createForm.nome.trim(),
        ...(createForm.nomeFantasia.trim()
          ? { nomeFantasia: createForm.nomeFantasia.trim() }
          : {}),
        cnpj: createForm.cnpj.trim(),
        email: createForm.email.trim(),
        telefone: createForm.telefone.trim(),
        cep: createForm.cep.trim(),
        rua: createForm.rua.trim(),
        numero: createForm.numero.trim(),
        ...(createForm.complemento.trim()
          ? { complemento: createForm.complemento.trim() }
          : {}),
        bairro: createForm.bairro.trim(),
        cidade: createForm.cidade.trim(),
        uf: createForm.uf.trim().toUpperCase(),
        responsavelNome: createForm.responsavel.trim(),
        responsavelCpf: createForm.responsavelCpf.trim(),
        planoId: createForm.planoId,
        segmentoCodigo: createForm.segmentoCodigo,
        cicloCobranca: createForm.cicloCobranca,
        ...(createForm.senha.trim() ? { senha: createForm.senha.trim() } : {}),
      });

      setFeedbackMsg({
        type: "ok",
        text: res?.message || `Empresa ${createForm.nome} cadastrada com sucesso.`,
      });
      await carregarDadosPainel();
      closeModal();
    } catch (err: any) {
      setModalError(err?.message || "Erro ao cadastrar empresa no Backend V2.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditar = (id: string, nome: string) => {
    const empresa = empresas.find((emp) => emp.id === id);
    if (!empresa) return;

    setEditForm({
      nome: empresa.nome,
      nomeFantasia: empresa.nomeFantasia ?? "",
      cnpj: empresa.cnpj,
      segmentoNome: empresa.segmentoNome,
      planoNome: empresa.plano,
      cicloLabel:
        empresa.cicloCobranca === "anual"
          ? "Anual"
          : empresa.cicloCobranca === "mensal"
            ? "Mensal"
            : "—",
      cep: empresa.cep ?? "",
      rua: empresa.rua ?? "",
      numero: empresa.numero ?? "",
      complemento: empresa.complemento ?? "",
      bairro: empresa.bairro ?? "",
      cidade: empresa.cidade ?? "",
      uf: empresa.uf ?? "PB",
      responsavel: empresa.responsavel,
      responsavelCpf: empresa.responsavelCpf,
      responsavelEmail: empresa.responsavelEmail,
      email: empresa.email,
      telefone: empresa.telefone ?? "",
      status: empresa.status,
      originalStatus: empresa.status,
      statusDetalhado: empresa.statusDetalhado ?? "",
    });

    openModalWithReset("editar", { empresaId: id, empresaNome: nome });
  };

  const salvarEdicao = async () => {
    if (!modalData) return;
    setModalError(null);
    setSubmitting(true);

    try {
      const payload = buildEmpresaUpdatePayloadV2(editForm, editForm.originalStatus);
      await api.empresas.update(modalData.empresaId, payload);
      setFeedbackMsg({
        type: "ok",
        text: `Dados de ${editForm.nome} atualizados via PATCH /api/empresas/${modalData.empresaId}.`,
      });
      await carregarDadosPainel();
      closeModal();
    } catch (err: any) {
      setModalError(err?.message || "Erro ao atualizar dados da empresa.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletar = (id: string, nome: string) => {
    openModalWithReset("deletar", { empresaId: id, empresaNome: nome });
  };

  const confirmarDelecao = async () => {
    if (!modalData) return;
    setModalError(null);
    setSubmitting(true);

    try {
      const res = await api.empresas.delete(modalData.empresaId);
      setFeedbackMsg({
        type: "ok",
        text: res?.message || `Empresa ${modalData.empresaNome} desativada logicamente.`,
      });
      await carregarDadosPainel();
      closeModal();
    } catch (err: any) {
      setModalError(err?.message || "Erro ao desativar empresa.");
    } finally {
      setSubmitting(false);
    }
  };

  const carregarDetalhesEmpresa = async (empresaId: string) => {
    setDetalhesLoading(true);
    setModalError(null);

    const [empRes, assRes, usrRes] = await Promise.allSettled([
      api.empresas.get(empresaId),
      api.assinaturas.listarPorEmpresaAdmin(empresaId),
      api.admin.listarUsuariosEmpresa(empresaId),
    ]);

    const errs: string[] = [];

    if (empRes.status === "fulfilled") {
      setDetalhesEmpresa(empRes.value);
    } else {
      setDetalhesEmpresa(null);
      errs.push(empRes.reason?.message || "Falha ao obter detalhes da empresa.");
    }

    if (assRes.status === "fulfilled") {
      setDetalhesAssinaturas(assRes.value);
    } else {
      setDetalhesAssinaturas(null);
      errs.push(assRes.reason?.message || "Falha ao obter assinaturas/licenças.");
    }

    if (usrRes.status === "fulfilled") {
      setDetalhesUsuarios(Array.isArray(usrRes.value) ? usrRes.value : []);
    } else {
      setDetalhesUsuarios([]);
      errs.push(usrRes.reason?.message || "Falha ao listar usuários da empresa.");
    }

    if (errs.length > 0) {
      setModalError(errs.join(" | "));
    }

    setDetalhesLoading(false);
  };

  const handleVerDetalhes = async (id: string, nome: string) => {
    setDetalhesEmpresa(null);
    setDetalhesAssinaturas(null);
    setDetalhesUsuarios([]);
    setUsuarioRegularizar(null);
    setRegularizarAcao("AUTORIZAR_NOVA_DEFINICAO_SENHA");
    setRegularizarMotivo("");
    setRegularizarSenhaEmergencial("");
    setRegularizarTokenId("");
    setModuloSelecionadoConceder(modulosCatalogo[0]?.id || "");
    openModalWithReset("detalhes", { empresaId: id, empresaNome: nome });
    await carregarDetalhesEmpresa(id);
  };

  const handleAbrirRegularizar = (usr: UsuarioEmpresaAdminV2) => {
    setModalError(null);
    setUsuarioRegularizar(usr);
    setRegularizarAcao("AUTORIZAR_NOVA_DEFINICAO_SENHA");
    setRegularizarMotivo("");
    setRegularizarSenhaEmergencial("");
    setRegularizarTokenId("");
  };

  const handleConfirmarRegularizar = async () => {
    if (!caps.canRegularizarAcessoEmergencial || !usuarioRegularizar || !modalData) return;
    setModalError(null);

    const motivoLimpo = regularizarMotivo.trim();
    if (motivoLimpo.length < 15) {
      setModalError("Informe um motivo com no mínimo 15 caracteres para auditoria.");
      return;
    }

    if (
      regularizarAcao === "REDEFINIR_SENHA_EMERGENCIAL" &&
      !regularizarSenhaEmergencial.trim()
    ) {
      setModalError("Informe a senha emergencial temporária para esta ação.");
      return;
    }

    if (
      regularizarAcao === "ENCERRAR_VIGILANCIA_AUDITADA" &&
      !regularizarTokenId.trim()
    ) {
      setModalError("Informe o ID (UUID) do token em vigilância.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.auth.regularizarAcessoAdmin(usuarioRegularizar.id, {
        acao: regularizarAcao,
        motivo: motivoLimpo,
        ...(regularizarAcao === "REDEFINIR_SENHA_EMERGENCIAL"
          ? { senhaEmergencial: regularizarSenhaEmergencial }
          : {}),
        ...(regularizarAcao === "ENCERRAR_VIGILANCIA_AUDITADA"
          ? { tokenId: regularizarTokenId.trim() }
          : {}),
      });
      setFeedbackMsg({
        type: "ok",
        text: res?.message || "Acesso regularizado com sucesso.",
      });
      setUsuarioRegularizar(null);
      setRegularizarMotivo("");
      setRegularizarSenhaEmergencial("");
      setRegularizarTokenId("");
      await carregarDetalhesEmpresa(modalData.empresaId);
    } catch (err: any) {
      setModalError(err?.message || "Erro ao regularizar acesso do usuário.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReenviarAcesso = async (usuarioId: string) => {
    if (!modalData) return;
    setModalError(null);
    setSubmitting(true);
    try {
      const res = await api.admin.reenviarAcessoUsuario(usuarioId);
      setFeedbackMsg({
        type: "ok",
        text: res?.message || "Link de primeiro acesso reenviado.",
      });
      await carregarDetalhesEmpresa(modalData.empresaId);
    } catch (err: any) {
      setModalError(err?.message || "Erro ao reenviar link de primeiro acesso.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReprocessarAtivacao = async (empresaId: string) => {
    setModalError(null);
    setSubmitting(true);
    try {
      const res = await api.admin.reprocessarAtivacaoEmpresa(empresaId);
      setFeedbackMsg({
        type: "ok",
        text: res?.message || "Ativação reprocessada atomicamente.",
      });
      await carregarDetalhesEmpresa(empresaId);
      await carregarDadosPainel();
    } catch (err: any) {
      setModalError(err?.message || "Erro ao reprocessar ativação.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConcederModuloAssinatura = async (assinaturaId: string) => {
    if (!modalData || !moduloSelecionadoConceder) return;
    setModalError(null);
    setSubmitting(true);
    try {
      const res = await api.assinaturas.adicionarModuloAdmin(assinaturaId, {
        moduloId: moduloSelecionadoConceder,
        origem: "manual",
      });
      setFeedbackMsg({
        type: "ok",
        text: res?.alreadyGranted
          ? `Módulo ${res.modulo?.nome || ""} já está ativo nesta assinatura.`
          : `Módulo ${res?.modulo?.nome || ""} concedido à assinatura.`,
      });
      await carregarDetalhesEmpresa(modalData.empresaId);
    } catch (err: any) {
      setModalError(err?.message || "Erro ao conceder módulo à assinatura.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelarAssinaturaAdmin = async (assinaturaId: string) => {
    if (!modalData) return;
    setModalError(null);
    setSubmitting(true);
    try {
      const res = await api.assinaturas.cancelarAdmin(
        assinaturaId,
        "Cancelamento administrativo pelo painel V2",
      );
      setFeedbackMsg({
        type: "ok",
        text: res?.message || "Assinatura cancelada e licenças revogadas.",
      });
      await carregarDetalhesEmpresa(modalData.empresaId);
      await carregarDadosPainel();
    } catch (err: any) {
      setModalError(err?.message || "Erro ao cancelar assinatura.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelarFatura = async (faturaId: string) => {
    setSubmitting(true);
    try {
      const res = await api.faturas.cancelar(
        faturaId,
        "Cancelada administrativamente no painel V2",
      );
      setFeedbackMsg({
        type: "ok",
        text: res?.message || "Fatura cancelada com sucesso.",
      });
      await carregarDadosPainel();
    } catch (err: any) {
      setFeedbackMsg({
        type: "err",
        text: err?.message || "Erro ao cancelar fatura.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReconciliarPagamentos = async () => {
    setSubmitting(true);
    try {
      const res = await api.pagamentos.reconciliar();
      setFeedbackMsg({
        type: "ok",
        text:
          res?.message ||
          `Reconciliação concluída (${res?.reconciliados ?? 0} atualizado(s)).`,
      });
      await carregarDadosPainel();
    } catch (err: any) {
      setFeedbackMsg({
        type: "err",
        text: err?.message || "Falha ao reconciliar pagamentos pendentes.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleExecutarRotinaFinanceira = async () => {
    setSubmitting(true);
    try {
      const res = await api.admin.executarRotinaFinanceira();
      setFeedbackMsg({
        type: "ok",
        text: res?.message || "Rotina financeira executada com sucesso.",
      });
      await carregarDadosPainel();
    } catch (err: any) {
      setFeedbackMsg({
        type: "err",
        text: err?.message || "Erro ao executar rotina financeira.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEstornarPagamento = async (pagamentoId: string) => {
    setSubmitting(true);
    try {
      const res = await api.pagamentos.estornar(
        pagamentoId,
        "Estorno administrativo pelo painel V2",
      );
      setFeedbackMsg({
        type: "ok",
        text: res?.message || "Pagamento estornado atomicamente.",
      });
      await carregarDadosPainel();
    } catch (err: any) {
      setFeedbackMsg({
        type: "err",
        text: err?.message || "Erro ao estornar pagamento.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerDetalheFatura = async (faturaId: string, numeroFatura: string) => {
    setFaturaDetalhe(null);
    setFaturaDetalheLoading(true);
    openModalWithReset("detalheFatura", {
      empresaId: faturaId,
      empresaNome: numeroFatura,
    });
    try {
      const res = await api.faturas.obter(faturaId);
      setFaturaDetalhe(res);
    } catch (err: any) {
      setModalError(err?.message || "Erro ao carregar detalhes da fatura.");
    } finally {
      setFaturaDetalheLoading(false);
    }
  };

  const carregarAssinaturasParaFatura = async (empresaId: string) => {
    if (!empresaId) {
      setEmitirFaturaAssinaturas([]);
      setEmitirFaturaForm((prev) => ({
        ...prev,
        empresaId: "",
        assinaturaId: "",
        valorTotal: "",
      }));
      return;
    }
    setEmitirFaturaAssinaturasLoading(true);
    setModalError(null);
    try {
      const res = await api.assinaturas.listarPorEmpresaAdmin(empresaId);
      const lista = Array.isArray(res?.assinaturas) ? res.assinaturas : [];
      setEmitirFaturaAssinaturas(lista);
      const preferida =
        lista.find((a) =>
          ["ativa", "trial", "inadimplente", "pendente"].includes(
            (a.status_assinatura?.codigo || "").toLowerCase(),
          ),
        ) || lista[0];
      setEmitirFaturaForm((prev) => ({
        ...prev,
        empresaId,
        assinaturaId: preferida?.id || "",
        valorTotal: preferida
          ? String(Number(preferida.valor_contratado ?? preferida.valor_mensal ?? 0))
          : prev.valorTotal,
      }));
    } catch (err: any) {
      setEmitirFaturaAssinaturas([]);
      setModalError(err?.message || "Falha ao carregar assinaturas da empresa.");
    } finally {
      setEmitirFaturaAssinaturasLoading(false);
    }
  };

  const handleAbrirEmitirFatura = async () => {
    if (!caps.canOperateFinanceiro) return;
    const defaultVenc = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
    setEmitirFaturaAssinaturas([]);
    setEmitirFaturaForm({
      empresaId: "",
      assinaturaId: "",
      valorTotal: "",
      dataVencimento: defaultVenc,
      observacao: "",
    });
    openModalWithReset("emitirFatura", null);

    try {
      const res = await api.empresas.list({ page: 1, limit: 100 });
      const lista = (res?.data || []).map((e, idx) => mapVwEmpresaResumoToAdmin(e, idx));
      setEmitirFaturaEmpresas(lista);
      if (lista[0]?.id) {
        await carregarAssinaturasParaFatura(lista[0].id);
      }
    } catch {
      setEmitirFaturaEmpresas(empresas);
      if (empresas[0]?.id) {
        await carregarAssinaturasParaFatura(empresas[0].id);
      }
    }
  };

  const handleEmitirFaturaSubmit = async () => {
    if (!caps.canOperateFinanceiro) return;
    setModalError(null);

    const valorNum = Number.parseFloat(
      String(emitirFaturaForm.valorTotal).replace(",", "."),
    );
    if (
      !emitirFaturaForm.assinaturaId ||
      !emitirFaturaForm.dataVencimento ||
      !Number.isFinite(valorNum) ||
      valorNum <= 0
    ) {
      setModalError(
        "Selecione uma assinatura válida, informe um valor maior que zero e a data de vencimento.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const faturaEmitida = await api.faturas.emitir({
        assinaturaId: emitirFaturaForm.assinaturaId,
        ...(emitirFaturaForm.empresaId
          ? { empresaId: emitirFaturaForm.empresaId }
          : {}),
        valorTotal: valorNum,
        dataVencimento: emitirFaturaForm.dataVencimento,
        ...(emitirFaturaForm.observacao.trim()
          ? { observacao: emitirFaturaForm.observacao.trim() }
          : {}),
      });
      setFeedbackMsg({
        type: "ok",
        text: `Fatura ${faturaEmitida?.numero_fatura || ""} emitida com sucesso.`,
      });
      await carregarFaturas(faturasPage, faturaStatusFilter);
      closeModal();
    } catch (err: any) {
      setModalError(err?.message || "Erro ao emitir fatura no Backend V2.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelarPedidoAdmin = async (sessionId: string) => {
    if (!caps.canOperateFinanceiro) return;
    setSubmitting(true);
    try {
      await api.pedidos.cancelarAdmin(sessionId);
      setFeedbackMsg({
        type: "ok",
        text: `Pedido da sessão ${sessionId} cancelado com sucesso.`,
      });
      await carregarPedidos(pedidosPage, pedidoStatusFilter);
    } catch (err: any) {
      setFeedbackMsg({
        type: "err",
        text: err?.message || "Erro ao cancelar pedido de checkout.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleProcessarFilaEmail = async () => {
    if (!caps.canOperateFilaEmail) return;
    setSubmitting(true);
    try {
      const res = await api.mail.processarFila();
      setFeedbackMsg({
        type: "ok",
        text: `Fila processada: ${res?.processados ?? 0} processado(s), ${res?.sucessos ?? 0} sucesso(s), ${res?.falhas ?? 0} falha(s).`,
      });
      await carregarFilaEmail(mailPage, mailStatusFilter);
    } catch (err: any) {
      setFeedbackMsg({
        type: "err",
        text: err?.message || "Erro ao processar fila de e-mails.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReenviarEmailJob = async (jobId: string) => {
    if (!caps.canOperateFilaEmail) return;
    setSubmitting(true);
    try {
      await api.mail.reenviarJob(jobId);
      setFeedbackMsg({
        type: "ok",
        text: "Job recolocado na fila de e-mails para reenvio imediato.",
      });
      await carregarFilaEmail(mailPage, mailStatusFilter);
    } catch (err: any) {
      setFeedbackMsg({
        type: "err",
        text: err?.message || "Erro ao reenviar e-mail da fila.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const closeModal = () => {
    setModalType(null);
    setModalData(null);
    setModalError(null);
    setUsuarioRegularizar(null);
    setRegularizarMotivo("");
    setRegularizarSenhaEmergencial("");
    setRegularizarTokenId("");
  };

  // Filtragem local complementar apenas sobre os itens da página atual de Faturas
  // (GET /api/faturas no Backend V2 pagina e filtra por statusFaturaId/empresaId, sem busca textual)
  const faturasVisiveis = faturas.filter((fat) => {
    const q = searchTermFinanceiro.toLowerCase();
    if (!q) return true;
    const razao = (fat.empresa?.razao_social || "").toLowerCase();
    const cnpj = (fat.empresa?.cnpj || "").toLowerCase();
    const num = (fat.numero_fatura || "").toLowerCase();
    const emailEmp = (fat.empresa?.email || "").toLowerCase();
    return razao.includes(q) || cnpj.includes(q) || num.includes(q) || emailEmp.includes(q);
  });

  const getInitials = (nome: string) => {
    return nome
      .split(" ")
      .filter(Boolean)
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "ativa":
      case "paga":
        return { bg: "bg-green-50", text: "text-green-700", dot: "bg-green-500" };
      case "inativa":
      case "cancelada":
      case "estornada":
        return { bg: "bg-gray-50", text: "text-gray-700", dot: "bg-gray-500" };
      case "bloqueada":
      case "vencida":
        return { bg: "bg-red-50", text: "text-red-700", dot: "bg-red-500" };
      case "suspensa":
        return { bg: "bg-orange-50", text: "text-orange-700", dot: "bg-orange-500" };
      case "pendente":
      case "aberta":
        return { bg: "bg-yellow-50", text: "text-yellow-700", dot: "bg-yellow-500" };
      default:
        return { bg: "bg-gray-50", text: "text-gray-700", dot: "bg-gray-500" };
    }
  };

  const getStatusLabel = (status: string) => mapStatusEmpresaLabel(status);

  return (
    <AdminLayout notificacoes={notificacoes}>
      <div className="flex min-w-0 flex-1 flex-col gap-2 bg-[#ece6e6] p-2 sm:gap-4 sm:p-4">
        {/* Card principal: tela de valores e métricas do Admin */}
        <div className="flex w-full min-h-[180px] flex-col gap-4 rounded-lg bg-[#1E40AF] px-3 py-3 sm:px-5 sm:py-4 md:min-h-[160px] md:flex-row md:items-stretch md:justify-between">
          <div className="flex flex-1 flex-col">
            <div className="mb-1.5 flex items-center gap-2.5">
              <img src="/escudo.svg" alt="Escudo" className="h-6 w-6" />
              <span className="text-[11px] font-semibold uppercase tracking-widest text-white/80">
                Administração do Sistema
              </span>
            </div>

            <h1 className="mb-5 text-[22px] font-bold tracking-tight text-white">
              Gestão de Licenças
            </h1>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="flex flex-col gap-1 rounded-lg px-3 py-2">
                <span className="text-[11px] font-medium text-white/70">Total de Empresas</span>
                <span className="text-[22px] font-bold leading-none text-white">
                  {totalEmpresas}
                </span>
              </div>

              <div className="flex flex-col gap-1 rounded-lg px-3 py-2">
                <span className="text-[11px] font-medium text-white/70">Licenças Ativas</span>
                <span className="text-[22px] font-bold leading-none text-green-400">
                  {licencasAtivas}
                </span>
              </div>

              <div className="flex flex-col gap-1 rounded-lg px-3 py-2">
                <span className="text-[11px] font-medium text-white/70">MRR Atual</span>
                <span className="text-[20px] font-bold leading-none text-white sm:text-[22px]">
                  {mrrFormatted}
                </span>
              </div>

              <div className="flex flex-col gap-1 rounded-lg px-3 py-2">
                <span className="text-[11px] font-medium text-white/70">Inadimplência</span>
                <span className="text-[22px] font-bold leading-none text-red-400">
                  {inadimplencia}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-center opacity-25 md:justify-end md:pl-6">
            <img src="/escudo.svg" alt="" className="w-24 sm:w-28 md:w-30" />
          </div>
        </div>

        {/* Alertas de carregamento ou ação */}
        {loadError && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <ExclamationTriangleIcon className="h-5 w-5 shrink-0" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={carregarDadosPainel}
              className="shrink-0 rounded-md bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
            >
              Tentar novamente
            </button>
          </div>
        )}

        {feedbackMsg && (
          <div
            className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
              feedbackMsg.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            <span>{feedbackMsg.text}</span>
            <button
              type="button"
              onClick={() => setFeedbackMsg(null)}
              className="text-xs font-semibold underline"
            >
              Fechar
            </button>
          </div>
        )}

        {/* Card de informações: "Empresas e Acessos" / "Financeiro e Cobranças" */}
        <div className="flex w-full flex-col gap-2 rounded-lg bg-white px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex flex-1 flex-wrap gap-2">
            {infoCards.map((card, index) => {
              const IconComponent = card.icon;
              const isSelected = selectedCard === index;
              return (
                <button
                  key={card.name}
                  type="button"
                  onClick={() => setSelectedCard(index)}
                  className="flex cursor-pointer items-center gap-2 rounded-lg p-3 transition-colors hover:bg-blue-50 sm:p-4"
                >
                  <IconComponent
                    className={`h-6 w-6 shrink-0 transition-colors ${
                      isSelected ? "text-blue-600" : "text-[#8680A4]"
                    }`}
                  />
                  <h2
                    className={`whitespace-nowrap border-b-2 pb-1 text-base font-semibold transition-colors sm:text-lg ${
                      isSelected
                        ? "border-blue-600 text-blue-600"
                        : "border-transparent text-[#8680A4] hover:text-blue-600"
                    }`}
                  >
                    {card.name}
                  </h2>
                </button>
              );
            })}
          </div>

          {caps.canCreateEmpresa && (
            <div className="w-full sm:w-auto">
              <button
                type="button"
                onClick={handleNovaEmpresa}
                className="w-full cursor-pointer rounded-xl bg-[#009699] px-4 py-2 font-medium text-white transition-colors hover:bg-blue-600 sm:w-auto"
              >
                + Nova Empresa
              </button>
            </div>
          )}
        </div>

        {/* Conteúdo dinâmico baseado no card selecionado */}
        <div className="w-full overflow-hidden rounded-lg bg-white px-2 py-2">
          {selectedCard === 0 && (
            <div className="p-2 sm:p-4">
              <div className="mb-6 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <BuildingOffice2Icon className="h-6 w-6 shrink-0 text-blue-600" />
                  <h2 className="text-xl font-bold text-[#1E40AF] sm:text-2xl">
                    Empresas e Acessos
                  </h2>
                </div>
                {loading && (
                  <span className="text-xs text-gray-500">Carregando dados V2...</span>
                )}
              </div>

              {/* Barra de Pesquisa e Filtros */}
              <div className="mb-5 flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1 font-medium text-black">
                  <input
                    type="text"
                    placeholder="Buscar empresa, responsável, CNPJ ou e-mail..."
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="w-full rounded-lg border border-gray-300 py-2 pl-10 pr-4 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <svg
                    className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                    />
                  </svg>
                </div>
                <select
                  aria-label="Filtrar por segmento"
                  value={segmentoFilter}
                  onChange={(e) => {
                    setSegmentoFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full rounded-lg border border-gray-300 px-4 py-2 font-bold text-black focus:outline-none focus:ring-2 focus:ring-blue-600 sm:w-auto"
                >
                  <option value="todos">Segmento: Todos</option>
                  {SEGMENTOS_OPCOES.map((seg) => (
                    <option key={seg.codigo} value={seg.codigo}>
                      {seg.nome}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filtrar por status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full rounded-lg border border-gray-300 px-4 py-2 font-bold text-black focus:outline-none focus:ring-2 focus:ring-blue-600 sm:w-auto"
                >
                  <option value="todos">Status: Todos</option>
                  <option value="ativa">Status: Ativa</option>
                  <option value="pendente">Status: Pendente</option>
                  <option value="suspensa">Status: Suspensa</option>
                  <option value="bloqueada">Status: Bloqueada</option>
                  <option value="inativa">Status: Inativa</option>
                </select>
              </div>

              {/* Tabela de Empresas */}
              <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
                <div
                  className="max-h-96 overflow-x-auto overflow-y-auto sm:max-h-72"
                  style={{ scrollbarGutter: "stable" }}
                >
                  <table className="w-full min-w-[780px]">
                    <thead className="sticky top-0 z-10 border-b border-gray-200 bg-gray-50">
                      <tr>
                        <th className="px-6 py-4 text-left font-semibold text-gray-700">
                          Empresa
                        </th>
                        <th className="px-6 py-4 text-left font-semibold text-gray-700">
                          Plano
                        </th>
                        <th className="px-6 py-4 text-left font-semibold text-gray-700">
                          Responsável
                        </th>
                        <th className="px-6 py-4 text-left font-semibold text-gray-700">
                          Status
                        </th>
                        <th className="px-6 py-4 text-left font-semibold text-gray-700">
                          Próx. Cobrança
                        </th>
                        <th className="px-6 py-4 text-center font-semibold text-gray-700">
                          Ações
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {empresas.map((empresa) => {
                        const statusColor = getStatusColor(empresa.status);
                        return (
                          <tr
                            key={empresa.id}
                            className="border-b border-gray-100 transition hover:bg-gray-50"
                          >
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-3">
                                <div
                                  className={`${empresa.cor} flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white`}
                                >
                                  {getInitials(empresa.nome)}
                                </div>
                                <div>
                                  <p className="font-semibold text-gray-900">{empresa.nome}</p>
                                  <p className="text-xs font-light text-gray-500">
                                    {empresa.cnpj} · {empresa.segmentoNome}
                                  </p>
                                </div>
                              </div>
                            </td>

                            <td className="px-6 py-4 font-medium text-gray-700">
                              <p>{empresa.plano}</p>
                              {empresa.cicloCobranca && (
                                <p className="text-xs font-light text-gray-500">
                                  {empresa.cicloCobranca === "anual" ? "Anual" : "Mensal"} ·{" "}
                                  {empresa.valor}
                                </p>
                              )}
                            </td>

                            <td className="px-6 py-4">
                              <div>
                                <p className="font-medium text-gray-900">
                                  {empresa.responsavel}
                                </p>
                                <p className="text-xs font-light text-gray-500">
                                  {empresa.email}
                                </p>
                              </div>
                            </td>

                            <td className="px-6 py-4">
                              <div className="flex items-center">
                                <span
                                  className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium ${statusColor.bg} ${statusColor.text}`}
                                >
                                  {empresa.status === "ativa" && (
                                    <CheckCircleIcon className="h-4 w-4 text-green-500" />
                                  )}
                                  {empresa.status === "inativa" && (
                                    <XCircleIcon className="h-4 w-4 text-gray-500" />
                                  )}
                                  {empresa.status === "bloqueada" && (
                                    <XCircleIcon className="h-4 w-4 text-red-500" />
                                  )}
                                  {empresa.status === "suspensa" && (
                                    <PauseCircleIcon className="h-4 w-4 text-orange-500" />
                                  )}
                                  {empresa.status === "pendente" && (
                                    <ClockIcon className="h-4 w-4 text-yellow-500" />
                                  )}
                                  <span>{getStatusLabel(empresa.status)}</span>
                                </span>
                              </div>
                            </td>

                            <td className="px-6 py-4 font-light text-gray-700">
                              {empresa.dataCobranca}
                            </td>

                            <td className="px-6 py-4">
                              <div className="flex justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleVerDetalhes(empresa.id, empresa.nome)
                                  }
                                  className="rounded-lg p-2 text-indigo-600 transition hover:bg-indigo-50"
                                  title="Detalhes, Assinatura e Usuários"
                                  aria-label={`Detalhes de ${empresa.nome}`}
                                >
                                  <EyeIcon className="h-5 w-5" />
                                </button>
                                {caps.canOperateFilaEmail && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleEnviarMensagem(empresa.id, empresa.nome)
                                    }
                                    className="rounded-lg p-2 text-blue-600 transition hover:bg-blue-50"
                                    title="Enviar cobrança"
                                    aria-label={`Enviar cobrança para ${empresa.nome}`}
                                  >
                                    <EnvelopeIcon className="h-5 w-5" />
                                  </button>
                                )}
                                {caps.canManageEmpresas && (
                                  <button
                                    type="button"
                                    onClick={() => handleEditar(empresa.id, empresa.nome)}
                                    className="rounded-lg p-2 text-gray-600 transition hover:bg-gray-100"
                                    title="Editar"
                                    aria-label={`Editar ${empresa.nome}`}
                                  >
                                    <PencilIcon className="h-5 w-5" />
                                  </button>
                                )}
                                {caps.canManageEmpresas && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeletar(empresa.id, empresa.nome)}
                                    className="rounded-lg p-2 text-red-600 transition hover:bg-red-50"
                                    title="Desativar"
                                    aria-label={`Desativar ${empresa.nome}`}
                                  >
                                    <TrashIcon className="h-5 w-5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {empresas.length === 0 && (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-6 py-8 text-center text-sm text-gray-500"
                          >
                            Nenhuma empresa encontrada.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Paginação Server-Side */}
              <div className="mt-3 flex flex-col items-start justify-between gap-3 py-4 sm:flex-row sm:items-center">
                <p className="text-sm font-light text-gray-600">
                  Página {currentPage} de {empresasTotalPages} · {empresas.length} de{" "}
                  {empresasTotal} empresa(s).
                </p>
                <div className="flex gap-3">
                  <button
                    type="button"
                    aria-label="Página anterior de empresas"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="rounded-lg border border-gray-300 px-4 py-2 font-medium text-black transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Anterior
                  </button>
                  <button
                    type="button"
                    aria-label="Próxima página de empresas"
                    onClick={() =>
                      setCurrentPage((p) => Math.min(empresasTotalPages, p + 1))
                    }
                    disabled={currentPage >= empresasTotalPages}
                    className="rounded-lg border border-gray-300 px-4 py-2 font-medium text-black transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Próximo
                  </button>
                </div>
              </div>
            </div>
          )}

          {selectedCard === 1 && (
            <div className="p-2 sm:p-6">
              <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="relative w-full max-w-sm">
                    <input
                      type="text"
                      placeholder="Filtrar página atual por empresa, CNPJ ou número..."
                      value={searchTermFinanceiro}
                      onChange={(e) => setSearchTermFinanceiro(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 py-2 pl-10 pr-4 text-sm text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <svg
                      className="absolute left-3 top-2.5 h-5 w-5 text-gray-400"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                      />
                    </svg>
                  </div>
                  <select
                    aria-label="Filtrar faturas por status"
                    value={faturaStatusFilter}
                    onChange={(e) => {
                      setFaturaStatusFilter(e.target.value);
                      setFaturasPage(1);
                    }}
                    className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {STATUS_FATURA_OPTIONS.map((opt) => (
                      <option key={opt.id || "all"} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {caps.canOperateFinanceiro && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleAbrirEmitirFatura}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#009699] px-3 py-2 text-xs font-semibold text-white hover:bg-blue-600 disabled:opacity-50"
                    >
                      <PlusIcon className="h-4 w-4" />
                      Emitir Fatura
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleReconciliarPagamentos}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                    >
                      <ArrowPathIcon className="h-4 w-4" />
                      Reconciliar Pagamentos
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleExecutarRotinaFinanceira}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                    >
                      Executar Rotina Diária
                    </button>
                  </div>
                )}
              </div>

              {/* Tabela de Faturas Reais */}
              <div className="overflow-hidden rounded-lg border border-gray-200 bg-white font-bold">
                <div
                  className="max-h-72 overflow-x-auto overflow-y-auto"
                  style={{ scrollbarGutter: "stable" }}
                >
                  <table className="w-full min-w-[760px]">
                    <thead className="sticky top-0 z-10 border-b border-gray-200 bg-gray-50 font-medium">
                      <tr>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-800">
                          Empresa
                        </th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-800">
                          Fatura / Plano
                        </th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-800">
                          Valor
                        </th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-800">
                          Vencimento
                        </th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-800">
                          Status
                        </th>
                        <th className="px-4 py-3 text-center text-sm font-semibold text-gray-800">
                          Ações
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {faturasVisiveis.map((fatura) => {
                        const codigo = (fatura.status_fatura?.codigo || "aberta").toLowerCase();
                        const statusColor = getStatusColor(codigo);
                        const podeCancelar = codigo === "aberta" || codigo === "vencida";
                        return (
                          <tr
                            key={fatura.id}
                            className="border-b border-gray-200 transition hover:bg-gray-50"
                          >
                            <td className="px-4 py-4">
                              <div>
                                <p className="font-medium text-gray-900">
                                  {fatura.empresa?.razao_social || fatura.empresa_id}
                                </p>
                                <p className="text-xs font-normal text-gray-500">
                                  {fatura.empresa?.cnpj || "—"}
                                </p>
                              </div>
                            </td>
                            <td className="px-4 py-4 text-sm font-normal text-gray-700">
                              <p className="font-medium text-gray-800">
                                {fatura.numero_fatura}
                              </p>
                              <p className="text-xs text-gray-500">
                                {fatura.assinatura?.plano?.nome || "Assinatura"}
                              </p>
                            </td>
                            <td className="px-4 py-4 text-sm font-semibold text-gray-900">
                              {formatCurrency(Number(fatura.valor_total || 0))}
                            </td>
                            <td className="px-4 py-4 text-sm font-normal text-gray-700">
                              {formatDateBR(fatura.data_vencimento)}
                            </td>
                            <td className="px-4 py-4">
                              <div className="flex items-center">
                                <span
                                  className={`inline-flex items-center gap-2 rounded-full px-2 py-1 text-sm font-medium ${statusColor.bg} ${statusColor.text}`}
                                >
                                  <span>{mapStatusFaturaLabel(codigo)}</span>
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-4">
                              <div className="flex justify-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleVerDetalheFatura(
                                      fatura.id,
                                      fatura.numero_fatura || fatura.id,
                                    )
                                  }
                                  title="Ver detalhes da fatura"
                                  aria-label={`Detalhes da fatura ${fatura.numero_fatura}`}
                                  className="rounded-lg p-2 text-indigo-600 transition hover:bg-indigo-50"
                                >
                                  <EyeIcon className="h-5 w-5" />
                                </button>
                                {caps.canOperateFilaEmail && fatura.empresa_id && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleEnviarMensagem(
                                        fatura.empresa_id,
                                        fatura.empresa?.razao_social || fatura.empresa_id,
                                      )
                                    }
                                    title="Enviar cobrança"
                                    className="rounded-lg p-2 text-blue-600 transition hover:bg-blue-50"
                                  >
                                    <EnvelopeIcon className="h-5 w-5" />
                                  </button>
                                )}
                                {podeCancelar && caps.canOperateFinanceiro && (
                                  <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() => handleCancelarFatura(fatura.id)}
                                    title="Cancelar fatura"
                                    className="rounded-lg p-2 text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                                  >
                                    <XCircleIcon className="h-5 w-5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {faturasVisiveis.length === 0 && (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-4 py-8 text-center text-sm font-normal text-gray-500"
                          >
                            Nenhuma fatura encontrada no Backend V2.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Paginação Faturas Server-Side */}
              <div className="mt-4 flex flex-col items-start justify-between gap-3 py-3 sm:flex-row sm:items-center">
                <p className="text-sm text-gray-600">
                  Página {faturasPage} de {faturasTotalPages} ({faturasTotal} fatura(s))
                </p>
                <div className="flex gap-3">
                  <button
                    type="button"
                    aria-label="Página anterior de faturas"
                    onClick={() => setFaturasPage((p) => Math.max(1, p - 1))}
                    disabled={faturasPage === 1}
                    className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Anterior
                  </button>
                  <button
                    type="button"
                    aria-label="Próxima página de faturas"
                    onClick={() =>
                      setFaturasPage((p) => Math.min(faturasTotalPages, p + 1))
                    }
                    disabled={faturasPage >= faturasTotalPages}
                    className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Próximo
                  </button>
                </div>
              </div>

              {/* Pagamentos recentes reais */}
              <div className="mt-4 border-t border-gray-200 pt-5">
                <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <h3 className="text-sm font-semibold text-gray-800">
                    Pagamentos Recentes ({pagamentosTotal})
                  </h3>
                  <select
                    aria-label="Filtrar pagamentos por status"
                    value={pagamentoStatusFilter}
                    onChange={(e) => {
                      setPagamentoStatusFilter(e.target.value);
                      setPagamentosPage(1);
                    }}
                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="todos">Status: Todos</option>
                    <option value="pendente">Pendente</option>
                    <option value="processando">Processando</option>
                    <option value="aprovado">Aprovado</option>
                    <option value="recusado">Recusado</option>
                    <option value="cancelado">Cancelado</option>
                    <option value="expirado">Expirado</option>
                    <option value="estornado">Estornado</option>
                  </select>
                </div>
                <div className="overflow-x-auto rounded-lg border border-gray-200">
                  <table className="w-full min-w-[680px] text-sm">
                    <thead className="border-b border-gray-200 bg-gray-50">
                      <tr>
                        <th className="px-4 py-2.5 text-left font-semibold text-gray-700">
                          Empresa
                        </th>
                        <th className="px-4 py-2.5 text-left font-semibold text-gray-700">
                          Forma / Transação
                        </th>
                        <th className="px-4 py-2.5 text-left font-semibold text-gray-700">
                          Valor
                        </th>
                        <th className="px-4 py-2.5 text-left font-semibold text-gray-700">
                          Status
                        </th>
                        <th className="px-4 py-2.5 text-center font-semibold text-gray-700">
                          Ação
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagamentos.map((pg) => {
                        const pgStatusCode = (
                          pg.status_pagamento?.codigo || ""
                        ).toLowerCase();
                        const podeEstornar =
                          pgStatusCode === "aprovado" || pgStatusCode === "pago";
                        return (
                          <tr key={pg.id} className="border-b border-gray-100">
                            <td className="px-4 py-2.5 text-gray-800">
                              {pg.empresa?.razao_social || pg.empresa_id}
                            </td>
                            <td className="px-4 py-2.5 text-gray-600">
                              {pg.forma_pagamento?.nome || "—"} ·{" "}
                              {pg.fatura?.numero_fatura || pg.payment_id || "—"}
                            </td>
                            <td className="px-4 py-2.5 font-medium text-gray-900">
                              {formatCurrency(Number(pg.valor_pago ?? pg.valor ?? 0))}
                            </td>
                            <td className="px-4 py-2.5 text-gray-700">
                              {pg.status_pagamento?.nome || pgStatusCode || "—"}
                            </td>
                            <td className="px-4 py-2.5 text-center">
                              {podeEstornar && caps.canOperateFinanceiro ? (
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => handleEstornarPagamento(pg.id)}
                                  className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                                >
                                  Estornar
                                </button>
                              ) : (
                                <span className="text-xs text-gray-400">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {pagamentos.length === 0 && (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-4 py-6 text-center text-xs text-gray-500"
                          >
                            Nenhum pagamento registrado.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="mt-3 flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
                  <p className="text-xs text-gray-600">
                    Página {pagamentosPage} de {pagamentosTotalPages} ({pagamentosTotal}{" "}
                    pagamento(s))
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      aria-label="Página anterior de pagamentos"
                      onClick={() => setPagamentosPage((p) => Math.max(1, p - 1))}
                      disabled={pagamentosPage === 1}
                      className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Anterior
                    </button>
                    <button
                      type="button"
                      aria-label="Próxima página de pagamentos"
                      onClick={() =>
                        setPagamentosPage((p) => Math.min(pagamentosTotalPages, p + 1))
                      }
                      disabled={pagamentosPage >= pagamentosTotalPages}
                      className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Próximo
                    </button>
                  </div>
                </div>
              </div>

              {/* Pedidos de Checkout */}
              <div className="mt-6 border-t border-gray-200 pt-5">
                <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <h3 className="text-sm font-semibold text-gray-800">
                    Pedidos de Checkout ({pedidosTotal})
                  </h3>
                  <select
                    aria-label="Filtrar pedidos por status"
                    value={pedidoStatusFilter}
                    onChange={(e) => {
                      setPedidoStatusFilter(e.target.value);
                      setPedidosPage(1);
                    }}
                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="todos">Status: Todos</option>
                    <option value="pendente">Pendente</option>
                    <option value="pago">Pago</option>
                    <option value="cancelado">Cancelado</option>
                    <option value="expirado">Expirado</option>
                  </select>
                </div>
                {pedidosError && (
                  <p className="mb-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {pedidosError}
                  </p>
                )}
                <div className="overflow-x-auto rounded-lg border border-gray-200">
                  <table className="w-full min-w-[700px] text-sm">
                    <thead className="border-b border-gray-200 bg-gray-50">
                      <tr>
                        <th className="px-4 py-2.5 text-left font-semibold text-gray-700">
                          Sessão / Cliente
                        </th>
                        <th className="px-4 py-2.5 text-left font-semibold text-gray-700">
                          Plano / Segmento
                        </th>
                        <th className="px-4 py-2.5 text-left font-semibold text-gray-700">
                          Valor
                        </th>
                        <th className="px-4 py-2.5 text-left font-semibold text-gray-700">
                          Status
                        </th>
                        <th className="px-4 py-2.5 text-left font-semibold text-gray-700">
                          Criado em
                        </th>
                        <th className="px-4 py-2.5 text-center font-semibold text-gray-700">
                          Ação
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {pedidos.map((ped) => {
                        const pedStatus = (ped.status || "").toLowerCase();
                        return (
                          <tr key={ped.id} className="border-b border-gray-100">
                            <td className="px-4 py-2.5">
                              <p className="font-mono text-xs text-gray-800">
                                {ped.checkout_session_id}
                              </p>
                              <p className="text-xs text-gray-500">
                                {ped.empresa?.razao_social ||
                                  ped.cliente_nome ||
                                  ped.cliente_email ||
                                  "—"}
                              </p>
                            </td>
                            <td className="px-4 py-2.5 text-xs text-gray-700">
                              <p className="font-medium text-gray-800">
                                {ped.plano?.nome || ped.plano_id}
                              </p>
                              <p className="text-gray-500">
                                {ped.segmento?.nome || "—"} ·{" "}
                                {ped.ciclo_cobranca === "anual" ? "Anual" : "Mensal"}
                              </p>
                            </td>
                            <td className="px-4 py-2.5 font-medium text-gray-900">
                              {formatCurrency(Number(ped.valor_calculado || 0))}
                            </td>
                            <td className="px-4 py-2.5 text-xs font-medium text-gray-700">
                              {mapPedidoStatusLabel(ped.status)}
                            </td>
                            <td className="px-4 py-2.5 text-xs text-gray-600">
                              {formatDateBR(ped.created_at)}
                            </td>
                            <td className="px-4 py-2.5 text-center">
                              {pedStatus === "pendente" && caps.canOperateFinanceiro ? (
                                <button
                                  type="button"
                                  disabled={submitting}
                                  aria-label={`Cancelar pedido ${ped.checkout_session_id}`}
                                  onClick={() =>
                                    handleCancelarPedidoAdmin(ped.checkout_session_id)
                                  }
                                  className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                                >
                                  Cancelar
                                </button>
                              ) : (
                                <span className="text-xs text-gray-400">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {pedidos.length === 0 && (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-4 py-6 text-center text-xs text-gray-500"
                          >
                            Nenhum pedido de checkout encontrado.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="mt-3 flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
                  <p className="text-xs text-gray-600">
                    Página {pedidosPage} de {pedidosTotalPages} ({pedidosTotal} pedido(s))
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      aria-label="Página anterior de pedidos"
                      onClick={() => setPedidosPage((p) => Math.max(1, p - 1))}
                      disabled={pedidosPage === 1}
                      className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Anterior
                    </button>
                    <button
                      type="button"
                      aria-label="Próxima página de pedidos"
                      onClick={() =>
                        setPedidosPage((p) => Math.min(pedidosTotalPages, p + 1))
                      }
                      disabled={pedidosPage >= pedidosTotalPages}
                      className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Próximo
                    </button>
                  </div>
                </div>
              </div>

              {/* Fila de E-mails */}
              <div className="mt-6 border-t border-gray-200 pt-5">
                <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <h3 className="text-sm font-semibold text-gray-800">
                    Fila de E-mails ({mailTotal})
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Filtrar fila de e-mails por status"
                      value={mailStatusFilter}
                      onChange={(e) => {
                        setMailStatusFilter(e.target.value);
                        setMailPage(1);
                      }}
                      className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="todos">Status: Todos</option>
                      <option value="PENDING">Pendente</option>
                      <option value="PROCESSING">Processando</option>
                      <option value="SENT">Enviado</option>
                      <option value="FAILED">Falhou</option>
                      <option value="DEAD_LETTER">Dead Letter</option>
                    </select>
                    {caps.canOperateFilaEmail && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleProcessarFilaEmail}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                      >
                        <ArrowPathIcon className="h-3.5 w-3.5" />
                        Processar Fila
                      </button>
                    )}
                  </div>
                </div>
                {mailError && (
                  <p className="mb-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {mailError}
                  </p>
                )}
                <div className="overflow-x-auto rounded-lg border border-gray-200">
                  <table className="w-full min-w-[700px] text-sm">
                    <thead className="border-b border-gray-200 bg-gray-50">
                      <tr>
                        <th className="px-4 py-2.5 text-left font-semibold text-gray-700">
                          Destinatário / Assunto
                        </th>
                        <th className="px-4 py-2.5 text-left font-semibold text-gray-700">
                          Tipo
                        </th>
                        <th className="px-4 py-2.5 text-left font-semibold text-gray-700">
                          Tentativas
                        </th>
                        <th className="px-4 py-2.5 text-left font-semibold text-gray-700">
                          Status
                        </th>
                        <th className="px-4 py-2.5 text-left font-semibold text-gray-700">
                          Data
                        </th>
                        <th className="px-4 py-2.5 text-center font-semibold text-gray-700">
                          Ação
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {mailQueue.map((job) => {
                        const jobStatus = (job.status || "").toUpperCase();
                        const podeReenviar =
                          jobStatus === "FAILED" || jobStatus === "DEAD_LETTER";
                        return (
                          <tr key={job.id} className="border-b border-gray-100">
                            <td className="px-4 py-2.5">
                              <p className="font-medium text-gray-900">
                                {job.destinatario}
                              </p>
                              <p className="text-xs text-gray-500">{job.assunto}</p>
                            </td>
                            <td className="px-4 py-2.5 text-xs text-gray-700">
                              {job.tipo}
                            </td>
                            <td className="px-4 py-2.5 text-xs text-gray-700">
                              {job.tentativas}/{job.max_tentativas}
                            </td>
                            <td className="px-4 py-2.5 text-xs">
                              <span className="font-medium text-gray-800">
                                {mapFilaEmailStatusLabel(job.status)}
                              </span>
                              {job.ultimo_erro && (
                                <p className="mt-0.5 max-w-[220px] truncate text-[11px] text-red-600">
                                  {job.ultimo_erro}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-xs text-gray-600">
                              {formatDateBR(job.sent_at || job.created_at)}
                            </td>
                            <td className="px-4 py-2.5 text-center">
                              {podeReenviar && caps.canOperateFilaEmail ? (
                                <button
                                  type="button"
                                  disabled={submitting}
                                  aria-label={`Reenviar e-mail ${job.id}`}
                                  onClick={() => handleReenviarEmailJob(job.id)}
                                  className="rounded-md bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                                >
                                  Reenviar
                                </button>
                              ) : (
                                <span className="text-xs text-gray-400">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {mailQueue.length === 0 && (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-4 py-6 text-center text-xs text-gray-500"
                          >
                            Nenhum item na fila de e-mails.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="mt-3 flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
                  <p className="text-xs text-gray-600">
                    Página {mailPage} de {mailTotalPages} ({mailTotal} e-mail(s))
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      aria-label="Página anterior da fila de e-mails"
                      onClick={() => setMailPage((p) => Math.max(1, p - 1))}
                      disabled={mailPage === 1}
                      className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Anterior
                    </button>
                    <button
                      type="button"
                      aria-label="Próxima página da fila de e-mails"
                      onClick={() => setMailPage((p) => Math.min(mailTotalPages, p + 1))}
                      disabled={mailPage >= mailTotalPages}
                      className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Próximo
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal de Detalhes / Assinatura / Módulos / Usuários */}
        {modalType === "detalhes" && modalData && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 px-3 py-4 sm:px-4">
            <div className="relative z-10 max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6">
              <div className="mb-4 flex items-center justify-between border-b pb-3">
                <div>
                  <h3 className="text-xl font-bold text-[#1E40AF]">
                    Detalhes da Empresa — {modalData.empresaNome}
                  </h3>
                  <p className="text-xs text-gray-500">
                    Assinaturas, licenças, módulos efetivos e usuários vinculados
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  className="text-gray-500 hover:text-black"
                  aria-label="Fechar"
                >
                  <XMarkIcon className="h-6 w-6" />
                </button>
              </div>

              {modalError && (
                <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {modalError}
                </div>
              )}

              {detalhesLoading ? (
                <p className="py-8 text-center text-sm text-gray-500">
                  Carregando dados detalhados no Backend V2...
                </p>
              ) : (
                <div className="space-y-5 text-sm text-black">
                  {/* Resumo e Segmento Imutável */}
                  {detalhesEmpresa && (
                    <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                          <span className="text-xs text-gray-500">Segmento (imutável)</span>
                          <p className="font-semibold text-gray-900">
                            {detalhesEmpresa.segmento_nome} ({detalhesEmpresa.segmento_codigo})
                          </p>
                        </div>
                        <div>
                          <span className="text-xs text-gray-500">Status / Licença</span>
                          <p className="font-semibold text-gray-900">
                            {mapStatusEmpresaLabel(detalhesEmpresa.status_empresa_codigo)} ·{" "}
                            {detalhesEmpresa.licenca_codigo || "Sem licença"}
                          </p>
                        </div>
                        <div>
                          <span className="text-xs text-gray-500">Responsável</span>
                          <p className="font-semibold text-gray-900">
                            {detalhesEmpresa.responsavel_nome}
                          </p>
                          <p className="text-xs text-gray-500">
                            {detalhesEmpresa.responsavel_cpf}
                          </p>
                        </div>
                      </div>

                      {caps.canOperateFinanceiro &&
                        detalhesEmpresa.status_empresa_codigo !== "inativa" && (
                        <div className="mt-3 flex justify-end">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleReprocessarAtivacao(detalhesEmpresa.id)}
                            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                          >
                            Reprocessar Ativação (Gateway/RPC)
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Módulos Efetivos */}
                  <div>
                    <h4 className="mb-2 font-semibold text-gray-800">
                      Módulos Efetivos ({detalhesEmpresa?.modulos?.length || 0})
                    </h4>
                    {detalhesEmpresa?.modulos && detalhesEmpresa.modulos.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {detalhesEmpresa.modulos.map((mod) => (
                          <span
                            key={`${mod.assinatura_id}-${mod.modulo_id}`}
                            className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-800"
                          >
                            {mod.modulo_nome} ({mod.origem})
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-gray-500">
                        Nenhum módulo efetivo ativo vinculado.
                      </p>
                    )}
                  </div>

                  {/* Assinaturas e Licenças */}
                  <div>
                    <h4 className="mb-2 font-semibold text-gray-800">
                      Assinaturas e Licenças
                    </h4>
                    {detalhesAssinaturas?.assinaturas?.length ? (
                      <div className="space-y-2">
                        {detalhesAssinaturas.assinaturas.map((ass) => {
                          const stCode = (ass.status_assinatura?.codigo || "").toLowerCase();
                          const vigente = ["trial", "ativa", "inadimplente"].includes(stCode);
                          const podeCancelar = stCode !== "cancelada" && stCode !== "expirada";
                          return (
                            <div
                              key={ass.id}
                              className="flex flex-col gap-2 rounded-lg border border-gray-200 p-3 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div>
                                <p className="font-semibold text-gray-900">
                                  {ass.plano?.nome || "Plano"} ·{" "}
                                  {ass.ciclo_cobranca === "anual" ? "Anual" : "Mensal"} (
                                  {formatCurrency(Number(ass.valor_contratado || 0))})
                                </p>
                                <p className="text-xs text-gray-500">
                                  Status: {ass.status_assinatura?.nome || stCode} · Próx.
                                  cobrança: {formatDateBR(ass.proxima_cobranca)}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                {caps.canManageAssinaturas &&
                                  vigente &&
                                  modulosCatalogo.length > 0 && (
                                  <>
                                    <select
                                      aria-label="Selecionar módulo para conceder"
                                      value={moduloSelecionadoConceder}
                                      onChange={(e) =>
                                        setModuloSelecionadoConceder(e.target.value)
                                      }
                                      className="rounded-md border border-gray-300 px-2 py-1 text-xs"
                                    >
                                      <option value="">Selecionar módulo...</option>
                                      {modulosCatalogo.map((m) => (
                                        <option key={m.id} value={m.id}>
                                          {m.nome}
                                        </option>
                                      ))}
                                    </select>
                                    <button
                                      type="button"
                                      disabled={submitting || !moduloSelecionadoConceder}
                                      onClick={() => handleConcederModuloAssinatura(ass.id)}
                                      className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                    >
                                      Conceder Módulo
                                    </button>
                                  </>
                                )}
                                {caps.canManageAssinaturas && podeCancelar && (
                                  <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() => handleCancelarAssinaturaAdmin(ass.id)}
                                    className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                                  >
                                    Cancelar Assinatura
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-gray-500">Nenhuma assinatura encontrada.</p>
                    )}

                    {/* Lista completa de Licenças Emitidas */}
                    <div className="mt-3">
                      <h5 className="mb-1.5 text-xs font-semibold text-gray-700">
                        Licenças Emitidas ({detalhesAssinaturas?.licencas?.length || 0})
                      </h5>
                      {detalhesAssinaturas?.licencas?.length ? (
                        <div className="overflow-x-auto rounded-lg border border-gray-200">
                          <table className="w-full text-xs">
                            <thead className="bg-gray-50">
                              <tr>
                                <th className="px-3 py-2 text-left font-semibold text-gray-700">
                                  Chave da Licença
                                </th>
                                <th className="px-3 py-2 text-left font-semibold text-gray-700">
                                  Status
                                </th>
                                <th className="px-3 py-2 text-left font-semibold text-gray-700">
                                  Emissão
                                </th>
                                <th className="px-3 py-2 text-left font-semibold text-gray-700">
                                  Expiração
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {detalhesAssinaturas.licencas.map((lic) => (
                                <tr key={lic.id} className="border-t border-gray-100">
                                  <td className="px-3 py-2 font-mono text-gray-900">
                                    {lic.chave_licenca}
                                  </td>
                                  <td className="px-3 py-2">
                                    <span
                                      className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                        lic.status_licenca?.valida
                                          ? "bg-green-50 text-green-700"
                                          : "bg-gray-100 text-gray-700"
                                      }`}
                                    >
                                      {lic.status_licenca?.nome ||
                                        lic.status_licenca?.codigo ||
                                        "—"}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2 text-gray-600">
                                    {formatDateBR(lic.data_emissao)}
                                  </td>
                                  <td className="px-3 py-2 text-gray-600">
                                    {formatDateBR(lic.data_expiracao)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="text-xs text-gray-500">
                          Nenhuma licença emitida para esta empresa.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Usuários isolados da empresa */}
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <h4 className="font-semibold text-gray-800">
                        Usuários da Empresa ({detalhesUsuarios.length})
                      </h4>
                    </div>
                    <p className="mb-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
                      Gestão global de criação/edição de perfis e permissões (
                      <code>perfil</code> / <code>opcao_sistema</code>) é restrita ao
                      contexto da própria empresa no Backend V2.
                    </p>
                    {detalhesUsuarios.length > 0 ? (
                      <div className="overflow-x-auto rounded-lg border border-gray-200">
                        <table className="w-full text-xs">
                          <thead className="bg-gray-50">
                            <tr>
                              <th className="px-3 py-2 text-left font-semibold text-gray-700">
                                Usuário
                              </th>
                              <th className="px-3 py-2 text-left font-semibold text-gray-700">
                                Perfil
                              </th>
                              <th className="px-3 py-2 text-left font-semibold text-gray-700">
                                Status / Senha
                              </th>
                              <th className="px-3 py-2 text-center font-semibold text-gray-700">
                                Acesso
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {detalhesUsuarios.map((usr) => (
                              <tr key={usr.id} className="border-t border-gray-100">
                                <td className="px-3 py-2">
                                  <p className="font-medium text-gray-900">{usr.nome}</p>
                                  <p className="text-gray-500">{usr.email}</p>
                                </td>
                                <td className="px-3 py-2 text-gray-700">
                                  {usr.perfil?.nome || usr.perfil?.codigo || "—"}
                                </td>
                                <td className="px-3 py-2 text-gray-700">
                                  {usr.status_usuario?.nome || "—"} ({usr.status_senha})
                                </td>
                                <td className="px-3 py-2 text-center">
                                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                                    {caps.canReenviarAcesso && (
                                      <button
                                        type="button"
                                        disabled={submitting}
                                        onClick={() => handleReenviarAcesso(usr.id)}
                                        className="rounded-md bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                                      >
                                        Reenviar 1º Acesso
                                      </button>
                                    )}
                                    {caps.canRegularizarAcessoEmergencial && (
                                      <button
                                        type="button"
                                        disabled={submitting}
                                        aria-label={`Regularizar acesso de ${usr.nome}`}
                                        onClick={() => handleAbrirRegularizar(usr)}
                                        className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                                      >
                                        Regularizar
                                      </button>
                                    )}
                                    {!caps.canReenviarAcesso &&
                                      !caps.canRegularizarAcessoEmergencial && (
                                        <span className="text-gray-400">Somente leitura</span>
                                      )}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-xs text-gray-500">
                        Nenhum usuário cadastrado nesta empresa.
                      </p>
                    )}

                    {/* Painel inline de Regularização Emergencial (Superadmin) */}
                    {caps.canRegularizarAcessoEmergencial && usuarioRegularizar && (
                      <div className="mt-3 space-y-3 rounded-lg border border-amber-300 bg-amber-50/70 p-4 text-xs">
                        <div className="flex items-center justify-between">
                          <h5 className="font-semibold text-amber-900">
                            Regularizar Acesso — {usuarioRegularizar.nome} (
                            {usuarioRegularizar.email})
                          </h5>
                          <button
                            type="button"
                            onClick={() => setUsuarioRegularizar(null)}
                            className="text-amber-800 hover:underline"
                          >
                            Cancelar
                          </button>
                        </div>

                        <div>
                          <label className="mb-1 block font-semibold text-gray-700">
                            Ação administrativa auditada *
                          </label>
                          <select
                            aria-label="Ação de regularização"
                            value={regularizarAcao}
                            onChange={(e) =>
                              setRegularizarAcao(
                                e.target.value as RegularizacaoAdminAcaoV2,
                              )
                            }
                            className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900"
                          >
                            <option value="AUTORIZAR_NOVA_DEFINICAO_SENHA">
                              Autorizar nova definição de senha (1º acesso)
                            </option>
                            <option value="REDEFINIR_SENHA_EMERGENCIAL">
                              Redefinir senha emergencial temporária
                            </option>
                            <option value="ENCERRAR_VIGILANCIA_AUDITADA">
                              Encerrar vigilância auditada de token
                            </option>
                          </select>
                        </div>

                        {regularizarAcao === "REDEFINIR_SENHA_EMERGENCIAL" && (
                          <div>
                            <label className="mb-1 block font-semibold text-gray-700">
                              Senha emergencial (mín. 8 chars, maiúscula, minúscula, número
                              e símbolo) *
                            </label>
                            <input
                              type="password"
                              autoComplete="new-password"
                              aria-label="Senha emergencial"
                              value={regularizarSenhaEmergencial}
                              onChange={(e) =>
                                setRegularizarSenhaEmergencial(e.target.value)
                              }
                              className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900"
                            />
                          </div>
                        )}

                        {regularizarAcao === "ENCERRAR_VIGILANCIA_AUDITADA" && (
                          <div>
                            <label className="mb-1 block font-semibold text-gray-700">
                              ID do Token em vigilância (UUID) *
                            </label>
                            <input
                              type="text"
                              aria-label="ID do token de vigilância"
                              placeholder="00000000-0000-4000-8000-000000000000"
                              value={regularizarTokenId}
                              onChange={(e) => setRegularizarTokenId(e.target.value)}
                              className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-xs text-gray-900"
                            />
                          </div>
                        )}

                        <div>
                          <label className="mb-1 block font-semibold text-gray-700">
                            Motivo da regularização (mínimo 15 caracteres) *
                          </label>
                          <textarea
                            rows={2}
                            aria-label="Motivo da regularização"
                            placeholder="Descreva o motivo auditável desta ação administrativa..."
                            value={regularizarMotivo}
                            onChange={(e) => setRegularizarMotivo(e.target.value)}
                            className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900"
                          />
                        </div>

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setUsuarioRegularizar(null)}
                            className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                          >
                            Fechar
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={handleConfirmarRegularizar}
                            className="rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                          >
                            {submitting ? "Aplicando..." : "Confirmar Regularização"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-6 flex justify-end border-t pt-4">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-lg border border-gray-300 px-5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal de Mensagem / Cobrança */}
        {modalType === "mensagem" && modalData && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-3 py-4 sm:px-4">
            <div
              className="absolute inset-0 bg-black/50"
              onClick={closeModal}
              aria-hidden="true"
            />
            <div className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6">
              <div className="mb-5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-100">
                    <EnvelopeIcon className="h-5 w-5 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-black">
                      Enviar notificação de cobrança
                    </h3>
                    <p className="text-sm text-gray-600">
                      Para <span className="font-semibold text-black">{modalData.empresaNome}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  className="text-gray-500 hover:text-black"
                  aria-label="Fechar"
                >
                  <XMarkIcon className="h-6 w-6" />
                </button>
              </div>

              {modalError && (
                <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {modalError}
                </div>
              )}

              <div className="space-y-4">
                <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800">
                  O Backend V2 dispara o modelo padronizado de aviso de cobrança de fatura via{" "}
                  <code>POST /api/mail/enviar-cobranca</code> (envio de assunto/mensagem livre
                  arbitrária não está disponível nesta versão da API).
                </div>
              </div>

              <div className="mt-6 flex flex-col-reverse justify-end gap-3 border-t pt-4 sm:flex-row">
                <button
                  type="button"
                  onClick={closeModal}
                  className="w-full rounded-lg border border-gray-300 px-5 py-2 font-medium text-gray-700 transition hover:bg-gray-50 sm:w-auto"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={confirmarEnvioMensagem}
                  disabled={submitting}
                  className="w-full rounded-lg bg-blue-600 px-5 py-2 font-medium text-white transition hover:bg-blue-700 disabled:opacity-50 sm:w-auto"
                >
                  {submitting ? "Enviando..." : "Enviar Cobrança"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal de Editar (PATCH /api/empresas/:id) */}
        {modalType === "editar" && modalData && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 px-3 py-4 sm:px-4">
            <div className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-4 shadow-xl sm:p-8">
              <div className="mb-4 flex items-center justify-between border-b pb-3">
                <h3 className="text-xl font-bold text-[#1E40AF]">Editar Empresa</h3>
                <button
                  type="button"
                  onClick={closeModal}
                  className="text-gray-500 hover:text-black"
                  aria-label="Fechar"
                >
                  <XMarkIcon className="h-6 w-6" />
                </button>
              </div>

              {modalError && (
                <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {modalError}
                </div>
              )}

              <div className="max-h-[70vh] space-y-6 overflow-y-auto pr-0 font-medium text-black sm:pr-4">
                <div>
                  <h4 className="mb-4 text-lg font-semibold text-gray-800">
                    Dados da empresa
                  </h4>
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Razão Social
                        </label>
                        <input
                          type="text"
                          value={editForm.nome}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, nome: e.target.value }))
                          }
                          className="w-full rounded-lg border border-gray-300 p-3 text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Nome Fantasia
                        </label>
                        <input
                          type="text"
                          value={editForm.nomeFantasia}
                          onChange={(e) =>
                            setEditForm((prev) => ({
                              ...prev,
                              nomeFantasia: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-gray-300 p-3 text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          CNPJ
                        </label>
                        <input
                          type="text"
                          value={editForm.cnpj}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, cnpj: e.target.value }))
                          }
                          className="w-full rounded-lg border border-gray-300 p-3 text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Segmento (imutável)
                        </label>
                        <input
                          type="text"
                          readOnly
                          disabled
                          value={editForm.segmentoNome}
                          className="w-full cursor-not-allowed rounded-lg border border-gray-200 bg-gray-100 p-3 text-gray-600"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Plano / Ciclo (somente leitura)
                        </label>
                        <input
                          type="text"
                          readOnly
                          disabled
                          value={`${editForm.planoNome} (${editForm.cicloLabel})`}
                          className="w-full cursor-not-allowed rounded-lg border border-gray-200 bg-gray-100 p-3 text-gray-600"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="mb-4 text-lg font-semibold text-gray-800">
                    Localização &amp; Endereço
                  </h4>
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          CEP (ViaCEP)
                        </label>
                        <input
                          type="text"
                          value={editForm.cep}
                          onChange={(e) => handleCepChange(e.target.value, true)}
                          placeholder="00000-000"
                          maxLength={9}
                          className="w-full rounded-lg border border-gray-300 p-3 text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Rua / Logradouro
                        </label>
                        <input
                          type="text"
                          value={editForm.rua}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, rua: e.target.value }))
                          }
                          className="w-full rounded-lg border border-gray-300 p-3 text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Número
                        </label>
                        <input
                          type="text"
                          value={editForm.numero}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, numero: e.target.value }))
                          }
                          className="w-full rounded-lg border border-gray-300 p-3 text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Complemento
                        </label>
                        <input
                          type="text"
                          value={editForm.complemento}
                          onChange={(e) =>
                            setEditForm((prev) => ({
                              ...prev,
                              complemento: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-gray-300 p-3 text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Bairro
                        </label>
                        <input
                          type="text"
                          value={editForm.bairro}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, bairro: e.target.value }))
                          }
                          className="w-full rounded-lg border border-gray-300 p-3 text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Cidade
                        </label>
                        <input
                          type="text"
                          value={editForm.cidade}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, cidade: e.target.value }))
                          }
                          className="w-full rounded-lg border border-gray-300 p-3 text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          UF / Estado
                        </label>
                        <select
                          value={editForm.uf}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, uf: e.target.value }))
                          }
                          className="w-full rounded-lg border border-gray-300 p-3 text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                        >
                          {ESTADOS_BRASIL.map((est) => (
                            <option key={est.sigla} value={est.sigla}>
                              {est.nome}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="mb-4 text-lg font-semibold text-gray-800">
                    Contato e Status
                  </h4>
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Responsável
                        </label>
                        <input
                          type="text"
                          value={editForm.responsavel}
                          onChange={(e) =>
                            setEditForm((prev) => ({
                              ...prev,
                              responsavel: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-gray-300 p-3 text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          CPF do Responsável
                        </label>
                        <input
                          type="text"
                          value={editForm.responsavelCpf}
                          onChange={(e) =>
                            setEditForm((prev) => ({
                              ...prev,
                              responsavelCpf: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-gray-300 p-3 text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          E-mail da Empresa
                        </label>
                        <input
                          type="email"
                          value={editForm.email}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, email: e.target.value }))
                          }
                          className="w-full rounded-lg border border-gray-300 p-3 text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Telefone/WhatsApp
                        </label>
                        <input
                          type="tel"
                          value={editForm.telefone}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, telefone: e.target.value }))
                          }
                          className="w-full rounded-lg border border-gray-300 p-3 text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">
                        Status (V2 — ativação manual direta bloqueada)
                      </label>
                      <select
                        aria-label="Status da empresa"
                        value={editForm.status}
                        onChange={(e) =>
                          setEditForm((prev) => ({
                            ...prev,
                            status: e.target.value as StatusEmpresaCodigoV2,
                          }))
                        }
                        className="w-full rounded-lg border border-gray-300 p-3 text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                      >
                        {(editForm.originalStatus === "ativa" ||
                          editForm.originalStatus === "pendente") && (
                          <option value={editForm.originalStatus}>
                            {mapStatusEmpresaLabel(editForm.originalStatus)} (atual — não alterado)
                          </option>
                        )}
                        <option value="suspensa">Suspensa</option>
                        <option value="bloqueada">Bloqueada</option>
                        <option value="inativa">Inativa (Desativação Lógica)</option>
                      </select>
                      <p className="mt-1 text-xs text-gray-500">
                        Ativação exige pagamento confirmado ou reprocessamento atômico na tela de
                        Detalhes.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-8 flex flex-col-reverse justify-end gap-3 border-t pt-6 sm:flex-row">
                <button
                  type="button"
                  onClick={closeModal}
                  className="w-full rounded-lg border border-gray-300 px-6 py-2 font-medium text-gray-700 transition hover:bg-gray-50 sm:w-auto"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={salvarEdicao}
                  className="w-full rounded-lg bg-blue-600 px-6 py-2 font-medium text-white transition hover:bg-blue-700 disabled:opacity-50 sm:w-auto"
                >
                  {submitting ? "Salvando..." : "Salvar Dados"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal de Nova Empresa (POST /api/auth/register — RegisterRequestV2) */}
        {modalType === "criar" && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 px-3 py-4 sm:px-4">
            <div className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-4 shadow-xl sm:p-8">
              <div className="mb-4 flex items-center justify-between border-b pb-3">
                <h3 className="text-xl font-bold text-[#1E40AF]">Cadastrar Nova Empresa</h3>
                <button
                  type="button"
                  onClick={closeModal}
                  className="text-gray-500 hover:text-black"
                  aria-label="Fechar"
                >
                  <XMarkIcon className="h-6 w-6" />
                </button>
              </div>

              {modalError && (
                <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {modalError}
                </div>
              )}

              <div className="max-h-[70vh] space-y-6 overflow-y-auto pr-0 font-medium text-black sm:pr-4">
                <div>
                  <h4 className="mb-3 text-base font-semibold text-gray-800">
                    Dados Principais
                  </h4>
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Razão Social *
                        </label>
                        <input
                          type="text"
                          value={createForm.nome}
                          onChange={(e) =>
                            setCreateForm((prev) => ({ ...prev, nome: e.target.value }))
                          }
                          placeholder="Ex: Minha Empresa LTDA"
                          className="w-full rounded-lg border border-gray-300 p-3 text-black placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Nome Fantasia
                        </label>
                        <input
                          type="text"
                          value={createForm.nomeFantasia}
                          onChange={(e) =>
                            setCreateForm((prev) => ({
                              ...prev,
                              nomeFantasia: e.target.value,
                            }))
                          }
                          placeholder="Ex: Minha Loja"
                          className="w-full rounded-lg border border-gray-300 p-3 text-black placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          CNPJ *
                        </label>
                        <input
                          type="text"
                          value={createForm.cnpj}
                          onChange={(e) =>
                            setCreateForm((prev) => ({ ...prev, cnpj: e.target.value }))
                          }
                          placeholder="00.000.000/0001-00"
                          className="w-full rounded-lg border border-gray-300 p-3 text-black placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Segmento *
                        </label>
                        <select
                          aria-label="Segmento da empresa"
                          value={createForm.segmentoCodigo}
                          onChange={(e) =>
                            setCreateForm((prev) => ({
                              ...prev,
                              segmentoCodigo: e.target.value as SegmentoCodigoV2,
                            }))
                          }
                          className="w-full rounded-lg border border-gray-300 p-3 text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                        >
                          {SEGMENTOS_OPCOES.map((seg) => (
                            <option key={seg.codigo} value={seg.codigo}>
                              {seg.nome}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Plano *
                        </label>
                        <select
                          aria-label="Plano da empresa"
                          value={createForm.planoId}
                          onChange={(e) =>
                            setCreateForm((prev) => ({ ...prev, planoId: e.target.value }))
                          }
                          className="w-full rounded-lg border border-gray-300 p-3 text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                        >
                          {planosDisponiveis.length === 0 && (
                            <option value="">Nenhum plano carregado da API</option>
                          )}
                          {planosDisponiveis.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.nome} ({formatCurrency(Number(p.preco_mensal || 0))}/mês)
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Ciclo de Cobrança *
                        </label>
                        <select
                          aria-label="Ciclo de cobrança"
                          value={createForm.cicloCobranca}
                          onChange={(e) =>
                            setCreateForm((prev) => ({
                              ...prev,
                              cicloCobranca: e.target.value as CicloCobrancaV2,
                            }))
                          }
                          className="w-full rounded-lg border border-gray-300 p-3 text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                        >
                          <option value="mensal">Mensal</option>
                          <option value="anual">Anual</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="mb-3 text-base font-semibold text-gray-800">
                    Localização &amp; Endereço
                  </h4>
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          CEP *
                        </label>
                        <input
                          type="text"
                          value={createForm.cep}
                          onChange={(e) => handleCepChange(e.target.value, false)}
                          placeholder="00000-000"
                          maxLength={9}
                          className="w-full rounded-lg border border-gray-300 p-3 text-black placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Rua / Logradouro *
                        </label>
                        <input
                          type="text"
                          value={createForm.rua}
                          onChange={(e) =>
                            setCreateForm((prev) => ({ ...prev, rua: e.target.value }))
                          }
                          placeholder="Ex: Av. Epitácio Pessoa"
                          className="w-full rounded-lg border border-gray-300 p-3 text-black placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Número *
                        </label>
                        <input
                          type="text"
                          value={createForm.numero}
                          onChange={(e) =>
                            setCreateForm((prev) => ({ ...prev, numero: e.target.value }))
                          }
                          placeholder="100"
                          className="w-full rounded-lg border border-gray-300 p-3 text-black placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Complemento
                        </label>
                        <input
                          type="text"
                          value={createForm.complemento}
                          onChange={(e) =>
                            setCreateForm((prev) => ({
                              ...prev,
                              complemento: e.target.value,
                            }))
                          }
                          placeholder="Sala 1"
                          className="w-full rounded-lg border border-gray-300 p-3 text-black placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Bairro *
                        </label>
                        <input
                          type="text"
                          value={createForm.bairro}
                          onChange={(e) =>
                            setCreateForm((prev) => ({ ...prev, bairro: e.target.value }))
                          }
                          placeholder="Ex: Tambaú"
                          className="w-full rounded-lg border border-gray-300 p-3 text-black placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Cidade *
                        </label>
                        <input
                          type="text"
                          value={createForm.cidade}
                          onChange={(e) =>
                            setCreateForm((prev) => ({ ...prev, cidade: e.target.value }))
                          }
                          placeholder="Ex: João Pessoa"
                          className="w-full rounded-lg border border-gray-300 p-3 text-black placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          UF / Estado *
                        </label>
                        <select
                          value={createForm.uf}
                          onChange={(e) =>
                            setCreateForm((prev) => ({ ...prev, uf: e.target.value }))
                          }
                          className="w-full rounded-lg border border-gray-300 p-3 text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                        >
                          {ESTADOS_BRASIL.map((est) => (
                            <option key={est.sigla} value={est.sigla}>
                              {est.nome}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="mb-3 text-base font-semibold text-gray-800">
                    Contato &amp; Acesso
                  </h4>
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Nome do Responsável *
                        </label>
                        <input
                          type="text"
                          value={createForm.responsavel}
                          onChange={(e) =>
                            setCreateForm((prev) => ({
                              ...prev,
                              responsavel: e.target.value,
                            }))
                          }
                          placeholder="Ex: Carlos Silva"
                          className="w-full rounded-lg border border-gray-300 p-3 text-black placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          CPF do Responsável *
                        </label>
                        <input
                          type="text"
                          value={createForm.responsavelCpf}
                          onChange={(e) =>
                            setCreateForm((prev) => ({
                              ...prev,
                              responsavelCpf: e.target.value,
                            }))
                          }
                          placeholder="000.000.000-00"
                          className="w-full rounded-lg border border-gray-300 p-3 text-black placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          E-mail de Acesso *
                        </label>
                        <input
                          type="email"
                          value={createForm.email}
                          onChange={(e) =>
                            setCreateForm((prev) => ({ ...prev, email: e.target.value }))
                          }
                          placeholder="contato@empresa.com"
                          className="w-full rounded-lg border border-gray-300 p-3 text-black placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Telefone / WhatsApp *
                        </label>
                        <input
                          type="tel"
                          value={createForm.telefone}
                          onChange={(e) =>
                            setCreateForm((prev) => ({
                              ...prev,
                              telefone: e.target.value,
                            }))
                          }
                          placeholder="(83) 99999-9999"
                          className="w-full rounded-lg border border-gray-300 p-3 text-black placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">
                        Senha Inicial (opcional — se vazia, envia link seguro de 1º acesso)
                      </label>
                      <input
                        type="password"
                        value={createForm.senha}
                        onChange={(e) =>
                          setCreateForm((prev) => ({ ...prev, senha: e.target.value }))
                        }
                        placeholder="Deixe em branco para gerar acesso seguro"
                        className="w-full rounded-lg border border-gray-300 p-3 text-black placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <p className="mt-1 text-xs text-gray-500">
                        Novos cadastros iniciam em status <strong>pendente</strong> até
                        confirmação de pagamento (ou ativos automaticamente em plano gratuito).
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-8 flex flex-col-reverse justify-end gap-3 border-t pt-6 sm:flex-row">
                <button
                  type="button"
                  onClick={closeModal}
                  className="w-full rounded-lg border border-gray-300 px-6 py-2 font-medium text-gray-700 transition hover:bg-gray-50 sm:w-auto"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={salvarCriacao}
                  className="w-full rounded-lg bg-[#009699] px-6 py-2 font-medium text-white transition hover:bg-blue-600 disabled:opacity-50 sm:w-auto"
                >
                  {submitting ? "Cadastrando..." : "Cadastrar Empresa"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal de Desativação Lógica (DELETE /api/empresas/:id) */}
        {modalType === "deletar" && modalData && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-3 py-4 sm:px-4">
            <div
              className="absolute inset-0 bg-black/50"
              onClick={closeModal}
              aria-hidden="true"
            />
            <div className="relative z-10 w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-bold text-red-600">
                  Confirmar Desativação Lógica
                </h3>
                <button
                  type="button"
                  onClick={closeModal}
                  className="text-gray-500 hover:text-gray-700"
                  aria-label="Fechar"
                >
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>

              {modalError && (
                <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {modalError}
                </div>
              )}

              <p className="mb-6 text-gray-600">
                Deseja desativar logicamente <strong>{modalData.empresaNome}</strong>? A
                empresa passará para status <strong>inativa</strong>, suas assinaturas serão
                canceladas, licenças revogadas e usuários bloqueados.
              </p>

              <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-gray-700 transition hover:bg-gray-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={confirmarDelecao}
                  className="rounded-lg bg-red-600 px-4 py-2 text-white transition hover:bg-red-700 disabled:opacity-50"
                >
                  {submitting ? "Desativando..." : "Desativar"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal de Emissão Manual de Fatura (POST /api/faturas) */}
        {modalType === "emitirFatura" && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 px-3 py-4 sm:px-4">
            <div className="relative z-10 w-full max-w-lg rounded-2xl bg-white p-4 shadow-2xl sm:p-6">
              <div className="mb-4 flex items-center justify-between border-b pb-3">
                <h3 className="text-lg font-bold text-[#1E40AF]">Emitir Fatura Manual</h3>
                <button
                  type="button"
                  onClick={closeModal}
                  className="text-gray-500 hover:text-black"
                  aria-label="Fechar"
                >
                  <XMarkIcon className="h-6 w-6" />
                </button>
              </div>

              {modalError && (
                <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {modalError}
                </div>
              )}

              <div className="space-y-4 text-sm text-black">
                <div>
                  <label className="mb-1 block font-medium text-gray-700">Empresa *</label>
                  <select
                    aria-label="Empresa da fatura"
                    value={emitirFaturaForm.empresaId}
                    onChange={(e) => carregarAssinaturasParaFatura(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 p-2.5 text-sm text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="">Selecionar empresa...</option>
                    {emitirFaturaEmpresas.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.nome} ({emp.cnpj})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-medium text-gray-700">
                    Assinatura vinculada *
                  </label>
                  <select
                    aria-label="Assinatura da fatura"
                    disabled={emitirFaturaAssinaturasLoading}
                    value={emitirFaturaForm.assinaturaId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      const found = emitirFaturaAssinaturas.find((a) => a.id === nextId);
                      setEmitirFaturaForm((prev) => ({
                        ...prev,
                        assinaturaId: nextId,
                        ...(found
                          ? {
                              valorTotal: String(
                                Number(found.valor_contratado ?? found.valor_mensal ?? 0),
                              ),
                            }
                          : {}),
                      }));
                    }}
                    className="w-full rounded-lg border border-gray-300 p-2.5 text-sm text-black focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-gray-100"
                  >
                    <option value="">
                      {emitirFaturaAssinaturasLoading
                        ? "Carregando assinaturas..."
                        : "Selecionar assinatura..."}
                    </option>
                    {emitirFaturaAssinaturas.map((ass) => (
                      <option key={ass.id} value={ass.id}>
                        {ass.plano?.nome || "Plano"} ·{" "}
                        {ass.status_assinatura?.nome || "Status"} ·{" "}
                        {formatCurrency(Number(ass.valor_contratado ?? 0))}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-medium text-gray-700">
                      Valor Total (R$) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      aria-label="Valor total da fatura"
                      value={emitirFaturaForm.valorTotal}
                      onChange={(e) =>
                        setEmitirFaturaForm((prev) => ({
                          ...prev,
                          valorTotal: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-gray-300 p-2.5 text-sm text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-gray-700">
                      Data de Vencimento *
                    </label>
                    <input
                      type="date"
                      aria-label="Data de vencimento da fatura"
                      value={emitirFaturaForm.dataVencimento}
                      onChange={(e) =>
                        setEmitirFaturaForm((prev) => ({
                          ...prev,
                          dataVencimento: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-gray-300 p-2.5 text-sm text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-medium text-gray-700">
                    Observação (opcional)
                  </label>
                  <textarea
                    rows={2}
                    aria-label="Observação da fatura"
                    value={emitirFaturaForm.observacao}
                    onChange={(e) =>
                      setEmitirFaturaForm((prev) => ({
                        ...prev,
                        observacao: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-gray-300 p-2.5 text-sm text-black focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="mt-6 flex flex-col-reverse justify-end gap-3 border-t pt-4 sm:flex-row">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleEmitirFaturaSubmit}
                  className="rounded-lg bg-[#009699] px-5 py-2 text-sm font-medium text-white hover:bg-blue-600 disabled:opacity-50"
                >
                  {submitting ? "Emitindo..." : "Confirmar Emissão"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal de Detalhes da Fatura (GET /api/faturas/:id) */}
        {modalType === "detalheFatura" && modalData && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 px-3 py-4 sm:px-4">
            <div className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6">
              <div className="mb-4 flex items-center justify-between border-b pb-3">
                <h3 className="text-lg font-bold text-[#1E40AF]">
                  Detalhes da Fatura — {modalData.empresaNome}
                </h3>
                <button
                  type="button"
                  onClick={closeModal}
                  className="text-gray-500 hover:text-black"
                  aria-label="Fechar"
                >
                  <XMarkIcon className="h-6 w-6" />
                </button>
              </div>

              {modalError && (
                <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {modalError}
                </div>
              )}

              {faturaDetalheLoading ? (
                <p className="py-6 text-center text-sm text-gray-500">
                  Carregando detalhes da fatura...
                </p>
              ) : faturaDetalhe ? (
                <div className="space-y-4 text-sm text-black">
                  <div className="grid grid-cols-1 gap-3 rounded-lg border border-gray-200 bg-gray-50 p-4 sm:grid-cols-2">
                    <div>
                      <span className="text-xs text-gray-500">Empresa</span>
                      <p className="font-semibold text-gray-900">
                        {faturaDetalhe.empresa?.razao_social || faturaDetalhe.empresa_id}
                      </p>
                      <p className="text-xs text-gray-500">
                        {faturaDetalhe.empresa?.cnpj || "—"}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-gray-500">Status / Número</span>
                      <p className="font-semibold text-gray-900">
                        {mapStatusFaturaLabel(faturaDetalhe.status_fatura?.codigo)} ·{" "}
                        {faturaDetalhe.numero_fatura}
                      </p>
                      <p className="text-xs text-gray-500">
                        Plano: {faturaDetalhe.assinatura?.plano?.nome || "—"}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-gray-500">Valor Total / Pago</span>
                      <p className="font-semibold text-gray-900">
                        {(() => {
                          const valorEfetivo =
                            computeValorEfetivamentePagoFatura(faturaDetalhe);
                          return (
                            <>
                              {formatCurrency(Number(faturaDetalhe.valor_total || 0))} /{" "}
                              {valorEfetivo != null ? formatCurrency(valorEfetivo) : "—"}
                            </>
                          );
                        })()}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-gray-500">Datas</span>
                      <p className="text-xs text-gray-700">
                        Emissão: {formatDateBR(faturaDetalhe.data_emissao)} · Venc.:{" "}
                        {formatDateBR(faturaDetalhe.data_vencimento)}
                      </p>
                      {faturaDetalhe.paga_em && (
                        <p className="text-xs text-emerald-700">
                          Pago em: {formatDateBR(faturaDetalhe.paga_em)}
                        </p>
                      )}
                    </div>
                  </div>

                  {faturaDetalhe.observacao && (
                    <div className="rounded-lg border border-gray-200 p-3 text-xs text-gray-700">
                      <span className="font-semibold text-gray-800">Observação:</span>{" "}
                      {faturaDetalhe.observacao}
                    </div>
                  )}

                  <div>
                    <h4 className="mb-2 text-xs font-semibold text-gray-800">
                      Pagamentos Vinculados ({faturaDetalhe.pagamento?.length || 0})
                    </h4>
                    {faturaDetalhe.pagamento && faturaDetalhe.pagamento.length > 0 ? (
                      <div className="overflow-x-auto rounded-lg border border-gray-200">
                        <table className="w-full text-xs">
                          <thead className="bg-gray-50">
                            <tr>
                              <th className="px-3 py-2 text-left font-semibold text-gray-700">
                                Transação
                              </th>
                              <th className="px-3 py-2 text-left font-semibold text-gray-700">
                                Forma
                              </th>
                              <th className="px-3 py-2 text-left font-semibold text-gray-700">
                                Status
                              </th>
                              <th className="px-3 py-2 text-left font-semibold text-gray-700">
                                Valor Pago
                              </th>
                              <th className="px-3 py-2 text-left font-semibold text-gray-700">
                                Data
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {faturaDetalhe.pagamento.map((pg) => (
                              <tr key={pg.id} className="border-t border-gray-100">
                                <td className="px-3 py-2 font-mono text-gray-800">
                                  {pg.payment_id || pg.codigo_transacao || pg.id}
                                </td>
                                <td className="px-3 py-2 text-gray-700">
                                  {mapFormaPagamentoById(pg.forma_pagamento_id)}
                                </td>
                                <td className="px-3 py-2 text-gray-700">
                                  {mapStatusPagamentoById(pg.status_pagamento_id)}
                                </td>
                                <td className="px-3 py-2 font-medium text-gray-900">
                                  {pg.valor_pago != null
                                    ? formatCurrency(Number(pg.valor_pago))
                                    : "—"}
                                </td>
                                <td className="px-3 py-2 text-gray-600">
                                  {formatDateBR(pg.data_pagamento || pg.created_at)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-xs text-gray-500">
                        Nenhum pagamento vinculado a esta fatura.
                      </p>
                    )}
                  </div>
                </div>
              ) : null}

              <div className="mt-6 flex justify-end border-t pt-4">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-lg border border-gray-300 px-5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
