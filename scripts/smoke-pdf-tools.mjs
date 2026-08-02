import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import { chromium } from "playwright-core";

const baseUrl = process.env.PDF_SMOKE_BASE_URL || "http://127.0.0.1:4173";
const DEMO_PDF_PASSWORD = "Nextgen123!";
const chromePaths = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
].filter(Boolean);
const localSmoke = ["127.0.0.1", "localhost"].includes(new URL(baseUrl).hostname);

function isExpectedRuntimeConsoleMessage(value) {
  if (
    /^QRect\(/.test(value) ||
    value.startsWith("QObject::connect(QWindow, QtFrame)") ||
    value.startsWith("warning: unsupported syscall: __syscall_mprotect")
  )
    return true;
  if (!localSmoke) return false;
  return (
    value.includes("https://nextgendlm.site/site.webmanifest") ||
    value === "Failed to load resource: net::ERR_FAILED"
  );
}

const cases = [
  ["compress-pdf", "pdf", "Compress PDF", "pdf"],
  ["pdf-to-word", "pdf", "Convert to Word", "docx"],
  ["pdf-to-jpg", "pdf", "Convert to JPG", "zip"],
  ["pdf-to-excel", "pdf", "Convert to Excel", "xlsx"],
  ["word-to-pdf", "Word document", "Create PDF", "pdf"],
  ["jpg-to-pdf", "image", "Create PDF", "pdf"],
  ["merge-pdf", "pdf", "Merge PDFs", "pdf"],
  ["split-pdf", "pdf", "Split PDF", "zip"],
  ["delete-pdf-pages", "pdf", "Remove Page", "pdf"],
  ["password-protect-pdf", "pdf", "Protect PDF", "pdf"],
  ["remove-pdf-password", "pdf", "Unlock PDF", "pdf"],
  ["sign-pdf", "pdf", "Sign PDF", "pdf"],
  ["pdf-annotator", "pdf", "Annotate PDF", "pdf"],
  ["pdf-ocr", "pdf", "Extract Text", "ocr"],
  ["ppt-to-pdf", "presentation", "Create PDF", "pdf"],
  ["rotate-pdf", "pdf", "Rotate PDF", "pdf"],
  ["add-pdf-page-numbers", "pdf", "Add Page Numbers", "pdf"],
  ["reverse-pdf-pages", "pdf", "Reverse Pages", "pdf"],
  ["clean-pdf-metadata", "pdf", "Clean Metadata", "pdf"],
  ["flatten-pdf", "pdf", "Flatten PDF", "pdf"],
];

function signature(bytes, type) {
  if (type === "pdf") return Buffer.from(bytes.subarray(0, 5)).toString() === "%PDF-";
  if (["zip", "docx", "xlsx"].includes(type))
    return bytes[0] === 0x50 && bytes[1] === 0x4b;
  return bytes.length > 0;
}

async function pdfText(bytes) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const document = await pdfjs.getDocument({
    data: Uint8Array.from(bytes),
    standardFontDataUrl: new URL(
      "../node_modules/pdfjs-dist/standard_fonts/",
      import.meta.url,
    ).href,
  }).promise;
  const pages = [];
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    pages.push(
      content.items
        .filter((item) => "str" in item)
        .map((item) => item.str)
        .join(" "),
    );
  }
  return pages;
}

