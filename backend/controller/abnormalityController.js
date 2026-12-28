const fs = require("fs");
const path = require("path");
const catchAsyncError = require("../middleware/catchAsyncError");

const AbnormalityModel = require("../mongoSchema/abnormalityModel");

const CardRaisedModel = require("../mongoSchema/cardRaisedModel");

const HeadModel = require("../mongoSchema/chekItemModel");

const ApiFeatureAbnormality = require("../util/apiFeatureAbnormality");

const ErrorHandler = require("../util/errorHandling");

const { getStartDate, getEndDate } = require("../util/getISODate");

const { ObjectId } = require("../util/getObjectType");

const ABNORMALITY_PDF_UPLOAD_DIR = path.resolve(
  path.join(__dirname, "../public/abnormalityPdf")
);

function parsePdfList(value) {
  const list = Array.isArray(value)
    ? value.map((item) => String(item || "").trim())
    : value === undefined || value === null
    ? []
    : String(value)
        .split(",")
        .map((item) => item.trim());
  return Array.from(
    new Set(list.filter((item) => item && item !== "undefined" && item !== "null"))
  );
}

function removeAbnormalityPdfFile(filename) {
  const safeName = filename ? path.basename(String(filename).trim()) : "";
  if (
    !safeName ||
    safeName === "." ||
    safeName === ".." ||
    safeName === "undefined" ||
    safeName === "null"
  ) {
    return;
  }
  const filePath = path.resolve(ABNORMALITY_PDF_UPLOAD_DIR, safeName);
  if (!filePath.startsWith(ABNORMALITY_PDF_UPLOAD_DIR + path.sep)) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (err) {
    console.warn("Could not delete abnormality PDF from disk:", err.message);
  }
}

exports.createAbnormality = catchAsyncError(async (req, res, next) => {
  console.log(
    "*******************************************",
    req.body,
    "********************************************************",
  );
  const {
    checkItem,

    abnormality,

    countermeasure,

    targetDate,

    pic,

    line,

    processNo,

    spare,

    status,

    user,

    beforeImage,

    afterImage,

    beforePdfs,

    afterPdfs,

    pS,

    m_spec,
  } = req.body;

  const abnormalityItem = await AbnormalityModel.create({
    checkItem,

    abnormality,

    countermeasure,

    targetDate,

    pic,

    // user: req.user._id,

    user,

    line,

    processNo,

    spare,

    status,

    beforeImage,

    afterImage,

    beforePdfs: parsePdfList(beforePdfs),

    afterPdfs: parsePdfList(afterPdfs),

    pS,

    m_spec,
  });

  return res.status(200).json({ success: true, abnormalityItem });
});

exports.uploadAbnormalityPdfs = catchAsyncError(async (req, res, next) => {
  const beforeFiles = Array.isArray(req.files?.beforePdfs) ? req.files.beforePdfs : [];
  const afterFiles = Array.isArray(req.files?.afterPdfs) ? req.files.afterPdfs : [];
  const beforeFilenames = beforeFiles.map((f) => f.filename).filter(Boolean);
  const afterFilenames = afterFiles.map((f) => f.filename).filter(Boolean);

  if (beforeFilenames.length === 0 && afterFilenames.length === 0) {
    return res.status(400).json({
      success: false,
      message: "No PDF files uploaded",
    });
  }

  const rawId = req.body ? req.body._id : undefined;
  const _id = rawId !== undefined && rawId !== null ? String(rawId).trim() : "";

  if (!_id || _id === "undefined" || _id === "null") {
    return res.status(200).json({
      success: true,
      message: "PDF(s) uploaded successfully",
      beforePdfs: beforeFilenames,
      afterPdfs: afterFilenames,
    });
  }

  try {
    const existingDoc = await AbnormalityModel.findById(_id);
    if (!existingDoc) {
      [...beforeFilenames, ...afterFilenames].forEach(removeAbnormalityPdfFile);
      return res.status(404).json({
        success: false,
        message: "Abnormality not found",
      });
    }

    const updateFields = {};
    if (beforeFilenames.length > 0) {
      updateFields.beforePdfs = Array.from(
        new Set([...parsePdfList(existingDoc.beforePdfs), ...beforeFilenames])
      );
    }
    if (afterFilenames.length > 0) {
      updateFields.afterPdfs = Array.from(
        new Set([...parsePdfList(existingDoc.afterPdfs), ...afterFilenames])
      );
    }

    await AbnormalityModel.findByIdAndUpdate(_id, updateFields, { new: true });

    return res.status(200).json({
      success: true,
      message: "PDF(s) uploaded successfully",
      beforePdfs: updateFields.beforePdfs ?? parsePdfList(existingDoc.beforePdfs),
      afterPdfs: updateFields.afterPdfs ?? parsePdfList(existingDoc.afterPdfs),
      uploaded: { beforePdfs: beforeFilenames, afterPdfs: afterFilenames },
    });
  } catch (error) {
    [...beforeFilenames, ...afterFilenames].forEach(removeAbnormalityPdfFile);
    console.error("Abnormality PDF upload error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error during PDF upload",
      error: error.message,
    });
  }
});

