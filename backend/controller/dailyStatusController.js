const catchAsyncError = require("../middleware/catchAsyncError");
const DailyStatusModel = require("../mongoSchema/dailyStatusModel");
const PendingTask = require("../mongoSchema/pendingTaskModel");
const ErrorHandler = require("../util/errorHandling");
const ApiFeatureDailyStatus = require("../util/apiFeatureDailyStatus");
const { ObjectId } = require("../util/getObjectType");
const ApiFeatureHead = require("../util/apiFeatureHead");
const HeadModel = require("../mongoSchema/chekItemModel");
const DailyGraphModel = require("../mongoSchema/dailyGraphModel");
const DailyStatusVerificationModel = require("../mongoSchema/dailyStatusVerificationModel");
const AbnormalityModel = require("../mongoSchema/abnormalityModel");
const CardRaisedModel = require("../mongoSchema/cardRaisedModel");
var mongoose = require('mongoose');
const {
  IST_OFFSET_MS,
  normalizeYMD,
  eachYMDInRange,
  buildEntryForMonthQueries,
  buildCheckItemMatchCriteria,
  escapeRegex,
} = require("../util/pendingCalculator");

const VALID_JUDGEMENT_RESULTS = ["OK", "NG", "PASS", "FAIL", "ok", "ng", "pass", "fail"];

const buildEntryForVariants = (ymd) => {
  if (!ymd) return [];
  const [yyyy, mm, dd] = ymd.split("-");
  const mNum = String(Number(mm));
  const dNum = String(Number(dd));
  return [
    ...new Set([
      `${yyyy}-${mm}-${dd}`,
      `${yyyy}-${mNum}-${dNum}`,
      `${dd}-${mm}-${yyyy}`,
      `${dNum}-${mNum}-${yyyy}`,
      `${yyyy}/${mm}/${dd}`,
      `${yyyy}/${mNum}/${dNum}`,
      `${dd}/${mm}/${yyyy}`,
      `${dNum}/${mNum}/${yyyy}`,
    ]),
  ];
};

const buildEntryForQuery = (rawEntryFor) => {
  const ymd = normalizeYMD(rawEntryFor);
  if (!ymd) return rawEntryFor;
  const variants = buildEntryForVariants(ymd);
  return variants.length > 0 ? { $in: variants } : rawEntryFor;
};

/**
 * Remove only the completed entryFor date from a PendingTask document,
 * deleting the document only when no pending entryDates remain.
 */
async function resolvePendingDateForCheckItem(checkItemId, entryFor) {
  const pendingTask = await PendingTask.findOne({ checkItem: checkItemId });
  if (!pendingTask) return null;

  const completedYMD = normalizeYMD(entryFor);
  const remainingDates = Array.isArray(pendingTask.entryDates)
    ? pendingTask.entryDates.filter((d) => {
        const ymd = normalizeYMD(d);
        return ymd && completedYMD && ymd !== completedYMD;
      })
    : [];

  if (remainingDates.length === 0) {
    await PendingTask.deleteOne({ _id: pendingTask._id });
  } else {
    pendingTask.entryDates = remainingDates;
    await pendingTask.save();
  }
  return pendingTask;
}
exports.resolvePendingDateForCheckItem = resolvePendingDateForCheckItem;

exports.createDailyStatus = catchAsyncError(async (req, res, next) => {
  var { checkItem, result, value, user, entryFor, pS, line, remarks, checkedBy, m_specs } =
    req.body;

  const normalizedResult = String(result || "").trim().toUpperCase();
  if (!["OK", "NG", "PASS", "FAIL"].includes(normalizedResult)) {
    return next(new ErrorHandler("Valid judgement result (OK or NG) is required", 400));
  }

  const m_spec = m_specs;
  const cItemId = new ObjectId(checkItem);
  const cItem = await HeadModel.findOne({ _id: checkItem });
  if (!cItem) {
    return next(new ErrorHandler("Check item not found", 404));
  }

  var dailystatusAvailable = await DailyStatusModel.findOne({
    checkItem: cItemId,
    entryFor: buildEntryForQuery(entryFor),
  });
  console.log(checkItem);
  console.log(entryFor);
  console.log(dailystatusAvailable);

  //////////////////////////////////////////////////////////////
  // Check for tlVerify/glVerify/amVerify and change results accordingly.
  // Added By Prasad Munaga
  //////////////////////////////////////////////////////////////
  if (!dailystatusAvailable) {
    dailystatusAvailable = await DailyStatusModel.create({ checkItem, result, value, user, entryFor, pS, line, remarks, checkedBy, m_specs });
  }
  if (normalizedResult === "OK" || normalizedResult === "NG") {
    if (cItem) {
      const abItem = await AbnormalityModel.findOne({ checkItem: dailystatusAvailable.checkItem });
      if (cItem.tlVerify == true || cItem.glVerify == true || cItem.amVerify == true || abItem) {
        await DailyStatusVerificationModel.deleteMany({ dailyStatusItemId: dailystatusAvailable._id });
        var obj = dailystatusAvailable.toObject();
        obj._id = new mongoose.Types.ObjectId();
        obj.result = result;
        obj.checkItem = cItem.id;
        obj.glVerify = cItem.glVerify;
        obj.tlVerify = Boolean(cItem.tlVerify);
        obj.amVerify = Boolean(cItem.amVerify);
        obj.tlPic1 = cItem.tlPic1 || null;
        obj.tlPic2 = cItem.tlPic2 || null;
        obj.glPic1 = cItem.glPic1 || null;
        obj.glPic2 = cItem.glPic2 || null;
        obj.amPic1 = cItem.amPic1 || null;
        obj.amPic2 = cItem.amPic2 || null;
        obj.m_spec = dailystatusAvailable.m_spec;
        console.log("===>> " + dailystatusAvailable._id);
        obj.dailyStatusItemId = dailystatusAvailable._id;
        await DailyStatusVerificationModel.create(obj);
      }
    }
  }
  //////////////////////////////////////////////////////////////
  if (dailystatusAvailable) {
    dailystatusAvailable.result = result;
    dailystatusAvailable.value = value;
    dailystatusAvailable.remarks = remarks;
    dailystatusAvailable.checkedBy = checkedBy;
    dailystatusAvailable.m_spec = m_spec;
    dailystatusAvailable.tlVerify = Boolean(cItem.tlVerify);
    dailystatusAvailable.glVerify = cItem.glVerify;
    dailystatusAvailable.amVerify = Boolean(cItem.amVerify);
    const dailyStatus = await dailystatusAvailable.save({
      validateBeforeSave: false,
    });

    if (normalizedResult === "OK" || normalizedResult === "NG") {
      await resolvePendingDateForCheckItem(checkItem, entryFor);
    }

    return res.status(200).json({ success: true, dailyStatus });
  } else {
    const dailyStatus = await DailyStatusModel.create({
      checkItem,
      result,
      value,
      user,
      entryFor,
      pS,
      remarks,
      checkedBy,
      m_spec,
      tlVerify: Boolean(cItem.tlVerify),
      glVerify: cItem.glVerify,
      amVerify: Boolean(cItem.amVerify)
    });

    const pendingTask =
      normalizedResult === "OK" || normalizedResult === "NG"
        ? await resolvePendingDateForCheckItem(checkItem, entryFor)
        : null;

    if (pendingTask) {
      const graph = await DailyGraphModel.findOne({
        pS: pS,
        line: line,
        entryFor: entryFor
      });

      if (graph) {
        graph.totalPending = graph.totalPending - 1;
        if (result == "OK") {
          graph.totalOK = graph.totalOK + 1;
        } else {
          graph.totalNG = graph.totalNG + 1;
        }
        await graph.save()
      }

    }

    return res.status(200).json({ success: true, dailyStatus });
  }
});


