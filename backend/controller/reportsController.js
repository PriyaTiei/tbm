// const catchAsyncError = require("../middleware/catchAsyncError");
// const HeadModel = require("../mongoSchema/chekItemModel");
// const DailyStatus = require("../mongoSchema/dailyStatusModel");
// const PendingTask = require("../mongoSchema/pendingTaskModel");
// const ApiFeaturePendingTask = require("../util/apiFeaturePendingTasks");
// const ApiFeatureDailyStatus = require("../util/apiFeatureDailyStatus");
// const ErrorHandler = require("../util/errorHandling");
// const HolidayCalendarModel = require("../mongoSchema/holidayCalendarModel");
// const { ObjectId } = require("../util/getObjectType");
// const DailyStatusVerificationModel = require("../mongoSchema/dailyStatusVerificationModel");
// const ApiFeatureHead = require("../util/apiFeatureHead");

// async function getStartDate(month, year) {
//   var tDate = new Date(Date.UTC(year, month, 1));
//   if (tDate.getUTCDay() === 1) {
//     return tDate;
//   }
//   do {
//     tDate.setUTCDate(tDate.getUTCDate() + 1);
//   } while (tDate.getUTCDay() != 1)
//   return tDate;
// }

// async function getEndDate(date) {
//   var eDate = new Date(date);
//   const month = eDate.getUTCMonth();
//   while (month == eDate.getUTCMonth()) {
//     eDate.setUTCDate(eDate.getUTCDate() + 1);
//   }
//   eDate.setUTCDate(eDate.getUTCDate() - 1);

//   while (eDate.getUTCDay() != 0) {
//     eDate.setUTCDate(eDate.getUTCDate() + 1);
//     console.log("getUTCDay", eDate.getUTCDay(), "eDate", eDate)
//   }
//   return eDate;
// }

// async function fillHolidays(report) {
//   let ed = report.endDate;
//   ed.setDate(ed.getDate() + 1);
//   let holidays = await HolidayCalendarModel.find({
//     date: {
//       $gte: report.startDate,
//       $lte: ed
//     }
//   });

//   holidays.forEach((holiday) => {
//     report.data.push({ entryFor: holiday.date.toISOString().split('T')[0], holiday: true });
//   });

//   return report;
// }

// async function getItemsOKCount(report, pS) {
//   const dailyStatus = await DailyStatus.aggregate([
//     {
//       $addFields: {
//         // Add any new fields or modify existing ones here if needed
//         dateEntryFor: { $dateFromString: { dateString: "$entryFor" } }
//       }
//     },
//     {
//       $match: {
//         dateEntryFor: { $gte: report.startDate, $lte: report.endDate },
//         result: { $eq: "OK" }, pS: pS
//       }
//     },
//     {
//       $group: {
//         _id: '$entryFor',
//         count: { $sum: 1 }
//       }
//     }
//   ]);
//   dailyStatus.forEach((task) => {
//     let date = new Date(task._id);
//     date = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
//     const dateStr = date.toISOString().split('T')[0];
//     report.data.push({ entryFor: dateStr, okCount: task.count });
//   });
// }

// async function getItemsNGCount(report, pS) {
//   const dailyStatus = await DailyStatus.aggregate([
//     {
//       $addFields: {
//         // Add any new fields or modify existing ones here if needed
//         dateEntryFor: { $dateFromString: { dateString: "$entryFor" } }
//       }
//     },
//     {
//       $match: {
//         dateEntryFor: { $gte: report.startDate, $lte: report.endDate },
//         result: { $eq: "NG" }, pS: pS
//       }
//     },

//     {
//       $group: {
//         _id: '$entryFor',
//         count: { $sum: 1 }
//       }
//     }
//   ]);
//   dailyStatus.forEach((task) => {
//     let date = new Date(task._id);
//     date = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
//     const dateStr = date.toISOString().split('T')[0];
//     report.data.push({ entryFor: dateStr, ngCount: task.count });
//   });
// }

// async function getItemsPendingCount(report) {
//   const pendingTasks = await PendingTask.aggregate([
//     {
//       $match: {
//         updatedAt: { $gte: report.startDate, $lte: report.endDate },
//         result: { $eq: "PENDING" }
//       }
//     },
//     {
//       $group: {
//         _id: { $dateToString: { format: "%Y-%m-%d", date: "$updatedAt" } },
//         count: { $sum: 1 }
//       }
//     }
//   ]);
//   pendingTasks.forEach((task) => {
//     let date = new Date(task._id);
//     date = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
//     const dateStr = date.toISOString().split('T')[0];
//     report.data.push({ entryFor: dateStr, pendingCount: task.count });
//   });
// }

// function findAndSetData(dataArray, strDate) {
//   let tObj = dataArray.find(o => o.entryFor == strDate);
//   if (tObj) {
//     return tObj;
//   } else {
//     tObj = {};
//     tObj.entryFor = strDate;
//     dataArray.push(tObj)
//     return tObj;
//   }
// }

// async function refineData(report) {
//   let strDate = null;
//   let dataArray = [];

//   // Fill holidays
//   const holidays = report.data.filter(o => o.holiday == true);
//   holidays.forEach((holiday) => {
//     let hObj = {};
//     hObj.holiday = holiday.holiday;
//     hObj.entryFor = holiday.entryFor;
//     hObj.okCount = 0;
//     hObj.ngCount = 0;
//     hObj.pendingCount = 0;
//     hObj.cumPending = 0;
//     hObj.totalItemCount = 0;
//     dataArray.push(hObj);
//   });

//   // Fill Other Data
//   for (var iDate = report.startDate; iDate < report.endDate; iDate.setUTCDate(iDate.getUTCDate() + 1)) {
//     strDate = iDate.toISOString().split('T')[0];

//     const tStrDate = strDate.replaceAll('-0', '-');
//     const obj = report.data.filter(o => o.entryFor && (o.entryFor == strDate || o.entryFor == tStrDate));
//     if (obj && obj.length > 0) {
//       obj.forEach((o) => {
//         let tObj = findAndSetData(dataArray, strDate);
//         tObj.entryFor = strDate;
//         if (o.hasOwnProperty('okCount')) {
//           tObj.okCount = o.okCount;
//         }
//         if (o.hasOwnProperty('ngCount')) {
//           tObj.ngCount = o.ngCount;
//         }
//         if (o.hasOwnProperty('pendingCount')) {
//           tObj.pendingCount = o.pendingCount;
//         }
//         if (o.hasOwnProperty("holiday")) {
//           tObj.holiday = o.holiday;
//         }
//         if (o.hasOwnProperty("totalItemCount")) {
//           tObj.totalItemCount = o.totalItemCount;
//         }
//       });
//     } else {
//       let tObj = findAndSetData(dataArray, strDate);
//       tObj.entryFor = strDate;
//       tObj.okCount = 0;
//       tObj.ngCount = 0;
//       tObj.pendingCount = 0;
//       tObj.totalItemCount = 0;
//       tObj.holiday = false; // (tObj.hasAttribute('holiday')) ? tObj.holiday : false;
//     }
//   }

//   // Sort by Date
//   dataArray.sort((a, b) => { return new Date(a.entryFor) - new Date(b.entryFor) });
//   var cumPending = 0;
//   dataArray.forEach((o) => {
//     if (!o.hasOwnProperty('okCount')) {
//       o.okCount = 0;
//     }
//     if (!o.hasOwnProperty('ngCount')) {
//       o.ngCount = 0;
//     }
//     if (!o.hasOwnProperty('pendingCount')) {
//       o.pendingCount = 0;
//     }
//     if (!o.hasOwnProperty('totalItemCount')) {
//       o.totalItemCount = 0;
//     }
//     if (!o.hasOwnProperty("holiday")) {
//       o.holiday = false;
//     }
//     cumPending = cumPending + o.pendingCount;
//     o.cumPendingCount = cumPending;
//   });

//   report.data = dataArray;
// }

// function isItemScheduled(date, item) {
//   var result = false;
//   if (item.y && (item.y[0] == 9999 || item.y[0] == date.getUTCFullYear())) {
//     if (item.m && (item.m[0] == 9999 || item.m[0] == 99 || item.m[0] == (date.getUTCMonth() + 1))) {
//       if (item.w && (item.w[0] == 9999 || item.w[0] == 9 || item.w[0] == date.getUTCDate() / 7)) {
//         if (item.d && (item.d[0] == 9999 || item.d[0] == 9 || item.d[0] == date.getUTCDay())) {
//           return true;
//         }
//       }
//     }
//   }
//   return result;
// }

