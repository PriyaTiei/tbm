const express = require("express");

const {
  getHeadCheckList,
  getHeadMachineList,
  uploadImage,
  removeImage,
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
fs.mkdirSync(IMAGE_UPLOAD_DIR, { recursive: true });

const ALLOWED_IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg"]);
const ALLOWED_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/jpg"]);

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

//routes
headRouter.route("/headCheckList").get(getHeadCheckList);
headRouter.route("/headMachineList").get(getHeadMachineList);
headRouter.route("/allMachineList").get(getAllMachineList);
headRouter.route("/machine/:id").get(getHeadMachineById);
headRouter.route("/uploadImage").post(uploadSingleImage, uploadImage);
headRouter.route("/removeImage").post(removeImage).delete(removeImage);
headRouter.route("/saveData").post(upload.none(), saveData);
headRouter.route("/insertData").post(upload.none(), insertData);
headRouter.route("/delete/:id").delete(deleteCheckItem)
headRouter.route("/deleted-items").get(getDeletedCheckItems)

module.exports = headRouter;
