import { copyFile, mkdir, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const publicRoot = join(projectRoot, "public");
const pdfWorkerSource = join(
  projectRoot,
  "node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs",
);

async function copy(source, target) {
  await mkdir(dirname(target), { recursive: true });
  await copyFile(source, target);
}

await copy(
  pdfWorkerSource,
  join(publicRoot, "pdf.worker.min.mjs"),
);
await copy(
  pdfWorkerSource,
  join(publicRoot, "pdf.worker-4.10.38.min.mjs"),
);
await copy(
  join(projectRoot, "node_modules/tesseract.js/dist/worker.min.js"),
  join(publicRoot, "ocr/worker.min.js"),
);
await copy(
  join(
    projectRoot,
    "node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
  ),
  join(publicRoot, "ocr/lang/eng.traineddata.gz"),
);

for (const file of [
  "tesseract-core-lstm.wasm.js",
  "tesseract-core-lstm.wasm",
  "tesseract-core-simd-lstm.wasm.js",
  "tesseract-core-simd-lstm.wasm",
  "tesseract-core-relaxedsimd-lstm.wasm.js",
  "tesseract-core-relaxedsimd-lstm.wasm",
])
  await copy(
    join(projectRoot, "node_modules/tesseract.js-core", file),
    join(publicRoot, "ocr/core", file),
  );

for (const file of ["zeta.js", "zetaHelper.js"])
  await copy(
    join(projectRoot, "node_modules/zetajs/source", file),
    join(publicRoot, "office/zetajs", file),
  );

for (const file of [
  "soffice.js",
  "soffice.wasm",
  "soffice.data",
  "soffice.data.js.metadata",
]) {
  const asset = join(publicRoot, "office/zetaoffice", file);
  const details = await stat(asset);
  if (!details.size) throw new Error(`Missing ZetaOffice runtime asset: ${file}`);
}

console.log("Prepared local PDF.js, OCR, and LibreOffice browser assets.");