// function getDifferenceInDays(date1, date2) {
//   const diffInMilliseconds = Math.abs(date2 - date1);
//   const millisecondsPerDay = 1000 * 60 * 60 * 24;
//   return Math.trunc(Math.floor(diffInMilliseconds / millisecondsPerDay));
// }

// async function fillTotalItems(report, pS) {
//   var tDate = report.startDate;
//   let dataArray = report.data;
//   const strEndDate = report.endDate.toISOString().split('T')[0];
//   tDate = new Date(report.startDate);
//   var strTDate = tDate.toISOString().split('T')[0];

//   while (tDate <= report.endDate) {
//     let d = tDate.getDay();
//     d = (d == 0) ? 7 : d;
//     // let w = Math.trunc(tDate.getDate() / 7) + 1;
//     let w = Math.trunc((getDifferenceInDays(tDate, report.startDate) / 7)) + 1;

//     let m = tDate.getMonth() + 1;
//     let y = tDate.getFullYear();

//     let query = {
//       d: d, w: w, m: m, y: y, pS: pS
//     };

//     const headObject = new ApiFeatureHead(HeadModel, query).match();
//     const headCheckList = await headObject.query;

//     let totalItemCount = 0;
//     headCheckList.forEach((item) => {
//       totalItemCount += item.processList.length;
//     });

//     let strDate = tDate.toISOString().split('T')[0];
//     let tmpStrDate = strDate.replaceAll('-0', '-');
//     let tObj = dataArray.find((o) => (o.entryFor == strDate || o.entryFor == tmpStrDate));
//     if (tObj != null && typeof tObj !== "undefined") {
//       tObj.totalItemCount = (tObj.hasOwnProperty("totalItemCount")) ? tObj.totalItemCount + totalItemCount : totalItemCount;
//     } else {
//       tObj = {};
//       tObj.entryFor = strDate;
//       tObj.totalItemCount = totalItemCount;
//       dataArray.push(tObj);
//     }
//     tDate.setDate(tDate.getDate() + 1);
//     strTDate = tDate.toISOString().split('T')[0];
//   };

//   console.log(dataArray);
//   report.data = dataArray;
// }

// exports.reportTBMStatus = catchAsyncError(async (req, res, next) => {
//   var { user, month, year, pS } = req.body;

//   let report = {};

//   if (year < 2000 || year > 3000) {
//     return next(new ErrorHandler("Year is not in a valid range", 500));
//   }

//   if (month < 1 || month > 12) {
//     return next(new ErrorHandler("Month is not in a valid range", 500));
//   } else {
//     month = month - 1;
//   }

//   const userObjID = ObjectId(user);

//   report.startDate = await getStartDate(month, year);
//   report.endDate = await getEndDate(report.startDate);
//   report.data = [];

//   await fillHolidays(report);
//   await getItemsOKCount(report, pS);
//   await getItemsNGCount(report, pS);
//   await getItemsPendingCount(report);
//   await fillTotalItems(report, pS);
//   await refineData(report);

//   return res.status(200).json({ success: true, report });
// });

// exports.pendingForLesser30Days = catchAsyncError(async (req, res, next) => {
//   const pendingTasks = await PendingTask.aggregate([
//     {
//       $unwind: {
//         path: "$entryDates"
//       }
//     },
//     {
//       $sort: {
//         checkItem: 1,
//         updatedAt: 1
//       }
//     },
//     {
//       $addFields: {
//         days: {
//           $dateDiff: {
//             startDate: "$entryDates",
//             endDate: "$$NOW",
//             unit: "day"
//           }
//         }
//       }
//     },
//     {
//       $match: {
//         days: { $lte: 30 }
//       }
//     }
//   ]
//   );
//   return res.status(200).json({ success: true, pendingTasks });
// });

// exports.pendingForGreater30Days = catchAsyncError(async (req, res, next) => {
//   const pendingTasks = await PendingTask.aggregate([
//     {
//       $unwind: {
//         path: "$entryDates"
//       }
//     },
//     {
//       $sort: {
//         checkItem: 1,
//         updatedAt: 1
//       }
//     },
//     {
//       $addFields: {
//         days: {
//           $dateDiff: {
//             startDate: "$entryDates",
//             endDate: "$$NOW",
//             unit: "day"
//           }
//         }
//       }
//     },
//     {
//       $match: {
//         days: { $gte: 30 }
//       }
//     }
//   ]
//   );
//   return res.status(200).json({ success: true, pendingTasks });
// });

// exports.tbmFrequency = catchAsyncError(async (req, res, next) => {
//   const frequencyTasks = await PendingTask.aggregate([
//     {
//       $lookup: {
//         from: "dailystatuses",
//         localField: "checkItem",
//         foreignField: "checkItem",
//         as: "dialyStaus"
//       }
//     },
//     {
//       $lookup: {
//         from: "checkitems",
//         localField: "checkItem",
//         foreignField: "_id",
//         as: "items"
//       }
//     },
//     {
//       $group: {
//         _id: "$checkItem",
//         top: {
//           $top: {
//             output: { "checkItem": "$checkItem", "opNo": "$processNo", "workDetail": "$workDetail", "entryFor": "$dialyStaus.entryFor", "frequency": "$items.cycle" },
//             sortBy: { "dialyStaus.entryFor": -1 }
//           }
//         }
//       }
//     }
//   ]
//   );
//   return res.status(200).json({ success: true, frequencyTasks });
// });

// const getPageNumber = async (query, checkitem) => {
//   const checkItemss = checkitem;
//   let pageNo = 1;
//   const headObject = new ApiFeatureHead(HeadModel, query)
//     .search()
//     .filter()
//     .pagination(1);
//   var headCheckList = await headObject.query;

//   if (headCheckList.length === 0) {
//     return next(new ErrorHandler("could not find check list", 404));
//   }

//   // const totalCount = await HeadModel.countDocuments(headObject.newQueryStr);
//   const pageList = await HeadModel.aggregate([{
//     $match: headObject.newQueryStr
//   }]);

//   pageNo = pageList.findIndex((element) => element._id.toString() === checkItemss.toString());

//   console.log("pageNo", pageNo + 1)
//   return pageNo + 1;
//   // return totalCount;
// }

// exports.tlVerifyItems = catchAsyncError(async (req, res, next) => {
//   const tlList = await DailyStatusVerificationModel.aggregate([
//     {
//       $match: { pS: req.query.ps }
//     },
//     {
//       $match: { $or: [{ tlVerify: true }, { result: "NG" }] }
//     },
//     {
//       $lookup: {
//         from: "dailystatuses",
//         localField: "checkItem",
//         foreignField: "checkItem",
//         as: "dailystatus"
//       }
//     },
//     {
//       $lookup: {
//         from: "checkitems",
//         localField: "checkItem",
//         foreignField: "_id",
//         as: "item"
//       }
//     },
//     {
//       $unwind: {
//         path: "$dailystatus"
//       }
//     },
//     {
//       $match: {
//         $expr: {
//           $eq: ["$entryFor", "$dailystatus.entryFor"]
//         }
//       }
//     },
//     {
//       $addFields: {
//         "entryForDate": { $dateFromString: { dateString: "$entryFor" } }
//       }
//     },
//     {
//       $sort: { entryForDate: -1 }
//     }
//   ]);

//   const tlListPromises = tlList.map(async (item) => {
//     console.log("allparameters", item.checkItem, item.item[0].processNo, item.item[0].line)
//     const pageNo = await getPageNumber({
//       d: item.item[0].d[0],
//       w: item.item[0].w[0],
//       m: item.item[0].m[0],
//       y: item.item[0].y[0],
//       pS: item.item[0].pS,
//       line: item.item[0].line,
//       processNo: item.item[0].processNo,
//       page: '1'
//     }, item.item[0]._id);
//     console.log("tlList", item.item[0]._id)

//     item.pageNo = pageNo;
//   });

//   await Promise.all(tlListPromises);

//   return res.status(200).json({ success: true, tlList });

// });

// exports.glVerifyItems = catchAsyncError(async (req, res, next) => {

//   const ps = req.query.ps
//   const glList = await DailyStatusVerificationModel.aggregate([
//     {
//       $match: { pS: req.query.ps }
//     },
//     {
//       $match: { $or: [{ glVerify: true }, { result: "NG" }] }
//     },
//     {
//       $lookup: {
//         from: "dailystatuses",
//         localField: "checkItem",
//         foreignField: "checkItem",
//         as: "dailystatus"
//       }
//     },
//     {
//       $lookup: {
//         from: "checkitems",
//         localField: "checkItem",
//         foreignField: "_id",
//         as: "item"
//       }
//     },
//     {
//       $unwind: {
//         path: "$dailystatus"
//       }
//     },
//     {
//       $match: {
//         $expr: {
//           $eq: ["$entryFor", "$dailystatus.entryFor"]
//         }
//       }
//     },
//     {
//       $addFields: {
//         "entryForDate": { $dateFromString: { dateString: "$entryFor" } }
//       }
//     },
//     {
//       $sort: { entryForDate: -1 }
//     }
//   ]);