exports.removeAbnormalityPdf = catchAsyncError(async (req, res, next) => {
  const rawId = req.body?._id ?? req.query?._id ?? req.params?.id;
  const rawFilename = req.body?.filename ?? req.query?.filename;
  const type = String(req.body?.type ?? req.query?.type ?? "after").trim().toLowerCase();
  const field = type === "before" ? "beforePdfs" : "afterPdfs";
  const _id = rawId !== undefined && rawId !== null ? String(rawId).trim() : "";
  const targets = parsePdfList(rawFilename);

  if (!_id || _id === "undefined" || _id === "null") {
    targets.forEach(removeAbnormalityPdfFile);
    return res.status(200).json({
      success: true,
      message: "PDF removed successfully",
    });
  }

  const existingDoc = await AbnormalityModel.findById(_id);
  if (!existingDoc) {
    return res.status(404).json({
      success: false,
      message: "Abnormality not found",
    });
  }
  if (targets.length === 0) {
    return res.status(400).json({
      success: false,
      message: "PDF filename is required",
    });
  }

  const targetSet = new Set(targets);
  const remaining = parsePdfList(existingDoc[field]).filter(
    (name) => !targetSet.has(name)
  );
  await AbnormalityModel.findByIdAndUpdate(_id, { [field]: remaining }, { new: true });
  targets.forEach(removeAbnormalityPdfFile);

  return res.status(200).json({
    success: true,
    message: "PDF removed successfully",
    [field]: remaining,
  });
});

