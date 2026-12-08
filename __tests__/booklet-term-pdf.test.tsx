import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import BookletScreen from "@/app/modulos/mercados-padarias/booklet-screen";
import {
  buildBookletTermFilename,
  buildBookletTermHtml,
  escapeHtml,
  type BookletTermPdfPayload,
} from "@/lib/booklet-term-html";

const SAMPLE_PAYLOAD: BookletTermPdfPayload = {
  format: "a4",
  printTwoCopies: true,
  company: {
    nomeFantasia: "Mercadinho Central",
    razaoSocial: "Mercadinho Central Ltda",
    cnpj: "18.421.902/0001-34",
    ie: "109.832.441.110",
    address: "Rua das Flores, 100 - Centro",
    phone: "(83) 98765-4321",
    pixKey: "18421902000134",
  },
  customer: {
    code: "0001",
    name: "Maria Silva",
    cpf: "123.456.789-00",
    rg: "99.888.777",
    phone: "(83) 99999-0000",
    creditLimit: 500,
    dueDay: "Todo dia 10",
    notes: "Autorizado compra pelo cônjuge",
    createdAt: "08 de dezembro de 2026",
  },
};

describe("Geração de HTML/PDF do Termo de Abertura da Caderneta", () => {
  const originalFetch = global.fetch;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  afterEach(() => {
    global.fetch = originalFetch;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
  });

  it("escapa HTML perigoso e gera nome de arquivo sanitizado por formato", () => {
    expect(escapeHtml('<script>alert("x")</script> & \'teste\'')).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;teste&#39;",
    );
    expect(buildBookletTermFilename("0001 / teste", "a4")).toBe(
      "termo-caderneta-0001teste-a4.pdf",
    );
    expect(buildBookletTermFilename("", "80mm")).toBe(
      "termo-caderneta-cliente-80mm.pdf",
    );
  });

  it("gera HTML A4 com 1 via, A4 com 2 vias e Bobina 80mm com escape de XSS", () => {
    const htmlTwoCopies = buildBookletTermHtml({
      ...SAMPLE_PAYLOAD,
      format: "a4",
      printTwoCopies: true,
      customer: {
        ...SAMPLE_PAYLOAD.customer,
        name: 'João <img src=x onerror="alert(1)">',
      },
    });
    expect(htmlTwoCopies).toContain("size: A4;");
    expect(htmlTwoCopies).toContain("1ª Via — Arquivo do Estabelecimento Comercial");
    expect(htmlTwoCopies).toContain("2ª Via — Titular do Crédito");
    expect(htmlTwoCopies).toContain("Recorte aqui");
    expect(htmlTwoCopies).not.toContain("<img src=x");
    expect(htmlTwoCopies).toContain("João &lt;img src=x onerror=&quot;alert(1)&quot;&gt;");

    const htmlSingleCopy = buildBookletTermHtml({
      ...SAMPLE_PAYLOAD,
      format: "a4",
      printTwoCopies: false,
    });
    expect(htmlSingleCopy).not.toContain("1ª Via — Arquivo do Estabelecimento Comercial");

    const html80mm = buildBookletTermHtml({
      ...SAMPLE_PAYLOAD,
      format: "80mm",
    });
    expect(html80mm).toContain("TERMO DE ADESÃO DA CADERNETA");
    expect(html80mm).toContain("width: 72mm;");
    expect(html80mm).toContain("CHAVE PIX:");
    expect(html80mm).toContain("Mercadinho Central");
  });

  it("aciona /api/mercados-padarias/caderneta/termo-pdf ao clicar em Baixar PDF no modal", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(new Blob(["%PDF-1.4 mock"], { type: "application/pdf" }), {
        status: 200,
        headers: { "Content-Type": "application/pdf" },
      }),
    );
    global.fetch = mockFetch as unknown as typeof fetch;

    const createUrlSpy = vi.fn(() => "blob:mock-pdf-url");
    const revokeUrlSpy = vi.fn();
    URL.createObjectURL = createUrlSpy;
    URL.revokeObjectURL = revokeUrlSpy;

    render(
      <BookletScreen
        companyName="Mercadinho Central"
        initialCustomers={[
          {
            id: "cust-pdf-1",
            code: "0001",
            name: "Maria Silva",
            phone: "(83) 99999-0000",
            cpf: "123.456.789-00",
            rg: "99.888.777",
            creditLimit: 500,
            balance: 0,
            dueDay: "Todo dia 10",
            notes: "Sem restrições",
            createdAt: "08 de dezembro de 2026",
            entries: [],
          },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Termo/i }));
    expect(
      screen.getByRole("dialog", { name: /Termo de Abertura da Caderneta/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Baixar PDF/i }));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/mercados-padarias/caderneta/termo-pdf");
    expect(init.method).toBe("POST");

    const parsedBody = JSON.parse(String(init.body)) as BookletTermPdfPayload;
    expect(parsedBody.format).toBe("a4");
    expect(parsedBody.printTwoCopies).toBe(true);
    expect(parsedBody.customer.name).toBe("Maria Silva");
    expect(parsedBody.company.nomeFantasia).toBe("Mercadinho Central");

    await waitFor(() => {
      expect(createUrlSpy).toHaveBeenCalledTimes(1);
    });
  });
});