//   const glListPromises = glList.map(async (item) => {
//     console.log("allparameters", item.checkItem, item.item[0].processNo, item.item[0].line)
//     const pageNo = await getPageNumber({
//       d: item.item[0].d[0],
//       w: item.item[0].w[0],
//       m: item.item[0].m[0],
//       y: item.item[0].y[0],
//       pS: item.item[0].pS,
//       line: item.item[0].line,
//       processNo: item.item[0].processNo,
//       page: '1'
//     }, item.item[0]._id);
//     console.log("glList", pageNo)

//     item.pageNo = pageNo;
//   });

//   await Promise.all(glListPromises);
//   return res.status(200).json({ success: true, glList });
// });

// exports.getVerifyItems = catchAsyncError(async (req, res, next) => {
//   // var dailyItems = await DailyStatus.find({}).populate("checkItem", "glVerify tlVerify");
//   const ps = req.query.ps;
//   var dailyItems = await DailyStatus.aggregate([{
//     $match: { pS: ps }
//   }, {
//     $lookup: {
//       from: "checkitems",
//       localField: "checkItem",
//       foreignField: "_id",
//       as: "checkItem"
//     }
//   },
//   {
//     $unwind: {
//       path: "$checkItem",
//       preserveNullAndEmptyArrays: true
//     }
//   },
//   {
//     $addFields: {
//       "entryForDate": { $dateFromString: { dateString: "$entryFor" } }
//     }
//   },
//   {
//     $sort: { entryForDate: -1 }
//   }
//   ]);

//   if (dailyItems == null || (dailyItems != null && dailyItems.length == 0)) {
//     return res.status(200).json({ success: true, dailyItemsWithGlTlVerify: [] });
//   }

//   var dailyItemsWithGlTlVerify = dailyItems.filter((dItem) => {
//     return (dItem.checkItem && (dItem.checkItem.glVerify == true || dItem.checkItem.tlVerify));
//   });

//   if (dailyItemsWithGlTlVerify && Array.isArray(dailyItemsWithGlTlVerify)) {
//     dailyItemsWithGlTlVerify.forEach((dItem) => {
//       if (!dItem.hasOwnProperty("m_spec")) {
//         dItem.m_spec = [];
//       }
//     });
//   }
//   // const tlListPromises = dailyItemsWithGlTlVerify.map(async (item) => {
//   //   const pageNo = await getPageNumber(item.checkItem._id, item.checkItem.processNo);
//   //   item.pageNo = pageNo;
//   // });

//   // await Promise.all(tlListPromises);

//   const dailyListPromises = dailyItemsWithGlTlVerify.map(async (item) => {
//     // console.log("allparameters", item.checkItem, item.item[0].processNo, item.item[0].line)
//     const pageNo = await getPageNumber({
//       d: item.checkItem.d[0],
//       w: item.checkItem.w[0],
//       m: item.checkItem.m[0],
//       y: item.checkItem.y[0],
//       pS: item.checkItem.pS,
//       line: item.checkItem.line,
//       processNo: item.checkItem.processNo,
//       page: '1'
//     }, item.checkItem._id);

//     item.pageNo = pageNo;
//   });

//   await Promise.all(dailyListPromises);
//   return res.status(200).json({ success: true, dailyItemsWithGlTlVerify });
// });

const catchAsyncError = require("../middleware/catchAsyncError");
const HeadModel = require("../mongoSchema/chekItemModel");
const DailyStatus = require("../mongoSchema/dailyStatusModel");
const PendingTask = require("../mongoSchema/pendingTaskModel");
const ApiFeaturePendingTask = require("../util/apiFeaturePendingTasks");
const ApiFeatureDailyStatus = require("../util/apiFeatureDailyStatus");
const ErrorHandler = require("../util/errorHandling");
const HolidayCalendarModel = require("../mongoSchema/holidayCalendarModel");
const { ObjectId } = require("../util/getObjectType");
const DailyStatusVerificationModel = require("../mongoSchema/dailyStatusVerificationModel");
const UserModel = require("../mongoSchema/userModel");
const ApiFeatureHead = require("../util/apiFeatureHead");
const { resolveStageVisibility } = require("../util/verificationRouting");
const {
  escapeRegex,
  normalizeYMD,
  ymdToUtcMs,
  addDaysYMD,
  eachYMDInRange,
  buildEntryForMonthQueries,
  extractCheckItemMetrics,
  computeLivePendingData,
  computeScheduledRangeData,
} = require("../util/pendingCalculator");

async function getStartDate(month, year) {
  var tDate = new Date(Date.UTC(year, month, 1));
  if (tDate.getUTCDay() === 1) {
    return tDate;
  }
  do {
    tDate.setUTCDate(tDate.getUTCDate() + 1);
  } while (tDate.getUTCDay() != 1);
  return tDate;
}

async function getEndDate(date) {
  var eDate = new Date(date);
  const month = eDate.getUTCMonth();
  while (month == eDate.getUTCMonth()) {
    eDate.setUTCDate(eDate.getUTCDate() + 1);
  }
  eDate.setUTCDate(eDate.getUTCDate() - 1);

  while (eDate.getUTCDay() != 0) {
    eDate.setUTCDate(eDate.getUTCDate() + 1);
    console.log("getUTCDay", eDate.getUTCDay(), "eDate", eDate);
  }
  return eDate;
}

async function fillHolidays(report) {
  const startYMD = normalizeYMD(report.startDate);
  const endYMD = normalizeYMD(report.endDate);
  const sd = new Date(report.startDate);
  sd.setUTCDate(sd.getUTCDate() - 1);
  const ed = new Date(report.endDate);
  ed.setUTCDate(ed.getUTCDate() + 1);
  let holidays = await HolidayCalendarModel.find({
    deleted: { $ne: true },
    date: {
      $gte: sd,
      $lte: ed,
    },
  });

  const seenHolidayDates = new Set();
  holidays.forEach((holiday) => {
    const ymd = normalizeYMD(holiday.date);
    if (!ymd) return;
    if (startYMD && ymd < startYMD) return;
    if (endYMD && ymd > endYMD) return;
    if (seenHolidayDates.has(ymd)) return;
    seenHolidayDates.add(ymd);
    report.data.push({
      entryFor: ymd,
      holiday: true,
    });
  });

  return report;
}

function getLineMatchCondition(line) {
  if (!line) return null;
  const lineLower = String(line).toLowerCase().trim();
  if (lineLower === "assembly" || lineLower === "all assembly") {
    return { $regex: "assembly", $options: "i" };
  }
  if (lineLower === "machining" || lineLower === "all machining") {
    return { $regex: "block|crank|head|cam", $options: "i" };
  }
  if (lineLower === "other lines" || lineLower === "other parts") {
    return { $not: { $regex: "assembly|block|crank|head|cam", $options: "i" } };
  }
  return line;
}

async function getItemsStatusCountByLine(report, pS, line, results, countField) {
  const startYMD = normalizeYMD(report.startDate);
  const endYMD = normalizeYMD(report.endDate);
  const queryStartYMD = startYMD ? addDaysYMD(startYMD, -1) : startYMD;
  const queryEndYMD = endYMD ? addDaysYMD(endYMD, 1) : endYMD;
  const entryForOr = buildEntryForMonthQueries(queryStartYMD, queryEndYMD);

  const matchCriteria = {
    result: { $in: results },
  };
  if (pS && String(pS).trim() !== "") {
    matchCriteria.pS = {
      $regex: `^${escapeRegex(String(pS).trim())}$`,
      $options: "i",
    };
  }
  if (entryForOr.length > 0) {
    matchCriteria.$or = entryForOr;
  }

  const pipeline = [
    { $match: matchCriteria },
    {
      $lookup: {
        from: "checkitems",
        localField: "checkItem",
        foreignField: "_id",
        as: "checkItemData",
      },
    },
    { $unwind: "$checkItemData" },
  ];

  if (line) {
    pipeline.push({
      $match: {
        "checkItemData.line": getLineMatchCondition(line),
      },
    });
  }

  pipeline.push({
    $group: {
      _id: {
        entryFor: "$entryFor",
        line: "$checkItemData.line",
      },
      items: { $addToSet: "$checkItem" },
    },
  });

  const dailyStatus = await DailyStatus.aggregate(pipeline);

  // Deduplicate checkItems across normalized YMD dates so unpadded / DMY / ISO
  // entryFor variants on the same day never get dropped or double-counted.
  const dedupMap = new Map();
  dailyStatus.forEach((task) => {
    const dateStr = normalizeYMD(task?._id?.entryFor);
    const lineName = task?._id?.line;
    if (!dateStr || !lineName || lineName === "undefined") return;
    if (startYMD && dateStr < startYMD) return;
    if (endYMD && dateStr > endYMD) return;

    const key = `${dateStr}|${lineName}`;
    if (!dedupMap.has(key)) {
      dedupMap.set(key, { entryFor: dateStr, line: lineName, items: new Set() });
    }
    const bucket = dedupMap.get(key);
    (task.items || []).forEach((itemId) => {
      if (itemId != null) bucket.items.add(String(itemId));
    });
  });

  dedupMap.forEach((bucket) => {
    report.data.push({
      entryFor: bucket.entryFor,
      line: bucket.line,
      [countField]: bucket.items.size,
    });
  });
}

