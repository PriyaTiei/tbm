const express = require("express");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const {
  createAbnormality,
  updateAbnormality,
  deleteAbnormality,
  getAbnormality,
  getAbnormalityAll,
  getAbnormalityByIdAndDate,
  uploadAbnormalityImages,
  uploadAbnormalityPdfs,
  removeAbnormalityPdf,
} = require("../controller/abnormalityController");
const abnormalityRouter = express.Router();

// Ensure upload folders exist
const ABNORMALITY_UPLOAD_DIR = path.resolve(path.join(__dirname, "../public/abnormalityImage"));
const ABNORMALITY_PDF_UPLOAD_DIR = path.resolve(path.join(__dirname, "../public/abnormalityPdf"));
fs.mkdirSync(ABNORMALITY_UPLOAD_DIR, { recursive: true });
fs.mkdirSync(ABNORMALITY_PDF_UPLOAD_DIR, { recursive: true });

const ALLOWED_PDF_EXTS = new Set([".pdf"]);
const ALLOWED_PDF_MIMES = new Set(["application/pdf"]);
const MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB per file

const sanitizePdfFilename = (originalname) => {
  const ext = path.extname(originalname || "");
  const baseName =
    path
      .basename(originalname || "document.pdf", ext)
      .replace(/[^a-zA-Z0-9._-]+/g, "_")
      .slice(0, 80) || "document";
  return `${Date.now()}-${Math.round(Math.random() * 1e6)}-${baseName}.pdf`;
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    fs.mkdirSync(ABNORMALITY_UPLOAD_DIR, { recursive: true });
    cb(null, ABNORMALITY_UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    console.log("Uploading file:", file);
    const ext = path.extname(file.originalname);
    const uniqueName = Date.now() + "-" + Math.round(Math.random() * 1e9) + ext;
    cb(null, uniqueName);
  },
});

const upload = multer({ storage });

const pdfStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    fs.mkdirSync(ABNORMALITY_PDF_UPLOAD_DIR, { recursive: true });
    cb(null, ABNORMALITY_PDF_UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    cb(null, sanitizePdfFilename(file.originalname));
  },
});

const pdfUpload = multer({
  storage: pdfStorage,
  limits: { fileSize: MAX_PDF_SIZE_BYTES },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const mime = String(file.mimetype || "").toLowerCase();
    if (
      ALLOWED_PDF_EXTS.has(ext) &&
      (!mime || mime === "application/octet-stream" || ALLOWED_PDF_MIMES.has(mime))
    ) {
      return cb(null, true);
    }
    return cb(new Error("Invalid PDF format. Please choose a .pdf file (max 10 MB)."));
  },
});

// Flexible upload middleware that handles both single and multiple images
const flexibleUpload = upload.fields([
  { name: "beforeImage", maxCount: 1 },
  { name: "afterImage", maxCount: 1 },
]);

const flexiblePdfUpload = pdfUpload.fields([
  { name: "beforePdfs", maxCount: 10 },
  { name: "afterPdfs", maxCount: 10 },
]);

const uploadAbnormalityPdfMiddleware = (req, res, next) => {
  flexiblePdfUpload(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      const msg =
        err.code === "LIMIT_FILE_SIZE"
          ? "PDF exceeds maximum allowed size of 10 MB"
          : `PDF upload error: ${err.message}`;
      return res.status(400).json({
        success: false,
        message: msg,
      });
    }
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.message || "Failed to upload PDF, choose a valid .pdf file (max 10 MB)",
      });
    }
    return next();
  });
};

// Abnormality Routes
abnormalityRouter.post("/create", createAbnormality);
abnormalityRouter
  .route("/update/:id")
  .put(updateAbnormality)
  .delete(deleteAbnormality);

abnormalityRouter.get("/find/:id", getAbnormality);
abnormalityRouter.get("/findByIdAndDate", getAbnormalityByIdAndDate);
abnormalityRouter.get("/find/fromDate/:fromDate/toDate/:toDate", getAbnormalityAll);

abnormalityRouter.post("/uploadPdf", uploadAbnormalityPdfMiddleware, uploadAbnormalityPdfs);
abnormalityRouter.route("/removePdf").post(removeAbnormalityPdf).delete(removeAbnormalityPdf);

// Modified upload route to handle both single and multiple images
abnormalityRouter.post(
  "/uploadImage",
  (req, res, next) => {
    flexibleUpload(req, res, function (err) {
      if (err instanceof multer.MulterError) {
        console.error("Multer error:", err);
        return res.status(400).json({
          success: false,
          message: "Multer upload error",
          error: err.message,
        });
      } else if (err) {
        console.error("Unknown upload error:", err);
        return res.status(500).json({
          success: false,
          message: "Unknown server error during file upload",
          error: err.message,
        });
      }

      const uploadedFiles = {};
      let totalFiles = 0;

      if (req.files && req.files.beforeImage && req.files.beforeImage.length > 0) {
        uploadedFiles.beforeImage = req.files.beforeImage[0];
        totalFiles++;
      }

      if (req.files && req.files.afterImage && req.files.afterImage.length > 0) {
        uploadedFiles.afterImage = req.files.afterImage[0];
        totalFiles++;
      }

      if (totalFiles === 0) {
        return res.status(400).json({
          success: false,
          message: "No files uploaded",
        });
      }

      if (totalFiles === 1 && uploadedFiles.beforeImage) {
        res.status(200).json({
          success: true,
          file: uploadedFiles.beforeImage,
          files: uploadedFiles,
          message: `${totalFiles} file(s) uploaded successfully`,
        });
      } else {
        res.status(200).json({
          success: true,
          files: uploadedFiles,
          totalFiles: totalFiles,
          message: `${totalFiles} file(s) uploaded successfully`,
        });
      }
    });
  }
);

module.exports = abnormalityRouter;
