const express = require("express");

const {
  getHeadCheckList,
  getHeadMachineList,
  uploadImage,
  removeImage,
  uploadPdf,
  removePdf,
  getAllMachineList,
  getUploadImage,
  saveData,
  insertData,
  deleteCheckItem,
  getHeadMachineById,
  getDeletedCheckItems,
} = require("../controller/headCheckListController");
const headRouter = express.Router();

// multer for file handling
const fs = require("fs");
const multer = require("multer");
const path = require("path");

const IMAGE_UPLOAD_DIR = path.resolve(path.join(__dirname, "../public/images"));
const PDF_UPLOAD_DIR = path.resolve(path.join(__dirname, "../public/pdfs"));
fs.mkdirSync(IMAGE_UPLOAD_DIR, { recursive: true });
fs.mkdirSync(PDF_UPLOAD_DIR, { recursive: true });

const ALLOWED_IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg"]);
const ALLOWED_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/jpg"]);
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
    fs.mkdirSync(IMAGE_UPLOAD_DIR, { recursive: true });
    cb(null, IMAGE_UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + path.extname(file.originalname).toLowerCase());
  },
});

const upload = multer({
  storage: storage,
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const mime = String(file.mimetype || "").toLowerCase();
    if (ALLOWED_IMAGE_EXTS.has(ext) || ALLOWED_IMAGE_MIMES.has(mime)) {
      return cb(null, true);
    }
    return cb(new Error("Invalid image format. Please choose a .png or .jpg file."));
  },
});

const pdfStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    fs.mkdirSync(PDF_UPLOAD_DIR, { recursive: true });
    cb(null, PDF_UPLOAD_DIR);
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

const uploadSingleImage = (req, res, next) => {
  upload.single("image")(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      return res.status(400).json({
        success: false,
        message: `Image upload error: ${err.message}`,
      });
    }
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.message || "Failed to upload Image, choose correct Image file with file extension .png/.jpg",
      });
    }
    return next();
  });
};

const uploadCardPdfs = (req, res, next) => {
  pdfUpload.fields([
    { name: "pdfs", maxCount: 10 },
    { name: "pdf", maxCount: 1 },
  ])(req, res, (err) => {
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

//routes
headRouter.route("/headCheckList").get(getHeadCheckList);
headRouter.route("/headMachineList").get(getHeadMachineList);
headRouter.route("/allMachineList").get(getAllMachineList);
headRouter.route("/machine/:id").get(getHeadMachineById);
headRouter.route("/uploadImage").post(uploadSingleImage, uploadImage);
headRouter.route("/removeImage").post(removeImage).delete(removeImage);
headRouter.route("/uploadPdf").post(uploadCardPdfs, uploadPdf);
headRouter.route("/removePdf").post(removePdf).delete(removePdf);
headRouter.route("/saveData").post(upload.none(), saveData);
headRouter.route("/insertData").post(upload.none(), insertData);
headRouter.route("/delete/:id").delete(deleteCheckItem);
headRouter.route("/deleted-items").get(getDeletedCheckItems);

module.exports = headRouter;
