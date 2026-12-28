// const catchAsyncError = require("../middleware/catchAsyncError");
// const HeadModel = require("../mongoSchema/chekItemModel");
// const ApiFeatureHead = require("../util/apiFeatureHead");
// const ErrorHandler = require("../util/errorHandling");
// const mongoose = require("mongoose");

// async function addMeassurementFieldSpec(headCheckList) {
//   /*
//    ** Added By Prasad Munaga
//    ** This is for reading values from the user against each measurement
//    */
//   let tList = [];
//   let obj = {};
//   obj.m_spec_id = mongoose.Types.ObjectId();
//   obj.m_spec_lable = "Width";
//   obj.m_unit = "cm";
//   tList.push(obj);

//   obj = {};
//   obj.m_spec_id = mongoose.Types.ObjectId();
//   obj.m_spec_lable = "Heifht";
//   obj.m_unit = "cm";
//   tList.push(obj);

//   obj = {};
//   obj.m_spec_id = mongoose.Types.ObjectId();
//   obj.m_spec_lable = "Pressure";
//   obj.m_unit = "Pa";
//   tList.push(obj);

//   obj = {};
//   obj.m_spec_id = mongoose.Types.ObjectId();
//   obj.m_spec_lable = "Speed";
//   obj.m_unit = "m/s";
//   tList.push(obj);

//   var tArray = [];
//   headCheckList.forEach((check) => {
//     var tObj = check.toObject();
//     tObj.m_spec = tList;
//     tArray.push(tObj);
//     // console.log(check.m_spec);
//     // console.log(check);
//   });

//   return tArray;
//   /******************************************************* */
// }

// exports.getHeadCheckList = catchAsyncError(async (req, res, next) => {
//   // const { token } = req.cookies;
//   // console.log("cookie form getHeadChecklist");
//   // console.log("token :", token);
//   // console.log( req.query, "group query 1")
//   console.log("req----", req.query)
//   req.query.isDeleted =  { $exists: false } 


//   req.query = {
//     ...req.query,
//     $or: [{ isDeleted: { $exists: false } }, { isDeleted: false }],
//   };

//   const headObject = new ApiFeatureHead(HeadModel, req.query)
//     .search()
//     .filter()
//     .pagination(1);
//   var headCheckList = await headObject.query;

//   if (headCheckList.length === 0) {
//     return next(new ErrorHandler("could not find check list", 404));
//   }

//   const totalCount = await HeadModel.countDocuments(headObject.newQueryStr);

//   // headCheckList = await addMeassurementFieldSpec(headCheckList)

//   // return results
//   return res.status(201).json({ success: true, headCheckList, totalCount });
// });

// // TO display all card
// exports.getHeadMachineList = catchAsyncError(async (req, res, next) => {
//   // console.log("cookie form getHeadMachinelist ");
//   // const { token } = req.cookies;
//   // console.log(req.cookies);
//   // console.log("token :", token);
//   console.log("getHeadMachineList called with query:", req.query);

//   req.query = { ...req.query };
//   console.log(req.query);
//   // console.log( req.query, "group query 2")

//   req.query = {
//     ...req.query,
//     $or: [{ isDeleted: { $exists: false } }, { isDeleted: false }],
//   };
//   console.log("Modified req.query:", req.query);

//   // Use the updated query to filter documents

//   const headObject = new ApiFeatureHead(HeadModel, req.query).match();

//   const headCheckList = await headObject.query;
//   // console.log(headCheckList);
//   console.log("headCheckList length:", headCheckList.length);
//   console.log("headCheckList sample item:", headCheckList[0]);

//   if (headCheckList.length === 0) {
//     return next(new ErrorHandler("could not find check list", 404));
//   }

//   let queryStrClient = await headObject.newQueryStr;

//   const totalCount = await HeadModel.countDocuments({ ...queryStrClient });

//   const totalCountBlock = await HeadModel.countDocuments({
//     ...queryStrClient,
//     line: "Block",
//   });

//   const totalCountCrank = await HeadModel.countDocuments({
//     ...queryStrClient,
//     line: "Crank",
//   });

//   const totalCountHead = await HeadModel.countDocuments({
//     ...queryStrClient,
//     line: "Head",
//   });

//   // unique machne
//   let processNosUnique = [];
//   let machineData = [];
//   // let processCount=[]

//   // headCheckList.forEach((item) => {
//   //   let line = item._id.line;

//   //   const counts = {};
//   //   item.processList.forEach((el) => {
//   //     counts[el] = counts[el] ? (counts[el] += 1) : 1;
//   //   });

//   //   item.processList.forEach((e) => {
//   //     let ind = processNosUnique.indexOf(e);
//   //     if (ind === -1) {
//   //       processNosUnique.push(e);
//   //     }
//   //   });

//   //   machineData = [
//   //     ...machineData,
//   //     { line, processNos: processNosUnique, counts },
//   //   ];
//   //   processNosUnique = [];
//   // });
//   headCheckList.forEach((item) => {
//     let line = item._id.line;

//     const counts = {};
//     item.processList.forEach((el) => {
//       counts[el] = counts[el] ? (counts[el] += 1) : 1;
//     });

//     item.processList.forEach((e) => {
//       let ind = processNosUnique.indexOf(e);
//       if (ind === -1) {
//         processNosUnique.push(e);
//       }
//     });

//     machineData = [
//       ...machineData,
//       {
//         line,
//         processNos: processNosUnique,
//         counts,
//         matrixCardNo: item.matrixCardNo,
//         ledgerNo: item.ledgerNo,
//         day: item.day,
//         lineGroup: item.lineGroup,
//         machineNo: item.machineNo,
//         station: item.station,
//         inspectionItem: item.inspectionItem,
//         frequency: item.frequency,
//         areaToInspect: item.areaToInspect,
//         time: item.time,
//         inspectionMethod: item.inspectionMethod,
//         standardValue: item.standardValue,
//       },
//     ];
//     processNosUnique = [];
//   });

//   //Sorting with respect to line
//   machineData.sort((a, b) => {
//     let x = a.line;
//     let y = b.line;
//     if (x < y) {
//       return -1;
//     }
//     if (x > y) {
//       return 1;
//     }
//     return 0;
//   });

//   // return results
//   return res.status(200).json({
//     success: true,
//     machineData,
//     totalCount: { totalCountBlock, totalCountCrank, totalCountHead },
//   });
// });
// // exports.getHeadMachineList = async (req, res, next) => {
// //   try {
// //     console.log("getHeadMachineList called with query:", req.query);

// //     req.query = { ...req.query };
// //     console.log("Original req.query:", req.query);

// //     req.query = {
// //       ...req.query,
// //       $or: [
// //         { isDeleted: { $exists: false } },
// //         { isDeleted: false },
// //       ]
// //     };
// //     console.log("Modified req.query:", req.query);