async function getItemsOKCountByLine(report, pS, line) {
  return getItemsStatusCountByLine(report, pS, line, ["OK", "ok", "Ok"], "okCount");
}

async function getItemsNGCountByLine(report, pS, line) {
  return getItemsStatusCountByLine(report, pS, line, ["NG", "ng", "Ng"], "ngCount");
}

async function getItemsPendingCountByLine(report, pS, line) {
  const matchCriteria = {
    updatedAt: { $gte: report.startDate, $lte: report.endDate },
    result: { $eq: "PENDING" },
  };
  if (pS) {
    matchCriteria.pS = pS;
  }
  const pipeline = [
    {
      $match: matchCriteria,
    },
    {
      $lookup: {
        from: "checkitems",
        localField: "checkItem",
        foreignField: "_id",
        as: "checkItemData",
      },
    },
    {
      $unwind: "$checkItemData",
    },
  ];
  if (line) {
    pipeline.push({
      $match: {
        "checkItemData.line": getLineMatchCondition(line),
      },
    });
  }
  pipeline.push(
    {
      $group: {
        _id: {
          date: { $dateToString: { format: "%Y-%m-%d", date: "$updatedAt" } },
          line: "$checkItemData.line",
        },
        items: { $addToSet: "$checkItem" },
      },
    },
    {
      $project: {
        _id: 1,
        count: { $size: "$items" },
      },
    }
  );
  const pendingTasks = await PendingTask.aggregate(pipeline);

  pendingTasks.forEach((task) => {
    let date = new Date(task._id.date);
    date = new Date(
      Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
    );
    const dateStr = date.toISOString().split("T")[0];
    report.data.push({
      entryFor: dateStr,
      line: task._id.line,
      pendingCount: task.count,
    });
  });
}

function findAndSetDataByLine(dataArray, strDate, line) {
  let tObj = dataArray.find((o) => o.entryFor == strDate && o.line == line);
  if (tObj) {
    return tObj;
  } else {
    tObj = {};
    tObj.entryFor = strDate;
    tObj.line = line;
    dataArray.push(tObj);
    return tObj;
  }
}

async function refineDataByLine(report, selectedLine, referenceYMD = null) {
  let strDate = null;
  let dataArray = [];

  // Get all unique lines from the data
  let allLines = [
    ...new Set(report.data.map((item) => item.line).filter((l) => l && l !== "undefined")),
  ];
  if (selectedLine && !allLines.includes(selectedLine)) {
    const lineLower = String(selectedLine).toLowerCase().trim();
    if (
      lineLower !== "assembly" &&
      lineLower !== "all assembly" &&
      lineLower !== "machining" &&
      lineLower !== "all machining" &&
      lineLower !== "other lines" &&
      lineLower !== "other parts"
    ) {
      allLines.push(selectedLine);
    }
  }

  // Fill holidays for each line
  const holidays = report.data.filter((o) => o.holiday == true);
  holidays.forEach((holiday) => {
    allLines.forEach((line) => {
      let hObj = {};
      hObj.holiday = holiday.holiday;
      hObj.entryFor = holiday.entryFor;
      hObj.line = line;
      hObj.okCount = 0;
      hObj.ngCount = 0;
      hObj.pendingCount = 0;
      hObj.cumPending = 0;
      hObj.totalItemCount = 0;
      dataArray.push(hObj);
    });
  });

  // Fill Other Data
  for (
    var iDate = new Date(report.startDate);
    iDate <= report.endDate;
    iDate.setUTCDate(iDate.getUTCDate() + 1)
  ) {
    const strDate = iDate.toISOString().split("T")[0];
    const tStrDate = strDate.replaceAll("-0", "-");

    allLines.forEach((line) => {
      const obj = report.data.filter(
        (o) =>
          o.entryFor &&
          (o.entryFor == strDate || o.entryFor == tStrDate) &&
          o.line == line,
      );

      if (obj && obj.length > 0) {
        obj.forEach((o) => {
          let tObj = findAndSetDataByLine(dataArray, strDate, line);
          tObj.entryFor = strDate;
          tObj.line = line;
          if (o.hasOwnProperty("okCount")) tObj.okCount = (tObj.okCount || 0) + o.okCount;
          if (o.hasOwnProperty("ngCount")) tObj.ngCount = (tObj.ngCount || 0) + o.ngCount;
          if (o.hasOwnProperty("pendingCount"))
            tObj.pendingCount = o.pendingCount;
          if (o.hasOwnProperty("holiday")) tObj.holiday = o.holiday;
          if (o.hasOwnProperty("totalItemCount"))
            tObj.totalItemCount = o.totalItemCount;
          // If work was done (okCount/ngCount > 0), ensure totalItemCount >= actual completed
          const actualDone = (tObj.okCount || 0) + (tObj.ngCount || 0);
          if (actualDone > 0 && (tObj.totalItemCount || 0) < actualDone) {
            tObj.totalItemCount = actualDone;
          }
        });
      } else {
        let tObj = findAndSetDataByLine(dataArray, strDate, line);
        tObj.entryFor = strDate;
        tObj.line = line;
        tObj.okCount = 0;
        tObj.ngCount = 0;
        tObj.pendingCount = 0;
        tObj.totalItemCount = 0;
        tObj.holiday = false;
      }
    });
  }

  // Sort by Date and Line
  dataArray.sort((a, b) => {
    const dateCompare = new Date(a.entryFor) - new Date(b.entryFor);
    if (dateCompare !== 0) return dateCompare;
    return a.line.localeCompare(b.line);
  });

  // Calculate pending and cumulative pending by line live from scheduled - completed,
  // capping pending at today so future scheduled dates are not reported as overdue.
  const todayYMD = referenceYMD || normalizeYMD(new Date());
  const lineCumPending = {};
  dataArray.forEach((o) => {
    if (!o.hasOwnProperty("okCount")) o.okCount = 0;
    if (!o.hasOwnProperty("ngCount")) o.ngCount = 0;
    if (!o.hasOwnProperty("totalItemCount")) o.totalItemCount = 0;
    if (!o.hasOwnProperty("holiday")) o.holiday = false;

    const actualDone = o.okCount + o.ngCount;
    const isFutureDay = Boolean(todayYMD && o.entryFor > todayYMD);
    // Holidays are included in planned/pending up to today; only future dates stay 0 pending.
    o.pendingCount = isFutureDay ? 0 : Math.max(0, o.totalItemCount - actualDone);

    if (!lineCumPending[o.line]) lineCumPending[o.line] = 0;
    lineCumPending[o.line] += o.pendingCount;
    o.cumPendingCount = lineCumPending[o.line];
  });

  report.data = dataArray;
}

function isItemScheduled(date, item) {
  var result = false;
  if (item.y && (item.y[0] == 9999 || item.y[0] == date.getUTCFullYear())) {
    if (
      item.m &&
      (item.m[0] == 9999 ||
        item.m[0] == 99 ||
        item.m[0] == date.getUTCMonth() + 1)
    ) {
      if (
        item.w &&
        (item.w[0] == 9999 ||
          item.w[0] == 9 ||
          item.w[0] == date.getUTCDate() / 7)
      ) {
        if (
          item.d &&
          (item.d[0] == 9999 || item.d[0] == 9 || item.d[0] == date.getUTCDay())
        ) {
          return true;
        }
      }
    }
  }
  return result;
}