exports.removeDailyStatus = async (req, res, next) => {
  const id = req.params.id;
  const { checkItem, result, value, user, entryFor, pS, remarks, checkedBy } =
    req.body;

  let dailyStatus = await DailyStatusModel.findById(id);
  if (!dailyStatus) {
    return next(new ErrorHandler("No such daily status check ", 404));
  }

  dailyStatus.checkItem = checkItem;
  dailyStatus.result = result;
  dailyStatus.value = value;
  dailyStatus.user = user;
  dailyStatus.entryFor = entryFor;
  dailyStatus.pS = pS;
  dailyStatus.remarks = remarks;
  dailyStatus.checkedBy = checkedBy;
  await dailyStatus.save({ validateBeforeSave: false });

  return res.status(201).json({ success: true, message: "Updated Successfully" });
}

exports.updateDailyStatus = catchAsyncError(async (req, res, next) => {
  const id = req.params.id;
  const { checkItem, result, value, user, entryFor, pS, remarks, checkedBy, m_specs } =
    req.body;

  const m_spec = m_specs;

  let dailyStatus = await DailyStatusModel.findById(id);
  if (!dailyStatus) {
    return next(new ErrorHandler("No such daily status check ", 404));
  }

  dailyStatus.checkItem = checkItem;
  dailyStatus.result = result;
  dailyStatus.value = value;
  dailyStatus.user = user;
  dailyStatus.entryFor = entryFor;
  dailyStatus.pS = pS;
  dailyStatus.remarks = remarks;
  dailyStatus.checkedBy = checkedBy;
  dailyStatus.m_spec = m_spec;
  dailyStatus.updatedAt = new Date();
  await dailyStatus.save({ validateBeforeSave: false });

  return res.status(201).json({ success: true, message: "Updated Successfully" });
});

exports.deleteDailyStatus = catchAsyncError(async (req, res, next) => {
  const { checkItem, entryFor } = req.body;

  console.log(checkItem, entryFor);

  const dailyStatus = await DailyStatusModel.findOne({
    checkItem: checkItem,
    entryFor: buildEntryForQuery(entryFor),
  });

  if (!dailyStatus) {
    console.log("===========================**********");
    return next(new ErrorHandler("No such daily status check ", 404));
  }

  if (dailyStatus) {
    await DailyStatusVerificationModel.deleteOne({ dailyStatusItemId: dailyStatus.id });
  }

  var dObj = dailyStatus.toObject();
  dObj.result = "PENDING";
  dObj._id = mongoose.Types.ObjectId();

  var pItem = PendingTask.find({ checkItem: checkItem });
  if (pItem) {
    await PendingTask.remove({ checkItem: checkItem });
  }

  var cItem = await HeadModel.findOne({ _id: dailyStatus.checkItem });
  if (cItem) {
    dObj.rS = cItem.rS;
    dObj.workDetail = cItem.workDetail;
    dObj.processNo = cItem.processNo;
    dObj.line = cItem.line;
    await PendingTask.create(dObj);
  } else {
    return res.status(400).json({
      success: false,
      message: `Failed to get checkItem , ${err.message} `,
    });
  }

  await dailyStatus.remove();
  return res.status(201).json({ success: true, message: "Deleted Successfully" });
});

exports.getDailyStatus = catchAsyncError(async (req, res, next) => {
  let { idCheckItem, entryFor } = req.params;

  let dailyStatus = await DailyStatusModel.findOne({
    checkItem: idCheckItem,
    entryFor: buildEntryForQuery(entryFor),
  });
  if (!dailyStatus) {
    // return next(new ErrorHandler("No such daily status check ", 404));
    return res
      .status(201)
      .json({ success: true, dailyStatus: { result: "decisionPending" } });
  }

  return res.status(201).json({ success: true, dailyStatus });
});

const sortData = (data) => {
  let dataList = [];

  data.forEach((item) => {
    //data
    let { line, processNo } = item.checkItem;
    let { result, _id } = item;

    //initial reference
    let lineAvailable = false;
    let lineIndex = null;
    let processAvailable = false;
    let processIndex = null;

    // check line & process availability
    dataList.forEach((item, ind) => {
      if (item.line === line) {
        lineAvailable = true;
        lineIndex = ind;
        dataList[lineIndex].processes.forEach((process, processInd) => {
          if (process.processNo === processNo) {
            processAvailable = true;
            processIndex = processInd;
          }
        });
      }
    });

    //check process availability

    // data filling
    if (!lineAvailable && result === "OK") {
      dataList.push({
        line,
        processes: [{ processNo, result: { OK: 1, NG: 0 } }],
      });
    }

    if (!lineAvailable && result === "NG") {
      dataList.push({
        line,
        processes: [{ processNo, result: { OK: 0, NG: 1 } }],
      });
    }

    if (lineAvailable && !processAvailable && result === "OK") {
      dataList[lineIndex].processes.push({
        processNo,
        result: { OK: 1, NG: 0 },
      });
    }

    if (lineAvailable && !processAvailable && result === "NG") {
      dataList[lineIndex].processes.push({
        processNo,
        result: { OK: 0, NG: 1 },
      });
    }

    if (lineAvailable && processAvailable && result === "OK") {
      dataList[lineIndex].processes[processIndex].result.OK =
        dataList[lineIndex].processes[processIndex].result.OK + 1;
    }
    if (lineAvailable && processAvailable && result === "NG") {
      dataList[lineIndex].processes[processIndex].result.NG =
        dataList[lineIndex].processes[processIndex].result.NG + 1;
    }
  });
  return dataList;
};

