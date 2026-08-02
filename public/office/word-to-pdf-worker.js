import { ZetaHelperThread } from "./zetajs/zetaHelper.js";

const zeta = new ZetaHelperThread();
const { css, zetajs } = zeta;
const hidden = new css.beans.PropertyValue({ Name: "Hidden", Value: true });
const overwrite = new css.beans.PropertyValue({
  Name: "Overwrite",
  Value: true,
});
const pdfExport = new css.beans.PropertyValue({
  Name: "FilterName",
  Value: "writer_pdf_Export",
});
let model;

function pdfFilterData(options = {}) {
  const imageDpi = [0, 150, 300, 600].includes(Number(options.imageDpi))
    ? Number(options.imageDpi)
    : 300;
  const quality = Math.min(
    100,
    Math.max(60, Math.round(Number(options.imageQuality ?? 90))),
  );
  const values = [
    new css.beans.PropertyValue({ Name: "UseLosslessCompression", Value: false }),
    new css.beans.PropertyValue({ Name: "Quality", Value: quality }),
    new css.beans.PropertyValue({
      Name: "ReduceImageResolution",
      Value: imageDpi > 0,
    }),
    new css.beans.PropertyValue({
      Name: "MaxImageResolution",
      Value: imageDpi || 300,
    }),
    new css.beans.PropertyValue({
      Name: "ExportBookmarks",
      Value: options.exportBookmarks !== false,
    }),
    new css.beans.PropertyValue({
      Name: "UseTaggedPDF",
      Value: options.taggedPdf !== false,
    }),
  ];
  if (options.pageRange) {
    values.push(
      new css.beans.PropertyValue({ Name: "PageRange", Value: options.pageRange }),
    );
  }
  return new css.beans.PropertyValue({ Name: "FilterData", Value: values });
}

function closeModel() {
  if (!model) return;
  try {
    const closeable = model.queryInterface(
      zetajs.type.interface(css.util.XCloseable),
    );
    closeable?.close(false);
  } catch {
    // The next conversion opens a fresh hidden document regardless.
  }
  model = undefined;
}

zeta.thrPort.onmessage = (event) => {
  const { cmd, id, sourcePath, targetPath, pdfOptions } = event.data || {};
  if (cmd !== "convert") throw new Error(`Unknown message command: ${cmd}`);
  try {
    closeModel();
    model = zeta.desktop.loadComponentFromURL(
      `file://${sourcePath}`,
      "_blank",
      0,
      [hidden],
    );
    if (!model) throw new Error("LibreOffice could not open this DOCX file.");
    model.storeToURL(`file://${targetPath}`, [
      overwrite,
      pdfExport,
      pdfFilterData(pdfOptions),
    ]);
    closeModel();
    zeta.thrPort.postMessage({ cmd: "converted", id, sourcePath, targetPath });
  } catch (error) {
    let message = "LibreOffice could not convert this Word document.";
    try {
      const exception = zetajs.catchUnoException(error);
      message = exception?.Message || error?.message || message;
    } catch {
      message = error?.message || message;
    }
    closeModel();
    zeta.thrPort.postMessage({
      cmd: "conversion-error",
      id,
      sourcePath,
      targetPath,
      error: message,
    });
  }
};

zeta.thrPort.postMessage({ cmd: "start" });