function getDifferenceInDays(date1, date2) {
  const diffInMilliseconds = Math.abs(date2 - date1);
  const millisecondsPerDay = 1000 * 60 * 60 * 24;
  return Math.trunc(Math.floor(diffInMilliseconds / millisecondsPerDay));
}

async function fillTotalItemsByLine(report, pS, line) {
  var tDate = new Date(report.startDate);
  let dataArray = report.data;

  while (tDate <= report.endDate) {
    let d = tDate.getUTCDay();
    let w = Math.floor(tDate.getUTCDate() / 7.1) + 1;
    let m = tDate.getUTCMonth() + 1;
    let y = tDate.getUTCFullYear();
    let query = {
      d: d,
      w: w,
      m: m,
      y: y,
    };
    if (pS && String(pS).trim() !== "") {
      query.pS = {
        $regex: `^${escapeRegex(String(pS).trim())}$`,
        $options: "i",
      };
    }
    if (line) {
      query.line = line;
    }

    const headObject = new ApiFeatureHead(HeadModel, query).match({
      excludeDailyOnSunday: true,
    });
    const headCheckList = await headObject.query;

    // Group by line
    const lineGroups = {};
    headCheckList.forEach((item) => {
      const lineName = item._id && item._id.line ? item._id.line : item.line;
      if (lineName && lineName !== "undefined") {
        if (!lineGroups[lineName]) {
          lineGroups[lineName] = 0;
        }
        lineGroups[lineName] += (item.processList || []).length;
      }
    });

    let strDate = tDate.toISOString().split("T")[0];

    // Add data for each line
    Object.keys(lineGroups).forEach((lineName) => {
      let tmpStrDate = strDate.replaceAll("-0", "-");
      let tObj = dataArray.find(
        (o) =>
          (o.entryFor == strDate || o.entryFor == tmpStrDate) && o.line == lineName,
      );

      if (tObj != null && typeof tObj !== "undefined") {
        tObj.totalItemCount = tObj.hasOwnProperty("totalItemCount")
          ? tObj.totalItemCount + lineGroups[lineName]
          : lineGroups[lineName];
      } else {
        tObj = {};
        tObj.entryFor = strDate;
        tObj.line = lineName;
        tObj.totalItemCount = lineGroups[lineName];
        dataArray.push(tObj);
      }
    });

    tDate.setUTCDate(tDate.getUTCDate() + 1);
  }

  console.log(dataArray);
  report.data = dataArray;
}

async function buildTbmStatusReport({ month, year, pS, line, asOfDate = null }) {
  const monthIdx = month - 1;
  let report = {};

  report.startDate = await getStartDate(monthIdx, year);
  report.endDate = await getEndDate(report.startDate);
  report.data = [];

  await fillHolidays(report);
  await getItemsOKCountByLine(report, pS, line);
  await getItemsNGCountByLine(report, pS, line);
  await fillTotalItemsByLine(report, pS, line);
  const referenceYMD = asOfDate ? normalizeYMD(asOfDate) : normalizeYMD(new Date());
  await refineDataByLine(report, line, referenceYMD);

  return report;
}

exports.buildTbmStatusReport = buildTbmStatusReport;

exports.reportTBMStatus = catchAsyncError(async (req, res, next) => {
  console.log("TBM STATUS API HIT");
  var { month, year, pS, line } = req.body;

  if (year < 2000 || year > 3000) {
    return next(new ErrorHandler("Year is not in a valid range", 500));
  }

  if (month < 1 || month > 12) {
    return next(new ErrorHandler("Month is not in a valid range", 500));
  }

  const report = await buildTbmStatusReport({ month, year, pS, line });

  return res.status(200).json({ success: true, report });
});

exports.pendingForLesser30Days = catchAsyncError(async (req, res, next) => {
  const result = await computeLivePendingData({
    CheckItemModel: HeadModel,
    DailyStatusModel: DailyStatus,
    query: req.query,
  });
  const pendingTasks = [];
  result.pendingData.forEach((lineObj) => {
    lineObj.processList.forEach((proc) => {
      proc.processData.forEach((item) => {
        if (item.daysOld <= 30) {
          pendingTasks.push({
            ...item,
            line: lineObj.line,
            days: item.daysOld,
          });
        }
      });
    });
  });
  return res.status(200).json({ success: true, pendingTasks });
});

exports.pendingForGreater30Days = catchAsyncError(async (req, res, next) => {
  const result = await computeLivePendingData({
    CheckItemModel: HeadModel,
    DailyStatusModel: DailyStatus,
    query: req.query,
  });
  const pendingTasks = [];
  result.pendingData.forEach((lineObj) => {
    lineObj.processList.forEach((proc) => {
      proc.processData.forEach((item) => {
        if (item.daysOld >= 30) {
          pendingTasks.push({
            ...item,
            line: lineObj.line,
            days: item.daysOld,
          });
        }
      });
    });
  });
  return res.status(200).json({ success: true, pendingTasks });
});

exports.tbmFrequency = catchAsyncError(async (req, res, next) => {
  const frequencyTasks = await PendingTask.aggregate([
    {
      $lookup: {
        from: "dailystatuses",
        localField: "checkItem",
        foreignField: "checkItem",
        as: "dialyStaus",
      },
    },
    {
      $lookup: {
        from: "checkitems",
        localField: "checkItem",
        foreignField: "_id",
        as: "items",
      },
    },
    {
      $group: {
        _id: "$checkItem",
        top: {
          $top: {
            output: {
              checkItem: "$checkItem",
              opNo: "$processNo",
              workDetail: "$workDetail",
              entryFor: "$dialyStaus.entryFor",
              frequency: "$items.cycle",
            },
            sortBy: { "dialyStaus.entryFor": -1 },
          },
        },
      },
    },
  ]);
  return res.status(200).json({ success: true, frequencyTasks });
});

const getPageNumber = async (query, checkitem) => {
  const checkItemss = checkitem;
  let pageNo = 1;
  const headObject = new ApiFeatureHead(HeadModel, query)
    .search()
    .filter()
    .pagination(1);
  var headCheckList = await headObject.query;

  if (headCheckList.length === 0) {
    return 1;
  }

  // const totalCount = await HeadModel.countDocuments(headObject.newQueryStr);
  const pageList = await HeadModel.aggregate([
    {
      $match: headObject.newQueryStr,
    },
  ]);

  pageNo = pageList.findIndex(
    (element) => element._id.toString() === checkItemss.toString(),
  );

  console.log("pageNo", pageNo + 1);
  return pageNo + 1;
  // return totalCount;
};

// Shared verification queue fetcher enforcing TL -> GL -> AM approval order
const fetchRoleVerifyItems = async (req, role) => {
  const verifyField = `${role}Verify`;
  const rawList = await DailyStatusVerificationModel.aggregate([
    {
      $match: { pS: req.query.ps },
    },
    {
      $lookup: {
        from: "dailystatuses",
        localField: "checkItem",
        foreignField: "checkItem",
        as: "dailystatus",
      },
    },
    {
      $lookup: {
        from: "checkitems",
        localField: "checkItem",
        foreignField: "_id",
        as: "item",
      },
    },
    {
      $unwind: {
        path: "$dailystatus",
      },
    },
    {
      $match: {
        $expr: {
          $eq: ["$entryFor", "$dailystatus.entryFor"],
        },
      },
    },
    {
      $addFields: {
        entryForDate: { $dateFromString: { dateString: "$entryFor" } },
      },
    },
    {
      $sort: { entryForDate: -1 },
    },
  ]);

  const viewerId = req.query.userId || null;
  const usersById = new Map();
  if (typeof UserModel?.find === "function") {
    const query = UserModel.find({});
    const userDocs =
      query && typeof query.select === "function"
        ? await query.select("_id name email role level").lean()
        : await query;
    if (Array.isArray(userDocs)) {
      userDocs.forEach((u) => {
        if (u && u._id) usersById.set(String(u._id), u);
      });
    }
  }

  const filteredList = [];

  for (const entry of rawList) {
    const ci = (entry.item && entry.item[0]) || {};
    const ds = entry.dailystatus || {};
    const isNg = String(entry.result || ds.result || "").trim().toUpperCase() === "NG";

    const hasCheckItem = Boolean(ci && ci._id);
    const tlRequired = Boolean((hasCheckItem && ci.tlVerify !== undefined ? ci.tlVerify : entry.tlVerify) || isNg);
    const glRequired = Boolean((hasCheckItem && ci.glVerify !== undefined ? ci.glVerify : entry.glVerify) || isNg);
    const amRequired = Boolean((hasCheckItem && ci.amVerify !== undefined ? ci.amVerify : entry.amVerify) || isNg);

    const tlDone = Boolean(ds.tl || ds.tlBy || ds.tlAt);
    const glDone = Boolean(ds.gl || ds.glBy || ds.glAt);
    const amDone = Boolean(ds.am || ds.amBy || ds.amAt);

    let stageReady = false;
    if (role === "tl") {
      stageReady = tlRequired && !tlDone;
    } else if (role === "gl") {
      stageReady = glRequired && !glDone && (!tlRequired || tlDone);
    } else if (role === "am") {
      stageReady = amRequired && !amDone && (!tlRequired || tlDone) && (!glRequired || glDone);
    } else {
      stageReady = Boolean(entry[verifyField] || ci[verifyField] || isNg);
    }

    if (!stageReady) continue;

    const visibility = resolveStageVisibility({
      role,
      entry,
      checkItem: ci,
      viewerId,
      usersById,
    });

    if (!visibility.visible) continue;

    entry.assignedPic1Id = visibility.pic1Id;
    entry.assignedPic2Id = visibility.pic2Id;
    entry.assignedPic1Name = visibility.assignedPic1Name;
    entry.assignedPic2Name = visibility.assignedPic2Name;
    entry.routeReason = visibility.routeReason;
    filteredList.push(entry);
  }

  await Promise.all(
    filteredList.map(async (item) => {
      if (!item.item || !item.item[0]) return;
      const pageNo = await getPageNumber(
        {
          d: item.item[0].d[0],
          w: item.item[0].w[0],
          m: item.item[0].m[0],
          y: item.item[0].y[0],
          pS: item.item[0].pS,
          line: item.item[0].line,
          processNo: item.item[0].processNo,
          page: "1",
        },
        item.item[0]._id
      );
      item.pageNo = pageNo;
    })
  );

  return filteredList;
};