exports.getDailyStatusAll = catchAsyncError(async (req, res, next) => {
  req.query = { ...req.query };
  if (req.query.entryFor) {
    req.query.entryFor = buildEntryForQuery(req.query.entryFor);
  }

  const dailyStatusAll = await DailyStatusModel.find(req.query)
    .populate("checkItem", "line method processNo pS")
    .populate("user", "name");
  if (!dailyStatusAll) {
    return next(new ErrorHandler("No such Daily status check", 404));
  }

  const sortedDailyStatus = sortData(dailyStatusAll);

  const totalDailyStatus = dailyStatusAll.length;
  return res.status(201).json({
    success: true,
    totalDailyStatus,
    sortedDailyStatus,
  });
  // return res.status(201).json({
  //   success: true,
  //    totalDailyStatus,
  //   dailyStatusAll,
  // });
});

// exports.getDailyStatusByCheckItem = catchAsyncError(async (req, res, next) => {
//   const query = {}
//   console.log("here");

//   console.log(req?.query?.byData === "yes");
//   const dailyStatusAll = await DailyStatusModel.find(
//     req?.query?.byData === "yes" ? {
//       ...req?.query?.query
//     } : {
//       checkItem: ObjectId(req.query.checkItem)
//     }
//   );

//   console.log(dailyStatusAll);

//   if (!dailyStatusAll) {
//     return res.status(201).json({
//       success: false,
//       dailyStatusAll: []
//     });
//   }

//   return res.status(201).json({
//     success: true,
//     dailyStatusAll: dailyStatusAll
//   });
// });

const formatCsvMeasurementValue = (item) => {
  if (item?.value !== undefined && item?.value !== null && String(item.value).trim() !== "") {
    return String(item.value);
  }
  if (Array.isArray(item?.m_spec) && item.m_spec.length > 0) {
    const vals = item.m_spec
      .map((s) =>
        s && s.m_value !== undefined && s.m_value !== null && s.m_value !== ""
          ? `${s.m_lable ? s.m_lable + ": " : ""}${s.m_value}${s.m_unit ? " " + s.m_unit : ""}`
          : ""
      )
      .filter(Boolean);
    if (vals.length > 0) return vals.join(", ");
  }
  return "-";
};