// //     const headObject = new ApiFeatureHead(HeadModel, req.query).match();

// //     const headCheckList = await headObject.query;
// //     console.log("headCheckList length:", headCheckList.length);
// //     if (headCheckList.length > 0) {
// //       console.log("headCheckList sample item:", headCheckList[0]);
// //     } else {
// //       console.log("No documents matched the query");
// //     }

// //     if (headCheckList.length === 0) {
// //       return next(new ErrorHandler("could not find check list", 404));
// //     }

// //     let queryStrClient = await headObject.newQueryStr;

// //     const totalCount = await HeadModel.countDocuments({ ...queryStrClient });
// //     const totalCountBlock = await HeadModel.countDocuments({
// //       ...queryStrClient,
// //       line: "Block",
// //     });
// //     const totalCountCrank = await HeadModel.countDocuments({
// //       ...queryStrClient,
// //       line: "Crank",
// //     });
// //     const totalCountHead = await HeadModel.countDocuments({
// //       ...queryStrClient,
// //       line: "Head",
// //     });

// //     let processNosUnique = [];
// //     let machineData = [];

// //     headCheckList.forEach((item) => {
// //       console.log("Processing item in headCheckList:", item);

// //       let line = item._id.line;

// //       const counts = {};
// //       item.processList.forEach((el) => {
// //         counts[el] = counts[el] ? counts[el] + 1 : 1;
// //       });

// //       item.processList.forEach((e) => {
// //         if (!processNosUnique.includes(e)) {
// //           processNosUnique.push(e);
// //         }
// //       });

// //       machineData.push({
// //         line,
// //         processNos: processNosUnique,
// //         counts,
// //         matrixCardNo: item.matrixCardNo,
// //         ledgerNo: item.ledgerNo,
// //         day: item.day,
// //         lineGroup: item.lineGroup,
// //         machineNo: item.machineNo,
// //         station: item.station,
// //         inspectionItem: item.inspectionItem,
// //         frequency: item.frequency,
// //         areaToInspect: item.areaToInspect,
// //         time: item.time,
// //         inspectionMethod: item.inspectionMethod,
// //         standardValue: item.standardValue,
// //       });

// //       processNosUnique = [];
// //     });

// //     machineData.sort((a, b) => (a.line < b.line ? -1 : a.line > b.line ? 1 : 0));

// //     console.log("Sending response with machineData count:", machineData.length);

// //     return res.status(200).json({
// //       success: true,
// //       machineData,
// //       totalCount: { totalCountBlock, totalCountCrank, totalCountHead },
// //     });
// //   } catch (error) {
// //     console.error("Error in getHeadMachineList:", error);
// //     next(error);
// //   }
// // };


// exports.getAllMachineList = catchAsyncError(async (req, res, next) => {
//   const { token } = req.cookies;
//   console.log("cookie form getAllMachinelist");
//   console.log(token);
//   req.query = { ...req.query };

//   const headCheckList = await HeadModel.aggregate([
//     // { $match: req.query },
//     {
//       $match: {
//         ...req.query,
//         $or: [
//           { isDeleted: { $exists: false } },
//           { isDeleted: false },
//         ],
//       },
//     },

//     {
//       $group: {
//         _id: { line: "$line", processNo: "$processNo" },
//         processList: {
//           $push: {
//             id: "$_id",
//             checkItem: "$checkItem",
//             pS: "$pS",
//           },
//         },
//       },
//     },
//     {
//       $group: {
//         _id: "$_id.line",
//         processList: {
//           $push: {
//             processNo: "$_id.processNo",
//             processData: "$processList",
//           },
//         },
//       },
//     },
//   ]);

//   if (headCheckList.length === 0) {
//     return next(new ErrorHandler("could not find check list", 404));
//   }

//   let machineData = [];
//   // let processCount=[]

//   headCheckList.forEach((item) => {
//     let line = item._id;

//     const counts = {};
//     item.processList.forEach((el) => {
//       counts[el.processNo] = el.processData.length;
//     });

//     let processList = item.processList;
//     processList.sort((a, b) => {
//       let x = a.processNo;
//       let y = b.processNo;
//       if (x < y) {
//         return -1;
//       }
//       if (x > y) {
//         return 1;
//       }
//       return 0;
//     });

//     machineData = [...machineData, { line, processList, counts }];
//   });

//   //Sorting with respect to line
//   machineData.sort((a, b) => {
//     let x = a.line;
//     let y = b.line;
//     if (x < y) {
//       return -1;
//     }
//     if (x > y) {
//       return 1;
//     }
//     return 0;
//   });

//   // return results
//   return res.status(200).json({
//     success: true,
//     machineData,
//   });
// });

// exports.getHeadMachineById = catchAsyncError(async (req, res, next) => {
//   const id = req.params.id;
//   const machine = await HeadModel.findById(id);

//   if (!machine) {
//     return next(new ErrorHandler("could not find Machine", 404));
//   }

//   return res.status(200).json({
//     success: true,
//     data: machine,
//   });
// });

// exports.saveData = catchAsyncError(async (req, res, next) => {
//   const {
//     action,
//     cardNo,
//     criterion,
//     cycle,
//     d,
//     images,
//     line,
//     model,
//     processNo,
//     tool,
//     workDetail,
//     workOnePoint,
//     categoryCtrl,
//     commonItem,
//     // createdAt,
//     entryDate,
//     holidayOperation,
//     m,
//     methodWssNo,
//     pS,
//     prepManHr,
//     qualityOnePoint,
//     rS,
//     reason,
//     remark,
//     safetyOnePoint,
//     w,
//     wHr,
//     workManpower,
//     workTime,
//     y,
//     _id,
//     group,
//     m_spec,
//     tlVerify,
//     glVerify,
//   } = req.body;

//   console.log("group is: ", group);
//   //conver to int
//   function converToInt(y) {
//     const splitY = y.split(",");
//     const intY = splitY.map((item) => parseInt(item));
//     return intY;
//   }

//   const intD = converToInt(d);
//   const intW = converToInt(w);
//   const intM = converToInt(m);
//   const intY = converToInt(y);

//   // save in mongo db
//   const doc = await HeadModel.findById(_id);

//   if (!doc) {
//     return next(new ErrorHandler("could not find Item", 404));
//   }

//   const jsonMSpec = JSON.parse(m_spec);

//   HeadModel.findByIdAndUpdate(
//     _id,
//     {
//       action,
//       cardNo,
//       criterion,
//       cycle,
//       d: intD,
//       images,
//       line,
//       model,
//       processNo,
//       tool,
//       workDetail,
//       workOnePoint,
//       categoryCtrl,
//       commonItem,
//       // createdAt,
//       entryDate,
//       holidayOperation,
//       m: intM,
//       methodWssNo,
//       pS,
//       prepManHr,
//       qualityOnePoint,
//       rS,
//       reason,
//       remark,
//       safetyOnePoint,
//       w: intW,
//       wHr,
//       workManpower,
//       workTime,
//       y: intY,
//       group,
//       m_spec: jsonMSpec,
//       tlVerify,
//       glVerify,