exports.tlVerifyItems = catchAsyncError(async (req, res, next) => {
  const tlList = await fetchRoleVerifyItems(req, "tl");
  return res.status(200).json({ success: true, tlList });
});

exports.glVerifyItems = catchAsyncError(async (req, res, next) => {
  const glList = await fetchRoleVerifyItems(req, "gl");
  return res.status(200).json({ success: true, glList });
});

exports.amVerifyItems = catchAsyncError(async (req, res, next) => {
  const amList = await fetchRoleVerifyItems(req, "am");
  return res.status(200).json({ success: true, amList });
});

exports.getVerifyItems = catchAsyncError(async (req, res, next) => {
  // var dailyItems = await DailyStatus.find({}).populate("checkItem", "glVerify tlVerify");
  const ps = req.query.ps;
  var dailyItems = await DailyStatus.aggregate([
    {
      $match: { pS: ps },
    },
    {
      $lookup: {
        from: "checkitems",
        localField: "checkItem",
        foreignField: "_id",
        as: "checkItem",
      },
    },
    {
      $unwind: {
        path: "$checkItem",
        preserveNullAndEmptyArrays: true,
      },
    },
    {
      $addFields: {
        entryForDate: { $dateFromString: { dateString: "$entryFor" } },
      },
    },
    {
      $sort: { entryForDate: -1 },
    },
  ]);

  if (dailyItems == null || (dailyItems != null && dailyItems.length == 0)) {
    return res
      .status(200)
      .json({ success: true, dailyItemsWithGlTlVerify: [] });
  }

  var dailyItemsWithGlTlVerify = dailyItems.filter((dItem) => {
    return (
      dItem.checkItem &&
      (dItem.checkItem.glVerify == true ||
        dItem.checkItem.tlVerify == true ||
        dItem.checkItem.amVerify == true ||
        String(dItem.result || "").trim().toUpperCase() === "NG")
    );
  });

  const usersById = new Map();
  if (typeof UserModel?.find === "function") {
    const query = UserModel.find({});
    const userDocs =
      query && typeof query.select === "function"
        ? await query.select("_id name email role level").lean()
        : await query;
    if (Array.isArray(userDocs)) {
      userDocs.forEach((u) => {
        if (u && u._id) usersById.set(String(u._id), u);
      });
    }
  }
  const getPicName = (val) => {
    if (!val) return null;
    const id = typeof val === "object" && val._id ? String(val._id) : String(val);
    return usersById.get(id)?.name || null;
  };

  if (dailyItemsWithGlTlVerify && Array.isArray(dailyItemsWithGlTlVerify)) {
    dailyItemsWithGlTlVerify.forEach((dItem) => {
      if (!dItem.hasOwnProperty("m_spec")) {
        dItem.m_spec = [];
      }
      const ci = dItem.checkItem || {};
      dItem.tlPic1Name = getPicName(ci.tlPic1);
      dItem.tlPic2Name = getPicName(ci.tlPic2);
      dItem.glPic1Name = getPicName(ci.glPic1);
      dItem.glPic2Name = getPicName(ci.glPic2);
    });
  }
  // const tlListPromises = dailyItemsWithGlTlVerify.map(async (item) => {
  //   const pageNo = await getPageNumber(item.checkItem._id, item.checkItem.processNo);
  //   item.pageNo = pageNo;
  // });

  // await Promise.all(tlListPromises);

  const dailyListPromises = dailyItemsWithGlTlVerify.map(async (item) => {
    // console.log("allparameters", item.checkItem, item.item[0].processNo, item.item[0].line)
    const pageNo = await getPageNumber(
      {
        d: item.checkItem.d[0],
        w: item.checkItem.w[0],
        m: item.checkItem.m[0],
        y: item.checkItem.y[0],
        pS: item.checkItem.pS,
        line: item.checkItem.line,
        processNo: item.checkItem.processNo,
        page: "1",
      },
      item.checkItem._id,
    );

    item.pageNo = pageNo;
  });

  await Promise.all(dailyListPromises);
  return res.status(200).json({ success: true, dailyItemsWithGlTlVerify });
});

function resolvePlantContext(queryPlant) {
  const raw = String(
    queryPlant || process.env.PLANT || process.env.REACT_APP_PLANT || ""
  )
    .toUpperCase()
    .trim();
  const dbUpper = String(process.env.DB_NAME || "").toUpperCase();
  const portStr = String(process.env.PORT || "");

  let plant = "TNGA";
  if (raw.includes("UTIL") || (!raw && (dbUpper.includes("UTIL") || portStr === "5082"))) {
    plant = "UTILITY";
  } else if (
    raw.includes("FACIL") ||
    (!raw && (dbUpper.includes("FACIL") || portStr === "5083" || portStr === "5091"))
  ) {
    plant = "FACILITY";
  } else if (raw.includes("GD") || (!raw && (portStr === "5050" || portStr === "5051"))) {
    plant = "GD";
  } else if (raw.includes("TNGA")) {
    plant = "TNGA";
  }

  const isUtility = plant === "UTILITY";
  const isFacility = plant === "FACILITY";
  return {
    plant,
    isUtility,
    isFacility,
    isUtilityOrFacility: isUtility || isFacility,
  };
}

const UTILITY_DEFAULT_LINES = [
  "66KV SUB STATION",
  "ENGINE",
  "COMMON",
  "GD",
  "QC",
  "TNGA",
  "TNGA/DC",
];