const formatISTDateTime = (val) => {
  if (!val) return "--";
  const dt = new Date(val);
  if (isNaN(dt.getTime())) return "--";
  const ist = new Date(dt.getTime() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const d = String(ist.getUTCDate()).padStart(2, "0");
  const hh = String(ist.getUTCHours()).padStart(2, "0");
  const mm = String(ist.getUTCMinutes()).padStart(2, "0");
  const ss = String(ist.getUTCSeconds()).padStart(2, "0");
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
};

const escapeCsvCell = (val) => {
  if (val === null || val === undefined) return "";
  const cleaned = String(val).replace(/\r?\n/g, " ");
  if (/[",\r\n]/.test(cleaned)) {
    return `"${cleaned.replace(/"/g, '""')}"`;
  }
  return cleaned;
};

const toCsvRow = (cells) => cells.map(escapeCsvCell).join(",") + "\r\n";

async function prepareDailyStatusHistoryQuery(query = {}) {
  const { checkItem, byData, result, date, fromDate, toDate, verification } = query;
  const filter = {};
  const checkItemMap = new Map();

  if (byData === "yes") {
    const itemCriteria = buildCheckItemMatchCriteria(query);
    const activeItems = await HeadModel.find(itemCriteria)
      .select("_id line processNo workDetail cardNo pS rS group")
      .lean();

    if (!activeItems || activeItems.length === 0) {
      return { empty: true, filter, checkItemMap, fromYMD: null, toYMD: null, needsJsDateFilter: false };
    }

    activeItems.forEach((it) => checkItemMap.set(String(it._id), it));
    filter.checkItem = { $in: activeItems.map((it) => it._id) };
  } else {
    if (
      !checkItem ||
      checkItem === "undefined" ||
      checkItem === "null" ||
      String(checkItem).trim() === ""
    ) {
      return { empty: true, filter, checkItemMap, fromYMD: null, toYMD: null, needsJsDateFilter: false };
    }

    let checkItemObjId;
    try {
      checkItemObjId = ObjectId(checkItem);
    } catch (err) {
      console.warn("Invalid checkItem ObjectId in getDailyStatusByCheckItem:", checkItem);
      return { empty: true, filter, checkItemMap, fromYMD: null, toYMD: null, needsJsDateFilter: false };
    }

    const activeItem = await HeadModel.findOne({
      _id: checkItemObjId,
      $or: [{ isDeleted: { $exists: false } }, { isDeleted: false }],
    })
      .select("_id line processNo workDetail cardNo pS rS group")
      .lean();

    if (!activeItem) {
      return { empty: true, filter, checkItemMap, fromYMD: null, toYMD: null, needsJsDateFilter: false };
    }

    checkItemMap.set(String(activeItem._id), activeItem);
    filter.checkItem = activeItem._id;
  }

  if (result && result !== "All" && result !== "ALL" && result !== "") {
    const upperRes = String(result).trim().toUpperCase();
    if (upperRes === "OK" || upperRes === "PASS") {
      filter.result = { $in: ["OK", "PASS", "ok", "pass"] };
    } else if (upperRes === "NG" || upperRes === "FAIL") {
      filter.result = { $in: ["NG", "FAIL", "ng", "fail"] };
    } else {
      filter.result = {
        $regex: new RegExp(`^${escapeRegex(String(result).trim())}$`, "i"),
      };
    }
  } else {
    filter.result = { $in: VALID_JUDGEMENT_RESULTS };
  }

  if (verification === "VERIFIED") {
    filter.$or = [{ tl: true }, { gl: true }, { am: true }];
  } else if (verification === "UNVERIFIED") {
    filter.$or = [{ tl: { $ne: true } }, { gl: { $ne: true } }, { am: { $ne: true } }];
  }

  let fromYMD = normalizeYMD(fromDate);
  let toYMD = normalizeYMD(toDate);
  if (fromYMD && toYMD && fromYMD > toYMD) {
    [fromYMD, toYMD] = [toYMD, fromYMD];
  }
  if (!fromYMD && !toYMD && date && date !== "undefined" && date !== "null" && String(date).trim() !== "") {
    const singleYMD = normalizeYMD(date);
    if (singleYMD) {
      fromYMD = singleYMD;
      toYMD = singleYMD;
    } else {
      filter.entryFor = date;
    }
  }

  let needsJsDateFilter = false;
  if (fromYMD && toYMD) {
    const dateList = eachYMDInRange(fromYMD, toYMD);
    if (dateList.length > 0 && dateList.length <= 45) {
      const variants = new Set();
      dateList.forEach((dp) => {
        buildEntryForVariants(dp.ymd).forEach((v) => variants.add(v));
      });
      filter.entryFor = { $in: Array.from(variants) };
    } else {
      needsJsDateFilter = true;
      const monthConds = buildEntryForMonthQueries(fromYMD, toYMD);
      if (monthConds.length > 0 && monthConds.length <= 96) {
        if (filter.$or) {
          filter.$and = [{ $or: filter.$or }, { $or: monthConds }];
          delete filter.$or;
        } else {
          filter.$or = monthConds;
        }
      }
    }
  } else if (fromYMD || toYMD) {
    needsJsDateFilter = true;
  }

  return { empty: false, filter, checkItemMap, fromYMD, toYMD, needsJsDateFilter };
}

const matchesEntryRange = (doc, fromYMD, toYMD) => {
  if (!fromYMD && !toYMD) return true;
  const docYMD = normalizeYMD(doc.entryFor) || normalizeYMD(doc.checkedAt);
  if (!docYMD) return false;
  if (fromYMD && docYMD < fromYMD) return false;
  if (toYMD && docYMD > toYMD) return false;
  return true;
};

const matchesHistorySearch = (doc, ci = {}, rawSearch = "") => {
  const trimmed = String(rawSearch || "").trim().toLowerCase();
  if (!trimmed) return true;

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const entryDate = normalizeYMD(doc.entryFor) || normalizeYMD(doc.checkedAt) || "";
  const dmySlash =
    entryDate && entryDate.length === 10
      ? `${entryDate.slice(8, 10)}/${entryDate.slice(5, 7)}/${entryDate.slice(0, 4)}`
      : "";
  const dmyDash =
    entryDate && entryDate.length === 10
      ? `${entryDate.slice(8, 10)}-${entryDate.slice(5, 7)}-${entryDate.slice(0, 4)}`
      : "";
  const checkedTime = formatISTDateTime(doc.checkedAt);
  const checkedDmySlash =
    checkedTime && checkedTime !== "--" && checkedTime.length >= 10
      ? `${checkedTime.slice(8, 10)}/${checkedTime.slice(5, 7)}/${checkedTime.slice(0, 4)}`
      : "";
  const valueText = formatCsvMeasurementValue(doc);

  const combined = [
    doc.checkedBy,
    doc.user?.name,
    doc.remarks,
    doc.result,
    valueText,
    entryDate,
    doc.entryFor,
    dmySlash,
    dmyDash,
    checkedTime,
    checkedDmySlash,
    ci?.line,
    ci?.processNo,
    ci?.workDetail,
    ci?.cardNo,
    ci?.group,
  ]
    .filter((v) => v !== undefined && v !== null && v !== "")
    .join(" ")
    .toLowerCase();

  return tokens.every((tok) => combined.includes(tok));
};

const runHistoryFind = async (filter, { skip = 0, limit = null } = {}) => {
  let queryExec = DailyStatusModel.find(filter);
  if (typeof queryExec?.populate === "function") {
    queryExec = queryExec.populate("user", "name");
  }
  if (typeof queryExec?.sort === "function") {
    queryExec = queryExec.sort({ checkedAt: -1, _id: -1 });
  }
  if (limit !== null && typeof queryExec?.skip === "function") {
    queryExec = queryExec.skip(skip);
  }
  if (limit !== null && typeof queryExec?.limit === "function") {
    queryExec = queryExec.limit(limit);
  }
  if (typeof queryExec?.lean === "function") {
    return await queryExec.lean();
  }
  return await queryExec;
};

exports.getDailyStatusByCheckItem = catchAsyncError(async (req, res, next) => {
  const { limit, page, search } = req.query;
  const limitNum = Math.min(500, Math.max(10, parseInt(limit, 10) || 100));
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const skip = (pageNum - 1) * limitNum;
  const hasSearch = Boolean(search && String(search).trim() !== "");

  const { empty, filter, checkItemMap, fromYMD, toYMD, needsJsDateFilter } =
    await prepareDailyStatusHistoryQuery(req.query);

  if (empty) {
    return res.status(200).json({
      success: true,
      total: 0,
      page: pageNum,
      totalPages: 0,
      dailyStatusAll: [],
    });
  }

  let rawDailyStatusAll = [];
  let totalCount = 0;

  if (!needsJsDateFilter && !hasSearch) {
    const [docs, count] = await Promise.all([
      runHistoryFind(filter, { skip, limit: limitNum }),
      DailyStatusModel.countDocuments(filter),
    ]);
    rawDailyStatusAll = docs;
    totalCount = count;
  } else {
    // Wide date range (>45 days / single-sided bound) or full-DB search:
    // scan all matching rows across history before slicing the requested page
    const docs = await runHistoryFind(filter);
    const matched = docs.filter((doc) => {
      if (needsJsDateFilter && !matchesEntryRange(doc, fromYMD, toYMD)) return false;
      if (hasSearch && !matchesHistorySearch(doc, checkItemMap.get(String(doc.checkItem)), search)) {
        return false;
      }
      return true;
    });
    totalCount = matched.length;
    rawDailyStatusAll = matched.slice(skip, skip + limitNum);
  }

  const dailyStatusAll = rawDailyStatusAll.map((doc) => {
    const ci = checkItemMap.get(String(doc.checkItem));
    const resolvedCheckedBy = doc.checkedBy || doc.user?.name || "";
    const enriched = resolvedCheckedBy !== doc.checkedBy ? { ...doc, checkedBy: resolvedCheckedBy } : { ...doc };
    return ci
      ? {
          ...enriched,
          checkItemInfo: {
            line: ci.line,
            processNo: ci.processNo,
            workDetail: ci.workDetail,
            cardNo: ci.cardNo,
            pS: ci.pS,
            rS: ci.rS,
            group: ci.group,
          },
        }
      : enriched;
  });

  return res.status(200).json({
    success: true,
    total: totalCount,
    page: pageNum,
    totalPages: Math.ceil(totalCount / limitNum),
    dailyStatusAll,
  });
});

exports.exportCompletedTasksCsv = catchAsyncError(async (req, res, next) => {
  const { byData, search } = req.query;
  const hasSearch = Boolean(search && String(search).trim() !== "");

  const { empty, filter, checkItemMap, fromYMD, toYMD, needsJsDateFilter } =
    await prepareDailyStatusHistoryQuery(req.query);

  const dateSuffix =
    fromYMD && toYMD
      ? `_${fromYMD}_to_${toYMD}`
      : fromYMD
      ? `_from_${fromYMD}`
      : toYMD
      ? `_to_${toYMD}`
      : `_ALL_${normalizeYMD(new Date()) || "export"}`;

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="Completed_Tasks${dateSuffix}.csv"`
  );

  const headers =
    byData === "yes"
      ? [
          "S.No",
          "Entry Date",
          "Area / Line",
          "Sub Area / OP No",
          "Card No",
          "Work Detail",
          "Result",
          "Value",
          "Remarks",
          "Checked By",
          "Checked At",
          "TL Verified",
          "TL Comment",
          "GL Verified",
          "GL Comment",
          "AM Verified",
          "AM Comment",
        ]
      : [
          "S.No",
          "Entry Date",
          "Result",
          "Value",
          "Remarks",
          "Checked By",
          "Checked At",
          "TL Verified",
          "TL Comment",
          "GL Verified",
          "GL Comment",
          "AM Verified",
          "AM Comment",
        ];

  res.write("\uFEFF" + toCsvRow(headers));

  if (empty) {
    res.end();
    return;
  }

  let aborted = false;
  let cursor = null;
  req.on("close", () => {
    aborted = true;
    if (cursor && typeof cursor.close === "function") {
      cursor.close().catch(() => {});
    }
  });

  let queryExec = DailyStatusModel.find(filter)
    .select("checkItem user entryFor checkedAt result value m_spec remarks checkedBy tl tlComment gl glComment am amComment");
  if (typeof queryExec?.populate === "function") {
    queryExec = queryExec.populate("user", "name");
  }
  queryExec = queryExec.sort({ checkedAt: -1, _id: -1 }).lean();

  const iterable =
    typeof queryExec.cursor === "function"
      ? (cursor = queryExec.cursor({ batchSize: 1000 }))
      : await queryExec;

  let rowIdx = 0;
  let chunk = "";
  let linesInChunk = 0;

  for await (const doc of iterable) {
    if (aborted) break;
    if (needsJsDateFilter && !matchesEntryRange(doc, fromYMD, toYMD)) continue;

    const ci = checkItemMap.get(String(doc.checkItem)) || {};
    const entryDate = normalizeYMD(doc.entryFor) || normalizeYMD(doc.checkedAt) || "--";
    const valueText = formatCsvMeasurementValue(doc);
    const checkedByDisplay = doc.checkedBy || doc.user?.name || "--";

    if (hasSearch && !matchesHistorySearch(doc, ci, search)) {
      continue;
    }

    rowIdx += 1;
    const checkedTime = formatISTDateTime(doc.checkedAt);
    const tlLabel = doc.tl ? "Verified" : "Not Verified";
    const glLabel = doc.gl ? "Verified" : "Not Verified";
    const amLabel = doc.am ? "Verified" : "Not Verified";

    const cells =
      byData === "yes"
        ? [
            rowIdx,
            entryDate,
            ci.line || "--",
            ci.processNo || "--",
            ci.cardNo || "--",
            ci.workDetail || "--",
            doc.result || "--",
            valueText,
            doc.remarks || "--",
            checkedByDisplay,
            checkedTime,
            tlLabel,
            doc.tlComment || "",
            glLabel,
            doc.glComment || "",
            amLabel,
            doc.amComment || "",
          ]
        : [
            rowIdx,
            entryDate,
            doc.result || "--",
            valueText,
            doc.remarks || "--",
            checkedByDisplay,
            checkedTime,
            tlLabel,
            doc.tlComment || "",
            glLabel,
            doc.glComment || "",
            amLabel,
            doc.amComment || "",
          ];

    chunk += toCsvRow(cells);
    linesInChunk += 1;

    if (linesInChunk >= 200) {
      res.write(chunk);
      chunk = "";
      linesInChunk = 0;
    }
  }

  if (!aborted && chunk.length > 0) {
    res.write(chunk);
  }
  if (!aborted) {
    res.end();
  }
});

// Aggregare method not used yet
exports.getDailyStatusAggregated = catchAsyncError(async (req, res, next) => {
  req.query = { ...req.query };
  const dailyStatusAggregated = new ApiFeatureDailyStatus(
    DailyStatusModel,
    req.query
  ).match();
  const dailyStatusAggregatedList = await dailyStatusAggregated.query;

  if (dailyStatusAggregatedList.length === 0) {
    return next(new ErrorHandler("could not find check list", 404));
  }

  // // unique machne
  // let processNosUnique = [];
  // let machineData = [];

  // headCheckList.forEach((item) => {
  //   let line = item._id.line;

  //   item.processList.forEach((e) => {
  //     let ind = processNosUnique.indexOf(e);
  //     if (ind === -1) {
  //       processNosUnique.push(e);
  //     }
  //   });

  //   machineData = [...machineData, { line, processNos: processNosUnique }];
  //   processNosUnique = [];
  // });

  // return results
  return res.status(201).json({ success: true, dailyStatusAggregatedList });
});

exports.getTrendDailyStatus = catchAsyncError(async (req, res, next) => {
  const { idCheckItem, fromDate, toDate } = req.params;
  // console.log(req.params);
  // console.log(`checkedAt:{$gte:${fromDate}, $lt:${toDate}}`)

  // Buid date string array -> fromDate to toDate
  var dates = [];
  var tDate = new Date(fromDate);

  do {
    var strDate = tDate.toISOString().split('T')[0];
    dates.push(tDate.getFullYear() + '-' + (tDate.getMonth() + 1) + '-' + tDate.getDate());
    tDate.setUTCDate(tDate.getDate() + 1);
  } while (strDate != toDate);
  // console.log(dates);

  let dailyStatus = await DailyStatusModel.find(
    {
      checkItem: idCheckItem,
      entryFor: { $in: dates },
    },
    { value: 1, entryFor: 1, m_spec: 1 }
  );

  if (!dailyStatus) {
    return next(new ErrorHandler("could not find data / list is empty", 404));
  }

  res
    .status(201)
    .json({ success: true, total: dailyStatus.length, dailyStatus });
});


function parseDateParam(val) {
  if (!val) return new Date();
  if (val instanceof Date) return val;
  if (typeof val === "string") {
    if (/^\d{4}-\d{1,2}-\d{1,2}/.test(val)) {
      const parts = val.split("T")[0].split("-").map(Number);
      return new Date(parts[0], parts[1] - 1, parts[2]);
    }
    if (val.includes("/")) {
      const parts = val.split("/").map(Number);
      if (parts[2] > 1000) {
        return new Date(parts[2], parts[1] - 1, parts[0]);
      }
      if (parts[0] > 1000) {
        return new Date(parts[0], parts[1] - 1, parts[2]);
      }
    }
    const d = new Date(val);
    if (!isNaN(d.getTime())) return d;
  }
  return new Date();
}

function getDatesInRange(startDate, endDate) {
  const d1 = parseDateParam(startDate);
  const d2 = parseDateParam(endDate);
  d1.setHours(0, 0, 0, 0);
  d2.setHours(0, 0, 0, 0);

  const start = d1 <= d2 ? d1 : d2;
  const end = d1 <= d2 ? d2 : d1;
  const curr = new Date(start.getTime());

  const dates = [];
  while (curr <= end) {
    const yyyy = curr.getFullYear();
    const mm = String(curr.getMonth() + 1).padStart(2, "0");
    const dd = String(curr.getDate()).padStart(2, "0");
    dates.push({
      dateObj: new Date(curr.getTime()),
      time: curr.getTime(),
      yyyyMMdd: `${yyyy}-${mm}-${dd}`,
      ddMMyyyy: `${dd}-${mm}-${yyyy}`,
    });
    curr.setDate(curr.getDate() + 1);
  }

  return dates;
}

exports.changeVerified = catchAsyncError(async (req, res, next) => {
  const role = String(req.query.role || "").trim().toLowerCase();
  if (!["tl", "gl", "am"].includes(role)) {
    return next(new ErrorHandler("Valid verification role (tl, gl, am) is required", 400));
  }

  const isVerified = req.query.status == "false" ? false : true;
  const updateFields = {
    [role]: isVerified,
    [`${role}At`]: isVerified ? new Date() : null,
  };
  if (!isVerified) {
    updateFields[`${role}By`] = null;
  }

  const dailyStatus = await DailyStatusModel.findOneAndUpdate(
    { _id: ObjectId(req.query.id) },
    { $set: updateFields },
    { new: true }
  );

  if (!dailyStatus) {
    return res.status(201).json({
      success: false,
    });
  }

  return res.status(201).json({
    success: true,
    dailyStatus: dailyStatus
  });
});

exports.getGraphData = catchAsyncError(async (req, res, next) => {
  const { startDate, endDate, pS, line } = req.body;
  const dateRangeList = getDatesInRange(startDate, endDate);

  if (dateRangeList.length === 0) {
    return res.json({ totalData: {} });
  }

  const d1 = dateRangeList[0].dateObj;
  const d2 = dateRangeList[dateRangeList.length - 1].dateObj;
  const minDateStr = dateRangeList[0].yyyyMMdd;
  const maxDateStr = dateRangeList[dateRangeList.length - 1].yyyyMMdd;

  const dateStringsDDMM = dateRangeList.map((d) => d.ddMMyyyy);
  const dateStringsYYYYMM = dateRangeList.map((d) => d.yyyyMMdd);

  // 1. Fetch from DailyGraphModel if any pre-aggregated records exist
  const dailyGraphData = await DailyGraphModel.find({
    pS: pS,
    line: line,
    $or: [
      { graphFor: { $gte: d1, $lte: new Date(d2.getTime() + 86400000) } },
      { dateString: { $in: dateStringsDDMM } },
      { dateString: { $in: dateStringsYYYYMM } }
    ]
  });

  const graphDataMap = {};
  dailyGraphData.forEach((item) => {
    if (item.dateString) {
      graphDataMap[item.dateString] = item;
    }
    if (item.graphFor) {
      const gDate = new Date(item.graphFor);
      const yyyy = gDate.getFullYear();
      const mm = String(gDate.getMonth() + 1).padStart(2, "0");
      const dd = String(gDate.getDate()).padStart(2, "0");
      graphDataMap[`${yyyy}-${mm}-${dd}`] = item;
      graphDataMap[`${dd}-${mm}-${yyyy}`] = item;
    }
  });

  // 2. Count total items on this line
  const checkItems = await HeadModel.find({
    pS: pS,
    line: line
  }).select("_id");

  const lineTotalItems = checkItems.length;

  // 3. Query real-time DailyStatus aggregations for the date range
  const statuses = await DailyStatusModel.aggregate([
    {
      $match: {
        pS: pS,
        entryFor: { $gte: minDateStr, $lte: maxDateStr }
      }
    },
    {
      $lookup: {
        from: "checkitems",
        localField: "checkItem",
        foreignField: "_id",
        as: "checkItemData"
      }
    },
    {
      $unwind: "$checkItemData"
    },
    {
      $match: {
        "checkItemData.line": line
      }
    },
    {
      $group: {
        _id: {
          entryFor: "$entryFor",
          result: "$result",
          checkItem: "$checkItem"
        }
      }
    }
  ]);

  const statusByDate = {};
  statuses.forEach((st) => {
    const dateKey = st._id.entryFor;
    if (!statusByDate[dateKey]) {
      statusByDate[dateKey] = { okSet: new Set(), ngSet: new Set() };
    }
    const itemId = String(st._id.checkItem);
    if (st._id.result === "OK" || st._id.result === "ok") {
      statusByDate[dateKey].okSet.add(itemId);
    } else if (st._id.result === "NG" || st._id.result === "ng") {
      statusByDate[dateKey].ngSet.add(itemId);
    }
  });

  const now = new Date();
  const todayYyyyMmDd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const totalData = {};
  dateRangeList.forEach((d) => {
    const isToday = d.yyyyMMdd === todayYyyyMmDd;
    const existing = graphDataMap[d.yyyyMMdd] || graphDataMap[d.ddMMyyyy];

    if (existing && !isToday && existing.total !== undefined) {
      totalData[d.time] = {
        date: d.ddMMyyyy,
        total: existing.total,
        totalOK: existing.totalOK || 0,
        totalNG: existing.totalNG || 0,
        totalPending: existing.totalPending || 0,
      };
    } else {
      const okCount = statusByDate[d.yyyyMMdd]?.okSet.size || 0;
      const ngCount = statusByDate[d.yyyyMMdd]?.ngSet.size || 0;
      const total = lineTotalItems;
      const pendingCount = Math.max(0, total - (okCount + ngCount));

      totalData[d.time] = {
        date: d.ddMMyyyy,
        total: total,
        totalOK: okCount,
        totalNG: ngCount,
        totalPending: pendingCount,
      };
    }
  });

  res.json({
    totalData: totalData
  });
});

exports.generateDailyGraph = async (req, res, next) => {
  const { pS, reqDate } = req.query;
  if (!pS) {
    return next(new ErrorHandler("pS not found", 400));
  }

  var dateType = new Date();
  if (reqDate) {
    var rdateType = new Date(reqDate)
    if (rdateType.getTime() < dateType.getTime() && rdateType.getTime() > 946665000000) {
      dateType = rdateType
    }
    else {
      return next(new ErrorHandler("Enter valid reqDate format (yyyy/MM/dd) ", 500));
    }
  }
  else {
    dateType.setDate(dateType.getDate() - 1)
  }

  const headVal = {
    "d": dateType.getDay(),
    "w": Math.floor(dateType.getDate() / 7.1) + 1,
    "m": dateType.getMonth() + 1,
    "y": dateType.getFullYear(),
    "pS": pS
  }

  const yyyy = dateType.getFullYear();
  const mm = String(dateType.getMonth() + 1).padStart(2, "0");
  const dd = String(dateType.getDate()).padStart(2, "0");
  const fdate = `${yyyy}-${mm}-${dd}`;
  const dbDateString = `${dd}-${mm}-${yyyy}`;

  const deleted = await DailyGraphModel.deleteMany({
    dateString: dbDateString,
    pS: pS
  });

  const headObject = new ApiFeatureHead(HeadModel, headVal).match();
  const headCheckList = await headObject.query;

  if (headCheckList.length === 0) {
    return next(new ErrorHandler("could not find check list", 404));
  }

  // unique machne
  let processNosUnique = [];
  let machineData = [];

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

  var totalGraphData = {};

  machineData.map((machine) => {
    var total = machine?.processNos ? machine.processNos.length : 0;
    totalGraphData[machine.line] = {
      total: total,
      totalOK: 0,
      totalNG: 0,
      totalPending: total
    }
  })

  var statusVal = {
    "entryFor": fdate,
    "pS": pS
  }

  const dailyStatusAll = await DailyStatusModel.find(statusVal)
    .populate("checkItem", "line method processNo pS")
    .populate("user", "name");
  if (!dailyStatusAll) {
    return next(new ErrorHandler("No such Daily status check", 404));
  }

  const sortedDailyStatus = sortData(dailyStatusAll);

  sortedDailyStatus.map(dailystat => {
    var totalOK = 0, totalNG = 0;
    dailystat?.processes.map(process => {
      if (process?.result?.OK && process?.result?.OK > 0) {
        totalOK += 1;
      }
      if (process?.result?.NG && process?.result?.NG > 0) {
        totalNG += 1;
      }
    })
    var total = totalGraphData && totalGraphData[dailystat.line] ? totalGraphData[dailystat.line].total : 0;
    totalGraphData[dailystat.line] = {
      total: total,
      totalOK: totalOK,
      totalNG: totalNG,
      totalPending: Math.max(0, total - (totalOK + totalNG))
    }
  })

  var dailyGraphData = []
  Object.keys(totalGraphData).map((key) => {
    const data = {
      pS: pS,
      dateString: dbDateString,
      graphFor: dateType,
      line: key,
      ...totalGraphData[key]
    }
    dailyGraphData.push(data)
  })

  const dailyGraph = await DailyGraphModel.insertMany(dailyGraphData);

  if (dailyGraph) {
    res.json({
      dailyGraph: dailyGraph
    })
  }
  else {
    return next(new ErrorHandler("Daily graph not generated ", 500));
  }
}

const toSafeObjectId = (val) => {
  if (!val) return null;
  try {
    return ObjectId(val);
  } catch (e) {
    return new ObjectId(val);
  }
};

// Added By Prasad Munaga
async function createCard(user, checkItem, dailyStatusId) {
  // console.log("createCard checkItem: " + checkItem);
  const ciObjId = toSafeObjectId(checkItem);
  const cardList = await CardRaisedModel.find({ checkItem: ciObjId });
  if (cardList && cardList.length > 0) {
    return;
  }

  const abItem = await AbnormalityModel.find({ checkItem: ciObjId });
  if (abItem && abItem.length > 0) {
    // console.log(abItem);
    const card = await CardRaisedModel.create({
      cardType: "White",
      abnormality: abItem[0].abnormality,
      checkItem: ciObjId,
      user,
      line: abItem[0].line,
      processNo: abItem[0].processNo,
      status: abItem[0].status,
      image: abItem[0].image,
      pS: abItem[0].pS,
      dailyStatusId: toSafeObjectId(dailyStatusId)
    });
  } else {
    console.log("No abnormal record for check item " + checkItem);
  }
}

// Check whether all required verification stages (TL, GL, AM) for a queue item have completed
const isVerificationComplete = (dsvItem, ds) => {
  const isNg = String(dsvItem?.result || ds?.result || "").trim().toUpperCase() === "NG";
  const needsTl = Boolean(dsvItem?.checkItem?.tlVerify || dsvItem?.tlVerify || isNg);
  const needsGl = Boolean(dsvItem?.checkItem?.glVerify || dsvItem?.glVerify || isNg);
  const needsAm = Boolean(dsvItem?.checkItem?.amVerify || dsvItem?.amVerify || isNg);

  const tlDone = Boolean(ds?.tl || ds?.tlBy || ds?.tlAt);
  const glDone = Boolean(ds?.gl || ds?.glBy || ds?.glAt);
  const amDone = Boolean(ds?.am || ds?.amBy || ds?.amAt);

  return (!needsTl || tlDone) && (!needsGl || glDone) && (!needsAm || amDone);
};

// Shared handler for TL / GL / AM verification approvals and comments
const applyVerificationAction = async (req, res, { role, isConfirm }) => {
  const { ids = [], user, comment } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(200).json({ success: true });
  }

  const dsvList = await DailyStatusVerificationModel.find({ _id: { $in: ids.map((id) => id) } })
    .populate("checkItem", "tlVerify glVerify amVerify");

  const statusIds = dsvList
    .map((doc) => doc.dailyStatusItemId)
    .filter(Boolean);

  if (statusIds.length > 0) {
    const updateSet = {
      [role]: true,
      [`${role}At`]: new Date(),
      ...(user ? { [`${role}By`]: toSafeObjectId(user) } : {}),
    };
    if (comment !== undefined) {
      updateSet[`${role}Comment`] = comment;
    }

    await DailyStatusModel.updateMany(
      { _id: { $in: statusIds } },
      { $set: updateSet }
    );
  }

  const updatedStatuses = statusIds.length > 0
    ? await DailyStatusModel.find({ _id: { $in: statusIds } })
        .select("_id result tl tlBy tlAt gl glBy glAt am amBy amAt")
        .lean()
    : [];
  const statusById = new Map(updatedStatuses.map((doc) => [String(doc._id), doc]));

  const delList = dsvList.filter((dsvItem) => {
    const ds = statusById.get(String(dsvItem.dailyStatusItemId));
    return isVerificationComplete(dsvItem, ds);
  });

  if (delList.length > 0) {
    await DailyStatusVerificationModel.deleteMany({
      _id: { $in: delList.map((doc) => doc._id) },
    });
  }

  if (isConfirm && statusIds.length > 0) {
    const dsNGList = await DailyStatusModel.find({ _id: { $in: statusIds } });
    await Promise.all(
      dsNGList
        .filter((item) => item.result == "NG")
        .map((item) => createCard(user, item.checkItem, item._id))
    );
  }

  return res.status(200).json({ success: true });
};

exports.updateGlComment = (req, res, next) =>
  applyVerificationAction(req, res, { role: "gl", isConfirm: false });

exports.updateTlComment = (req, res, next) =>
  applyVerificationAction(req, res, { role: "tl", isConfirm: false });

exports.updateAmComment = (req, res, next) =>
  applyVerificationAction(req, res, { role: "am", isConfirm: false });

exports.updateGlConfirm = (req, res, next) =>
  applyVerificationAction(req, res, { role: "gl", isConfirm: true });

exports.updateTlConfirm = (req, res, next) =>
  applyVerificationAction(req, res, { role: "tl", isConfirm: true });

exports.updateAmConfirm = (req, res, next) =>
  applyVerificationAction(req, res, { role: "am", isConfirm: true });

//////////////////////////////////////////////////////////////////////

//unused
// exports.getGraphData = catchAsyncError(async (req, res, next) => {

//   console.log(req.body.startDate);
//   var start = req.body.startDate.split("/")
//   start = start[2] + "-" + start[1] + "-" + start[0]
//   var end = req.body.endDate.split("/")
//   end = end[2] + "-" + end[1] + "-" + end[0]
//   const d1 = new Date(start);
//   const d2 = new Date(end);

//   var dates = getDatesInRange(d1, d2)

//   var totalData = {}

//   dates.map(async (date, i) => {

//     const dateType = new Date(date[1]);

//     const headVal = {
//       "d": dateType.getDate(),
//       "w": Math.floor(dateType.getDate() / 7.1) + 1,
//       "m": dateType.getMonth() + 1,
//       "y": dateType.getFullYear(),
//       "pS": req.body.pS
//     }

//     const headObject = new ApiFeatureHead(HeadModel, headVal).match();
//     const headCheckList = await headObject.query;

//     if (headCheckList.length === 0) {
//       return next(new ErrorHandler("could not find check list", 404));
//     }

//     // unique machne
//     let processNosUnique = [];
//     let machineData = [];
//     // let processCount=[]

//     headCheckList.forEach((item) => {
//       let line = item._id.line;

//       const counts = {};
//       item.processList.forEach((el) => {
//         counts[el] = counts[el] ? (counts[el] += 1) : 1;
//       });

//       item.processList.forEach((e) => {
//         let ind = processNosUnique.indexOf(e);
//         if (ind === -1) {
//           processNosUnique.push(e);
//         }
//       });

//       machineData = [
//         ...machineData,
//         { line, processNos: processNosUnique, counts },
//       ];
//       processNosUnique = [];
//     });

//     //done here
//     var total = 0;
//     machineData = machineData.filter(data => data.line == req.body.line)

//     Object.values(machineData[0]?.counts).forEach(val => {
//       if (val) {
//         total += val
//       }
//     });

//     var statusVal = {
//       "entryFor": date[0],
//       "pS": req.body.pS
//     }

//     const dailyStatusAll = await DailyStatusModel.find(statusVal)
//       .populate("checkItem", "line method processNo pS")
//       .populate("user", "name");
//     if (!dailyStatusAll) {
//       return next(new ErrorHandler("No such Daily status check", 404));
//     }

//     const sortedDailyStatus = sortData(dailyStatusAll);

//     const filteresSortedDailyStatus = sortedDailyStatus.filter(data => data.line == req.body.line)

//     const totalDailyStatus = dailyStatusAll.length;

//     var totalOK = 0;
//     var totalNG = 0;
//     filteresSortedDailyStatus.length && filteresSortedDailyStatus[0]?.processes.map((process) => {
//       if (process?.result?.OK) {
//         totalOK += process.result.OK
//       }
//       if (process?.result?.NG) {
//         totalNG += process.result.NG
//       }
//     })

//     totalData[dateType.getTime()] = {
//       date: date[0],
//       total,
//       totalOK,
//       totalNG,
//     }

//     if (Object.keys(totalData).length == dates.length) {
//       console.log(totalData);

//       res.status(201).json({
//         success: true,
//         totalData: totalData
//       });
//     }

//   })
// })