//       // images: [req.file.filename],
//     },
//     (err, doc) => {
//       if (err) {
//         console.log("Could not save data", err);
//         return res.status(400).json({
//           success: false,
//           message: `Failed to upload Data, ${err.message} `,
//         });
//       } else {
//         return res.status(200).json({
//           success: true,
//           message: "Data uploaded successfully !",
//         });
//       }
//     }
//   );
// });

// exports.getDeletedCheckItems = catchAsyncError(async (req, res, next) => {
//   const { token } = req.cookies;
//   console.log("cookie form getAllMachinelist");
//   console.log(token);
//   req.query = { ...req.query };

//   const headCheckList = await HeadModel.aggregate([
//     { $match: { ...req.query, isDeleted: true } },

//     {
//       $group: {
//         _id: { line: "$line", processNo: "$processNo" },
//         processList: {
//           $push: {
//             id: "$_id",
//             checkItem: "$checkItem",
//             pS: "$pS",
//           },
//         },
//       },
//     },
//     {
//       $group: {
//         _id: "$_id.line",
//         processList: {
//           $push: {
//             processNo: "$_id.processNo",
//             processData: "$processList",
//           },
//         },
//       },
//     },
//   ]);

//   if (headCheckList.length === 0) {
//     return next(new ErrorHandler("could not find check list", 404));
//   }

//   let machineData = [];
//   // let processCount=[]

//   headCheckList.forEach((item) => {
//     let line = item._id;

//     const counts = {};
//     item.processList.forEach((el) => {
//       counts[el.processNo] = el.processData.length;
//     });

//     let processList = item.processList;
//     processList.sort((a, b) => {
//       let x = a.processNo;
//       let y = b.processNo;
//       if (x < y) {
//         return -1;
//       }
//       if (x > y) {
//         return 1;
//       }
//       return 0;
//     });

//     machineData = [...machineData, { line, processList, counts }];
//   });

//   //Sorting with respect to line
//   machineData.sort((a, b) => {
//     let x = a.line;
//     let y = b.line;
//     if (x < y) {
//       return -1;
//     }
//     if (x > y) {
//       return 1;
//     }
//     return 0;
//   });

//   // return results
//   res.status(200).json({
//     success: true,
//     machineData,
//   });
// });

// exports.uploadImage = catchAsyncError(async (req, res, next) => {
//   const { _id } = req.body;
//   console.log("Id is :", _id);
//   // save in mongo db

//   HeadModel.findByIdAndUpdate(
//     _id,
//     {
//       images: [req.file.filename],
//     },
//     (err, doc) => {
//       if (err) {
//         console.log("err ", err);
//         return res.status(400).json({
//           success: false,
//           message: "image upload Failed",
//         });
//       } else {
//         return res.status(200).json({
//           success: true,
//           message: "image uploaded successfully",
//           file: req.file,
//         });
//       }
//     }
//   );
// });

// exports.insertData = catchAsyncError(async (req, res, next) => {
//   console.log(req.body);

//   const {
//     action,
//     cardNo,
//     criterion,
//     cycle,
//     d,
//     images,
//     line,
//     model,
//     processNo,
//     tool,
//     workDetail,
//     workOnePoint,
//     categoryCtrl,
//     commonItem,
//     // createdAt,
//     entryDate,
//     holidayOperation,
//     m,
//     methodWssNo,
//     pS,
//     prepManHr,
//     qualityOnePoint,
//     rS,
//     reason,
//     remark,
//     safetyOnePoint,
//     w,
//     wHr,
//     workManpower,
//     workTime,
//     y,
//     group,
//     m_spec,
//     glVerify,
//     tlVerify,
//   } = req.body;

//   //conver to int
//   function converToInt(y) {
//     const splitY = y.split(",");
//     const intY = splitY.map((item) => parseInt(item));
//     return intY;
//   }

//   const intD = converToInt(d);
//   const intW = converToInt(w);
//   const intM = converToInt(m);
//   const intY = converToInt(y);

//   // save in mongo db

//   const jsonMSpec = JSON.parse(m_spec);

//   HeadModel.create(
//     {
//       action,
//       cardNo,
//       criterion,
//       cycle,
//       d: intD,
//       images,
//       line,
//       model,
//       processNo,
//       tool,
//       workDetail,
//       workOnePoint,
//       categoryCtrl,
//       commonItem,
//       // createdAt,
//       entryDate,
//       holidayOperation,
//       m: intM,
//       methodWssNo,
//       pS,
//       prepManHr,
//       qualityOnePoint,
//       rS,
//       reason,
//       remark,
//       safetyOnePoint,
//       w: intW,
//       wHr,
//       workManpower,
//       workTime,
//       y: intY,
//       group,
//       m_spec: jsonMSpec,
//       glVerify,
//       tlVerify,
//       // images: [req.file.filename],
//     },
//     (err, doc) => {
//       if (err) {
//         console.log("Could not save data", err);
//         return res.status(400).json({
//           success: false,
//           message: `Failed to insert Data, ${err.message} `,
//         });
//       } else {
//         return res.status(200).json({
//           success: true,
//           message: "Data inserted successfully !",
//         });
//       }
//     }
//   );
// });

// // exports.deleteCheckItem = catchAsyncError(async (req, res, next) => {
// //   console.log("enterd");
// //   const id = req.params.id;
// //   console.log("Id :", id);
// //   const checkItem = await HeadModel.findById(id);
// //   console.log("checkItem  :", checkItem);
// //   if (!checkItem) {
// //     return next(new ErrorHandler("check item not found", 404));
// //   }
// //   await checkItem.remove();
// //   res
// //     .status(201)
// //     .json({ success: true, message: "Delete checkItem successfully" });
// // });

// exports.deleteCheckItem = catchAsyncError(async (req, res, next) => {
//   console.log("entered");
//   const id = req.params.id;
//   console.log("Id :", id);

//   const checkItem = await HeadModel.findById(id);
//   console.log("checkItem  :", checkItem);

//   if (!checkItem) {
//     return next(new ErrorHandler("check item not found", 404));
//   }

//   checkItem.isDeleted = true;

//   try {
//     await checkItem.save();
//     console.log("Check item after soft delete:", checkItem);

//     res
//       .status(200)
//       .json({ success: true, message: "Check item soft deleted successfully" });
//   } catch (error) {
//     console.error("Error saving check item:", error);
//     return next(new ErrorHandler("Could not save check item", 500));
//   }
// });


