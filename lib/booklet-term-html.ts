import { extractDueDayLabel } from "@/lib/market-booklet";

export type BookletTermFormat = "a4" | "80mm";

export interface BookletTermCompanyPayload {
  nomeFantasia: string;
  razaoSocial: string;
  cnpj: string;
  ie?: string;
  address?: string;
  phone?: string;
  pixKey?: string;
}

export interface BookletTermCustomerPayload {
  code: string;
  name: string;
  cpf: string;
  rg?: string;
  phone: string;
  creditLimit: number;
  dueDay: string;
  notes?: string;
  createdAt: string;
}

export interface BookletTermPdfPayload {
  format: BookletTermFormat;
  printTwoCopies?: boolean;
  company: BookletTermCompanyPayload;
  customer: BookletTermCustomerPayload;
}

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function formatCurrency(value: number): string {
  const safeValue = Number.isFinite(value) ? value : 0;
  return brlFormatter.format(safeValue);
}

/**
 * Escapa caracteres especiais HTML para impedir injeção no template renderizado pelo Puppeteer.
 */
export function escapeHtml(value: string): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Gera um nome de arquivo seguro para o PDF do Termo de Abertura da Caderneta.
 */
export function buildBookletTermFilename(
  code: string,
  format: BookletTermFormat,
): string {
  const sanitizedCode =
    String(code ?? "")
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, "") || "cliente";
  return `termo-caderneta-${sanitizedCode}-${format}.pdf`;
}

function renderA4CopyBlock(
  payload: BookletTermPdfPayload,
  viaLabel?: string,
): string {
  const { company, customer } = payload;

  const nomeFantasia = escapeHtml(company.nomeFantasia || "Estabelecimento");
  const razaoSocial = escapeHtml(company.razaoSocial || company.nomeFantasia || "");
  const cnpj = escapeHtml(company.cnpj || "Não informado");
  const ie = escapeHtml(company.ie || "Isento");
  const address = escapeHtml(company.address || "Endereço não informado");
  const storePhone = escapeHtml(company.phone || "Não informado");

  const code = escapeHtml(customer.code || "0001");
  const name = escapeHtml(customer.name);
  const cpf = escapeHtml(customer.cpf || "Não informado");
  const rg = escapeHtml(customer.rg || "Não informado");
  const phone = escapeHtml(customer.phone || "Não informado");
  const creditLimit = escapeHtml(formatCurrency(customer.creditLimit));
  const dueDay = escapeHtml(extractDueDayLabel(customer.dueDay || "05"));
  const notes = escapeHtml(customer.notes || "Nenhuma observação registrada");
  const createdAt = escapeHtml(customer.createdAt || new Date().toLocaleDateString("pt-BR"));
  const isCompact = Boolean(viaLabel);

  return `
    <article class="term-sheet ${isCompact ? "term-sheet--compact" : ""}">
      <div class="header-row">
        <div>
          <h1 class="company-name">${nomeFantasia}</h1>
          ${razaoSocial ? `<p class="company-legal">${razaoSocial}</p>` : ""}
          <p class="company-meta">CNPJ: ${cnpj} | IE: ${ie}</p>
          <p class="company-meta">${address} - Fone/WhatsApp: ${storePhone}</p>
        </div>
        <div class="badge-code">Caderneta Nº ${code}</div>
      </div>

      <div class="title-banner">
        <h2>Termo de Abertura e Adesão de Conta na Caderneta</h2>
        <p>Autorização de Limite de Crédito Rotativo e Venda a Prazo no Balcão</p>
      </div>

      <section class="card">
        <h3>1. DADOS CADASTRAIS DO(A) CLIENTE / TITULAR</h3>
        <div class="grid-2">
          <div>
            <span class="field-label">Nome Completo:</span>
            <strong class="field-value">${name}</strong>
          </div>
          <div>
            <span class="field-label">CPF:</span>
            <strong class="field-value">${cpf}</strong>
          </div>
          <div>
            <span class="field-label">WhatsApp / Telefone:</span>
            <strong class="field-value">${phone}</strong>
          </div>
          <div>
            <span class="field-label">RG:</span>
            <strong class="field-value">${rg}</strong>
          </div>
        </div>
      </section>

      <section class="card">
        <h3>2. CONDIÇÕES COMERCIAIS DO CRÉDITO APROVADO</h3>
        <div class="grid-3">
          <div class="metric-box">
            <span class="metric-label">LIMITE DE CRÉDITO APROVADO</span>
            <strong class="metric-value metric-value--green">${creditLimit}</strong>
          </div>
          <div class="metric-box">
            <span class="metric-label">DIA DO VENCIMENTO</span>
            <strong class="metric-value">${dueDay}</strong>
          </div>
          <div class="metric-box">
            <span class="metric-label">MEIOS DE QUITAÇÃO ACEITOS</span>
            <strong class="metric-value metric-value--sm">Dinheiro no caixa, Pix ou Débito</strong>
          </div>
        </div>
        <div class="notes-box">
          <strong>Observações/Pessoas Autorizadas:</strong> ${notes}
        </div>
      </section>

      <section class="card">
        <h3>3. CLÁUSULAS E TERMOS DO ACORDO</h3>
        <div class="clauses">
          <p>
            <strong>Cláusula 1ª (Concessão de Limite):</strong> O ESTABELECIMENTO concede ao(à)
            CLIENTE o crédito rotativo estipulado neste termo para aquisição exclusiva de produtos
            de consumo de primeira necessidade nas dependências do comércio.
          </p>
          <p>
            <strong>Cláusula 2ª (Registro das Compras):</strong> A cada compra a prazo efetuada, o
            sistema informatizado emitirá o respectivo cupom detalhado de itens e registrará o débito
            correspondente na caderneta digital, cujo extrato poderá ser consultado ou solicitado a
            qualquer momento via WhatsApp ou balcão.
          </p>
        </div>
      </section>

      <div class="date-row">
        <span><strong>Documento emitido pelo PDV:</strong> Caderneta Digital</span>
        <span><strong>Data:</strong> ${createdAt}</span>
      </div>

      <div class="signatures">
        <div class="signature-line">
          <strong>${name}</strong>
          <span>Assinatura do(a) Titular da Conta (Cliente)</span>
        </div>
        <div class="signature-line">
          <strong>${nomeFantasia}</strong>
          <span>Pelo Estabelecimento Credor (Responsável)</span>
        </div>
      </div>

      ${viaLabel ? `<div class="via-footer">${escapeHtml(viaLabel)}</div>` : ""}
    </article>
  `;
}

