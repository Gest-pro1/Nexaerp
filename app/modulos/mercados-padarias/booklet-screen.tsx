"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowDownLeftIcon,
  ArrowDownTrayIcon,
  ArrowUpRightIcon,
  BookOpenIcon,
  CheckCircleIcon,
  CreditCardIcon,
  CurrencyDollarIcon,
  DocumentCheckIcon,
  DocumentTextIcon,
  ExclamationCircleIcon,
  EyeIcon,
  MagnifyingGlassIcon,
  PencilSquareIcon,
  PhoneIcon,
  PrinterIcon,
  QrCodeIcon,
  ShieldCheckIcon,
  UserIcon,
  UserPlusIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import {
  BOOKLET_DUE_OPTIONS,
  computeBookletMetrics,
  EMPTY_BOOKLET_CUSTOMERS,
  extractDueDayLabel,
  formatBookletPaymentMethod,
  type BookletCustomer,
  type BookletEntry,
  type BookletPaymentMethod,
} from "@/lib/market-booklet";
import {
  buildBookletTermFilename,
  type BookletTermPdfPayload,
} from "@/lib/booklet-term-html";
import {
  DEFAULT_STORE_SETTINGS,
  type StoreGeneralSettings,
} from "@/lib/market-settings";
import { INVENTORY_UNITS } from "@/lib/market-inventory";

export type BookletScreenProps = {
  operatorName?: string;
  companyName?: string;
  storeSettings?: StoreGeneralSettings;
  initialCustomers?: BookletCustomer[];
  customers?: BookletCustomer[];
  onSaveCustomer?: (customer: BookletCustomer) => void | Promise<void>;
  onReceivePayment?: (
    customerId: string,
    amount: number,
    method: BookletPaymentMethod,
  ) => void | Promise<void>;
};

type CustomerModalMode = "create" | "edit" | null;
type TermFormat = "a4" | "80mm";

type CustomerFormState = {
  name: string;
  phone: string;
  cpf: string;
  rg: string;
  creditLimit: string;
  dueDay: string;
  notes: string;
  preferredPackagingUnit: string;
  allowPackageBreak: boolean;
};

const EMPTY_CUSTOMER_FORM: CustomerFormState = {
  name: "",
  phone: "",
  cpf: "",
  rg: "",
  creditLimit: "0,00",
  dueDay: "Todo dia 05",
  notes: "",
  preferredPackagingUnit: "",
  allowPackageBreak: true,
};

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);

function parseNumberInput(value: string): number {
  const normalized = value.replace(/\./g, "").replace(",", ".").trim();
  const fallback = value.replace(",", ".").trim();
  const parsed = Number(fallback);
  if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  const parsedNormalized = Number(normalized);
  return Number.isFinite(parsedNormalized) && parsedNormalized >= 0
    ? parsedNormalized
    : 0;
}