const fs = require("fs");
const path = require("path");
const jwt = require("jsonwebtoken");
const catchAsyncError = require("../middleware/catchAsyncError");
const HeadModel = require("../mongoSchema/chekItemModel");
const ApiFeatureHead = require("../util/apiFeatureHead");
const ErrorHandler = require("../util/errorHandling");
const mongoose = require('mongoose');
const PendingTask = require("../mongoSchema/pendingTaskModel");
const CardRaisedModel = require("../mongoSchema/cardRaisedModel");
const { normalizeId } = require("../util/verificationRouting");

const parseOptionalUserId = (value) => normalizeId(value);

const isBooleanTrue = (value) =>
  value === true || String(value || "").trim().toLowerCase() === "true";

function extractRequestToken(req) {
  const cookieToken = req.cookies?.token;
  if (cookieToken) return String(cookieToken).trim();
  const authHeader = req.headers?.authorization || "";
  if (typeof authHeader === "string" && authHeader.toLowerCase().startsWith("bearer ")) {
    return authHeader.slice(7).trim();
  }
  return "";
}

const IMAGE_UPLOAD_DIR = path.resolve(path.join(__dirname, "../public/images"));
const PDF_UPLOAD_DIR = path.resolve(path.join(__dirname, "../public/pdfs"));

function removeUploadedFileFromDir(dir, filename) {
  const safeName = filename ? path.basename(String(filename).trim()) : "";
  if (!safeName || safeName === "." || safeName === ".." || safeName === "undefined" || safeName === "null") {
    return;
  }
  const filePath = path.resolve(dir, safeName);
  if (!filePath.startsWith(dir + path.sep)) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (err) {
    console.warn("Could not delete uploaded file from disk:", err.message);
  }
}

function removeUploadedImageFile(filename) {
  removeUploadedFileFromDir(IMAGE_UPLOAD_DIR, filename);
}

function removeUploadedPdfFile(filename) {
  removeUploadedFileFromDir(PDF_UPLOAD_DIR, filename);
}