/**
 * Monta HTML autocontido (sem recursos externos) para geração de PDF A4 ou Bobina 80mm.
 */
export function buildBookletTermHtml(payload: BookletTermPdfPayload): string {
  const { format, printTwoCopies = false, company, customer } = payload;

  if (format === "80mm") {
    const nomeFantasia = escapeHtml(company.nomeFantasia || "Estabelecimento");
    const razaoSocial = escapeHtml(company.razaoSocial || company.nomeFantasia || "");
    const cnpj = escapeHtml(company.cnpj || "Não informado");
    const address = escapeHtml(company.address || "Endereço não informado");
    const storePhone = escapeHtml(company.phone || "Não informado");
    const pixKey = escapeHtml(company.pixKey || company.cnpj || "Não informada");

    const code = escapeHtml(customer.code || "0001");
    const name = escapeHtml(customer.name);
    const phone = escapeHtml(customer.phone || "Não informado");
    const cpf = escapeHtml(customer.cpf || "Não informado");
    const creditLimit = escapeHtml(formatCurrency(customer.creditLimit));
    const dueDay = escapeHtml(extractDueDayLabel(customer.dueDay || "05"));
    const createdAt = escapeHtml(customer.createdAt || new Date().toLocaleDateString("pt-BR"));

    return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <title>Termo de Abertura da Caderneta (80mm)</title>
    <style>
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 0;
        background: #ffffff;
        color: #0f172a;
        font-family: "Courier New", Courier, monospace;
      }
      .ticket {
        width: 72mm;
        margin: 0 auto;
        padding: 2mm 1mm;
        font-size: 9.5px;
        line-height: 1.4;
      }
      .center { text-align: center; }
      .upper { text-transform: uppercase; }
      .bold { font-weight: 700; }
      .store-title {
        font-size: 12px;
        font-weight: 700;
        text-transform: uppercase;
        margin: 0 0 2px;
      }
      .ticket p { margin: 1.5px 0; }
      .divider {
        border-top: 1px dashed #64748b;
        border-bottom: 1px dashed #64748b;
        padding: 6px 0;
        margin: 8px 0;
      }
      .legal {
        font-size: 8.5px;
        line-height: 1.35;
        color: #334155;
        margin-top: 6px;
      }
      .sig-section {
        margin-top: 14px;
        border-top: 1px dashed #64748b;
        padding-top: 16px;
        text-align: center;
      }
      .sig-block {
        margin-top: 16px;
        border-top: 1px solid #334155;
        padding-top: 3px;
      }
      .sig-block:first-child { margin-top: 8px; }
      .sig-caption {
        font-size: 8px;
        text-transform: uppercase;
        color: #475569;
      }
      .date-foot {
        margin-top: 10px;
        font-size: 8.5px;
        color: #475569;
      }
    </style>
  </head>
  <body>
    <main class="ticket">
      <div class="center">
        <p class="store-title">${nomeFantasia}</p>
        ${razaoSocial ? `<p>${razaoSocial}</p>` : ""}
        <p>CNPJ: ${cnpj}</p>
        <p>${address}</p>
        <p>Tel: ${storePhone}</p>
      </div>

      <div class="divider center">
        <p class="bold">TERMO DE ADESÃO DA CADERNETA</p>
        <p>CONTA Nº ${code}</p>
      </div>

      <div>
        <p><strong>CLIENTE:</strong> ${name}</p>
        <p><strong>FONE:</strong> ${phone}</p>
        <p><strong>CPF:</strong> ${cpf}</p>
      </div>

      <div class="divider">
        <p><strong>LIMITE AUTORIZADO:</strong> ${creditLimit}</p>
        <p><strong>VENCIMENTO:</strong> Todo dia ${dueDay}</p>
        <p><strong>CHAVE PIX:</strong> ${pixKey}</p>
      </div>

      <p class="legal">
        O(A) titular declara ter ciência e reconhece expressamente como dívida líquida e certa
        todas as mercadorias retiradas na modalidade caderneta até o limite fixado,
        comprometendo-se ao pagamento pontual na data acordada.
      </p>

      <div class="sig-section">
        <div class="sig-block">
          <p class="bold">${name}</p>
          <p class="sig-caption">ASSINATURA DO CLIENTE</p>
        </div>
        <div class="sig-block">
          <p class="bold">${nomeFantasia}</p>
          <p class="sig-caption">VISTO DO ESTABELECIMENTO</p>
        </div>
        <p class="date-foot">${createdAt}</p>
      </div>
    </main>
  </body>
</html>`;
  }

  const bodyContent = printTwoCopies
    ? `
      <div class="two-copies-wrapper">
        ${renderA4CopyBlock(payload, "1ª Via — Arquivo do Estabelecimento Comercial")}
        <div class="cut-line"><span>✂ Recorte aqui</span></div>
        ${renderA4CopyBlock(payload, "2ª Via — Titular do Crédito")}
      </div>
    `
    : renderA4CopyBlock(payload);

  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <title>Termo de Abertura da Caderneta (A4)</title>
    <style>
      @page {
        size: A4;
        margin: ${printTwoCopies ? "7mm 10mm" : "12mm 14mm"};
      }
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 0;
        background: #ffffff;
        color: #1e293b;
        font-family: Arial, Helvetica, sans-serif;
      }
      .two-copies-wrapper {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .cut-line {
        position: relative;
        border-top: 1.5px dashed #94a3b8;
        margin: 4px 0;
        text-align: center;
      }
      .cut-line span {
        position: relative;
        top: -8px;
        background: #ffffff;
        padding: 0 8px;
        font-size: 8.5px;
        color: #64748b;
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }
      .term-sheet {
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        padding: 18px 20px;
        background: #ffffff;
      }
      .term-sheet--compact {
        padding: 10px 14px;
      }
      .header-row {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
        border-bottom: 1px solid #cbd5e1;
        padding-bottom: 8px;
      }
      .company-name {
        margin: 0;
        font-size: ${printTwoCopies ? "14px" : "17px"};
        font-weight: 700;
        color: #0f172a;
      }
      .company-legal {
        margin: 2px 0 0;
        font-size: ${printTwoCopies ? "9.5px" : "11px"};
        font-weight: 600;
        color: #334155;
      }
      .company-meta {
        margin: 1px 0 0;
        font-size: ${printTwoCopies ? "8.5px" : "10px"};
        color: #64748b;
      }
      .badge-code {
        flex-shrink: 0;
        border: 1px solid #cbd5e1;
        background: #f8fafc;
        border-radius: 6px;
        padding: 5px 10px;
        font-size: ${printTwoCopies ? "9.5px" : "11px"};
        font-weight: 700;
        color: #334155;
      }
      .title-banner {
        margin-top: ${printTwoCopies ? "7px" : "12px"};
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        padding: ${printTwoCopies ? "5px 8px" : "8px 12px"};
        text-align: center;
      }
      .title-banner h2 {
        margin: 0;
        font-size: ${printTwoCopies ? "11px" : "13px"};
        font-weight: 700;
        color: #0f172a;
      }
      .title-banner p {
        margin: 2px 0 0;
        font-size: ${printTwoCopies ? "8.5px" : "10px"};
        color: #64748b;
      }
      .card {
        margin-top: ${printTwoCopies ? "7px" : "12px"};
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        padding: ${printTwoCopies ? "8px 10px" : "12px 14px"};
      }
      .card h3 {
        margin: 0 0 ${printTwoCopies ? "6px" : "10px"};
        padding-bottom: ${printTwoCopies ? "4px" : "6px"};
        border-bottom: 1px solid #f1f5f9;
        font-size: ${printTwoCopies ? "9px" : "10.5px"};
        font-weight: 700;
        text-transform: uppercase;
        color: #475569;
      }
      .grid-2 {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: ${printTwoCopies ? "6px 12px" : "10px 16px"};
      }
      .field-label {
        display: block;
        font-size: ${printTwoCopies ? "8.5px" : "10px"};
        color: #64748b;
      }
      .field-value {
        display: block;
        font-size: ${printTwoCopies ? "10.5px" : "12px"};
        color: #0f172a;
      }
      .grid-3 {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: ${printTwoCopies ? "6px" : "10px"};
      }
      .metric-box {
        border: 1px solid #10b981;
        border-radius: 6px;
        padding: ${printTwoCopies ? "5px 8px" : "8px 10px"};
      }
      .metric-label {
        display: block;
        font-size: ${printTwoCopies ? "7.5px" : "9px"};
        font-weight: 600;
        text-transform: uppercase;
        color: #64748b;
      }
      .metric-value {
        display: block;
        margin-top: 2px;
        font-size: ${printTwoCopies ? "10.5px" : "12.5px"};
        font-weight: 700;
        color: #0f172a;
      }
      .metric-value--green { color: #059669; }
      .metric-value--sm { font-size: ${printTwoCopies ? "9.5px" : "11px"}; }
      .notes-box {
        margin-top: ${printTwoCopies ? "6px" : "10px"};
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        padding: ${printTwoCopies ? "4px 8px" : "7px 10px"};
        font-size: ${printTwoCopies ? "8.5px" : "10px"};
        color: #475569;
      }
      .clauses p {
        margin: 0 0 5px;
        font-size: ${printTwoCopies ? "8.5px" : "10px"};
        line-height: ${printTwoCopies ? "1.32" : "1.48"};
        color: #475569;
      }
      .clauses p:last-child { margin-bottom: 0; }
      .date-row {
        display: flex;
        justify-content: space-between;
        margin-top: ${printTwoCopies ? "7px" : "12px"};
        font-size: ${printTwoCopies ? "8.5px" : "10px"};
        color: #475569;
      }
      .signatures {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 28px;
        margin-top: ${printTwoCopies ? "22px" : "34px"};
        text-align: center;
      }
      .signature-line {
        border-top: 1px solid #64748b;
        padding-top: 4px;
        font-size: ${printTwoCopies ? "9px" : "10.5px"};
      }
      .signature-line strong {
        display: block;
        color: #0f172a;
      }
      .signature-line span {
        color: #64748b;
        font-size: ${printTwoCopies ? "8px" : "9.5px"};
      }
      .via-footer {
        margin-top: 8px;
        border-top: 1px solid #bfdbfe;
        padding-top: 4px;
        text-align: center;
        font-size: 8.5px;
        font-weight: 600;
        color: #64748b;
      }
    </style>
  </head>
  <body>
    ${bodyContent}
  </body>
</html>`;
}