function formatDateTime(date: Date = new Date()): string {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${day}/${month}/${year}, ${hours}:${minutes}:${seconds}`;
}

function formatLongDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

export default function BookletScreen({
  operatorName = "João Silva",
  companyName,
  storeSettings = DEFAULT_STORE_SETTINGS,
  initialCustomers = EMPTY_BOOKLET_CUSTOMERS,
  customers: controlledCustomers,
  onSaveCustomer,
  onReceivePayment,
}: BookletScreenProps) {
  const effectiveCompanyName =
    companyName || storeSettings.nomeFantasia || DEFAULT_STORE_SETTINGS.nomeFantasia;
  const [internalCustomers, setInternalCustomers] =
    useState<BookletCustomer[]>(initialCustomers);
  const customers = controlledCustomers ?? internalCustomers;

  const [searchQuery, setSearchQuery] = useState("");
  const [onlyActiveDebt, setOnlyActiveDebt] = useState(false);

  const [customerModalMode, setCustomerModalMode] =
    useState<CustomerModalMode>(null);
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(
    null,
  );
  const [customerForm, setCustomerForm] =
    useState<CustomerFormState>(EMPTY_CUSTOMER_FORM);

  const [paymentCustomerId, setPaymentCustomerId] = useState<string | null>(
    null,
  );
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] =
    useState<BookletPaymentMethod>("pix");

  const [statementCustomerId, setStatementCustomerId] = useState<string | null>(
    null,
  );

  const [termCustomerId, setTermCustomerId] = useState<string | null>(null);
  const [termFormat, setTermFormat] = useState<TermFormat>("a4");
  const [printTwoCopies, setPrintTwoCopies] = useState(true);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const generatePdfRef = useRef<((mode: "download" | "open") => Promise<void>) | null>(null);

  const metrics = useMemo(() => computeBookletMetrics(customers), [customers]);

  const filteredCustomers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return customers.filter((customer) => {
      if (onlyActiveDebt && customer.balance <= 0) {
        return false;
      }

      if (!query) return true;

      return (
        customer.name.toLowerCase().includes(query) ||
        customer.cpf.toLowerCase().includes(query) ||
        customer.phone.toLowerCase().includes(query)
      );
    });
  }, [customers, searchQuery, onlyActiveDebt]);

  const editingCustomer = useMemo(
    () => customers.find((item) => item.id === editingCustomerId) ?? null,
    [customers, editingCustomerId],
  );

  const paymentCustomer = useMemo(
    () => customers.find((item) => item.id === paymentCustomerId) ?? null,
    [customers, paymentCustomerId],
  );

  const statementCustomer = useMemo(
    () => customers.find((item) => item.id === statementCustomerId) ?? null,
    [customers, statementCustomerId],
  );

  const termCustomer = useMemo(
    () => customers.find((item) => item.id === termCustomerId) ?? null,
    [customers, termCustomerId],
  );

  useEffect(() => {
    if (
      !customerModalMode &&
      !paymentCustomerId &&
      !statementCustomerId &&
      !termCustomerId
    ) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (termCustomerId) {
          setTermCustomerId(null);
          return;
        }
        if (paymentCustomerId) {
          setPaymentCustomerId(null);
          return;
        }
        if (customerModalMode) {
          setCustomerModalMode(null);
          setEditingCustomerId(null);
          return;
        }
        if (statementCustomerId) {
          setStatementCustomerId(null);
        }
        return;
      }

      if (
        termCustomerId &&
        (event.key === "p" || event.key === "P") &&
        !(event.target instanceof HTMLInputElement) &&
        !(event.target instanceof HTMLTextAreaElement)
      ) {
        event.preventDefault();
        void generatePdfRef.current?.("open");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    customerModalMode,
    paymentCustomerId,
    statementCustomerId,
    termCustomerId,
  ]);

  const handleGenerateTermPdf = async (mode: "download" | "open") => {
    if (!termCustomer || isGeneratingPdf) return;
    setPdfError(null);
    setIsGeneratingPdf(true);

    const payload: BookletTermPdfPayload = {
      format: termFormat,
      printTwoCopies: termFormat === "a4" ? printTwoCopies : false,
      company: {
        nomeFantasia: effectiveCompanyName,
        razaoSocial: storeSettings.razaoSocial || effectiveCompanyName,
        cnpj: storeSettings.cnpj,
        ie: storeSettings.ie,
        address: storeSettings.address,
        phone: storeSettings.phone,
        pixKey: storeSettings.pixKey,
      },
      customer: {
        code: termCustomer.code,
        name: termCustomer.name,
        cpf: termCustomer.cpf,
        rg: termCustomer.rg,
        phone: termCustomer.phone,
        creditLimit: termCustomer.creditLimit,
        dueDay: termCustomer.dueDay,
        notes: termCustomer.notes,
        createdAt: termCustomer.createdAt,
      },
    };

    try {
      const response = await fetch("/api/mercados-padarias/caderneta/termo-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        let serverMessage = "Não foi possível gerar o PDF do termo.";
        try {
          const data = (await response.json()) as { error?: string };
          if (data?.error) serverMessage = data.error;
        } catch {
          // Ignore non-JSON error body
        }
        throw new Error(serverMessage);
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const filename = buildBookletTermFilename(termCustomer.code, termFormat);

      const triggerDownload = () => {
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = filename;
        link.rel = "noopener noreferrer";
        document.body.appendChild(link);
        link.click();
        link.remove();
      };

      if (mode === "open") {
        const popup = window.open(objectUrl, "_blank", "noopener,noreferrer");
        if (!popup) {
          triggerDownload();
        }
      } else {
        triggerDownload();
      }

      setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
      }, 60_000);
    } catch (error) {
      setPdfError(
        error instanceof Error
          ? error.message
          : "Erro inesperado ao gerar o PDF do termo.",
      );
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  generatePdfRef.current = handleGenerateTermPdf;

  function openCreateCustomerModal() {
    setEditingCustomerId(null);
    setCustomerForm(EMPTY_CUSTOMER_FORM);
    setCustomerModalMode("create");
  }

  function openEditCustomerModal(customer: BookletCustomer) {
    setEditingCustomerId(customer.id);
    setCustomerForm({
      name: customer.name,
      phone: customer.phone,
      cpf: customer.cpf,
      rg: customer.rg,
      creditLimit: customer.creditLimit.toFixed(2).replace(".", ","),
      dueDay: customer.dueDay || "Todo dia 05",
      notes: customer.notes,
      preferredPackagingUnit: customer.preferredPackagingUnit ?? "",
      allowPackageBreak: customer.allowPackageBreak !== false,
    });
    setCustomerModalMode("edit");
  }

  function closeCustomerModal() {
    setCustomerModalMode(null);
    setEditingCustomerId(null);
  }

  function handleSaveCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = customerForm.name.trim();
    const phone = customerForm.phone.trim();
    const cpf = customerForm.cpf.trim();
    if (!name || !phone || !cpf) return;

    const creditLimit = parseNumberInput(customerForm.creditLimit);

    if (customerModalMode === "edit" && editingCustomer) {
      const updatedCustomer: BookletCustomer = {
        ...editingCustomer,
        name,
        phone,
        cpf,
        rg: customerForm.rg.trim(),
        creditLimit,
        dueDay: customerForm.dueDay,
        notes: customerForm.notes.trim(),
        preferredPackagingUnit: customerForm.preferredPackagingUnit || undefined,
        allowPackageBreak: customerForm.allowPackageBreak,
      };

      if (!controlledCustomers) {
        setInternalCustomers((current) =>
          current.map((item) =>
            item.id === editingCustomer.id ? updatedCustomer : item,
          ),
        );
      }
      void onSaveCustomer?.(updatedCustomer);
      closeCustomerModal();
      return;
    }

    const nextCode = String(customers.length + 1).padStart(4, "0");
    const newCustomer: BookletCustomer = {
      id: `cust-${Date.now()}`,
      code: nextCode,
      name,
      phone,
      cpf,
      rg: customerForm.rg.trim(),
      creditLimit,
      balance: 0,
      dueDay: customerForm.dueDay,
      notes: customerForm.notes.trim(),
      preferredPackagingUnit: customerForm.preferredPackagingUnit || undefined,
      allowPackageBreak: customerForm.allowPackageBreak,
      createdAt: formatLongDate(new Date()),
      entries: [],
    };

    if (!controlledCustomers) {
      setInternalCustomers((current) => [newCustomer, ...current]);
    }
    void onSaveCustomer?.(newCustomer);
    closeCustomerModal();
    setTermFormat("a4");
    setTermCustomerId(newCustomer.id);
  }

  function openPaymentModal(customer: BookletCustomer) {
    setPaymentCustomerId(customer.id);
    setPaymentAmount(
      customer.balance > 0
        ? customer.balance.toFixed(2).replace(".", ",")
        : "0,00",
    );
    setPaymentMethod("pix");
  }

  function closePaymentModal() {
    setPaymentCustomerId(null);
    setPaymentAmount("");
  }

  function handleConfirmPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!paymentCustomer) return;

    const amount = parseNumberInput(paymentAmount);
    if (amount <= 0) return;

    const nextBalance = Math.max(
      0,
      Number((paymentCustomer.balance - amount).toFixed(2)),
    );
    const methodLabel = formatBookletPaymentMethod(paymentMethod);
    const newEntry: BookletEntry = {
      id: `entry-${Date.now()}`,
      type: "payment",
      description: `Pagamento recebido no balcão via ${methodLabel}`,
      dateTime: formatDateTime(new Date()),
      operatorName,
      amount,
      balanceAfter: nextBalance,
      paymentMethod,
    };

    if (!controlledCustomers) {
      setInternalCustomers((current) =>
        current.map((item) =>
          item.id === paymentCustomer.id
            ? {
                ...item,
                balance: nextBalance,
                entries: [newEntry, ...item.entries],
              }
            : item,
        ),
      );
    }

    void onReceivePayment?.(paymentCustomer.id, amount, paymentMethod);
    closePaymentModal();
  }

  function openTermModal(customer: BookletCustomer) {
    setTermFormat("a4");
    setTermCustomerId(customer.id);
  }

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight text-[#203f9f]">
            Gestão da Caderneta
          </h1>
          <p className="text-[11px] text-slate-400">
            Controle de contas a receber, histórico por cliente, quitação no
            balcão e cobranças automáticas.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateCustomerModal}
          className="inline-flex h-[36px] items-center gap-1.5 rounded-[8px] bg-[#008f58] px-4 text-[13px] font-semibold text-white shadow-xs transition-colors hover:bg-[#007a4b]"
        >
          <UserPlusIcon aria-hidden="true" className="h-4 w-4" />
          <span>Novo Cliente</span>
        </button>
      </div>

      {/* 3 Clean White Metric Cards (Screenshots 105927.png & 105938.png) */}
      <section
        aria-label="Indicadores da caderneta"
        className="grid grid-cols-1 gap-3.5 sm:grid-cols-3"
      >
        <article className="flex min-h-[98px] flex-col justify-between rounded-[10px] border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <h2 className="text-[12px] font-semibold text-slate-600">
            Total a Receber na Caderneta
          </h2>
          <p className="my-1 font-mono text-[22px] font-bold leading-7 text-[#008f58]">
            {formatCurrency(metrics.totalReceivable)}
          </p>
          <p className="text-[11px] text-slate-400">
            {metrics.activeDebtCount} clientes com débitos ativos
          </p>
        </article>

        <article className="flex min-h-[98px] flex-col justify-between rounded-[10px] border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <h2 className="text-[12px] font-semibold text-slate-600">
            Limite de Crédito Concedido
          </h2>
          <p className="my-1 font-mono text-[22px] font-bold leading-7 text-[#9a3412]">
            {formatCurrency(metrics.totalCreditLimit)}
          </p>
          <p className="text-[11px] text-slate-400">
            Taxa de comprometimento {metrics.commitmentRate}%
          </p>
        </article>

        <article className="flex min-h-[98px] flex-col justify-between rounded-[10px] border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <h2 className="text-[12px] font-semibold text-slate-600">
            Clientes Cadastrados
          </h2>
          <p className="my-1 font-mono text-[22px] font-bold leading-7 text-[#203f9f]">
            {metrics.totalCustomers}
          </p>
          <p className="text-[11px] text-slate-400">
            {metrics.upToDateCount} clientes em dia
          </p>
        </article>
      </section>

      {/* Search & Filter Bar */}
      <section
        aria-label="Busca e filtro da caderneta"
        className="flex flex-col gap-3 rounded-[10px] border border-slate-200/80 bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:flex-row sm:items-center sm:justify-between"
      >
        <label className="flex h-[38px] flex-1 items-center gap-2.5 rounded-[8px] border border-slate-200 bg-[#f3f4f6] px-3.5 text-slate-400 focus-within:border-[#203f9f] focus-within:bg-white">
          <MagnifyingGlassIcon aria-hidden="true" className="h-4 w-4 shrink-0" />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Buscar clientes por nome ou CPF..."
            aria-label="Buscar clientes por nome ou CPF"
            className="min-w-0 flex-1 bg-transparent text-[12px] text-slate-800 outline-none placeholder:text-slate-400"
          />
        </label>

        <button
          type="button"
          aria-pressed={onlyActiveDebt}
          onClick={() => setOnlyActiveDebt((prev) => !prev)}
          className={`inline-flex h-[38px] items-center justify-center gap-2 rounded-[8px] border px-4 text-[12px] font-semibold transition-colors ${
            onlyActiveDebt
              ? "border-[#ff8d28] bg-amber-50 text-[#9a3412]"
              : "border-slate-200 bg-[#f3f4f6] text-slate-600 hover:bg-slate-200/60"
          }`}
        >
          <ExclamationCircleIcon
            aria-hidden="true"
            className="h-4 w-4 text-[#ff8d28]"
          />
          <span>Dívida Ativa ({metrics.activeDebtCount})</span>
        </button>
      </section>

      {/* Customer Cards Grid vs Empty State (Screenshots 105927.png & 105938.png) */}
      {filteredCustomers.length > 0 ? (
        <section
          aria-label="Lista de clientes na caderneta"
          className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
        >
          {filteredCustomers.map((customer) => {
            const hasDebt = customer.balance > 0;
            const availableCredit = Math.max(
              0,
              customer.creditLimit - customer.balance,
            );

            return (
              <article
                key={customer.id}
                className="flex flex-col justify-between rounded-[10px] border border-slate-200/80 border-l-[6px] border-l-[#0f766e] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-[13px] font-bold text-slate-900">
                        {customer.name}
                      </h3>
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        CPF: {customer.cpf}
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setStatementCustomerId(customer.id)}
                        aria-label={`Extrato de ${customer.name}`}
                        title="Ver Extrato"
                        className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#203f9f]"
                      >
                        <EyeIcon className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditCustomerModal(customer)}
                        aria-label={`Editar caderneta de ${customer.name}`}
                        title="Editar Caderneta"
                        className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#203f9f]"
                      >
                        <PencilSquareIcon className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openTermModal(customer)}
                        aria-label={`Imprimir termo de ${customer.name}`}
                        title="Termo de Abertura"
                        className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#203f9f]"
                      >
                        <DocumentTextIcon className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openPaymentModal(customer)}
                        aria-label={`Receber de ${customer.name}`}
                        className="sr-only"
                      >
                        Receber
                      </button>
                    </div>
                  </div>

                  <div className="mt-2.5 space-y-0.5 text-[11px] text-slate-500">
                    <div className="flex items-center gap-1.5">
                      <PhoneIcon className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                      <span>{customer.phone}</span>
                    </div>
                    <p className="text-[10px] text-slate-400">
                      Pagamento {customer.dueDay.toLowerCase()}
                    </p>
                  </div>

                  {/* LIMITE / DEVE Row */}
                  <div className="mt-3 flex items-end justify-between text-[11px]">
                    <div>
                      <span className="block text-[9px] font-bold uppercase text-slate-400">
                        LIMITE
                      </span>
                      <strong className="text-[12px] font-bold text-slate-900">
                        {formatCurrency(customer.creditLimit)}
                      </strong>
                    </div>

                    <div className="text-right">
                      <span className="block text-[9px] font-bold uppercase text-slate-400">
                        DEVE
                      </span>
                      <strong
                        className={`text-[12px] font-bold ${
                          hasDebt ? "text-rose-500" : "text-slate-500"
                        }`}
                      >
                        {formatCurrency(customer.balance)}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* DISPONÍVEL Footer Row */}
                <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                    DISPONÍVEL
                  </span>
                  <span className="text-[12px] font-bold text-[#0f766e]">
                    {formatCurrency(availableCredit)}
                  </span>
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <section className="flex min-h-[260px] flex-col items-center justify-center rounded-[12px] border border-slate-200/80 bg-white px-5 py-12 text-center shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <BookOpenIcon className="mb-2.5 h-10 w-10 stroke-[1.4] text-slate-400" />
          <p className="text-[16px] font-bold text-slate-800">
            Nenhum cliente na caderneta
          </p>
          <p className="sr-only">Nenhum cliente cadastrado na caderneta.</p>
          <p className="mt-1 text-[11px] text-slate-400">
            Cadastre um cliente com limite de crédito para vender fiado no PDV.
          </p>
        </section>
      )}

      {/* Modal: Novo Cliente na Caderneta / Editar Caderneta (Screenshots 105947.png & 110012.png) */}
      {customerModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[1px]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeCustomerModal();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-modal-title"
            className="max-h-[92dvh] w-full max-w-[440px] overflow-y-auto rounded-[14px] bg-white shadow-2xl"
          >
            <header className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
              <div>
                <h2
                  id="customer-modal-title"
                  className="text-[18px] font-bold text-slate-900"
                >
                  {customerModalMode === "edit"
                    ? "Editar Caderneta"
                    : "Cadastrar Cliente na Caderneta"}
                </h2>
                <p className="text-[11px] text-slate-400">
                  Defina o limite de crédito para as compras fiadas deste
                  cliente.
                </p>
              </div>
              <button
                type="button"
                onClick={closeCustomerModal}
                aria-label="Fechar modal de cliente"
                className="rounded-full p-1 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <XMarkIcon aria-hidden="true" className="h-5 w-5" />
              </button>
            </header>

            <form
              onSubmit={handleSaveCustomer}
              className="space-y-3 px-5 pb-5"
            >
              <label className="block text-[11px] font-semibold text-slate-800">
                Nome Completo / Apelido *
                <input
                  required
                  type="text"
                  value={customerForm.name}
                  onChange={(event) =>
                    setCustomerForm((prev) => ({
                      ...prev,
                      name: event.target.value,
                    }))
                  }
                  placeholder="Ex: Manoel das Frutas"
                  className="mt-1 h-[36px] w-full rounded-[6px] border border-slate-300 bg-[#f8fafc] px-3 text-[12px] font-normal text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#0f766e] focus:bg-white"
                />
              </label>

              <label className="block text-[11px] font-semibold text-slate-800">
                WhatsApp (Com DDD) *
                <input
                  required
                  type="text"
                  value={customerForm.phone}
                  onChange={(event) =>
                    setCustomerForm((prev) => ({
                      ...prev,
                      phone: event.target.value,
                    }))
                  }
                  placeholder="(00) 00000-0000"
                  className="mt-1 h-[36px] w-full rounded-[6px] border border-slate-300 bg-[#f8fafc] px-3 text-[12px] font-normal text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#0f766e] focus:bg-white"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-[11px] font-semibold text-slate-800">
                  CPF *
                  <input
                    required
                    type="text"
                    value={customerForm.cpf}
                    onChange={(event) =>
                      setCustomerForm((prev) => ({
                        ...prev,
                        cpf: event.target.value,
                      }))
                    }
                    placeholder="000.000.000-00"
                    className="mt-1 h-[36px] w-full rounded-[6px] border border-slate-300 bg-[#f8fafc] px-3 text-[12px] font-normal text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#0f766e] focus:bg-white"
                  />
                </label>

                <label className="block text-[11px] font-semibold text-slate-800">
                  RG (Opcional)
                  <input
                    type="text"
                    value={customerForm.rg}
                    onChange={(event) =>
                      setCustomerForm((prev) => ({
                        ...prev,
                        rg: event.target.value,
                      }))
                    }
                    placeholder="EX: 12.345.678"
                    className="mt-1 h-[36px] w-full rounded-[6px] border border-slate-300 bg-[#f8fafc] px-3 text-[12px] font-normal text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#0f766e] focus:bg-white"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-[11px] font-semibold text-slate-800">
                  Limite Autorizado (R$) *
                  <input
                    required
                    type="text"
                    value={customerForm.creditLimit}
                    onChange={(event) =>
                      setCustomerForm((prev) => ({
                        ...prev,
                        creditLimit: event.target.value,
                      }))
                    }
                    placeholder="0,00"
                    className="mt-1 h-[36px] w-full rounded-[6px] border border-slate-300 bg-[#f8fafc] px-3 text-[12px] font-normal text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#0f766e] focus:bg-white"
                  />
                </label>

                <label className="block text-[11px] font-semibold text-slate-800">
                  Vencimento / Acerto
                  <select
                    value={customerForm.dueDay}
                    onChange={(event) =>
                      setCustomerForm((prev) => ({
                        ...prev,
                        dueDay: event.target.value,
                      }))
                    }
                    className="mt-1 h-[36px] w-full rounded-[6px] border border-slate-300 bg-white px-2.5 text-[12px] font-normal text-slate-800 outline-none focus:border-[#0f766e]"
                  >
                    {BOOKLET_DUE_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-[11px] font-semibold text-slate-800">
                  Embalagem Padrão de Compra
                  <select
                    aria-label="Embalagem Padrão de Compra"
                    value={customerForm.preferredPackagingUnit}
                    onChange={(event) =>
                      setCustomerForm((prev) => ({
                        ...prev,
                        preferredPackagingUnit: event.target.value,
                      }))
                    }
                    className="mt-1 h-[38px] w-full rounded-[6px] border border-slate-300 bg-[#f8fafc] px-3 text-[12px] font-normal text-slate-800 outline-none focus:border-[#0f766e] focus:bg-white"
                  >
                    <option value="">Padrão (Varejo)</option>
                    {INVENTORY_UNITS.map((unit) => (
                      <option key={unit.value} value={unit.value}>
                        {unit.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex items-start gap-2 rounded-[6px] border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-800 sm:mt-5">
                  <input
                    type="checkbox"
                    aria-label="Permitir Quebra de Embalagem"
                    checked={customerForm.allowPackageBreak}
                    onChange={(event) =>
                      setCustomerForm((prev) => ({
                        ...prev,
                        allowPackageBreak: event.target.checked,
                      }))
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0f766e] focus:ring-[#0f766e]"
                  />
                  <span>
                    Permitir Quebra de Embalagem
                    <span className="block text-[10px] font-normal text-slate-500">
                      Desmarque para clientes de atacado que só compram embalagens fechadas.
                    </span>
                  </span>
                </label>
              </div>

              <label className="block text-[11px] font-semibold text-slate-800">
                Observações/Pessoas Autorizadas
                <textarea
                  rows={3}
                  value={customerForm.notes}
                  onChange={(event) =>
                    setCustomerForm((prev) => ({
                      ...prev,
                      notes: event.target.value,
                    }))
                  }
                  placeholder="Ex: Paga todo dia 05 após aposentadoria"
                  className="mt-1 w-full resize-y rounded-[6px] border border-slate-300 bg-[#f8fafc] px-3 py-2 text-[12px] font-normal text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#0f766e] focus:bg-white"
                />
              </label>

              <div className="flex items-center justify-end gap-4 pt-2">
                <button
                  type="button"
                  onClick={closeCustomerModal}
                  className="text-[12px] font-semibold text-slate-600 hover:text-slate-900"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex h-[34px] items-center gap-1.5 rounded-[6px] bg-[#0f766e] px-4 text-[12px] font-semibold text-white shadow-xs transition-colors hover:bg-[#0d645d]"
                >
                  <CheckCircleIcon aria-hidden="true" className="h-4 w-4" />
                  <span>
                    {customerModalMode === "edit"
                      ? "Salvar Alterações"
                      : "Salvar e Gerar Termo"}
                  </span>
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Modal: Receber Pagamento (Screenshot 110001.png) */}
      {paymentCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[1px]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closePaymentModal();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-modal-title"
            className="w-full max-w-[420px] overflow-hidden rounded-[14px] bg-white shadow-2xl"
          >
            <header className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <p className="text-[11px] font-medium text-slate-500">
                  Receber Pagamento
                </p>
                <h2
                  id="payment-modal-title"
                  className="text-[15px] font-bold text-slate-900"
                >
                  {paymentCustomer.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={closePaymentModal}
                aria-label="Fechar modal de pagamento"
                className="rounded-full p-1 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <XMarkIcon aria-hidden="true" className="h-4 w-4" />
              </button>
            </header>

            <form onSubmit={handleConfirmPayment} className="space-y-4 p-5">
              <div className="-mt-2 text-right text-[10px] text-slate-500">
                Saldo Devedor Atual:{" "}
                <strong className="font-bold text-[#9a3412]">
                  {formatCurrency(paymentCustomer.balance)}
                </strong>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700">
                  Dívida Total em Aberto:
                </p>
                <p className="mt-0.5 text-lg font-bold text-[#b45309]">
                  {formatCurrency(paymentCustomer.balance)}
                </p>
              </div>

              <label className="block text-[11px] font-semibold text-slate-800">
                Valor a Pagar / Abater (R$)
                <input
                  required
                  type="text"
                  value={paymentAmount}
                  onChange={(event) => setPaymentAmount(event.target.value)}
                  placeholder="0,00"
                  className="mt-1 h-[38px] w-full rounded-[6px] border border-slate-300 bg-white px-3 text-[13px] font-bold text-slate-800 outline-none focus:border-[#0f766e]"
                />
              </label>

              <fieldset>
                <legend className="mb-1.5 text-[11px] font-semibold text-slate-800">
                  Meio de Recebimento
                </legend>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    aria-pressed={paymentMethod === "pix"}
                    onClick={() => setPaymentMethod("pix")}
                    className={`flex h-9 items-center justify-center gap-1.5 rounded-[6px] border text-xs font-semibold transition-colors ${
                      paymentMethod === "pix"
                        ? "border-[#4f86f7] bg-[#4f86f7] text-white"
                        : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <QrCodeIcon aria-hidden="true" className="h-4 w-4" />
                    <span>Pix</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={paymentMethod === "cash"}
                    onClick={() => setPaymentMethod("cash")}
                    className={`flex h-9 items-center justify-center gap-1.5 rounded-[6px] border text-xs font-semibold transition-colors ${
                      paymentMethod === "cash"
                        ? "border-[#4f86f7] bg-[#4f86f7] text-white"
                        : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <CurrencyDollarIcon aria-hidden="true" className="h-4 w-4" />
                    <span>Dinheiro</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={paymentMethod === "debit"}
                    onClick={() => setPaymentMethod("debit")}
                    className={`flex h-9 items-center justify-center gap-1.5 rounded-[6px] border text-xs font-semibold transition-colors ${
                      paymentMethod === "debit"
                        ? "border-[#4f86f7] bg-[#4f86f7] text-white"
                        : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <CreditCardIcon aria-hidden="true" className="h-4 w-4" />
                    <span>Débito</span>
                  </button>
                </div>
              </fieldset>

              <div className="flex items-center justify-end gap-4 pt-2">
                <button
                  type="button"
                  onClick={closePaymentModal}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex h-[34px] items-center gap-1.5 rounded-[6px] bg-[#0f766e] px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#0d645d]"
                >
                  <CheckCircleIcon aria-hidden="true" className="h-4 w-4" />
                  <span>Confirmar Pagamento</span>
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Drawer: Caderneta Digital (Screenshot 110007.png) */}
      {statementCustomer && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-slate-950/40 backdrop-blur-[1px]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget)
              setStatementCustomerId(null);
          }}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="statement-drawer-title"
            className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
          >
            <header className="flex items-start justify-between gap-3 bg-[#153488] px-5 py-4 text-white">
              <div>
                <p className="text-xs font-bold text-orange-400">
                  Caderneta Digital
                </p>
                <h2
                  id="statement-drawer-title"
                  className="mt-0.5 text-base font-bold"
                >
                  {statementCustomer.name}
                </h2>
                <p className="mt-0.5 text-[11px] text-blue-100">
                  Whatsapp: {statementCustomer.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStatementCustomerId(null)}
                aria-label="Fechar extrato"
                className="rounded p-1 text-blue-100 transition-colors hover:bg-white/10 hover:text-white"
              >
                <XMarkIcon aria-hidden="true" className="h-5 w-5" />
              </button>
            </header>

            <div className="border-b border-emerald-200 bg-emerald-50/70 px-5 py-4">
              <p className="text-sm font-bold text-emerald-800">
                Saldo Devedor Atual:
              </p>
              <p className="text-lg font-bold text-emerald-700">
                {formatCurrency(statementCustomer.balance)}
              </p>
              <p className="mt-0.5 text-[10px] text-emerald-700/80">
                Limite total: {formatCurrency(statementCustomer.creditLimit)}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 border-b border-slate-200 px-5 py-3">
              <button
                type="button"
                onClick={() => openPaymentModal(statementCustomer)}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-blue-400 bg-white px-2 text-[10px] font-semibold text-blue-700 transition-colors hover:bg-blue-50"
              >
                <CurrencyDollarIcon aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Receber Pagamento</span>
              </button>
              <button
                type="button"
                onClick={() => openEditCustomerModal(statementCustomer)}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-orange-300 bg-white px-2 text-[10px] font-semibold text-[#9a3412] transition-colors hover:bg-orange-50"
              >
                <PencilSquareIcon aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Editar Caderneta</span>
              </button>
              <button
                type="button"
                onClick={() => window.print?.()}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-emerald-400 bg-white px-2 text-[10px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-50"
              >
                <PrinterIcon aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Imprimir Extrato</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              <h3 className="mb-3 text-xs font-semibold text-slate-600">
                Histórico de Lançamentos na Caderneta
              </h3>

              {statementCustomer.entries.length > 0 ? (
                <ul className="space-y-2.5">
                  {statementCustomer.entries.map((entry) => {
                    const isPayment = entry.type === "payment";
                    return (
                      <li
                        key={entry.id}
                        className={`flex items-start justify-between gap-3 rounded-xl border p-3 ${
                          isPayment
                            ? "border-emerald-400 bg-emerald-50/50"
                            : "border-slate-200 bg-slate-50/60"
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <span
                            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                              isPayment
                                ? "border-emerald-500 text-emerald-600"
                                : "border-[#9a3412] text-[#9a3412]"
                            }`}
                          >
                            {isPayment ? (
                              <ArrowDownLeftIcon
                                aria-hidden="true"
                                className="h-3.5 w-3.5"
                              />
                            ) : (
                              <ArrowUpRightIcon
                                aria-hidden="true"
                                className="h-3.5 w-3.5"
                              />
                            )}
                          </span>
                          <div>
                            <p className="text-[11px] font-bold text-slate-800">
                              {entry.description}
                            </p>
                            <p className="text-[9px] text-slate-400">
                              {entry.dateTime} . Op: {entry.operatorName}
                            </p>
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <p
                            className={`text-xs font-bold ${
                              isPayment ? "text-emerald-700" : "text-[#9a3412]"
                            }`}
                          >
                            {isPayment ? "-" : "+"}
                            {formatCurrency(entry.amount)}
                          </p>
                          <p className="mt-1 text-[9px] font-medium text-slate-600">
                            Saldo : {formatCurrency(entry.balanceAfter)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="py-8 text-center text-xs text-slate-400">
                  Nenhum lançamento registrado para este cliente.
                </p>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Modal: Termo de Abertura da Caderneta (Screenshots 110019.png & 110024.png) */}
      {termCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setTermCustomerId(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="term-modal-title"
            className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl"
          >
            <header className="bg-[#153488] text-white">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <DocumentCheckIcon
                    aria-hidden="true"
                    className="h-6 w-6 text-orange-400"
                  />
                  <div>
                    <h2
                      id="term-modal-title"
                      className="text-base font-bold leading-5"
                    >
                      Termo de Abertura da Caderneta
                    </h2>
                    <p className="mt-0.5 text-[10px] text-blue-100">
                      <span className="font-semibold text-orange-400">
                        Cliente:
                      </span>{" "}
                      {termCustomer.name}{" "}
                      <span className="ml-2 font-semibold text-orange-400">
                        Limite:
                      </span>{" "}
                      {formatCurrency(termCustomer.creditLimit)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-pressed={termFormat === "a4"}
                    onClick={() => setTermFormat("a4")}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors ${
                      termFormat === "a4"
                        ? "border-white/60 bg-white/15 text-white"
                        : "border-white/25 text-blue-100 hover:bg-white/10"
                    }`}
                  >
                    <DocumentTextIcon
                      aria-hidden="true"
                      className="h-3.5 w-3.5 text-orange-400"
                    />
                    <span>Folha A4</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={termFormat === "80mm"}
                    onClick={() => setTermFormat("80mm")}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors ${
                      termFormat === "80mm"
                        ? "border-white/60 bg-white/15 text-white"
                        : "border-white/25 text-blue-100 hover:bg-white/10"
                    }`}
                  >
                    <DocumentTextIcon
                      aria-hidden="true"
                      className="h-3.5 w-3.5 text-blue-200"
                    />
                    <span>Bobina 80mm</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTermCustomerId(null)}
                    aria-label="Fechar termo"
                    className="ml-1 rounded p-1 text-blue-100 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <XMarkIcon aria-hidden="true" className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 border-t border-white/15 px-5 py-2 text-[11px] text-blue-100">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheckIcon
                    aria-hidden="true"
                    className="h-4 w-4 text-orange-400"
                  />
                  Documento Jurídico &amp; Comercial Válido
                </span>
                {termFormat === "a4" && (
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={printTwoCopies}
                      onChange={(event) =>
                        setPrintTwoCopies(event.target.checked)
                      }
                      className="h-3.5 w-3.5 rounded accent-orange-500"
                    />
                    <span>Imprimir duas vias na folha</span>
                  </label>
                )}
              </div>
            </header>

            <div className="flex-1 overflow-y-auto bg-slate-100 p-6">
              {termFormat === "a4" ? (
                <div className="mx-auto max-w-2xl space-y-4 rounded-lg bg-white p-6 text-slate-800 shadow-sm">
                  <div className="flex items-start justify-between gap-4 border-b border-slate-300 pb-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        {effectiveCompanyName}
                      </h3>
                      <p className="text-[10px] font-semibold text-slate-700">
                        {storeSettings.razaoSocial || effectiveCompanyName}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        CNPJ: {storeSettings.cnpj} | IE: {storeSettings.ie}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {storeSettings.address} - Fone/WhatsApp: {storeSettings.phone}
                      </p>
                    </div>
                    <span className="rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-[10px] font-semibold text-slate-700">
                      Caderneta Nº {termCustomer.code}
                    </span>
                  </div>

                  <div className="rounded-lg border border-slate-300 py-2.5 text-center">
                    <h4 className="text-xs font-bold text-slate-900">
                      Termo de Abertura e Adesão de Conta na Caderneta
                    </h4>
                    <p className="text-[9px] text-slate-500">
                      Autorização de Limite de Crédito Rotativo e Venda a Prazo
                      no Balcão
                    </p>
                  </div>

                  <div className="rounded-lg border border-slate-300 p-4">
                    <h5 className="mb-3 flex items-center gap-1.5 border-b border-slate-100 pb-2 text-[10px] font-semibold uppercase text-slate-600">
                      <UserIcon
                        aria-hidden="true"
                        className="h-3.5 w-3.5 text-slate-500"
                      />
                      1. DADOS CADASTRAIS DO(A) CLIENTE / TITULAR
                    </h5>
                    <div className="grid grid-cols-2 gap-3 text-[10px]">
                      <div>
                        <span className="block text-slate-500">
                          Nome Completo:
                        </span>
                        <strong className="text-xs text-slate-800">
                          {termCustomer.name}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-slate-500">CPF:</span>
                        <strong className="text-xs text-slate-800">
                          {termCustomer.cpf}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-slate-500">
                          WhatsApp / Telefone:
                        </span>
                        <strong className="text-xs text-slate-800">
                          {termCustomer.phone}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-slate-500">RG:</span>
                        <strong className="text-xs text-slate-800">
                          {termCustomer.rg || "Não informado"}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-300 p-4">
                    <h5 className="mb-3 flex items-center gap-1.5 border-b border-slate-100 pb-2 text-[10px] font-semibold uppercase text-slate-600">
                      <CreditCardIcon
                        aria-hidden="true"
                        className="h-3.5 w-3.5 text-slate-500"
                      />
                      2. CONDIÇÕES COMERCIAIS DO CRÉDITO APROVADO
                    </h5>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <div className="rounded-lg border border-emerald-500/60 p-2.5">
                        <span className="block text-[9px] font-medium uppercase text-slate-500">
                          LIMITE DE CRÉDITO APROVADO
                        </span>
                        <strong className="mt-0.5 block text-xs font-bold text-emerald-600">
                          {formatCurrency(termCustomer.creditLimit)}
                        </strong>
                      </div>
                      <div className="rounded-lg border border-emerald-500/60 p-2.5">
                        <span className="block text-[9px] font-medium uppercase text-slate-500">
                          DIA DO VENCIMENTO
                        </span>
                        <strong className="mt-0.5 block text-xs font-bold text-slate-800">
                          {extractDueDayLabel(termCustomer.dueDay)}
                        </strong>
                      </div>
                      <div className="rounded-lg border border-emerald-500/60 p-2.5">
                        <span className="block text-[9px] font-medium uppercase text-slate-500">
                          MEIOS DE QUITAÇÃO ACEITOS
                        </span>
                        <strong className="mt-0.5 block text-[11px] font-bold text-slate-800">
                          Dinheiro no caixa, Pix ou Débito
                        </strong>
                      </div>
                    </div>
                    <div className="mt-2.5 rounded-lg border border-slate-300 px-3 py-2 text-[10px] text-slate-600">
                      <span className="font-semibold">
                        Observações/Pessoas Autorizadas:
                      </span>{" "}
                      {termCustomer.notes || "Nenhuma observação registrada"}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-300 p-4">
                    <h5 className="mb-3 flex items-center gap-1.5 border-b border-slate-100 pb-2 text-[10px] font-semibold uppercase text-slate-600">
                      <ShieldCheckIcon
                        aria-hidden="true"
                        className="h-3.5 w-3.5 text-slate-500"
                      />
                      3. CLÁUSULAS E TERMOS DO ACORDO
                    </h5>
                    <div className="space-y-2 text-[10px] leading-4 text-slate-600">
                      <p>
                        <strong>Cláusula 1ª (Concessão de Limite):</strong> O
                        ESTABELECIMENTO concede ao(à) CLIENTE o crédito rotativo
                        estipulado neste termo para aquisição exclusiva de
                        produtos de consumo de primeira necessidade nas
                        dependências do comércio.
                      </p>
                      <p>
                        <strong>Cláusula 2ª (Registro das Compras):</strong> A
                        cada compra a prazo efetuada, o sistema informatizado
                        emitirá o respectivo cupom detalhado de itens e
                        registrará o débito correspondente na caderneta digital,
                        cujo extrato poderá ser consultado ou solicitado a
                        qualquer momento via WhatsApp ou balcão.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 text-[10px] text-slate-600">
                    <span>
                      <strong>Localidade:</strong> Centro
                    </span>
                    <span>
                      <strong>Data:</strong> {termCustomer.createdAt}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-8 pt-6 text-center text-[10px]">
                    <div className="border-t border-slate-400 pt-2">
                      <strong className="block text-slate-800">
                        {termCustomer.name}
                      </strong>
                      <span className="text-slate-500">
                        Assinatura do(a) Titular da Conta (Cliente)
                      </span>
                    </div>
                    <div className="border-t border-slate-400 pt-2">
                      <strong className="block text-slate-800">
                        {effectiveCompanyName}
                      </strong>
                      <span className="text-slate-500">
                        Pelo Estabelecimento Credor (Responsável)
                      </span>
                    </div>
                  </div>

                  {printTwoCopies && (
                    <div className="border-t-2 border-blue-500 pt-2 text-center text-[9px] text-slate-400">
                      [ 1 Via: Arquivo do Estabelecimento comercial | 2 Via:
                      Titular do Crédito ]
                    </div>
                  )}
                </div>
              ) : (
                <div className="mx-auto max-w-[320px] rounded-lg bg-white p-5 font-mono text-[10px] leading-4 text-slate-800 shadow-sm">
                  <div className="text-center">
                    <p className="text-xs font-bold uppercase">{effectiveCompanyName}</p>
                    <p>{storeSettings.razaoSocial || effectiveCompanyName}</p>
                    <p>CNPJ: {storeSettings.cnpj}</p>
                    <p>{storeSettings.address}</p>
                    <p>Tel: {storeSettings.phone}</p>
                  </div>

                  <div className="my-3 border-y border-dashed border-slate-400 py-2 text-center">
                    <p className="font-bold">TERMO DE ADESÃO DA CADERNETA</p>
                    <p>CONTA Nº {termCustomer.code}</p>
                  </div>

                  <div className="space-y-0.5">
                    <p>
                      <strong>CLIENTE:</strong> {termCustomer.name}
                    </p>
                    <p>
                      <strong>FONE:</strong> {termCustomer.phone}
                    </p>
                    <p>
                      <strong>CPF:</strong> {termCustomer.cpf}
                    </p>
                  </div>

                  <div className="my-3 space-y-0.5 border-y border-dashed border-slate-400 py-2">
                    <p>
                      <strong>LIMITE AUTORIZADO:</strong>{" "}
                      {formatCurrency(termCustomer.creditLimit)}
                    </p>
                    <p>
                      <strong>VENCIMENTO:</strong>{" "}
                      {extractDueDayLabel(termCustomer.dueDay)}
                    </p>
                    <p>
                      <strong>CHAVE PIX:</strong> {storeSettings.pixKey || storeSettings.cnpj}
                    </p>
                  </div>

                  <p className="text-[9px] leading-3.5 text-slate-700">
                    O(A) titular declara ter ciência e reconhece expressamente
                    como dívida líquida e certa todas as mercadorias retiradas
                    na modalidade caderneta até o limite fixado,
                    comprometendo-se ao pagamento pontual na data acordada.
                  </p>

                  <div className="mt-6 space-y-6 border-t border-dashed border-slate-400 pt-6 text-center">
                    <div className="border-t border-slate-600 pt-1">
                      <p className="font-bold">{termCustomer.name}</p>
                      <p className="text-[8px] uppercase text-slate-500">
                        ASSINATURA DO CLIENTE
                      </p>
                    </div>
                    <div className="border-t border-slate-600 pt-1">
                      <p className="font-bold">{effectiveCompanyName}</p>
                      <p className="text-[8px] uppercase text-slate-500">
                        VISTO DO ESTABELECIMENTO
                      </p>
                    </div>
                    <p className="text-[9px] text-slate-500">
                      {termCustomer.createdAt}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {pdfError && (
              <div
                role="alert"
                className="border-t border-rose-200 bg-rose-50 px-5 py-2 text-xs font-medium text-rose-700"
              >
                {pdfError}
              </div>
            )}

            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-3">
              <p className="text-[10px] text-slate-400">
                Dica: Pressione{" "}
                <kbd className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-sans text-[9px] font-semibold text-slate-600">
                  P
                </kbd>{" "}
                para abrir o PDF ou{" "}
                <kbd className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-sans text-[9px] font-semibold text-slate-600">
                  ESC
                </kbd>{" "}
                para fechar.
              </p>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setPdfError(null);
                    setTermCustomerId(null);
                  }}
                  className="rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  disabled={isGeneratingPdf}
                  onClick={() => {
                    void handleGenerateTermPdf("download");
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <ArrowDownTrayIcon aria-hidden="true" className="h-4 w-4 text-[#153488]" />
                  <span>{isGeneratingPdf ? "Gerando PDF..." : "Baixar PDF"}</span>
                </button>
                <button
                  type="button"
                  disabled={isGeneratingPdf}
                  onClick={() => {
                    void handleGenerateTermPdf("open");
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0f766e] px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#0d645d] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <PrinterIcon aria-hidden="true" className="h-4 w-4" />
                  <span>{isGeneratingPdf ? "Gerando PDF..." : "Imprimir / Abrir PDF"}</span>
                </button>
              </div>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