function parseFileListArray(value) {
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

async function addMeassurementFieldSpec(headCheckList) {
  /*
  ** Added By Prasad Munaga
  ** This is for reading values from the user against each measurement 
  */
  let tList = [];
  let obj = {};
  obj.m_spec_id = mongoose.Types.ObjectId();
  obj.m_spec_lable = "Width";
  obj.m_unit = "cm";
  tList.push(obj);

  obj = {};
  obj.m_spec_id = mongoose.Types.ObjectId();
  obj.m_spec_lable = "Heifht";
  obj.m_unit = "cm";
  tList.push(obj);

  obj = {};
  obj.m_spec_id = mongoose.Types.ObjectId();
  obj.m_spec_lable = "Pressure";
  obj.m_unit = "Pa";
  tList.push(obj);

  obj = {};
  obj.m_spec_id = mongoose.Types.ObjectId();
  obj.m_spec_lable = "Speed";
  obj.m_unit = "m/s";
  tList.push(obj);

  var tArray = [];
  headCheckList.forEach((check) => {
    var tObj = check.toObject();
    tObj.m_spec = tList;
    tArray.push(tObj);
    // console.log(check.m_spec);
    // console.log(check);
  });

  return tArray;
  /******************************************************* */
}

exports.getHeadCheckList = catchAsyncError(async (req, res, next) => {
  // const { token } = req.cookies;
  // console.log("cookie form getHeadChecklist");
  // console.log("token :", token);
  req.query = { ...req.query };

  // Auto-heal processNo if split by unencoded ampersand (e.g. processNo="E/G NO.", "Type Engraving"="")
  if (req.query.processNo) {
    const knownKeys = ["d", "w", "m", "y", "pS", "rS", "line", "page", "limit", "dept", "group", "cardNo", "isDeleted", "$or"];
    const queryKeys = Object.keys(req.query);
    const pIdx = queryKeys.indexOf("processNo");
    if (pIdx !== -1) {
      for (let i = pIdx + 1; i < queryKeys.length; i++) {
        const key = queryKeys[i];
        if (knownKeys.includes(key)) break;
        if (req.query[key] === "" || req.query[key] === undefined) {
          req.query.processNo += "&" + key;
          delete req.query[key];
        }
      }
    }
  }

  req.query = {
    ...req.query,
    $or: [
      { isDeleted: { $exists: false } },
      { isDeleted: false },
    ],
  };

  console.log("req----", req.query);

  if (req.query.checkItemId) {
    const item = await HeadModel.findById(req.query.checkItemId);
    if (item) {
      return res.status(201).json({ success: true, headCheckList: [item], totalCount: 1 });
    }
  }

  const headObject = new ApiFeatureHead(HeadModel, req.query)
    .search()
    .filter()
    .pagination(1);
  var headCheckList = await headObject.query;
  let activeHeadObject = headObject;

  // Auto-relax schedule filters if no cards found for specific machine/line
  if (
    headCheckList.length === 0 &&
    (req.query.processNo || req.query.line) &&
    (req.query.d !== undefined || req.query.w !== undefined || req.query.m !== undefined)
  ) {
    const relaxedQuery = { ...req.query };
    delete relaxedQuery.d;
    delete relaxedQuery.w;
    delete relaxedQuery.m;
    delete relaxedQuery.y;
    const fallbackObject = new ApiFeatureHead(HeadModel, relaxedQuery)
      .search()
      .filter()
      .pagination(1);
    headCheckList = await fallbackObject.query;
    if (headCheckList.length > 0) {
      activeHeadObject = fallbackObject;
    }
  }

  // Auto-relax department if still 0
  if (
    headCheckList.length === 0 &&
    (req.query.processNo || req.query.line) &&
    (req.query.pS !== undefined || req.query.dept !== undefined)
  ) {
    const relaxedQuery2 = { ...req.query };
    delete relaxedQuery2.d;
    delete relaxedQuery2.w;
    delete relaxedQuery2.m;
    delete relaxedQuery2.y;
    delete relaxedQuery2.pS;
    delete relaxedQuery2.dept;
    const fallbackObject2 = new ApiFeatureHead(HeadModel, relaxedQuery2)
      .search()
      .filter()
      .pagination(1);
    headCheckList = await fallbackObject2.query;
    if (headCheckList.length > 0) {
      activeHeadObject = fallbackObject2;
    }
  }

  if (headCheckList.length === 0) {
    return next(new ErrorHandler("could not find check list", 404));
  }

  const totalCount = await HeadModel.countDocuments(activeHeadObject.newQueryStr);

  // headCheckList = await addMeassurementFieldSpec(headCheckList)

  // return results
  return res.status(201).json({ success: true, headCheckList, totalCount });
});

// TO display all card
exports.getHeadMachineList = catchAsyncError(async (req, res, next) => {
  // console.log("cookie form getHeadMachinelist ");
  // const { token } = req.cookies;
  // console.log(req.cookies);
  // console.log("token :", token);

  req.query = { ...req.query };

  if (req.query.processNo) {
    const knownKeys = ["d", "w", "m", "y", "pS", "rS", "line", "page", "limit", "dept", "group", "cardNo", "isDeleted", "$or"];
    const queryKeys = Object.keys(req.query);
    const pIdx = queryKeys.indexOf("processNo");
    if (pIdx !== -1) {
      for (let i = pIdx + 1; i < queryKeys.length; i++) {
        const key = queryKeys[i];
        if (knownKeys.includes(key)) break;
        if (req.query[key] === "" || req.query[key] === undefined) {
          req.query.processNo += "&" + key;
          delete req.query[key];
        }
      }
    }
  }

  console.log(req.query);
  // console.log( req.query, "group query 2")


  req.query = {
    ...req.query,
    $or: [
      { isDeleted: { $exists: false } },
      { isDeleted: false },
    ]
  };

  // Use the updated query to filter documents

  const headObject = new ApiFeatureHead(HeadModel, req.query).match();


  const headCheckList = await headObject.query;
  // console.log(headCheckList);

  if (headCheckList.length === 0) {
    return next(new ErrorHandler("could not find check list", 404));
  }

  let queryStrClient = await headObject.newQueryStr;

  const totalCount = await HeadModel.countDocuments({ ...queryStrClient });

  const totalCountBlock = await HeadModel.countDocuments({
    ...queryStrClient,
    line: "Block",
  });

  const totalCountCrank = await HeadModel.countDocuments({
    ...queryStrClient,
    line: "Crank",
  });

  const totalCountHead = await HeadModel.countDocuments({
    ...queryStrClient,
    line: "Head",
  });

  // unique machne
  let processNosUnique = [];
  let machineData = [];
  // let processCount=[]

  headCheckList.forEach((item) => {
    let line = item._id.line;

    const counts = {};
    item.processList.forEach((el) => {
      counts[el] = counts[el] ? (counts[el] += 1) : 1;
    });

    item.processList.forEach((e) => {
      let ind = processNosUnique.indexOf(e);
      if (ind === -1) {
        processNosUnique.push(e);
      }
    });

    machineData = [
      ...machineData,
      { line, processNos: processNosUnique, counts },
    ];
    processNosUnique = [];
  });

  //Sorting with respect to line
  machineData.sort((a, b) => {
    let x = a.line;
    let y = b.line;
    if (x < y) {
      return -1;
    }
    if (x > y) {
      return 1;
    }
    return 0;
  });

  // return results
  return res.status(200).json({
    success: true,
    machineData,
    pS: req.query.pS,
    totalCount: { totalCountBlock, totalCountCrank, totalCountHead },
  });
});

exports.getAllMachineList = catchAsyncError(async (req, res, next) => {
  const { token } = req.cookies;
  console.log("cookie form getAllMachinelist");
  console.log(token);
  req.query = { ...req.query };

  if (req.query.line) {
    const lineLower = String(req.query.line).toLowerCase().trim();
    if (lineLower === "assembly" || lineLower === "all assembly") {
      req.query.line = { $regex: "assembly", $options: "i" };
    } else if (lineLower === "machining" || lineLower === "all machining") {
      req.query.line = { $regex: "block|crank|head|cam", $options: "i" };
    } else if (lineLower === "other lines" || lineLower === "other parts") {
      req.query.line = { $not: { $regex: "assembly|block|crank|head|cam", $options: "i" } };
    }
  }

  const headCheckList = await HeadModel.aggregate([
    // { $match: req.query },
    {
      $match: {
        ...req.query,
        $or: [
          { isDeleted: { $exists: false } },
          { isDeleted: false },
        ],
      },
    },

    {
      $group: {
        _id: { line: "$line", processNo: "$processNo" },
        processList: {
          $push: {
            id: "$_id",
            checkItem: "$checkItem",
            pS: "$pS",
            y: "$y",
            m: "$m",
            w: "$w",
            d: "$d",
            cardNo: "$cardNo",
            model: "$model",
            workDetail: "$workDetail",
            cycle: "$cycle",
            tool: "$tool",
            workManpower: "$workManpower",
            areaToInspect: "$areaToInspect",
            workTime: "$workTime",
            wHr: "$wHr",
            methodWssNo: "$methodWssNo",
            criterion: "$criterion"
          },
        },
      },
    },
    {
      $group: {
        _id: "$_id.line",
        processList: {
          $push: {
            processNo: "$_id.processNo",
            processData: "$processList",
          },
        },
      },
    },
  ]);

  if (headCheckList.length === 0) {
    return next(new ErrorHandler("could not find check list", 404));
  }

  let machineData = [];
  // let processCount=[]

  headCheckList.forEach((item) => {
    let line = item._id;

    const counts = {};
    item.processList.forEach((el) => {
      counts[el.processNo] = el.processData.length;
    });

    let processList = item.processList;
    processList.sort((a, b) => {
      let x = a.processNo;
      let y = b.processNo;
      if (x < y) {
        return -1;
      }
      if (x > y) {
        return 1;
      }
      return 0;
    });

    machineData = [...machineData, { line, processList, counts }];
  });

  //Sorting with respect to line
  machineData.sort((a, b) => {
    let x = a.line;
    let y = b.line;
    if (x < y) {
      return -1;
    }
    if (x > y) {
      return 1;
    }
    return 0;
  });

  // return results
  return res.status(200).json({
    success: true,
    machineData,
  });
});

exports.getHeadMachineById = catchAsyncError(async (req, res, next) => {
  const id = req.params.id;
  const machine = await HeadModel.findById(id);

  if (!machine) {
    return next(new ErrorHandler("could not find Machine", 404));
  }

  return res.status(200).json({
    success: true,
    data: machine,
  });
});

function parseScheduleIntArray(value, fallback = [9999]) {
  if (Array.isArray(value)) {
    const parsed = value.map((item) => parseInt(item, 10)).filter((n) => !Number.isNaN(n));
    return parsed.length > 0 ? parsed : fallback;
  }
  if (value === undefined || value === null || String(value).trim() === "") {
    return fallback;
  }
  const parsed = String(value)
    .split(",")
    .map((item) => parseInt(item.trim(), 10))
    .filter((n) => !Number.isNaN(n));
  return parsed.length > 0 ? parsed : fallback;
}

function parseImagesArray(images) {
  if (Array.isArray(images)) {
    return images
      .map((img) => String(img || "").trim())
      .filter((img) => img && img !== "undefined" && img !== "null");
  }
  if (images === undefined || images === null) {
    return [];
  }
  const str = String(images).trim();
  if (!str || str === "undefined" || str === "null") {
    return [];
  }
  return str
    .split(",")
    .map((img) => img.trim())
    .filter((img) => img && img !== "undefined" && img !== "null");
}

function parseMSpec(mSpec) {
  if (Array.isArray(mSpec)) return mSpec;
  if (!mSpec || String(mSpec).trim() === "" || String(mSpec).trim() === "undefined") {
    return [];
  }
  try {
    const parsed = JSON.parse(mSpec);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    return [];
  }
}

exports.saveData = catchAsyncError(async (req, res, next) => {
  const {
    action,
    cardNo,
    criterion,
    cycle,
    d,
    images,
    pdfs,
    line,
    model,
    processNo,
    tool,
    workDetail,
    workOnePoint,
    categoryCtrl,
    commonItem,
    // createdAt,
    entryDate,
    holidayOperation,
    m,
    methodWssNo,
    pS,
    prepManHr,
    qualityOnePoint,
    rS,
    reason,
    remark,
    safetyOnePoint,
    w,
    wHr,
    workManpower,
    workTime,
    y,
    _id,
    group,
    m_spec,
    tlVerify,
    glVerify,
    amVerify,
    tlPic1,
    tlPic2,
    glPic1,
    glPic2,
    amPic1,
    amPic2,
  } = req.body;

  // Load existing card before validating PIC 2 delegation permissions
  const doc = await HeadModel.findById(_id);

  if (!doc) {
    return next(new ErrorHandler("could not find Item", 404));
  }

  const existingTlPic1 = parseOptionalUserId(doc.tlPic1);
  const existingTlPic2 = parseOptionalUserId(doc.tlPic2);
  const existingGlPic1 = parseOptionalUserId(doc.glPic1);
  const existingGlPic2 = parseOptionalUserId(doc.glPic2);

  const parsedTlVerify = tlVerify !== undefined ? isBooleanTrue(tlVerify) : undefined;
  const parsedGlVerify = glVerify !== undefined ? isBooleanTrue(glVerify) : undefined;
  const parsedAmVerify = amVerify !== undefined ? isBooleanTrue(amVerify) : undefined;
  const effectiveTlVerify = parsedTlVerify !== undefined ? parsedTlVerify : Boolean(doc.tlVerify);
  const effectiveGlVerify = parsedGlVerify !== undefined ? parsedGlVerify : Boolean(doc.glVerify);

  const parsedTlPic1 = tlPic1 !== undefined ? (effectiveTlVerify === false ? null : parseOptionalUserId(tlPic1)) : undefined;
  const parsedTlPic2 = tlPic2 !== undefined ? (effectiveTlVerify === false ? null : parseOptionalUserId(tlPic2)) : undefined;
  const parsedGlPic1 = glPic1 !== undefined ? (effectiveGlVerify === false ? null : parseOptionalUserId(glPic1)) : undefined;
  const parsedGlPic2 = glPic2 !== undefined ? (effectiveGlVerify === false ? null : parseOptionalUserId(glPic2)) : undefined;
  const parsedAmPic1 = amPic1 !== undefined ? (parsedAmVerify === false ? null : parseOptionalUserId(amPic1)) : undefined;
  const parsedAmPic2 = amPic2 !== undefined ? (parsedAmVerify === false ? null : parseOptionalUserId(amPic2)) : undefined;

  const isTlPic2Changed = parsedTlPic2 !== undefined && parsedTlPic2 !== existingTlPic2;
  const isGlPic2Changed = parsedGlPic2 !== undefined && parsedGlPic2 !== existingGlPic2;

  if (isTlPic2Changed || isGlPic2Changed) {
    const token = extractRequestToken(req);
    if (!token) {
      return next(new ErrorHandler("Authentication required to update PIC 2", 401));
    }
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      return next(new ErrorHandler("Invalid token", 401));
    }
    const actorId = parseOptionalUserId(decoded?.id || decoded?._id);

    if (isTlPic2Changed) {
      if (!existingTlPic1 || !actorId || actorId !== existingTlPic1) {
        return next(new ErrorHandler("Only TL PIC 1 can select or change TL PIC 2", 403));
      }
      if (parsedTlPic2 && parsedTlPic2 === existingTlPic1) {
        return next(new ErrorHandler("TL PIC 1 and TL PIC 2 cannot be the same user", 400));
      }
    }

    if (isGlPic2Changed) {
      if (!existingGlPic1 || !actorId || actorId !== existingGlPic1) {
        return next(new ErrorHandler("Only GL PIC 1 can select or change GL PIC 2", 403));
      }
      if (parsedGlPic2 && parsedGlPic2 === existingGlPic1) {
        return next(new ErrorHandler("GL PIC 1 and GL PIC 2 cannot be the same user", 400));
      }
    }
  }

  const effectiveTlPic1 = parsedTlPic1 !== undefined ? parsedTlPic1 : existingTlPic1;
  const finalTlPic2 =
    parsedTlPic2 !== undefined
      ? parsedTlPic2
      : parsedTlVerify === false
      ? null
      : existingTlPic2;
  const effectiveGlPic1 = parsedGlPic1 !== undefined ? parsedGlPic1 : existingGlPic1;
  const finalGlPic2 =
    parsedGlPic2 !== undefined
      ? parsedGlPic2
      : parsedGlVerify === false
      ? null
      : existingGlPic2;

  if (effectiveTlPic1 && finalTlPic2 && effectiveTlPic1 === finalTlPic2) {
    return next(new ErrorHandler("TL PIC 1 and TL PIC 2 cannot be the same user", 400));
  }
  if (effectiveGlPic1 && finalGlPic2 && effectiveGlPic1 === finalGlPic2) {
    return next(new ErrorHandler("GL PIC 1 and GL PIC 2 cannot be the same user", 400));
  }
  if (parsedAmPic1 && parsedAmPic2 && parsedAmPic1 === parsedAmPic2) {
    return next(new ErrorHandler("AM PIC 1 and AM PIC 2 cannot be the same user", 400));
  }

  const intD = parseScheduleIntArray(d);
  const intW = parseScheduleIntArray(w);
  const intM = parseScheduleIntArray(m);
  const intY = parseScheduleIntArray(y);

  const jsonMSpec = parseMSpec(m_spec);
  const updatePayload = {
    action,
    cardNo,
    criterion,
    cycle,
    d: intD,
    line,
    model,
    processNo,
    tool,
    workDetail,
    workOnePoint,
    categoryCtrl,
    commonItem,
    entryDate,
    holidayOperation,
    m: intM,
    methodWssNo,
    pS,
    prepManHr,
    qualityOnePoint,
    rS,
    reason,
    remark,
    safetyOnePoint,
    w: intW,
    wHr,
    workManpower,
    workTime,
    y: intY,
    group,
    m_spec: jsonMSpec,
    ...(tlVerify !== undefined ? { tlVerify } : {}),
    glVerify,
    ...(amVerify !== undefined ? { amVerify } : {}),
    ...(parsedTlPic1 !== undefined ? { tlPic1: parsedTlPic1 } : {}),
    ...(parsedTlPic2 !== undefined ? { tlPic2: parsedTlPic2 } : parsedTlVerify === false ? { tlPic2: null } : {}),
    ...(parsedGlPic1 !== undefined ? { glPic1: parsedGlPic1 } : {}),
    ...(parsedGlPic2 !== undefined ? { glPic2: parsedGlPic2 } : parsedGlVerify === false ? { glPic2: null } : {}),
    ...(parsedAmPic1 !== undefined ? { amPic1: parsedAmPic1 } : {}),
    ...(parsedAmPic2 !== undefined ? { amPic2: parsedAmPic2 } : {}),
    updatedAt: new Date(),
  };

  if (images !== undefined) {
    updatePayload.images = parseImagesArray(images);
  }
  if (pdfs !== undefined) {
    updatePayload.pdfs = parseFileListArray(pdfs);
  }

  try {
    await HeadModel.findByIdAndUpdate(_id, updatePayload, { new: true });
    return res.status(200).json({
      success: true,
      message: "Data uploaded successfully !",
    });
  } catch (err) {
    console.log("Could not save data", err);
    return res.status(400).json({
      success: false,
      message: `Failed to upload Data, ${err.message} `,
    });
  }
});