exports.uploadAbnormalityImages = catchAsyncError(async (req, res, next) => {
  try {
    console.log("🧾 Received image upload request...");
    console.log("Body:", req.body);
    console.log("Files:", req.files);

    const { _id } = req.body;

    if (!_id) {
      return res.status(400).json({
        success: false,
        message: "Missing _id in form data",
      });
    }

    const beforeImage = req.files?.beforeImage?.[0]?.filename || null;
    const afterImage = req.files?.afterImage?.[0]?.filename || null;

    if (!beforeImage && !afterImage) {
      return res.status(400).json({
        success: false,
        message: "No image uploaded",
      });
    }

    const updateFields = {};
    if (beforeImage) updateFields.beforeImage = beforeImage;
    if (afterImage) updateFields.afterImage = afterImage;

    const updatedDoc = await AbnormalityModel.findByIdAndUpdate(
      _id,
      { $set: updateFields },
      { new: true },
    );

    if (!updatedDoc) {
      return res.status(404).json({
        success: false,
        message: "Abnormality not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Image(s) uploaded successfully",
      updated: updateFields,
    });
  } catch (error) {
    console.error("❌ Upload error:", error);
    res.status(500).json({
      success: false,
      message: "Server error during image upload",
      error: error.message,
    });
  }
});

// exports.updateAbnormality = catchAsyncError(async (req, res, next) => {

//   const id = req.params.id;

//   const abnormalityItem = await AbnormalityModel.findById(id);

//   if (!abnormalityItem) {

//     return next(new ErrorHandler("cannot find this Abnormality item", 404));

//   }

//   const {

//     abnormality,

//     countermeasure,

//     targetDate,

//     spare,

//     pic,

//     status,

//     checkItem,

//     user,

//     beforeImage,

//     afterImage,

//     m_spec

//   } = req.body;

//   abnormalityItem.abnormality = abnormality;

//   abnormalityItem.countermeasure = countermeasure;

//   abnormalityItem.spare = spare;

//   abnormalityItem.targetDate = targetDate;

//   abnormalityItem.pic = pic;

//   abnormalityItem.status = status;

//   abnormalityItem.user = user;

//   abnormalityItem.checkItem = checkItem;

//   abnormalityItem.beforeImage = beforeImage;

//   abnormalityItem.afterImage = afterImage;

//   abnormalityItem.m_spec = m_spec;

//   await abnormalityItem.save({ validateBeforeSave: false });

//   return res.status(201).json({ success: true, abnormalityItem });

// });

exports.updateAbnormality = catchAsyncError(async (req, res, next) => {
  const id = req.params.id;

  const abnormalityItem = await AbnormalityModel.findById(id);

  if (!abnormalityItem) {
    return next(new ErrorHandler("cannot find this Abnormality item", 404));
  }

  const {
    abnormality,
    countermeasure,
    targetDate,
    spare,
    pic,
    status,
    checkItem,
    user,
    beforeImage,
    afterImage,
    beforePdfs,
    afterPdfs,
    m_spec,
  } = req.body;

  // Update basic fields
  abnormalityItem.abnormality = abnormality;
  abnormalityItem.countermeasure = countermeasure;
  abnormalityItem.spare = spare;
  abnormalityItem.targetDate = targetDate;
  abnormalityItem.pic = pic;
  abnormalityItem.status = status;
  abnormalityItem.user = user;
  abnormalityItem.checkItem = checkItem;
  abnormalityItem.m_spec = m_spec;
  abnormalityItem.updatedAt = new Date();

  // ✅ ONLY update image fields if they are actually provided
  // This prevents overwriting existing images with null/undefined
  if (beforeImage !== undefined && beforeImage !== null && beforeImage !== "") {
    abnormalityItem.beforeImage = beforeImage;
  }

  if (afterImage !== undefined && afterImage !== null && afterImage !== "") {
    abnormalityItem.afterImage = afterImage;
  }
  if (beforePdfs !== undefined) {
    abnormalityItem.beforePdfs = parsePdfList(beforePdfs);
  }
  if (afterPdfs !== undefined) {
    abnormalityItem.afterPdfs = parsePdfList(afterPdfs);
  }

  await abnormalityItem.save({ validateBeforeSave: false });
  return res.status(201).json({ success: true, abnormalityItem });
});

exports.deleteAbnormality = catchAsyncError(async (req, res, next) => {
  const id = req.params.id;

  const abnormalityItem = await AbnormalityModel.findById(id);

  if (!abnormalityItem) {
    return next(new ErrorHandler("cannot find this abnormalityItem", 404));
  }

  await abnormalityItem.remove();

  res

    .status(201)

    .json({ success: true, message: "deleted Abnormality Item successfully" });
});

exports.getAbnormalityAll = catchAsyncError(async (req, res, next) => {
  const fromDate = req.params.fromDate;

  var toDate = req.params.toDate;

  var queryStr = req.query;

  var createdAt = { $gte: fromDate, $lt: toDate };

  let checkItemArray = [""];

  if (queryStr?.item) {
    checkItemArray = [];

    let checkItems = await HeadModel.find({
      workDetail: {
        $regex: queryStr.item,

        $options: "i",
      },
    });

    checkItems.map((item) => {
      checkItemArray.push(item._id.toString());
    });
  }

  if (queryStr.item && !checkItemArray.length) {
    return [];
  }

  const abnormailityFeature = new ApiFeatureAbnormality(
    AbnormalityModel.find(),
    queryStr,
    createdAt,
    checkItemArray,
  ).filter();

  //test comp

  const abnormalities = await abnormailityFeature.query.find({});
  for (let i = 0; i < abnormalities.length; i++) {
    // Look for a card specifically raised for this abnormality
    const card = await CardRaisedModel.findOne({
      abnormalityId: abnormalities[i]._id,
    }).sort({ createdAt: -1 });

    abnormalities[i] = abnormalities[i].toObject();
    console.log(
      "Abnormality ID:",
      abnormalities[i]._id.toString(),
      "Card Found:",
      card ? card.createdAt : "NOT FOUND",
    );
    // If a card was specifically raised for this abnormality, use that card's createdAt;
    // otherwise fallback to the date when the abnormality occurred/was reported on the checklist card.
    abnormalities[i].cardCreatedDate = card
      ? card.createdAt
      : abnormalities[i].createdAt;
  }

  if (abnormalities.length === 0) {
    return next(new ErrorHandler("Abnormalities list not found", 404));
  }

  const totalAbnormalities = abnormalities.length;

  // console.log(abnormalities)

  return res
    .status(201)
    .json({ success: true, totalAbnormalities, abnormalities });
});

exports.getAbnormality = catchAsyncError(async (req, res, next) => {
  const id = req.params.id;

  const abnormalityItem = await AbnormalityModel.findById(id)

    .populate("checkItem", "line method processNo")

    .populate("user", "name");

  if (!abnormalityItem) {
    return next(new ErrorHandler("cannot find this abnormalityItem", 404));
  }

  return res.status(201).json({ success: true, abnormalityItem });
});

exports.getAbnormalityByIdAndDate = catchAsyncError(async (req, res, next) => {
  const id = req.query.id;

  const date = req.query.date;

  console.log(date);

  var newQueryStr = {};

  if (id != "" && date != "") {
    newQueryStr["createdAt"] = {
      $lte: new Date(getEndDate(date)),

      $gte: new Date(getStartDate(date)),
    };
  }

  newQueryStr["checkItem"] = ObjectId(id);

  console.log(newQueryStr);

  const abnormalityItem = await AbnormalityModel.findOne(newQueryStr);

  if (abnormalityItem == null) {
    return res.status(201).json({ success: false });
  }

  return res.status(201).json({ success: true, abnormalityItem });
});
