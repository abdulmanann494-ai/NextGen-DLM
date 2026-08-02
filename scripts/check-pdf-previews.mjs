import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const baseUrl = process.env.PDF_SMOKE_BASE_URL || "http://127.0.0.1:4173";
const chromePaths = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
].filter(Boolean);

const routes = [
  ["compress-pdf", "pdf"],
  ["pdf-to-word", "pdf"],
  ["pdf-to-jpg", "pdf"],
  ["pdf-to-excel", "pdf"],
  ["word-to-pdf", "Word document"],
  ["jpg-to-pdf", "image"],
  ["merge-pdf", "pdf"],
  ["split-pdf", "pdf"],
  ["delete-pdf-pages", "pdf"],
  ["password-protect-pdf", "pdf"],
  ["remove-pdf-password", "pdf"],
  ["sign-pdf", "pdf"],
  ["pdf-annotator", "pdf"],
  ["pdf-ocr", "pdf"],
  ["ppt-to-pdf", "presentation"],
  ["rotate-pdf", "pdf"],
  ["add-pdf-page-numbers", "pdf"],
  ["reverse-pdf-pages", "pdf"],
  ["clean-pdf-metadata", "pdf"],
  ["flatten-pdf", "pdf"],
];

const viewports = [
  { width: 360, height: 800, label: "360" },
  { width: 390, height: 844, label: "390" },
  { width: 768, height: 1024, label: "768" },
  { width: 1002, height: 730, label: "1002x730" },
  { width: 1440, height: 1000, label: "1440" },
];

const screenshotRoutes = new Set([
  "pdf-to-jpg",
  "merge-pdf",
  "password-protect-pdf",
  "pdf-ocr",
  "pdf-annotator",
  "word-to-pdf",
]);