exports.getDeletedCheckItems = catchAsyncError(async (req, res, next) => {
  const { token } = req.cookies;
  console.log("cookie form getAllMachinelist");
  console.log(token);
  req.query = { ...req.query };

  if (req.query.line) {
    const lineLower = String(req.query.line).toLowerCase().trim();
    if (lineLower === "assembly" || lineLower === "all assembly") {
      req.query.line = { $regex: "assembly", $options: "i" };
    } else if (lineLower === "machining" || lineLower === "all machining") {
      req.query.line = { $regex: "block|crank|head|cam", $options: "i" };
    } else if (lineLower === "other lines" || lineLower === "other parts") {
      req.query.line = { $not: { $regex: "assembly|block|crank|head|cam", $options: "i" } };
    }
  }

  const headCheckList = await HeadModel.aggregate([
    { $match: { ...req.query, isDeleted: true } },

    {
      $group: {
        _id: { line: "$line", processNo: "$processNo" },
        processList: {
          $push: {
            id: "$_id",
            checkItem: "$checkItem",
            pS: "$pS",
          },
        },
      },
    },
    {
      $group: {
        _id: "$_id.line",
        processList: {
          $push: {
            processNo: "$_id.processNo",
            processData: "$processList",
          },
        },
      },
    },
  ]);

  if (headCheckList.length === 0) {
    return next(new ErrorHandler("could not find check list", 404));
  }

  let machineData = [];
  // let processCount=[]

  headCheckList.forEach((item) => {
    let line = item._id;

    const counts = {};
    item.processList.forEach((el) => {
      counts[el.processNo] = el.processData.length;
    });

    let processList = item.processList;
    processList.sort((a, b) => {
      let x = a.processNo;
      let y = b.processNo;
      if (x < y) {
        return -1;
      }
      if (x > y) {
        return 1;
      }
      return 0;
    });

    machineData = [...machineData, { line, processList, counts }];
  });

  //Sorting with respect to line
  machineData.sort((a, b) => {
    let x = a.line;
    let y = b.line;
    if (x < y) {
      return -1;
    }
    if (x > y) {
      return 1;
    }
    return 0;
  });

  // return results
  res.status(200).json({
    success: true,
    machineData,
  });
});