function buildDashboardPendingPayload(rawPendingEntries, latestStatuses, todayYMD) {
  const todayUtcMs = ymdToUtcMs(todayYMD);
  const stationMap = new Map();

  const pendingDetails = rawPendingEntries.map(({ item, dashboardLine, pendingYMD }) => {
    const itemIdStr = String(item._id);
    const latestStatus = latestStatuses[itemIdStr] || null;
    const metrics = extractCheckItemMetrics(item, latestStatus);
    const pendingUtcMs = ymdToUtcMs(pendingYMD);
    const daysOld =
      todayUtcMs !== null && pendingUtcMs !== null
        ? Math.max(0, Math.round((todayUtcMs - pendingUtcMs) / 86400000))
        : 0;

    const rawLine = item.line || dashboardLine || "N/A";
    const processNo = item.processNo || "N/A";
    const cardNo = item.cardNo || "N/A";

    const detail = {
      pendingDate: pendingYMD,
      dashboardLine,
      line: rawLine,
      rS: item.rS || "",
      group: item.group || "",
      processNo,
      cardNo,
      checkItemId: itemIdStr,
      workDetail: item.workDetail || "N/A",
      action: item.action || "N/A",
      frequency: item.cycle || "N/A",
      measurement: metrics.measurement,
      standardValue: metrics.standardValue,
      latestActualValue: metrics.latestActualValue,
      lastCompletedDate:
        metrics.lastCompletedDate && metrics.lastCompletedDate !== "N/A"
          ? normalizeYMD(metrics.lastCompletedDate) || "N/A"
          : "N/A",
      daysOld,
    };

    const stationKey = `${dashboardLine}|${rawLine}|${processNo}|${cardNo}`;
    if (!stationMap.has(stationKey)) {
      stationMap.set(stationKey, {
        dashboardLine,
        line: rawLine,
        rS: item.rS || "",
        group: item.group || "",
        processNo,
        cardNo,
        pendingCount: 0,
        pendingDatesSet: new Set(),
        maxDaysOld: 0,
      });
    }
    const station = stationMap.get(stationKey);
    station.pendingCount += 1;
    station.pendingDatesSet.add(pendingYMD);
    if (daysOld > station.maxDaysOld) {
      station.maxDaysOld = daysOld;
    }

    return detail;
  });

  pendingDetails.sort((a, b) => {
    if (a.dashboardLine !== b.dashboardLine) return a.dashboardLine.localeCompare(b.dashboardLine);
    if (a.pendingDate !== b.pendingDate) return a.pendingDate < b.pendingDate ? -1 : 1;
    if (a.processNo !== b.processNo) return String(a.processNo).localeCompare(String(b.processNo));
    return String(a.workDetail).localeCompare(String(b.workDetail));
  });

  const pendingStationSummary = Array.from(stationMap.values())
    .map((st) => {
      const sortedDates = Array.from(st.pendingDatesSet).sort();
      return {
        dashboardLine: st.dashboardLine,
        line: st.line,
        rS: st.rS,
        group: st.group,
        processNo: st.processNo,
        cardNo: st.cardNo,
        pendingCount: st.pendingCount,
        pendingDates: sortedDates,
        latestPendingDate: sortedDates[sortedDates.length - 1] || "",
        maxDaysOld: st.maxDaysOld,
      };
    })
    .sort((a, b) => {
      if (a.dashboardLine !== b.dashboardLine) return a.dashboardLine.localeCompare(b.dashboardLine);
      if (b.pendingCount !== a.pendingCount) return b.pendingCount - a.pendingCount;
      return String(a.processNo).localeCompare(String(b.processNo));
    });

  return { pendingDetails, pendingStationSummary };
}

