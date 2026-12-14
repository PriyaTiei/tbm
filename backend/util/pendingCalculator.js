const IST_OFFSET_MS = 330 * 60 * 1000;
const DEFAULT_LOOKBACK_DAYS = Math.max(
  1,
  parseInt(process.env.PENDING_LOOKBACK_DAYS || "90", 10) || 90
);

const escapeRegex = (str) =>
  String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Normalize query "YYYY-MM-DD", "YYYY-M-D", "DD-MM-YYYY", slash variants,
 * or Date/ISO timestamps into IST calendar "YYYY-MM-DD".
 */
const normalizeYMD = (value) => {
  if (!value) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;

    // YYYY-MM-DD or YYYY/M/D (including prefix before T or space)
    const ymdMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:$|T|\s)/);
    if (ymdMatch && !trimmed.includes("T") && !trimmed.includes("Z") && !/[+-]\d{2}:?\d{2}$/.test(trimmed)) {
      const y = Number(ymdMatch[1]);
      const m = Number(ymdMatch[2]);
      const d = Number(ymdMatch[3]);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      }
    }

    // DD-MM-YYYY or DD/MM/YYYY
    const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (dmyMatch) {
      const d = Number(dmyMatch[1]);
      const m = Number(dmyMatch[2]);
      const y = Number(dmyMatch[3]);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      }
    }
  }

  const dt = value instanceof Date ? value : new Date(value);
  if (isNaN(dt.getTime())) return null;
  const ist = new Date(dt.getTime() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const d = String(ist.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const ymdToUtcMs = (ymd) => {
  if (!ymd) return null;
  const [y, m, d] = ymd.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

const ymdToParts = (ymd) => {
  const [year, month, day] = ymd.split("-").map(Number);
  const utcMs = Date.UTC(year, month - 1, day);
  const dt = new Date(utcMs);
  const dayOfWeek = dt.getUTCDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const weekNo = Math.floor(day / 7.1) + 1;
  return { ymd, year, month, day, dayOfWeek, weekNo, utcMs };
};

const addDaysYMD = (ymd, deltaDays) => {
  const ms = ymdToUtcMs(ymd);
  if (ms === null) return null;
  const dt = new Date(ms + deltaDays * 86400000);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const getMonthStartYMD = (ymd) => {
  if (!ymd) return null;
  const [y, m] = ymd.split("-");
  return `${y}-${m}-01`;
};

const eachYMDInRange = (startYMD, endYMD) => {
  if (!startYMD || !endYMD || startYMD > endYMD) return [];
  const list = [];
  let curMs = ymdToUtcMs(startYMD);
  const endMs = ymdToUtcMs(endYMD);
  while (curMs <= endMs) {
    const dt = new Date(curMs);
    const year = dt.getUTCFullYear();
    const month = dt.getUTCMonth() + 1;
    const day = dt.getUTCDate();
    const ymd = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    list.push({
      ymd,
      year,
      month,
      day,
      dayOfWeek: dt.getUTCDay(),
      weekNo: Math.floor(day / 7.1) + 1,
      utcMs: curMs,
    });
    curMs += 86400000;
  }
  return list;
};

const normalizeDateRange = (query = {}) => {
  let fromYMD = normalizeYMD(query.fromDate);
  let toYMD = normalizeYMD(query.toDate);
  if (fromYMD && toYMD && fromYMD > toYMD) {
    [fromYMD, toYMD] = [toYMD, fromYMD];
  }
  return {
    fromYMD,
    toYMD,
    hasRange: Boolean(fromYMD || toYMD),
  };
};

const resolveTargetYMD = (query = {}) => {
  const { toYMD, hasRange } = normalizeDateRange(query);
  if (toYMD) return toYMD;
  const fromQueryDate = normalizeYMD(query.date);
  if (hasRange) {
    return fromQueryDate || normalizeYMD(new Date());
  }
  if (fromQueryDate) return fromQueryDate;
  if (query.y && query.m && query.dt) {
    const fromParts = normalizeYMD(`${query.y}-${query.m}-${query.dt}`);
    if (fromParts) return fromParts;
  }
  return normalizeYMD(new Date());
};

const calculateDaysOld = (entryDates, targetDateOrYMD, fallbackCreatedAt = null) => {
  const rawDates =
    Array.isArray(entryDates) && entryDates.length > 0
      ? entryDates
      : fallbackCreatedAt
      ? [fallbackCreatedAt]
      : [];
  const ymds = rawDates.map(normalizeYMD).filter(Boolean);
  if (ymds.length === 0) return 0;

  const earliestYMD = ymds.reduce((min, ymd) => (ymd < min ? ymd : min), ymds[0]);
  const refYMD =
    typeof targetDateOrYMD === "string"
      ? normalizeYMD(targetDateOrYMD)
      : normalizeYMD(targetDateOrYMD || new Date());

  const earliestMs = ymdToUtcMs(earliestYMD);
  const refMs = ymdToUtcMs(refYMD || normalizeYMD(new Date()));
  const diffDays = Math.round((refMs - earliestMs) / 86400000);
  return Math.max(1, diffDays);
};

const isInAgeRange = (daysOld, range) => {
  if (!range || range === "ALL" || range === "all") return true;
  const cleanRange = String(range).trim();
  switch (cleanRange) {
    case "1-10":
      return daysOld >= 0 && daysOld <= 10;
    case "11-20":
      return daysOld >= 11 && daysOld <= 20;
    case "20+":
    case ">20":
    case "20":
      return daysOld > 20;
    default:
      return true;
  }
};

const buildLineMatch = (line) => {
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
};

const buildCheckItemMatchCriteria = (query = {}) => {
  const criteria = {
    $or: [{ isDeleted: { $exists: false } }, { isDeleted: false }],
  };

  if (query.pS) {
    criteria.pS = { $regex: new RegExp(`^${escapeRegex(String(query.pS).trim())}$`, "i") };
  }
  if (query.rS) {
    criteria.rS = { $regex: new RegExp(`^${escapeRegex(String(query.rS).trim())}$`, "i") };
  }
  if (query.line) {
    criteria.line = buildLineMatch(query.line);
  }
  if (query.processNo && String(query.processNo).trim() !== "") {
    criteria.processNo = {
      $regex: escapeRegex(String(query.processNo).trim()),
      $options: "i",
    };
  }
  if (query.cardNo && String(query.cardNo).trim() !== "") {
    criteria.cardNo = {
      $regex: escapeRegex(String(query.cardNo).trim()),
      $options: "i",
    };
  }
  if (query.group && String(query.group).trim() !== "") {
    criteria.group = {
      $regex: new RegExp(`^${escapeRegex(String(query.group).trim())}$`, "i"),
    };
  }

  return criteria;
};

/**
 * Evaluate whether a checkitem is scheduled on a calendar date (holidays included).
 * Note: for month array `m`, 9 means September, so only 9999 and 99 are wildcards.
 */
const isItemScheduledForDate = (item, dateParts) => {
  if (!item || item.isDeleted === true) return false;

  const { year, month, dayOfWeek, weekNo } = dateParts;

  const yArr = Array.isArray(item.y) && item.y.length > 0 ? item.y.map(Number) : [9999];
  if (!yArr.includes(9999) && !yArr.includes(year)) return false;

  const mArr = Array.isArray(item.m) && item.m.length > 0 ? item.m.map(Number) : [9999];
  if (!mArr.includes(9999) && !mArr.includes(99) && !mArr.includes(month)) return false;

  const wArr = Array.isArray(item.w) && item.w.length > 0 ? item.w.map(Number) : [9999];
  if (!wArr.includes(9999) && !wArr.includes(9) && !wArr.includes(weekNo)) return false;

  const dArr = Array.isArray(item.d) && item.d.length > 0 ? item.d.map(Number) : [9999];
  // Daily/wildcard (9999) items do not run on Sundays unless Sunday (0 or 7) is explicitly set.
  if (dayOfWeek === 0 && !dArr.includes(7) && !dArr.includes(0)) return false;

  const matchesDay =
    dArr.includes(9999) ||
    dArr.includes(9) ||
    dArr.includes(dayOfWeek) ||
    (dayOfWeek === 0 && dArr.includes(7)) ||
    (dayOfWeek === 7 && dArr.includes(0));

  return matchesDay;
};

const buildEntryForMonthQueries = (startYMD, endYMD) => {
  if (!startYMD || !endYMD || startYMD > endYMD) return [];
  const [sy, sm] = startYMD.split("-").map(Number);
  const [ey, em] = endYMD.split("-").map(Number);

  const orConditions = [];
  let y = sy;
  let m = sm;
  while (y < ey || (y === ey && m <= em)) {
    orConditions.push({ entryFor: { $regex: new RegExp(`^${y}-0?${m}-`) } });
    orConditions.push({ entryFor: { $regex: new RegExp(`-0?${m}-${y}$`) } });
    orConditions.push({ entryFor: { $regex: new RegExp(`^${y}/0?${m}/`) } });
    orConditions.push({ entryFor: { $regex: new RegExp(`/0?${m}/${y}$`) } });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return orConditions;
};

/**
 * Determine the effective [startYMD, endYMD] window for a checkItem.
 * - Explicit fromYMD scans from fromYMD directly.
 * - Without fromYMD, starts from item.createdAt (capped at lookbackDays, or target month start if missing).
 */
const resolveItemStartYMD = (item, { fromYMD, targetYMD, lookbackFloorYMD, targetMonthStartYMD }) => {
  if (fromYMD) return fromYMD;
  const createdYMD = normalizeYMD(item.createdAt);
  if (!createdYMD) return targetMonthStartYMD;
  if (lookbackFloorYMD && createdYMD < lookbackFloorYMD) return lookbackFloorYMD;
  return createdYMD;
};

/**
 * Compute live overdue items per (missed scheduled date, checkItem) from checkitems minus dailystatus.
 */
const extractCheckItemMetrics = (item, latestStatus = null) => {
  let latestActualValue = "N/A";
  let lastCompletedDate = "N/A";

  if (latestStatus) {
    if (Array.isArray(latestStatus.m_spec) && latestStatus.m_spec.length > 0) {
      const values = latestStatus.m_spec
        .map((spec) => spec.m_value)
        .filter((val) => val !== null && val !== undefined && val !== "")
        .join(", ");
      latestActualValue = values || "N/A";
    }
    lastCompletedDate = latestStatus.checkedAt || latestStatus.updatedAt || "N/A";
  }

  const mSpec = Array.isArray(item?.m_spec) ? item.m_spec : [];
  const measurement =
    mSpec.map((spec) => `${spec.m_lable || ""}(${spec.m_unit || ""})`).join(", ") || "N/A";
  const standardValue =
    item?.criterion ||
    (mSpec.length
      ? mSpec
          .map((spec) => spec.m_criteria || "")
          .filter(Boolean)
          .join(", ")
      : "") ||
    "N/A";

  return {
    measurement,
    standardValue,
    latestActualValue,
    lastCompletedDate,
  };
};

const computeLivePendingData = async ({
  CheckItemModel,
  DailyStatusModel,
  query = {},
  ageRange = null,
  lookbackDays = DEFAULT_LOOKBACK_DAYS,
}) => {
  const { fromYMD, toYMD } = normalizeDateRange(query);
  const targetYMD = resolveTargetYMD(query);
  const effectiveEndYMD = toYMD || targetYMD;
  const targetMonthStartYMD = getMonthStartYMD(effectiveEndYMD);
  const lookbackFloorYMD = addDaysYMD(effectiveEndYMD, -lookbackDays);

  const itemMatchCriteria = buildCheckItemMatchCriteria(query);
  const checkItems = await CheckItemModel.find(itemMatchCriteria).lean();

  if (!checkItems || checkItems.length === 0) {
    return {
      pendingData: [],
      ageSummary: { "1-10": 0, "11-20": 0, "20+": 0 },
      totalFiltered: 0,
      targetDate: effectiveEndYMD,
      totalCount: { totalCountBlock: 0, totalCountCrank: 0, totalCountHead: 0 },
    };
  }

  let globalStartYMD = effectiveEndYMD;
  const itemWindows = checkItems.map((item) => {
    const startYMD = resolveItemStartYMD(item, {
      fromYMD,
      targetYMD: effectiveEndYMD,
      lookbackFloorYMD,
      targetMonthStartYMD,
    });
    if (startYMD && startYMD < globalStartYMD) {
      globalStartYMD = startYMD;
    }
    return { item, startYMD, endYMD: effectiveEndYMD };
  });

  const datePartsList = eachYMDInRange(globalStartYMD, effectiveEndYMD);
  if (datePartsList.length === 0) {
    return {
      pendingData: [],
      ageSummary: { "1-10": 0, "11-20": 0, "20+": 0 },
      totalFiltered: 0,
      targetDate: effectiveEndYMD,
      totalCount: { totalCountBlock: 0, totalCountCrank: 0, totalCountHead: 0 },
    };
  }

  const checkItemIds = checkItems.map((ci) => ci._id);
  const entryForOr = buildEntryForMonthQueries(globalStartYMD, effectiveEndYMD);
  const completedSet = new Set();

  if (entryForOr.length > 0 && checkItemIds.length > 0) {
    const completedDocs = await DailyStatusModel.find({
      checkItem: { $in: checkItemIds },
      result: { $in: ["OK", "NG", "ok", "ng"] },
      $or: entryForOr,
    })
      .select("checkItem entryFor")
      .lean();

    completedDocs.forEach((doc) => {
      const entryYMD = normalizeYMD(doc.entryFor);
      if (entryYMD && entryYMD >= globalStartYMD && entryYMD <= effectiveEndYMD) {
        completedSet.add(`${String(doc.checkItem)}|${entryYMD}`);
      }
    });
  }

  const allPendingEntries = [];
  const ageSummary = { "1-10": 0, "11-20": 0, "20+": 0 };

  itemWindows.forEach(({ item, startYMD, endYMD }) => {
    if (!startYMD || startYMD > endYMD) return;
    const itemIdStr = String(item._id);

    for (let i = 0; i < datePartsList.length; i += 1) {
      const dp = datePartsList[i];
      if (dp.ymd < startYMD || dp.ymd > endYMD) continue;
      if (!isItemScheduledForDate(item, dp)) continue;
      if (completedSet.has(`${itemIdStr}|${dp.ymd}`)) continue;

      const daysOld = calculateDaysOld([dp.ymd], effectiveEndYMD, item.createdAt);
      if (daysOld >= 0 && daysOld <= 10) {
        ageSummary["1-10"] += 1;
      } else if (daysOld >= 11 && daysOld <= 20) {
        ageSummary["11-20"] += 1;
      } else if (daysOld > 20) {
        ageSummary["20+"] += 1;
      }

      if (ageRange && !isInAgeRange(daysOld, ageRange)) continue;

      allPendingEntries.push({
        item,
        pendingYMD: dp.ymd,
        daysOld,
      });
    }
  });

  // Fetch latest completed DailyStatus once for checkItems that actually have pending rows
  const pendingCheckItemIds = [
    ...new Map(allPendingEntries.map((e) => [String(e.item._id), e.item._id])).values(),
  ];
  const latestStatuses = {};

  if (pendingCheckItemIds.length > 0) {
    const dailyStatusDocs = await DailyStatusModel.aggregate([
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

  const lineGroups = {};
  let totalCountBlock = 0;
  let totalCountCrank = 0;
  let totalCountHead = 0;

  allPendingEntries.forEach(({ item, pendingYMD, daysOld }) => {
    const lineName = item.line || "Unknown";
    const processNo = item.processNo || "N/A";
    const itemIdStr = String(item._id);
    const latestStatus = latestStatuses[itemIdStr] || null;

    if (lineName === "Block") totalCountBlock += 1;
    else if (lineName === "Crank") totalCountCrank += 1;
    else if (lineName === "Head") totalCountHead += 1;

    const {
      measurement,
      standardValue,
      latestActualValue,
      lastCompletedDate,
    } = extractCheckItemMetrics(item, latestStatus);

    if (!lineGroups[lineName]) {
      lineGroups[lineName] = {};
    }
    if (!lineGroups[lineName][processNo]) {
      lineGroups[lineName][processNo] = [];
    }

    lineGroups[lineName][processNo].push({
      id: `${itemIdStr}_${pendingYMD}`,
      checkItem: item,
      result: "PENDING",
      pS: item.pS,
      rS: item.rS,
      group: item.group || "",
      processNo,
      cardNo: item.cardNo || "",
      pendingDate: pendingYMD,
      entryDates: [pendingYMD],
      createdAt: item.createdAt,
      daysOld,
      workDetail: item.workDetail || "N/A",
      frequency: item.cycle || "N/A",
      action: item.action || "N/A",
      criterion: item.criterion || "N/A",
      measurement,
      standardValue,
      latestActualValue,
      lastCompletedDate,
    });
  });

  const pendingData = [];
  Object.keys(lineGroups).forEach((lineName) => {
    const processList = [];
    Object.keys(lineGroups[lineName]).forEach((processNo) => {
      const items = lineGroups[lineName][processNo];
      items.sort((a, b) => {
        if (a.pendingDate !== b.pendingDate) {
          return a.pendingDate < b.pendingDate ? -1 : 1;
        }
        return String(a.workDetail || "").localeCompare(String(b.workDetail || ""));
      });
      processList.push({
        processNo,
        processData: items,
      });
    });

    processList.sort((a, b) => {
      if (a.processNo < b.processNo) return -1;
      if (a.processNo > b.processNo) return 1;
      return 0;
    });

    const counts = {};
    processList.forEach((el) => {
      counts[el.processNo] = el.processData.length;
    });

    pendingData.push({
      line: lineName,
      processList,
      counts,
    });
  });

  pendingData.sort((a, b) => {
    if (a.line < b.line) return -1;
    if (a.line > b.line) return 1;
    return 0;
  });

  return {
    pendingData,
    ageSummary,
    totalFiltered: allPendingEntries.length,
    targetDate: effectiveEndYMD,
    totalCount: { totalCountBlock, totalCountCrank, totalCountHead },
  };
};

module.exports = {
  IST_OFFSET_MS,
  DEFAULT_LOOKBACK_DAYS,
  escapeRegex,
  normalizeYMD,
  ymdToUtcMs,
  ymdToParts,
  addDaysYMD,
  getMonthStartYMD,
  eachYMDInRange,
  normalizeDateRange,
  resolveTargetYMD,
  calculateDaysOld,
  isInAgeRange,
  buildLineMatch,
  buildCheckItemMatchCriteria,
  isItemScheduledForDate,
  buildEntryForMonthQueries,
  resolveItemStartYMD,
  extractCheckItemMetrics,
  computeLivePendingData,
};