exports.uploadImage = catchAsyncError(async (req, res, next) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: "Failed to upload Image, choose correct Image file with file extension .png/.jpg",
    });
  }

  const rawId = req.body ? req.body._id : undefined;
  const _id = rawId !== undefined && rawId !== null ? String(rawId).trim() : "";

  if (!_id || _id === "undefined" || _id === "null") {
    return res.status(200).json({
      success: true,
      message: "image uploaded successfully",
      file: req.file,
    });
  }

  try {
    const doc = await HeadModel.findByIdAndUpdate(
      _id,
      { images: [req.file.filename] },
      { new: true }
    );
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Check item not found for uploaded image",
      });
    }
    return res.status(200).json({
      success: true,
      message: "image uploaded successfully",
      file: req.file,
    });
  } catch (err) {
    console.log("err ", err);
    return res.status(400).json({
      success: false,
      message: "image upload Failed",
    });
  }
});

exports.removeImage = catchAsyncError(async (req, res, next) => {
  const rawId = req.body?._id ?? req.query?._id ?? req.params?.id;
  const rawFilename = req.body?.filename ?? req.query?.filename;
  const _id = rawId !== undefined && rawId !== null ? String(rawId).trim() : "";

  if (!_id || _id === "undefined" || _id === "null") {
    if (rawFilename) {
      parseImagesArray(rawFilename).forEach(removeUploadedImageFile);
    }
    return res.status(200).json({
      success: true,
      message: "Image removed successfully",
    });
  }

  try {
    const existingDoc = await HeadModel.findById(_id);
    if (!existingDoc) {
      return res.status(404).json({
        success: false,
        message: "Check item not found",
      });
    }

    const filesToDelete = new Set([
      ...parseImagesArray(existingDoc.images),
      ...parseImagesArray(rawFilename),
    ]);

    await HeadModel.findByIdAndUpdate(_id, { images: [] }, { new: true });
    filesToDelete.forEach(removeUploadedImageFile);

    return res.status(200).json({
      success: true,
      message: "Image removed successfully",
    });
  } catch (err) {
    console.log("removeImage error:", err);
    return res.status(400).json({
      success: false,
      message: "Failed to remove image",
    });
  }
});

exports.uploadPdf = catchAsyncError(async (req, res, next) => {
  const collected = [];
  if (Array.isArray(req.files)) {
    collected.push(...req.files);
  } else if (req.files && typeof req.files === "object") {
    if (Array.isArray(req.files.pdfs)) collected.push(...req.files.pdfs);
    if (Array.isArray(req.files.pdf)) collected.push(...req.files.pdf);
  }
  if (req.file) {
    collected.push(req.file);
  }

  if (collected.length === 0) {
    return res.status(400).json({
      success: false,
      message: "Failed to upload PDF, choose a valid .pdf file (max 10 MB)",
    });
  }

  const uploadedFilenames = collected.map((f) => f.filename).filter(Boolean);
  const rawId = req.body ? req.body._id : undefined;
  const _id = rawId !== undefined && rawId !== null ? String(rawId).trim() : "";

  if (!_id || _id === "undefined" || _id === "null") {
    return res.status(200).json({
      success: true,
      message: "PDF(s) uploaded successfully",
      files: collected,
      filenames: uploadedFilenames,
    });
  }

  try {
    const existingDoc = await HeadModel.findById(_id);
    if (!existingDoc) {
      uploadedFilenames.forEach(removeUploadedPdfFile);
      return res.status(404).json({
        success: false,
        message: "Check item not found for uploaded PDF",
      });
    }
    const mergedPdfs = Array.from(
      new Set([...parseFileListArray(existingDoc.pdfs), ...uploadedFilenames])
    );
    await HeadModel.findByIdAndUpdate(_id, { pdfs: mergedPdfs }, { new: true });
    return res.status(200).json({
      success: true,
      message: "PDF(s) uploaded successfully",
      files: collected,
      filenames: uploadedFilenames,
      pdfs: mergedPdfs,
    });
  } catch (err) {
    uploadedFilenames.forEach(removeUploadedPdfFile);
    console.log("uploadPdf error:", err);
    return res.status(400).json({
      success: false,
      message: "PDF upload failed",
    });
  }
});