async function reachable(url) {
  try {
    const response = await fetch(url);
    return response.ok;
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

async function createMultiPagePdf(pageCount = 20) {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
    const page = document.addPage([612, 792]);
    page.drawRectangle({
      x: 0,
      y: 718,
      width: 612,
      height: 74,
      color: rgb(0.39, 0.2, 0.9),
    });
    page.drawText(`THUMBNAIL FIXTURE / PAGE ${pageNumber}`, {
      x: 42,
      y: 750,
      size: 12,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText(`Real thumbnail page ${pageNumber}`, {
      x: 48,
      y: 640,
      size: 28,
      font: bold,
      color: rgb(0.05, 0.09, 0.2),
    });
    page.drawText("Every thumbnail must render independently.", {
      x: 48,
      y: 598,
      size: 14,
      font,
      color: rgb(0.28, 0.33, 0.44),
    });
  }
  return Buffer.from(await document.save());
}

async function inspectSettingsTypography(page) {
  return page.evaluate(() => {
    const settings = document.querySelector(
      ".workspace-settings-panel .benchmark-settings",
    );
    if (!settings) return { minTextSize: null, textCount: 0 };
    const elements = [
      ...settings.querySelectorAll(
        "span, strong, small, b, em, label, button, input, select, code",
      ),
    ].filter((element) => {
      const rect = element.getBoundingClientRect();
      const content =
        element instanceof HTMLInputElement
          ? element.value || element.placeholder
          : element.textContent || "";
      return rect.width > 0 && rect.height > 0 && content.trim().length > 0;
    });
    const sizes = elements
      .map((element) => Number.parseFloat(getComputedStyle(element).fontSize))
      .filter(Number.isFinite);
    return {
      minTextSize: sizes.length ? Math.min(...sizes) : null,
      textCount: sizes.length,
    };
  });
}

async function inspectLayout(page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const panel = document.querySelector(".workspace-preview-panel");
    const shell = document.querySelector(".pdf-preview-shell");
    const viewer = shell?.querySelector(".pdf-viewer-layout");
    const message = shell?.querySelector(".pdf-preview-message");
    const summary = shell?.querySelector(".pdf-source-summary");
    const content = viewer || message || summary;
    const metrics = shell?.querySelector(".pdf-preview-metrics");
    const stage = shell?.querySelector(".pdf-document-stage");
    const pageFrame = shell?.querySelector(".pdf-page-frame");
    const firstThumb = shell?.querySelector(".pdf-thumbnail-rail button");
    const buttons = shell ? [...shell.querySelectorAll("button")] : [];
    const text = shell
      ? [...shell.querySelectorAll("small, b, strong, em, button")]
      : [];
    const rect = (element) => {
      if (!element) return null;
      const bounds = element.getBoundingClientRect();
      return {
        left: bounds.left,
        top: bounds.top,
        right: bounds.right,
        bottom: bounds.bottom,
        width: bounds.width,
        height: bounds.height,
      };
    };
    const textSizes = text
      .map((element) => Number.parseFloat(getComputedStyle(element).fontSize))
      .filter(Number.isFinite);
    const buttonHeights = buttons.map(
      (element) => element.getBoundingClientRect().height,
    );
    const contentRect = rect(content);
    const metricsRect = rect(metrics);
    return {
      clientWidth: root.clientWidth,
      scrollWidth: root.scrollWidth,
      panel: rect(panel),
      shell: rect(shell),
      viewer: rect(viewer),
      message: rect(message),
      summary: rect(summary),
      metrics: metricsRect,
      stage: rect(stage),
      pageFrame: rect(pageFrame),
      firstThumb: rect(firstThumb),
      contentMetricGap:
        contentRect && metricsRect ? metricsRect.top - contentRect.bottom : null,
      minTextSize: textSizes.length ? Math.min(...textSizes) : null,
      minButtonHeight: buttonHeights.length ? Math.min(...buttonHeights) : null,
      status: shell?.getAttribute("data-preview-status") || "source",
      activePageImages: shell?.querySelectorAll(".pdf-page-frame > img").length || 0,
      thumbnailImages: shell?.querySelectorAll(".pdf-thumbnail-rail img").length || 0,
    };
  });
}

function assertLayout(layout, slug, viewport) {
  const label = `${slug} at ${viewport.label}`;
  assert.ok(layout.panel && layout.shell, `${label} is missing the shared preview`);
  assert.ok(
    layout.scrollWidth <= layout.clientWidth + 1,
    `${label} has horizontal page overflow`,
  );
  assert.ok(
    layout.shell.left >= layout.panel.left - 1 &&
      layout.shell.right <= layout.panel.right + 1,
    `${label} escapes its preview panel`,
  );
  assert.ok(layout.minTextSize >= 12, `${label} contains unreadable preview text`);
  assert.ok(
    layout.minButtonHeight === null || layout.minButtonHeight >= 39,
    `${label} contains a control smaller than 40px`,
  );
  assert.ok(
    layout.contentMetricGap === null || layout.contentMetricGap >= 0,
    `${label} has overlapping preview metrics`,
  );
  if (layout.viewer) {
    assert.ok(layout.viewer.height <= 600, `${label} viewer is excessively tall`);
    assert.ok(
      layout.firstThumb.height <= 160,
      `${label} stretches a thumbnail (${layout.firstThumb.height}px)`,
    );
    assert.ok(layout.stage && layout.pageFrame, `${label} is missing its page stage`);
    assert.ok(
      layout.pageFrame.width <= layout.stage.width + 1 &&
        layout.pageFrame.height <= layout.stage.height + 1,
      `${label} page escapes its stage`,
    );
  }
  if (layout.message)
    assert.ok(layout.message.height <= 240, `${label} has a giant error state`);
}

let preview;
let context;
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

  const outputDirectory = join(
    fileURLToPath(new URL("../", import.meta.url)),
    "outputs",
    "pdf-preview-baselines",
  );
  await mkdir(outputDirectory, { recursive: true });

  const profile = await mkdtemp(join(tmpdir(), "nextgen-pdf-preview-profile-"));
  context = await chromium.launchPersistentContext(profile, {
    executablePath:
      chromePaths.find((path) => path && process.platform === "win32") || undefined,
    headless: true,
  });
  const page = await context.newPage();

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    for (const [slug, sample] of routes) {
      await page.goto(`${baseUrl}/tools/pdf/${slug}`, {
        waitUntil: "domcontentloaded",
        timeout: 30_000,
      });
      await page
        .getByRole("button", { name: `Try sample ${sample}`, exact: true })
        .click();
      if (slug === "remove-pdf-password")
        await page
          .getByPlaceholder("Enter the correct password", { exact: true })
          .fill("Nextgen123!");
      const shell = page.locator(".pdf-preview-shell");
      await shell.waitFor({ state: "visible", timeout: 30_000 });
      if (!["word-to-pdf", "jpg-to-pdf", "ppt-to-pdf"].includes(slug))
        await shell.locator('[data-preview-status="ready"], .pdf-viewer-layout').waitFor({
          state: "visible",
          timeout: 30_000,
        });
      const layout = await inspectLayout(page);
      assertLayout(layout, slug, viewport);
      if (!["word-to-pdf", "ppt-to-pdf"].includes(slug))
        assert.ok(
          layout.activePageImages > 0,
          `${slug} at ${viewport.label} has no real selected-page image`,
        );
      if (!["word-to-pdf", "jpg-to-pdf", "ppt-to-pdf"].includes(slug)) {
        await page
          .locator(".pdf-thumbnail-rail img")
          .first()
          .waitFor({ state: "visible", timeout: 30_000 });
        assert.ok(
          (await page.locator(".pdf-thumbnail-rail img").count()) > 0,
          `${slug} at ${viewport.label} has no real page thumbnail`,
        );
      }
      const settingsTypography = await inspectSettingsTypography(page);
      assert.ok(
        settingsTypography.textCount > 0 &&
          settingsTypography.minTextSize >= 12,
        `${slug} at ${viewport.label} has unreadable settings text (${settingsTypography.minTextSize}px)`,
      );
      if (viewport.label === "1002x730" && screenshotRoutes.has(slug))
        await page.screenshot({
          path: join(outputDirectory, `${slug}-${viewport.label}.png`),
          fullPage: true,
        });
      console.log(`PASS preview ${slug} ${viewport.label}`);
    }

    await page.goto(`${baseUrl}/tools/pdf/webpage-to-pdf`, {
      waitUntil: "domcontentloaded",
      timeout: 30_000,
    });
    const helperLayout = await page.evaluate(() => ({
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      visible: Boolean(document.querySelector(".webpage-pdf-empty")),
    }));
    assert.ok(helperLayout.visible, `webpage helper is missing at ${viewport.label}`);
    assert.ok(
      helperLayout.scrollWidth <= helperLayout.clientWidth + 1,
      `webpage helper overflows at ${viewport.label}`,
    );
    console.log(`PASS preview webpage-to-pdf ${viewport.label}`);
  }

  await page.setViewportSize({ width: 1002, height: 730 });
  await page.goto(`${baseUrl}/tools/pdf/compress-pdf`, {
    waitUntil: "domcontentloaded",
  });
  await page.waitForLoadState("networkidle");
  await page
    .getByRole("button", { name: "Browse file", exact: true })
    .waitFor({ state: "visible", timeout: 30_000 });
  await page.locator('input[type="file"]').setInputFiles({
    name: "malformed.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("This is not a PDF document."),
  });
  const malformed = page.locator(
    '.pdf-preview-shell[data-preview-status="error"] .pdf-preview-message',
  );
  await malformed.waitFor({ state: "visible", timeout: 30_000 });
  const malformedLayout = await inspectLayout(page);
  assertLayout(malformedLayout, "malformed-pdf", { label: "1002x730" });
  assert.equal(malformedLayout.activePageImages, 0);
  await page.screenshot({
    path: join(outputDirectory, "malformed-pdf-1002x730.png"),
    fullPage: true,
  });

  await page.goto(`${baseUrl}/tools/pdf/remove-pdf-password`, {
    waitUntil: "domcontentloaded",
  });
  await page
    .getByRole("button", { name: "Try sample pdf", exact: true })
    .click();
  const passwordInput = page.getByPlaceholder("Enter the correct password", {
    exact: true,
  });
  await passwordInput.fill("");
  await page
    .locator('.pdf-preview-shell[data-preview-status="locked"]')
    .waitFor({ state: "visible", timeout: 30_000 });
  const lockedLayout = await inspectLayout(page);
  assertLayout(lockedLayout, "locked-pdf", { label: "1002x730" });
  await page.screenshot({
    path: join(outputDirectory, "locked-pdf-1002x730.png"),
    fullPage: true,
  });

  await page.goto(`${baseUrl}/tools/pdf/rotate-pdf`, {
    waitUntil: "domcontentloaded",
  });
  await page.waitForLoadState("networkidle");
  await page
    .getByRole("button", { name: "Browse file", exact: true })
    .waitFor({ state: "visible", timeout: 30_000 });
  await page.locator('input[type="file"]').setInputFiles({
    name: "twenty-page-thumbnail-fixture.pdf",
    mimeType: "application/pdf",
    buffer: await createMultiPagePdf(),
  });
  await page
    .locator('.pdf-preview-shell[data-preview-status="ready"]')
    .waitFor({ state: "visible", timeout: 30_000 });
  await page.waitForFunction(
    () => {
      const images = [...document.querySelectorAll(".pdf-thumbnail-rail img")];
      return (
        images.length === 12 &&
        images.every(
          (image) =>
            image instanceof HTMLImageElement &&
            image.complete &&
            image.naturalWidth > 0,
        )
      );
    },
    undefined,
    { timeout: 60_000 },
  );
  const seventhThumbnail = page.getByRole("button", {
    name: "Preview page 7",
    exact: true,
  });
  await seventhThumbnail.click();
  await page
    .locator('.pdf-page-frame img[alt="PDF page 7"]')
    .waitFor({ state: "visible", timeout: 30_000 });
  const thumbnailResult = await page.evaluate(() => ({
    thumbnailCount: document.querySelectorAll(".pdf-thumbnail-rail img").length,
    loadedCount: [...document.querySelectorAll(".pdf-thumbnail-rail img")].filter(
      (image) => image instanceof HTMLImageElement && image.naturalWidth > 0,
    ).length,
    activeAlt:
      document.querySelector(".pdf-page-frame img")?.getAttribute("alt") || "",
  }));
  assert.deepEqual(thumbnailResult, {
    thumbnailCount: 12,
    loadedCount: 12,
    activeAlt: "PDF page 7",
  });
  await page.screenshot({
    path: join(outputDirectory, "twenty-page-thumbnails-1002x730.png"),
    fullPage: true,
  });

} finally {
  if (context) await context.close();
  if (preview) preview.kill();
}