async function verifyArtifact(slug, type, bytes) {
  assert.ok(signature(bytes, type), `${slug} has an invalid ${type} signature`);
  if (type === "docx") {
    const archive = await JSZip.loadAsync(bytes);
    assert.ok(archive.file("word/document.xml"), "DOCX is missing word/document.xml");
    return;
  }
  if (type === "xlsx") {
    const ExcelModule = await import("exceljs");
    const ExcelJS = ExcelModule.default ?? ExcelModule;
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes);
    assert.equal(workbook.worksheets.length, 3, "XLSX should have one worksheet per page");
    return;
  }
  if (type === "zip") {
    const archive = await JSZip.loadAsync(bytes);
    const files = Object.values(archive.files).filter((entry) => !entry.dir);
    const wantedExtension = slug === "pdf-to-jpg" ? ".jpg" : ".pdf";
    const wanted = files.filter((entry) => entry.name.endsWith(wantedExtension));
    assert.equal(wanted.length, 3, `${slug} should contain three ${wantedExtension} files`);
    for (const entry of wanted) {
      const content = await entry.async("uint8array");
      assert.ok(
        wantedExtension === ".jpg"
          ? content[0] === 0xff && content[1] === 0xd8
          : Buffer.from(content.subarray(0, 5)).toString() === "%PDF-",
        `${entry.name} has an invalid signature`,
      );
      if (wantedExtension === ".pdf")
        assert.equal((await PDFDocument.load(content)).getPageCount(), 1);
    }
    return;
  }
  if (type !== "pdf") return;
  if (slug === "password-protect-pdf") {
    const { PDF } = await import("@libpdf/core");
    const protectedPdf = await PDF.load(Uint8Array.from(bytes), {
      credentials: DEMO_PDF_PASSWORD,
    });
    assert.equal(protectedPdf.isEncrypted, true, "protected PDF is not encrypted");
    return;
  }

  if (slug === "remove-pdf-password") {
    const { PDF } = await import("@libpdf/core");
    const unlockedPdf = await PDF.load(Uint8Array.from(bytes));
    assert.equal(unlockedPdf.isEncrypted, false, "unlocked PDF remains encrypted");
  }

  const document = await PDFDocument.load(bytes);
  const expectedPages = new Map([
    ["compress-pdf", 1],
    ["word-to-pdf", 1],
    ["jpg-to-pdf", 1],
    ["merge-pdf", 6],
    ["delete-pdf-pages", 2],
    ["remove-pdf-password", 3],
    ["sign-pdf", 3],
    ["pdf-annotator", 3],
    ["ppt-to-pdf", 1],
    ["rotate-pdf", 3],
    ["add-pdf-page-numbers", 3],
    ["reverse-pdf-pages", 3],
    ["clean-pdf-metadata", 3],
    ["flatten-pdf", 1],
  ]);
  if (expectedPages.has(slug))
    assert.equal(document.getPageCount(), expectedPages.get(slug), `${slug} page count`);
  if (slug === "rotate-pdf")
    document.getPages().forEach((page) => assert.equal(page.getRotation().angle, 90));
  if (slug === "clean-pdf-metadata") {
    assert.ok(!document.getTitle());
    assert.ok(!document.getAuthor());
    assert.ok(!document.getSubject());
  }
  if (slug === "flatten-pdf")
    assert.equal(document.getForm().getFields().length, 0);
  if (slug === "ppt-to-pdf") {
    const { width, height } = document.getPage(0).getSize();
    assert.equal(Math.round(width), 960);
    assert.equal(Math.round(height), 540);
  }
  if (
    [
      "word-to-pdf",
      "sign-pdf",
      "pdf-annotator",
      "add-pdf-page-numbers",
      "reverse-pdf-pages",
    ].includes(slug)
  ) {
    const pages = await pdfText(bytes);
    if (slug === "word-to-pdf") assert.match(pages.join(" "), /Nextgen DLM/i);
    if (slug === "sign-pdf") assert.match(pages[0], /Signed: Nextgen DLM/i);
    if (slug === "pdf-annotator") assert.match(pages[0], /Nextgen DLM/i);
    if (slug === "add-pdf-page-numbers") assert.match(pages[0], /1 \/ 3/);
    if (slug === "reverse-pdf-pages")
      assert.match(pages[0], /Private local processing/i);
  }
}

async function reachable(url) {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}