exports.removePdf = catchAsyncError(async (req, res, next) => {
  const rawId = req.body?._id ?? req.query?._id ?? req.params?.id;
  const rawFilename = req.body?.filename ?? req.query?.filename;
  const _id = rawId !== undefined && rawId !== null ? String(rawId).trim() : "";
  const targets = parseFileListArray(rawFilename);

  if (!_id || _id === "undefined" || _id === "null") {
    targets.forEach(removeUploadedPdfFile);
    return res.status(200).json({
      success: true,
      message: "PDF removed successfully",
    });
  }

  try {
    const existingDoc = await HeadModel.findById(_id);
    if (!existingDoc) {
      return res.status(404).json({
        success: false,
        message: "Check item not found",
      });
    }
    if (targets.length === 0) {
      return res.status(400).json({
        success: false,
        message: "PDF filename is required",
      });
    }
    const targetSet = new Set(targets);
    const remainingPdfs = parseFileListArray(existingDoc.pdfs).filter(
      (name) => !targetSet.has(name)
    );
    await HeadModel.findByIdAndUpdate(_id, { pdfs: remainingPdfs }, { new: true });
    targets.forEach(removeUploadedPdfFile);

    return res.status(200).json({
      success: true,
      message: "PDF removed successfully",
      pdfs: remainingPdfs,
    });
  } catch (err) {
    console.log("removePdf error:", err);
    return res.status(400).json({
      success: false,
      message: "Failed to remove PDF",
    });
  }
});

exports.insertData = catchAsyncError(async (req, res, next) => {
  console.log(req.body);

  const {
    action,
    cardNo,
    criterion,
    cycle,
    d,
    images,
    pdfs,
    line,
    model,
    processNo,
    tool,
    workDetail,
    workOnePoint,
    categoryCtrl,
    commonItem,
    // createdAt,
    entryDate,
    holidayOperation,
    m,
    methodWssNo,
    pS,
    prepManHr,
    qualityOnePoint,
    rS,
    reason,
    remark,
    safetyOnePoint,
    w,
    wHr,
    workManpower,
    workTime,
    y,
    group,
    m_spec,
    tlVerify,
    glVerify,
    amVerify,
    tlPic1,
    tlPic2,
    glPic1,
    glPic2,
    amPic1,
    amPic2,
  } = req.body;

  const insertTlVerify = isBooleanTrue(tlVerify);
  const insertGlVerify = isBooleanTrue(glVerify);
  const insertAmVerify = isBooleanTrue(amVerify);
  const insertTlPic1 = insertTlVerify ? parseOptionalUserId(tlPic1) : null;
  // PIC 2 can only be delegated by PIC 1 when modifying an existing card
  const insertTlPic2 = null;
  const insertGlPic1 = insertGlVerify ? parseOptionalUserId(glPic1) : null;
  const insertGlPic2 = null;
  const insertAmPic1 = insertAmVerify ? parseOptionalUserId(amPic1) : null;
  const insertAmPic2 = insertAmVerify ? parseOptionalUserId(amPic2) : null;

  if (insertAmPic1 && insertAmPic2 && insertAmPic1 === insertAmPic2) {
    return next(new ErrorHandler("AM PIC 1 and AM PIC 2 cannot be the same user", 400));
  }

  const intD = parseScheduleIntArray(d);
  const intW = parseScheduleIntArray(w);
  const intM = parseScheduleIntArray(m);
  const intY = parseScheduleIntArray(y);
  const cleanImages = parseImagesArray(images);
  const cleanPdfs = parseFileListArray(pdfs);

  // save in mongo db
  const jsonMSpec = parseMSpec(m_spec);

  try {
    await HeadModel.create({
      action,
      cardNo,
      criterion,
      cycle,
      d: intD,
      images: cleanImages,
      pdfs: cleanPdfs,
      line,
      model,
      processNo,
      tool,
      workDetail,
      workOnePoint,
      categoryCtrl,
      commonItem,
      entryDate,
      holidayOperation,
      m: intM,
      methodWssNo,
      pS,
      prepManHr,
      qualityOnePoint,
      rS,
      reason,
      remark,
      safetyOnePoint,
      w: intW,
      wHr,
      workManpower,
      workTime,
      y: intY,
      group,
      m_spec: jsonMSpec,
      ...(tlVerify !== undefined ? { tlVerify } : {}),
      glVerify,
      ...(amVerify !== undefined ? { amVerify } : {}),
      tlPic1: insertTlPic1,
      tlPic2: insertTlPic2,
      glPic1: insertGlPic1,
      glPic2: insertGlPic2,
      amPic1: insertAmPic1,
      amPic2: insertAmPic2,
    });
    return res.status(200).json({
      success: true,
      message: "Data inserted successfully !",
    });
  } catch (err) {
    console.log("Could not save data", err);
    return res.status(400).json({
      success: false,
      message: `Failed to insert Data, ${err.message} `,
    });
  }
});

// exports.deleteCheckItem = catchAsyncError(async (req, res, next) => {
//   console.log("enterd");
//   const id = req.params.id;
//   console.log("Id :", id);
//   const checkItem = await HeadModel.findById(id);
//   console.log("checkItem  :", checkItem);
//   if (!checkItem) {
//     return next(new ErrorHandler("check item not found", 404));
//   }
//   await checkItem.remove();
//   res
//     .status(201)
//     .json({ success: true, message: "Delete checkItem successfully" });
// });






exports.deleteCheckItem = catchAsyncError(async (req, res, next) => {
  console.log("entered");
  const id = req.params.id;
  console.log("Id :", id);


  const checkItem = await HeadModel.findById(id);
  console.log("checkItem  :", checkItem);


  if (!checkItem) {
    return next(new ErrorHandler("check item not found", 404));
  }


  checkItem.isDeleted = true;


  try {
    await checkItem.save();
    console.log("Check item after soft delete:", checkItem);

    // Remove any existing pending task for this check item
    await PendingTask.deleteMany({ checkItem: id });
    await CardRaisedModel.deleteMany({ checkItem: id });

    res.status(200).json({ success: true, message: "Check item soft deleted successfully" });
  } catch (error) {
    console.error("Error saving check item:", error);
    return next(new ErrorHandler("Could not save check item", 500));
  }
});
