import fs from "node:fs";
import path from "node:path";
import chromium from "@sparticuz/chromium";
import puppeteer, { type Browser } from "puppeteer-core";
import {
  buildBookletTermFilename,
  buildBookletTermHtml,
  type BookletTermPdfPayload,
} from "@/lib/booklet-term-html";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function findLocalSystemBrowserExecutable(): string | null {
  const candidates: string[] = [];

  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    candidates.push(process.env.PUPPETEER_EXECUTABLE_PATH);
  }

  if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA ?? "";
    candidates.push(
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    );
    if (localAppData) {
      candidates.push(
        path.join(localAppData, "Google", "Chrome", "Application", "chrome.exe"),
        path.join(localAppData, "Microsoft", "Edge", "Application", "msedge.exe"),
      );
    }
  } else if (process.platform === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    );
  }

  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return null;
}

async function resolveBrowserLaunchOptions(): Promise<
  Parameters<typeof puppeteer.launch>[0]
> {
  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    return {
      executablePath: process.env.PUPPETEER_EXECUTABLE_PATH,
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
      ],
    };
  }

  if (process.platform === "linux") {
    return {
      args: chromium.args,
      executablePath: await chromium.executablePath(),
      headless: true,
    };
  }

  const localExecutable = findLocalSystemBrowserExecutable();
  if (!localExecutable) {
    throw new Error(
      "Nenhum navegador Chrome/Edge encontrado localmente. Defina PUPPETEER_EXECUTABLE_PATH para gerar PDFs com Puppeteer.",
    );
  }

  return {
    executablePath: localExecutable,
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
    ],
  };
}

function isValidPayload(raw: unknown): raw is BookletTermPdfPayload {
  if (!raw || typeof raw !== "object") return false;
  const candidate = raw as Partial<BookletTermPdfPayload>;
  if (candidate.format !== "a4" && candidate.format !== "80mm") return false;
  if (!candidate.company || typeof candidate.company !== "object") return false;
  if (!candidate.customer || typeof candidate.customer !== "object") return false;
  if (typeof candidate.company.nomeFantasia !== "string" || !candidate.company.nomeFantasia.trim()) {
    return false;
  }
  if (typeof candidate.customer.name !== "string" || !candidate.customer.name.trim()) {
    return false;
  }
  if (typeof candidate.customer.code !== "string" || !candidate.customer.code.trim()) {
    return false;
  }
  return true;
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Corpo JSON inválido para geração do termo em PDF." },
      { status: 400 },
    );
  }

  if (!isValidPayload(body)) {
    return Response.json(
      {
        error:
          "Dados obrigatórios ausentes ou inválidos (formato, estabelecimento ou cliente).",
      },
      { status: 400 },
    );
  }

  const html = buildBookletTermHtml(body);
  const filename = buildBookletTermFilename(body.customer.code, body.format);

  let browser: Browser | null = null;
  try {
    const launchOptions = await resolveBrowserLaunchOptions();
    browser = await puppeteer.launch(launchOptions);
    const page = await browser.newPage();

    await page.setViewport(
      body.format === "80mm"
        ? { width: 302, height: 900, deviceScaleFactor: 2 }
        : { width: 794, height: 1123, deviceScaleFactor: 2 },
    );

    // Bloqueia requisições externas (HTML 100% autocontido para evitar SSRF/timeouts)
    await page.setRequestInterception(true);
    page.on("request", (req) => {
      const url = req.url();
      if (url === "about:blank" || url.startsWith("data:")) {
        void req.continue();
      } else {
        void req.abort();
      }
    });

    await page.setContent(html, { waitUntil: "load" });

    const pdfBytes =
      body.format === "80mm"
        ? await (async () => {
            const contentHeightPx = await page.evaluate(
              () => document.documentElement.scrollHeight,
            );
            const heightMm = Math.max(120, Math.ceil(contentHeightPx * 0.264583) + 12);
            return page.pdf({
              width: "80mm",
              height: `${heightMm}mm`,
              printBackground: true,
              margin: { top: "4mm", right: "4mm", bottom: "4mm", left: "4mm" },
            });
          })()
        : await page.pdf({
            format: "A4",
            printBackground: true,
            preferCSSPageSize: true,
          });

    return new Response(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[caderneta/termo-pdf] Erro ao gerar PDF:", error);
    return Response.json(
      { error: "Não foi possível gerar o PDF do Termo de Abertura da Caderneta." },
      { status: 500 },
    );
  } finally {
    await browser?.close().catch(() => {});
  }
}