async function buildTbmOverallStatus({
  pS = "P",
  date,
  fromDate,
  toDate,
  plant,
  asOfDate = null,
  includeDetails = false,
} = {}) {
  const dateStr = date;
  const fromDateStr = fromDate;
  const toDateStr = toDate;
  const plantInfo = resolvePlantContext(plant);

  const todayYMD = asOfDate ? normalizeYMD(asOfDate) : normalizeYMD(new Date());
  const ymdToLocalDate = (ymd) => {
    const [y, m, d] = ymd.split("-").map(Number);
    return new Date(y, m - 1, d);
  };

  let startYMD = null;
  let endYMD = null;
  if (fromDateStr && toDateStr) {
    startYMD = normalizeYMD(fromDateStr);
    endYMD = normalizeYMD(toDateStr);
  } else if (fromDateStr) {
    startYMD = normalizeYMD(fromDateStr);
    endYMD = startYMD;
  } else if (toDateStr) {
    endYMD = normalizeYMD(toDateStr);
    startYMD = endYMD;
  } else if (dateStr) {
    startYMD = normalizeYMD(dateStr);
    endYMD = startYMD;
  }

  if (!startYMD) startYMD = todayYMD;
  if (!endYMD) endYMD = startYMD;
  if (startYMD > endYMD) {
    [startYMD, endYMD] = [endYMD, startYMD];
  }

  const startDate = ymdToLocalDate(startYMD);
  const endDate = ymdToLocalDate(endYMD);

  // Set boundary time stamps for checkedAt backlog comparison
  const startDayTime = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate(), 0, 0, 0, 0);
  const endDayTime = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate(), 23, 59, 59, 999);

  const formattedFromDate = startYMD;
  const formattedToDate = endYMD;
  const isDateRange = formattedFromDate !== formattedToDate;
  const formattedSelectedDate = isDateRange ? `${formattedFromDate} to ${formattedToDate}` : formattedFromDate;

  const getNormalizedLine = (name) => {
    const upper = String(name || "").toUpperCase().trim();
    if (!upper) return "";
    // Utility and Facility areas/plants can contain words like "block", so do not collapse them into 3C lines.
    if (plantInfo.isUtilityOrFacility) {
      return upper;
    }
    const s = upper.toLowerCase();
    if (s.includes("assembly")) return upper;
    if (s.includes("block")) return "BLOCK";
    if (s.includes("crank")) return "CRANK";
    if (s.includes("head")) return "HEAD";
    return upper;
  };

  // 1. Fetch checkitems for Maintenance/Inhouse (pS: "P") or Production/Vendor (pS: "S")
  const checkItemSelectFields = includeDetails
    ? "_id line rS group processNo cardNo workDetail action criterion m_spec d m w y cycle createdAt"
    : "_id line processNo cardNo d m w y cycle";
  const checkItems = await HeadModel.find({
    pS: { $regex: new RegExp(`^${escapeRegex(String(pS).trim())}$`, "i") },
    $or: [{ isDeleted: { $exists: false } }, { isDeleted: false }]
  }).select(checkItemSelectFields);

  const checkItemMap = new Map();
  const seedLines = plantInfo.isUtility
    ? UTILITY_DEFAULT_LINES
    : plantInfo.isFacility
    ? []
    : ["BLOCK", "CRANK", "HEAD"];
  const cardsByLine = {};
  seedLines.forEach((l) => {
    cardsByLine[l] = new Map();
  });

  checkItems.forEach(ci => {
    const normLine = getNormalizedLine(ci.line);
    if (!normLine) return;
    if (!cardsByLine[normLine]) {
      cardsByLine[normLine] = new Map();
    }
    const procKey = ci.processNo || ci.cardNo || String(ci._id);
    if (!cardsByLine[normLine].has(procKey)) {
      cardsByLine[normLine].set(procKey, []);
    }
    cardsByLine[normLine].get(procKey).push(ci);

    checkItemMap.set(String(ci._id), {
      line: normLine,
      processNo: procKey,
      items: cardsByLine[normLine].get(procKey)
    });
  });

  const linesToProcess = [...seedLines];
  const extraLines = Object.keys(cardsByLine).filter((l) => !linesToProcess.includes(l));
  if (plantInfo.isUtilityOrFacility) {
    extraLines.sort((a, b) => a.localeCompare(b));
  }
  extraLines.forEach((l) => linesToProcess.push(l));

  const minBoundYMD = startYMD < todayYMD ? startYMD : todayYMD;
  const maxBoundYMD = endYMD > todayYMD ? endYMD : todayYMD;

  // Helper: check if a checkitem is scheduled for a given date
  const isItemScheduledForDate = (it, dateObj) => {
    const yNum = dateObj.getFullYear();
    const mNum = dateObj.getMonth() + 1;
    const dNum = dateObj.getDate();
    const dayOfWeek = dateObj.getDay(); // 0 is Sunday, 1 is Monday ... 6 is Saturday
    const isoDay = dayOfWeek === 0 ? 7 : dayOfWeek; // 1=Mon ... 7=Sun
    const weekNo = Math.floor(dNum / 7.1) + 1;
    const isSunday = (dayOfWeek === 0);

    const yArr = Array.isArray(it.y) && it.y.length > 0 ? it.y : [9999];
    if (!yArr.includes(9999) && !yArr.includes(yNum)) return false;

    const mArr = Array.isArray(it.m) && it.m.length > 0 ? it.m : [9999];
    if (!mArr.includes(9999) && !mArr.includes(99) && !mArr.includes(mNum)) return false;

    const wArr = Array.isArray(it.w) && it.w.length > 0 ? it.w : [9999];
    if (!wArr.includes(9999) && !wArr.includes(9) && !wArr.includes(weekNo)) return false;

    const dArr = Array.isArray(it.d) && it.d.length > 0 ? it.d : [9999];
    if (isSunday && !dArr.includes(7) && !dArr.includes(0)) return false;

    const matchDay = dArr.includes(9999) || dArr.includes(9) || dArr.includes(isoDay) || dArr.includes(dayOfWeek);
    if (!matchDay) return false;

    return true;
  };

  // 2. Fetch DailyStatus records covering both selected From..To range and actual Today
  const entryForOr = buildEntryForMonthQueries(
    addDaysYMD(minBoundYMD, -1),
    addDaysYMD(maxBoundYMD, 1)
  );
  const orConditions = [
    ...entryForOr,
    { checkedAt: { $gte: startDayTime, $lte: endDayTime } },
  ];

  const monthDailyStatuses = await DailyStatus.find({
    pS: { $regex: new RegExp(`^${escapeRegex(String(pS).trim())}$`, "i") },
    $or: orConditions,
    result: { $in: ["OK", "NG", "ok", "ng"] }
  }).select("checkItem entryFor result checkedAt pS");

  // Group actuals by line and date
  const actualTodayCompletedItems = {};
  const rangeCompletedItems = {};
  const rangePendingCompletedItems = {};
  const rangeOnTimeItems = {};
  const rangeBacklogItems = {};

  const ensureLineBuckets = (lineName) => {
    if (!actualTodayCompletedItems[lineName]) {
      actualTodayCompletedItems[lineName] = new Set();
      rangeCompletedItems[lineName] = new Set();
      rangePendingCompletedItems[lineName] = new Set();
      rangeOnTimeItems[lineName] = new Set();
      rangeBacklogItems[lineName] = new Set();
    }
  };

  linesToProcess.forEach(ensureLineBuckets);

  const effectivePendingEndYMD = endYMD > todayYMD ? todayYMD : endYMD;

  monthDailyStatuses.forEach(st => {
    const entryYMD = normalizeYMD(st.entryFor);
    if (!entryYMD) return;

    const ciInfo = checkItemMap.get(String(st.checkItem));
    if (!ciInfo) return;

    const lineName = ciInfo.line;
    const itemId = String(st.checkItem);
    ensureLineBuckets(lineName);

    if (entryYMD === todayYMD) {
      actualTodayCompletedItems[lineName].add(itemId);
    }

    const isEntryInRange = entryYMD >= startYMD && entryYMD <= endYMD;
    if (isEntryInRange) {
      rangeCompletedItems[lineName].add(`${entryYMD}_${itemId}`);
      rangeOnTimeItems[lineName].add(itemId);
      if (entryYMD <= effectivePendingEndYMD) {
        rangePendingCompletedItems[lineName].add(`${entryYMD}_${itemId}`);
      }
    } else if (st.checkedAt) {
      const chkDate = new Date(st.checkedAt);
      if (chkDate >= startDayTime && chkDate <= endDayTime) {
        rangeBacklogItems[lineName].add(itemId);
      }
    }
  });

  // Build selected range dates and actual today's date object (holidays included in schedule)
  const todayDateObj = ymdToLocalDate(todayYMD);
  const rangeDates = eachYMDInRange(startYMD, endYMD).map((dp) => ({
    ymd: dp.ymd,
    dateObj: ymdToLocalDate(dp.ymd),
    isFuture: dp.ymd > todayYMD,
  }));

  // 3. Build matrix rows
  const linesData = [];
  const totals = {
    todaysPlan: 0,
    todaysActual: 0,
    cumPlanAod: 0,
    cumActualAod: 0,
    cumPendingAod: 0,
  };

  const todaysTbmStatus = {
    todaysCompleted: {},
    otherDaysCompleted: {}
  };
  const rawPendingEntries = [];

  linesToProcess.forEach(lineName => {
    const cardMap = cardsByLine[lineName] || new Map();
    const cardList = Array.from(cardMap.entries()).map(([proc, items]) => ({ proc, items }));
    const completedForLine = rangePendingCompletedItems[lineName] || new Set();

    // Actual Today's Target (always today's date, independent of From->To range filter)
    const todaysPlan = cardList.reduce(
      (acc, c) => acc + c.items.filter((it) => isItemScheduledForDate(it, todayDateObj)).length,
      0
    );
    const todaysActual = actualTodayCompletedItems[lineName]?.size || 0;

    // Selected Date Range Status (respects From -> To filter, includes holidays, caps Pending at today)
    let cumPlanAod = 0;
    let pendingEligiblePlan = 0;
    for (const rDate of rangeDates) {
      const dayPlan = cardList.reduce((acc, c) => {
        const scheduledItems = c.items.filter((it) => isItemScheduledForDate(it, rDate.dateObj));
        if (includeDetails && !rDate.isFuture) {
          scheduledItems.forEach((it) => {
            if (!completedForLine.has(`${rDate.ymd}_${String(it._id)}`)) {
              rawPendingEntries.push({
                item: it,
                dashboardLine: lineName,
                pendingYMD: rDate.ymd,
              });
            }
          });
        }
        return acc + scheduledItems.length;
      }, 0);
      cumPlanAod += dayPlan;
      if (!rDate.isFuture) {
        pendingEligiblePlan += dayPlan;
      }
    }

    const cumActualAod = rangeCompletedItems[lineName]?.size || 0;
    const pendingEligibleActual = rangePendingCompletedItems[lineName]?.size || 0;
    const cumPendingAod =
      startYMD > todayYMD ? 0 : Math.max(0, pendingEligiblePlan - pendingEligibleActual);

    todaysTbmStatus.todaysCompleted[lineName] = rangeOnTimeItems[lineName]?.size || 0;
    todaysTbmStatus.otherDaysCompleted[lineName] = rangeBacklogItems[lineName]?.size || 0;

    totals.todaysPlan += todaysPlan;
    totals.todaysActual += todaysActual;
    totals.cumPlanAod += cumPlanAod;
    totals.cumActualAod += cumActualAod;
    totals.cumPendingAod += cumPendingAod;

    linesData.push({
      line: lineName,
      todaysPlan,
      todaysActual,
      cumPlanAod,
      cumActualAod,
      cumPendingAod,
    });
  });

  todaysTbmStatus.todaysCompleted["TOTAL"] = Object.values(todaysTbmStatus.todaysCompleted).reduce((a, b) => a + b, 0);
  todaysTbmStatus.otherDaysCompleted["TOTAL"] = Object.values(todaysTbmStatus.otherDaysCompleted).reduce((a, b) => a + b, 0);

  let detailPayload = {};
  if (includeDetails) {
    const latestStatuses = {};
    if (rawPendingEntries.length > 0 && typeof DailyStatus.aggregate === "function") {
      const pendingCheckItemIds = [
        ...new Map(rawPendingEntries.map((e) => [String(e.item._id), e.item._id])).values(),
      ];
      if (pendingCheckItemIds.length > 0) {
        const dailyStatusDocs = await DailyStatus.aggregate([
          {
            $match: {
              checkItem: { $in: pendingCheckItemIds },
              result: { $in: ["OK", "NG", "ok", "ng"] },
            },
          },
          { $sort: { checkItem: 1, checkedAt: -1, updatedAt: -1 } },
          {
            $group: {
              _id: "$checkItem",
              latestStatus: { $first: "$$ROOT" },
            },
          },
        ]);

        dailyStatusDocs.forEach((doc) => {
          latestStatuses[String(doc._id)] = doc.latestStatus;
        });
      }
    }

    detailPayload = buildDashboardPendingPayload(rawPendingEntries, latestStatuses, todayYMD);
  }

  return {
    success: true,
    plant: plantInfo.plant,
    todayDate: todayYMD,
    date: formattedSelectedDate,
    fromDate: formattedFromDate,
    toDate: formattedToDate,
    isRange: isDateRange,
    pS: pS,
    departmentName:
      String(pS).toUpperCase() === "P"
        ? (plantInfo.isUtilityOrFacility ? "Inhouse" : "Maintenance (TBM)")
        : (plantInfo.isUtilityOrFacility ? "Vendor" : "Production (Smile Card)"),
    lines: linesData,
    total: totals,
    todaysTbmStatus: todaysTbmStatus,
    ...detailPayload,
  };
}

exports.buildTbmOverallStatus = buildTbmOverallStatus;

exports.getTbmOverallStatus = catchAsyncError(async (req, res, next) => {
  const rawInclude = req.query.includeDetails;
  const includeDetails =
    rawInclude === true || rawInclude === "true" || rawInclude === "1";
  const result = await buildTbmOverallStatus({
    ...req.query,
    includeDetails,
  });
  return res.status(200).json(result);
});

exports.getScheduledCardsByDateRange = catchAsyncError(async (req, res, next) => {
  try {
    const result = await computeScheduledRangeData({
      CheckItemModel: HeadModel,
      DailyStatusModel: DailyStatus,
      HolidayCalendarModel,
      query: req.query,
    });
    return res.status(200).json(result);
  } catch (err) {
    if (err && err.statusCode) {
      return next(new ErrorHandler(err.message, err.statusCode));
    }
    throw err;
  }
});
