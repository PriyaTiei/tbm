import React from "react";

export function parseFileList(val) {
  if (Array.isArray(val)) {
    return Array.from(
      new Set(
        val
          .map((v) => String(v || "").trim())
          .filter((v) => v && v !== "undefined" && v !== "null")
      )
    );
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed || trimmed === "undefined" || trimmed === "null") return [];
    return Array.from(
      new Set(
        trimmed
          .split(",")
          .map((v) => v.trim())
          .filter((v) => v && v !== "undefined" && v !== "null")
      )
    );
  }
  return [];
}

export function formatPdfDisplayName(filename) {
  const raw = String(filename || "").trim();
  if (!raw) return "Document.pdf";
  return raw.replace(/^\d{10,}-\d+-/, "") || raw;
}

export function buildPdfUrl(folder, filename) {
  return `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/assets/${folder}/${encodeURIComponent(
    filename
  )}`;
}

export const MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024;

export function validatePdfFiles(fileList) {
  const files = Array.from(fileList || []);
  for (const file of files) {
    const name = String(file?.name || "");
    if (!/\.pdf$/i.test(name)) {
      return { valid: false, error: `Invalid file "${name}". Only .pdf files are allowed.` };
    }
    if (file.size > MAX_PDF_SIZE_BYTES) {
      return { valid: false, error: `"${name}" exceeds the 10 MB maximum size limit.` };
    }
  }
  return { valid: true, files };
}

function PdfAttachmentList({
  pdfs,
  folder = "pdfs",
  onRemove,
  title,
  emptyText = null,
}) {
  const list = parseFileList(pdfs);
  if (list.length === 0) {
    return emptyText ? <div className="text-muted small">{emptyText}</div> : null;
  }

  return (
    <div className="mt-2">
      {title && (
        <div className="small fw-semibold text-secondary mb-1">
          <i className="bi bi-file-earmark-pdf-fill text-danger me-1"></i>
          {title} ({list.length})
        </div>
      )}
      <div className="d-flex flex-wrap gap-2">
        {list.map((filename) => (
          <div
            key={filename}
            className="d-inline-flex align-items-center gap-1 bg-light border rounded-pill px-2 py-1"
            style={{ maxWidth: "100%", fontSize: "0.78rem" }}
          >
            <i className="bi bi-file-earmark-pdf-fill text-danger"></i>
            <a
              href={buildPdfUrl(folder, filename)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-decoration-none text-dark text-truncate"
              style={{ maxWidth: "220px" }}
              title={`Open ${formatPdfDisplayName(filename)}`}
              onClick={(e) => e.stopPropagation()}
            >
              {formatPdfDisplayName(filename)}
            </a>
            {typeof onRemove === "function" && (
              <button
                type="button"
                className="btn btn-link text-danger p-0 ms-1 lh-1"
                style={{ fontSize: "0.9rem", textDecoration: "none" }}
                title={`Remove ${formatPdfDisplayName(filename)}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove(filename);
                }}
              >
                <i className="bi bi-x-circle-fill"></i>
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default PdfAttachmentList;