async function waitForServer(url) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (await reachable(url)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Static preview did not start at ${url}`);
}

let preview;
let context;
const downloads = await mkdtemp(join(tmpdir(), "nextgen-pdf-smoke-"));
try {
  if (!(await reachable(baseUrl))) {
    preview = spawn(
      process.execPath,
      [
        "scripts/serve-static-export.mjs",
        "dist/client",
        "127.0.0.1",
        new URL(baseUrl).port || "4173",
      ],
      { cwd: new URL("../", import.meta.url), stdio: "ignore" },
    );
    await waitForServer(baseUrl);
  }

  const profile = await mkdtemp(join(tmpdir(), "nextgen-pdf-smoke-profile-"));
  context = await chromium.launchPersistentContext(profile, {
    acceptDownloads: true,
    executablePath: chromePaths.find((path) => path && process.platform === "win32") || undefined,
    headless: true,
  });
  const page = await context.newPage();
  const failures = [];

  for (const [slug, sample, action, type] of cases) {
    const consoleErrors = [];
    const onConsole = (message) => {
      if (
        message.type() === "error" &&
        !isExpectedRuntimeConsoleMessage(message.text())
      )
        consoleErrors.push(message.text());
    };
    page.on("console", onConsole);
    try {
      await page.goto(`${baseUrl}/tools/pdf/${slug}`, {
        waitUntil: "domcontentloaded",
        timeout: 30_000,
      });
      await page.getByRole("button", { name: `Try sample ${sample}`, exact: true }).click();
      const actionButton = page.getByRole("button", { name: action, exact: true });
      await actionButton.waitFor({ state: "visible", timeout: 60_000 });
      if (slug === "password-protect-pdf") {
        assert.equal(
          await actionButton.isDisabled(),
          true,
          "Protect PDF should require a password before processing",
        );
        await page
          .getByPlaceholder("At least 8 characters", { exact: true })
          .fill(DEMO_PDF_PASSWORD);
      }
      if (slug === "remove-pdf-password") {
        assert.equal(
          await actionButton.isDisabled(),
          true,
          "Unlock PDF should require the current password before processing",
        );
        await page
          .getByPlaceholder("Enter the correct password", { exact: true })
          .fill(DEMO_PDF_PASSWORD);
        await page
          .locator('.pdf-preview-shell[data-preview-status="ready"]')
          .waitFor({ state: "visible", timeout: 60_000 });
      }
      if (["password-protect-pdf", "remove-pdf-password"].includes(slug))
        assert.equal(
          await actionButton.isEnabled(),
          true,
          `${slug} did not enable after a password was entered`,
        );
      await actionButton.click();
      await page.locator('.tool-page[data-state="result"]').waitFor({
        state: "visible",
        timeout:
          slug === "word-to-pdf"
            ? 600_000
            : slug === "pdf-ocr"
              ? 180_000
            : 60_000,
      });
      assert.equal(
        await page.locator(".tool-error").count(),
        0,
        `${slug} displayed an error`,
      );

      if (type === "ocr") {
        for (const label of ["Searchable OCR PDF", "Extracted text"]) {
          const downloadPromise = page.waitForEvent("download");
          await page.getByRole("button", { name: label, exact: true }).click();
          const download = await downloadPromise;
          const path = join(downloads, `${slug}-${download.suggestedFilename()}`);
          await download.saveAs(path);
          const bytes = await readFile(path);
          if (label.includes("PDF")) {
            assert.ok(signature(bytes, "pdf"));
            assert.equal((await PDFDocument.load(bytes)).getPageCount(), 1);
            assert.match((await pdfText(bytes)).join(" "), /Nextgen\s+DLM/i);
          }
          else assert.match(bytes.toString("utf8"), /Nextgen\s+DLM/i);
        }
      } else {
        const downloadPromise = page.waitForEvent("download");
        await page.getByRole("button", { name: "Download result", exact: true }).click();
        const download = await downloadPromise;
        const path = join(downloads, `${slug}-${download.suggestedFilename()}`);
        await download.saveAs(path);
        await verifyArtifact(slug, type, await readFile(path));
      }
      if (consoleErrors.length)
        throw new Error(`console errors: ${consoleErrors.join(" | ")}`);
      console.log(`PASS ${slug}`);
    } catch (error) {
      failures.push(`${slug}: ${error instanceof Error ? error.message : error}`);
      console.error(`FAIL ${failures.at(-1)}`);
    } finally {
      page.off("console", onConsole);
    }
  }

  await page.goto(`${baseUrl}/tools/pdf/webpage-to-pdf`, {
    waitUntil: "domcontentloaded",
  });
  await page
    .getByRole("button", { name: "Prepare Print Workflow", exact: true })
    .click();
  await page.locator(".webpage-pdf-result").waitFor({ state: "visible" });
  console.log("PASS webpage-to-pdf");

  for (const viewport of [
    { width: 360, height: 800, label: "360px mobile" },
    { width: 390, height: 844, label: "390px mobile" },
    { width: 768, height: 1024, label: "tablet" },
    { width: 1440, height: 1000, label: "desktop" },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto(`${baseUrl}/tools/pdf/compress-pdf`, {
      waitUntil: "domcontentloaded",
    });
    await page
      .getByRole("button", { name: "Try sample pdf", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Compress PDF", exact: true })
      .waitFor({ state: "visible" });
    const layout = await page.evaluate(() => {
      const root = document.documentElement;
      const workspace = document.querySelector(".tool-page");
      const rect = workspace?.getBoundingClientRect();
      return {
        scrollWidth: root.scrollWidth,
        clientWidth: root.clientWidth,
        workspaceLeft: rect?.left ?? -1,
        workspaceRight: rect?.right ?? -1,
      };
    });
    assert.ok(
      layout.scrollWidth <= layout.clientWidth + 1,
      `${viewport.label} has horizontal overflow (${layout.scrollWidth}px)`,
    );
    assert.ok(layout.workspaceLeft >= -1, `${viewport.label} workspace is clipped left`);
    assert.ok(
      layout.workspaceRight <= viewport.width + 1,
      `${viewport.label} workspace is clipped right`,
    );
    console.log(`PASS responsive ${viewport.label}`);
  }

  assert.deepEqual(failures, []);
} finally {
  if (context) await context.close();
  if (preview) preview.kill();
  await rm(downloads, { recursive: true, force: true });
}
