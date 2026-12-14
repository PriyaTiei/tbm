import ExcelJS from "exceljs";

const FILLS = {
  banner: { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A5F" } },
  metaLabel: { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } },
  tableHeader: { type: "pattern", pattern: "solid", fgColor: { argb: "FF2C4D75" } },
  subHeader: { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } },
  pendingHeader: { type: "pattern", pattern: "solid", fgColor: { argb: "FFFCE4D6" } },
  pendingCell: { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF7ED" } },
  section: { type: "pattern", pattern: "solid", fgColor: { argb: "FFEDF2F7" } },
  subtotal: { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } },
  total: { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCE6F1" } },
  zebra: { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } },
};

const THIN_BORDER = {
  top: { style: "thin", color: { argb: "FFCBD5E1" } },
  left: { style: "thin", color: { argb: "FFCBD5E1" } },
  bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
  right: { style: "thin", color: { argb: "FFCBD5E1" } },
};

export const formatDisplayYMD = (ymd) => {
  if (!ymd || ymd === "N/A") return ymd || "N/A";
  const clean = String(ymd).trim().split("T")[0];
  const parts = clean.split("-");
  if (parts.length !== 3) return clean;
  const [yyyy, mm, dd] = parts;
  return `${dd.padStart(2, "0")}/${mm.padStart(2, "0")}/${yyyy}`;
};

export const normalizeDashboardLineName = (name, isUtilityOrFacility) => {
  const upper = String(name || "").toUpperCase().trim();
  if (!upper) return "";
  if (isUtilityOrFacility) return upper;
  const lower = upper.toLowerCase();
  if (lower.includes("assembly")) return upper;
  if (lower.includes("block")) return "BLOCK";
  if (lower.includes("crank")) return "CRANK";
  if (lower.includes("head")) return "HEAD";
  return upper;
};

export const normalizeFallbackPendingData = (
  pendingGroups = [],
  { isUtilityOrFacility = false, todayYMD = "" } = {}
) => {
  const details = [];
  const stationMap = new Map();

  (pendingGroups || []).forEach((lineGroup) => {
    const rawLine = lineGroup?.line || "Unknown";
    const dashboardLine = normalizeDashboardLineName(rawLine, isUtilityOrFacility);

    (lineGroup?.processList || []).forEach((proc) => {
      const processNo = proc?.processNo || "N/A";
      (proc?.processData || []).forEach((item) => {
        const pendingDate = item?.pendingDate || (item?.entryDates && item.entryDates[0]) || "";
        const cardNo = item?.cardNo || "N/A";
        const daysOld = Number(item?.daysOld || 0);
        const rawLastCompleted =
          item?.lastCompletedDate && item.lastCompletedDate !== "N/A"
            ? String(item.lastCompletedDate).split("T")[0]
            : "N/A";

        details.push({
          pendingDate,
          dashboardLine,
          line: rawLine,
          rS: item?.rS || "",
          group: item?.group || "",
          processNo,
          cardNo,
          checkItemId: String(item?.checkItem?._id || item?.checkItem || item?.id || ""),
          workDetail: item?.workDetail || "N/A",
          action: item?.action || "N/A",
          frequency: item?.frequency || "N/A",
          measurement: item?.measurement || "N/A",
          standardValue: item?.standardValue || "N/A",
          latestActualValue: item?.latestActualValue || "N/A",
          lastCompletedDate: rawLastCompleted,
          daysOld: pendingDate && todayYMD && pendingDate === todayYMD ? 0 : daysOld,
        });

        const stKey = `${dashboardLine}|${rawLine}|${processNo}|${cardNo}`;
        if (!stationMap.has(stKey)) {
          stationMap.set(stKey, {
            dashboardLine,
            line: rawLine,
            rS: item?.rS || "",
            group: item?.group || "",
            processNo,
            cardNo,
            pendingCount: 0,
            pendingDatesSet: new Set(),
            maxDaysOld: 0,
          });
        }
        const st = stationMap.get(stKey);
        st.pendingCount += 1;
        if (pendingDate) st.pendingDatesSet.add(pendingDate);
        const effDays = pendingDate && todayYMD && pendingDate === todayYMD ? 0 : daysOld;
        if (effDays > st.maxDaysOld) st.maxDaysOld = effDays;
      });
    });
  });

  const stations = Array.from(stationMap.values()).map((st) => {
    const sorted = Array.from(st.pendingDatesSet).sort();
    return {
      dashboardLine: st.dashboardLine,
      line: st.line,
      rS: st.rS,
      group: st.group,
      processNo: st.processNo,
      cardNo: st.cardNo,
      pendingCount: st.pendingCount,
      pendingDates: sorted,
      latestPendingDate: sorted[sorted.length - 1] || "",
      maxDaysOld: st.maxDaysOld,
    };
  });

  return { pendingDetails: details, pendingStationSummary: stations };
};

export const deriveDashboardView = (
  dashboardData,
  { lineFilter = "ALL", isUtilityOrFacility = false } = {}
) => {
  const all = dashboardData?.lines || [];
  const availableLines = isUtilityOrFacility
    ? all.filter((row) => Boolean(row && row.line))
    : all;

  let effectiveLineFilter = "ALL";
  if (lineFilter !== "ALL") {
    if (!isUtilityOrFacility && (lineFilter === "3C" || lineFilter === "ASSEMBLY")) {
      effectiveLineFilter = lineFilter;
    } else if (availableLines.some((row) => row.line === lineFilter)) {
      effectiveLineFilter = lineFilter;
    }
  }

  const calcTotal = (lineArr) =>
    lineArr.reduce(
      (acc, row) => ({
        todaysPlan: acc.todaysPlan + (row.todaysPlan || 0),
        todaysActual: acc.todaysActual + (row.todaysActual || 0),
        cumPlanAod: acc.cumPlanAod + (row.cumPlanAod || 0),
        cumActualAod: acc.cumActualAod + (row.cumActualAod || 0),
        cumPendingAod: acc.cumPendingAod + (row.cumPendingAod || 0),
      }),
      {
        todaysPlan: 0,
        todaysActual: 0,
        cumPlanAod: 0,
        cumActualAod: 0,
        cumPendingAod: 0,
      }
    );

  let machiningLines = [];
  let assemblyLines = [];
  let visibleLines = [];
  let machiningTotals = calcTotal([]);
  let assemblyTotals = calcTotal([]);
  let computedTotals = calcTotal([]);

  if (isUtilityOrFacility) {
    visibleLines =
      effectiveLineFilter === "ALL"
        ? availableLines
        : availableLines.filter((l) => l.line === effectiveLineFilter);
    computedTotals = calcTotal(visibleLines);
  } else {
    const is3C = (lineStr) => {
      const lower = String(lineStr || "").toLowerCase();
      if (lower.includes("assembly")) return false;
      return lower.includes("block") || lower.includes("crank") || lower.includes("head");
    };

    machiningLines = availableLines.filter((l) => is3C(l.line));
    assemblyLines = availableLines.filter((l) => !is3C(l.line));

    if (effectiveLineFilter === "3C") {
      visibleLines = machiningLines;
    } else if (effectiveLineFilter === "ASSEMBLY") {
      visibleLines = assemblyLines;
    } else {
      visibleLines = availableLines;
    }

    machiningTotals = calcTotal(machiningLines);
    assemblyTotals = calcTotal(assemblyLines);
    computedTotals = calcTotal(visibleLines);
  }

  let table2Columns = [];
  if (isUtilityOrFacility) {
    table2Columns = visibleLines.map((l) => l.line);
  } else if (effectiveLineFilter === "3C") {
    table2Columns =
      machiningLines.length > 0 ? machiningLines.map((l) => l.line) : ["BLOCK", "CRANK", "HEAD"];
  } else if (effectiveLineFilter === "ASSEMBLY") {
    table2Columns = assemblyLines.map((l) => l.line);
  } else {
    table2Columns = [...machiningLines.map((l) => l.line), ...assemblyLines.map((l) => l.line)];
  }

  const todaysCompletedMap = dashboardData?.todaysTbmStatus?.todaysCompleted || {};
  const otherDaysCompletedMap = dashboardData?.todaysTbmStatus?.otherDaysCompleted || {};

  const table2Totals = {
    todays: table2Columns.reduce((sum, col) => sum + (todaysCompletedMap[col] || 0), 0),
    other: table2Columns.reduce((sum, col) => sum + (otherDaysCompletedMap[col] || 0), 0),
  };

  return {
    availableLines,
    effectiveLineFilter,
    machiningLines,
    assemblyLines,
    visibleLines,
    machiningTotals,
    assemblyTotals,
    computedTotals,
    table2Columns,
    todaysCompletedMap,
    otherDaysCompletedMap,
    table2Totals,
  };
};

export const filterPendingItemsForDashboard = ({
  pendingDetails = [],
  pendingStationSummary = [],
  visibleLines = [],
  effectiveLineFilter = "ALL",
} = {}) => {
  if (effectiveLineFilter === "ALL") {
    return {
      filteredDetails: pendingDetails,
      filteredStations: pendingStationSummary,
    };
  }

  const visibleLineSet = new Set(
    (visibleLines || []).map((l) => String(l?.line || "").toUpperCase().trim()).filter(Boolean)
  );
  const matches = (entry) =>
    visibleLineSet.has(String(entry?.dashboardLine || entry?.line || "").toUpperCase().trim());

  return {
    filteredDetails: (pendingDetails || []).filter(matches),
    filteredStations: (pendingStationSummary || []).filter(matches),
  };
};

const styleCell = (cell, { font, fill, alignment, border = THIN_BORDER } = {}) => {
  if (font) cell.font = font;
  if (fill) cell.fill = fill;
  if (alignment) cell.alignment = alignment;
  if (border) cell.border = border;
};

const styleRange = (row, startCol, endCol, opts) => {
  for (let c = startCol; c <= endCol; c += 1) {
    styleCell(row.getCell(c), opts);
  }
};

const addMetaBanner = (ws, colCount, titleText, metaItems) => {
  const titleRow = ws.addRow([titleText]);
  titleRow.height = 24;
  ws.mergeCells(1, 1, 1, colCount);
  styleRange(titleRow, 1, colCount, {
    font: { bold: true, size: 12, color: { argb: "FFFFFFFF" } },
    fill: FILLS.banner,
    alignment: { horizontal: "left", vertical: "middle", indent: 1 },
  });

  const metaRow = ws.addRow(metaItems);
  metaRow.height = 20;
  for (let c = 1; c <= colCount; c += 1) {
    const isLabel = c % 2 === 1 && c < colCount;
    styleCell(metaRow.getCell(c), {
      font: { bold: isLabel || c === colCount, size: 10, color: { argb: "FF1E293B" } },
      fill: FILLS.metaLabel,
      alignment: { horizontal: c === colCount ? "right" : "left", vertical: "middle" },
    });
  }

  ws.addRow([]);
};

export async function buildTbmDashboardWorkbook({
  dashboardData,
  fromDate,
  toDate,
  department,
  plant,
  isUtilityOrFacility,
  entityLabel,
  allFilterLabel,
  sectionLabel,
  lineFilter = "ALL",
  actualTodayStr,
  selectedRangeLabel,
  isSelectedToday,
}) {
  const {
    effectiveLineFilter,
    machiningLines,
    assemblyLines,
    visibleLines,
    machiningTotals,
    assemblyTotals,
    computedTotals,
    table2Columns,
    todaysCompletedMap,
    otherDaysCompletedMap,
    table2Totals,
  } = deriveDashboardView(dashboardData, { lineFilter, isUtilityOrFacility });

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "TBM System";
  workbook.created = new Date();

  const deptLabel =
    department === "P"
      ? isUtilityOrFacility
        ? "Inhouse"
        : "Maintenance (TBM)"
      : isUtilityOrFacility
      ? "Vendor"
      : "Production (Smile Card)";
  const filterViewLabel = effectiveLineFilter === "ALL" ? allFilterLabel : effectiveLineFilter;

  const { filteredDetails, filteredStations } = filterPendingItemsForDashboard({
    pendingDetails: dashboardData?.pendingDetails || [],
    pendingStationSummary: dashboardData?.pendingStationSummary || [],
    visibleLines,
    effectiveLineFilter,
  });

  // ---------------- Sheet 1: Overall Status ----------------
  const ws1 = workbook.addWorksheet("Overall Status");
  const t1Title = ws1.addRow(["TBM DASHBOARD"]);
  t1Title.height = 24;
  ws1.mergeCells(1, 1, 1, 6);
  styleRange(t1Title, 1, 6, {
    font: { bold: true, size: 13, color: { argb: "FFFFFFFF" } },
    fill: FILLS.banner,
    alignment: { horizontal: "left", vertical: "middle", indent: 1 },
  });

  const metaRows1 = [
    ["FROM DATE", formatDisplayYMD(fromDate), "DEPARTMENT", deptLabel, "PLANT", plant || ""],
    ["TO DATE", formatDisplayYMD(toDate), "FILTER VIEW", filterViewLabel, "AS OF TODAY", formatDisplayYMD(actualTodayStr)],
    [
      "PENDING BREAKDOWN",
      `${filteredDetails.length} Pending Items across ${filteredStations.length} Stations (see tabs 2 & 3)`,
      "",
      "",
      "",
      "",
    ],
  ];
  metaRows1.forEach((vals, idx) => {
    const r = ws1.addRow(vals);
    r.height = 19;
    if (idx === 2) {
      ws1.mergeCells(r.number, 2, r.number, 6);
    }
    for (let c = 1; c <= 6; c += 1) {
      const isLbl = c === 1 || (idx < 2 && (c === 3 || c === 5));
      styleCell(r.getCell(c), {
        font: { bold: isLbl, size: 10, color: { argb: isLbl ? "FF1E293B" : "FF334155" } },
        fill: FILLS.metaLabel,
        alignment: { horizontal: "left", vertical: "middle" },
      });
    }
  });

  ws1.addRow([]);

  // Table 1 2-row merged header
  const t1GroupRow = ws1.addRow([
    entityLabel.toUpperCase(),
    `TODAY'S TARGET (${formatDisplayYMD(actualTodayStr)})`,
    "",
    `FILTERED STATUS (${selectedRangeLabel})`,
    "",
    "",
  ]);
  t1GroupRow.height = 22;
  const t1SubRow = ws1.addRow([
    "",
    "Todays plan",
    "Todays actual",
    "Plan",
    "Actual",
    "Pending",
  ]);
  t1SubRow.height = 20;

  ws1.mergeCells(t1GroupRow.number, 1, t1SubRow.number, 1);
  ws1.mergeCells(t1GroupRow.number, 2, t1GroupRow.number, 3);
  ws1.mergeCells(t1GroupRow.number, 4, t1GroupRow.number, 6);

  styleRange(t1GroupRow, 1, 6, {
    font: { bold: true, size: 10, color: { argb: "FFFFFFFF" } },
    fill: FILLS.tableHeader,
    alignment: { horizontal: "center", vertical: "middle" },
  });
  styleCell(t1GroupRow.getCell(1), {
    font: { bold: true, size: 10, color: { argb: "FFFFFFFF" } },
    fill: FILLS.tableHeader,
    alignment: { horizontal: "left", vertical: "middle", indent: 1 },
  });
  for (let c = 2; c <= 6; c += 1) {
    styleCell(t1SubRow.getCell(c), {
      font: { bold: true, size: 10, color: { argb: "FF1E293B" } },
      fill: c === 6 ? FILLS.pendingHeader : FILLS.subHeader,
      alignment: { horizontal: "center", vertical: "middle" },
    });
  }
  styleCell(t1SubRow.getCell(1), { fill: FILLS.tableHeader });

  const appendMatrixDataRow = (label, row, variant = "normal") => {
    const r = ws1.addRow([
      label,
      row?.todaysPlan || 0,
      row?.todaysActual || 0,
      row?.cumPlanAod || 0,
      row?.cumActualAod || 0,
      row?.cumPendingAod || 0,
    ]);
    r.height = 19;
    const isTotal = variant === "total";
    const isSubtotal = variant === "subtotal";
    const rowFill = isTotal ? FILLS.total : isSubtotal ? FILLS.subtotal : undefined;

    for (let c = 1; c <= 6; c += 1) {
      const isPendingCol = c === 6;
      styleCell(r.getCell(c), {
        font: {
          bold: isTotal || isSubtotal || isPendingCol,
          size: 10,
          color: { argb: isPendingCol && !isTotal ? "FFC2410C" : "FF0F172A" },
        },
        fill: isPendingCol && !isTotal && !isSubtotal ? FILLS.pendingCell : rowFill,
        alignment: { horizontal: c === 1 ? "left" : "right", vertical: "middle" },
      });
    }
  };

  const appendSectionBanner = (label) => {
    const r = ws1.addRow([label, "", "", "", "", ""]);
    r.height = 19;
    ws1.mergeCells(r.number, 1, r.number, 6);
    styleRange(r, 1, 6, {
      font: { bold: true, size: 10, color: { argb: "FF334155" } },
      fill: FILLS.section,
      alignment: { horizontal: "left", vertical: "middle" },
    });
  };

  if (isUtilityOrFacility) {
    if (effectiveLineFilter === "ALL" && visibleLines.length > 0) {
      appendSectionBanner(sectionLabel);
    }
    visibleLines.forEach((row) => appendMatrixDataRow(row.line, row));
  } else if (effectiveLineFilter === "ALL") {
    if (machiningLines.length > 0) {
      appendSectionBanner("Machining Lines (3C)");
      machiningLines.forEach((row) => appendMatrixDataRow(row.line, row));
      appendMatrixDataRow("SUBTOTAL (3C MACHINING)", machiningTotals, "subtotal");
    }
    if (assemblyLines.length > 0) {
      appendSectionBanner("Assembly Sublines");
      assemblyLines.forEach((row) => appendMatrixDataRow(row.line, row));
      appendMatrixDataRow("SUBTOTAL (ASSEMBLY)", assemblyTotals, "subtotal");
    }
  } else {
    visibleLines.forEach((row) => appendMatrixDataRow(row.line, row));
  }

  appendMatrixDataRow(
    effectiveLineFilter === "ALL" ? "GRAND TOTAL" : `TOTAL (${effectiveLineFilter})`,
    computedTotals,
    "total"
  );

  // Table 2: Status Category Breakdown
  ws1.addRow([]);
  const t2ColCount = Math.max(2, table2Columns.length + 2);
  const t2TitleRow = ws1.addRow([
    isSelectedToday ? "Todays TBM STATUS" : `TBM STATUS (${selectedRangeLabel})`,
  ]);
  t2TitleRow.height = 21;
  ws1.mergeCells(t2TitleRow.number, 1, t2TitleRow.number, t2ColCount);
  styleRange(t2TitleRow, 1, t2ColCount, {
    font: { bold: true, size: 11, color: { argb: "FFFFFFFF" } },
    fill: FILLS.tableHeader,
    alignment: { horizontal: "left", vertical: "middle", indent: 1 },
  });

  const t2Header = ws1.addRow(["Status Category", ...table2Columns, "TOTAL"]);
  t2Header.height = 20;
  styleRange(t2Header, 1, t2ColCount, {
    font: { bold: true, size: 10, color: { argb: "FF1E293B" } },
    fill: FILLS.subHeader,
    alignment: { horizontal: "center", vertical: "middle" },
  });
  styleCell(t2Header.getCell(1), {
    font: { bold: true, size: 10, color: { argb: "FF1E293B" } },
    fill: FILLS.subHeader,
    alignment: { horizontal: "left", vertical: "middle" },
  });

  const appendT2Row = (label, mapObj, totalVal) => {
    const r = ws1.addRow([
      label,
      ...table2Columns.map((col) => mapObj[col] || 0),
      totalVal || 0,
    ]);
    r.height = 19;
    for (let c = 1; c <= t2ColCount; c += 1) {
      styleCell(r.getCell(c), {
        font: { bold: c === 1 || c === t2ColCount, size: 10, color: { argb: "FF0F172A" } },
        fill: c === t2ColCount ? FILLS.total : undefined,
        alignment: { horizontal: c === 1 ? "left" : "right", vertical: "middle" },
      });
    }
  };

  appendT2Row(
    isSelectedToday ? "Todays: No of TBMs completed" : "In-Period: No of TBMs completed",
    todaysCompletedMap,
    table2Totals.todays
  );
  appendT2Row("Other days: No of TBMs completed", otherDaysCompletedMap, table2Totals.other);

  const ws1Widths = [34, 18, 18, 18, 18, 18];
  for (let c = 7; c <= t2ColCount; c += 1) {
    ws1Widths.push(16);
  }
  ws1.columns = ws1Widths.map((width) => ({ width }));

  // ---------------- Sheet 2: Pending Station Summary ----------------
  const ws2 = workbook.addWorksheet("Pending Station Summary");
  const stHeaders = [
    "SL NO",
    entityLabel.toUpperCase(),
    "SUB-LINE",
    "GROUP",
    "OP NO / EQUIPMENT",
    "CARD NO",
    "PENDING ITEMS COUNT",
    "PENDING DATES",
    "MAX DAYS OLD",
  ];
  addMetaBanner(ws2, stHeaders.length, "PENDING STATION / CARD SUMMARY", [
    "FROM DATE",
    formatDisplayYMD(fromDate),
    "TO DATE",
    formatDisplayYMD(toDate),
    "DEPARTMENT",
    deptLabel,
    "FILTER",
    filterViewLabel,
    `TOTAL PENDING: ${filteredDetails.length}`,
  ]);

  const stHeaderRow = ws2.addRow(stHeaders);
  stHeaderRow.height = 22;
  styleRange(stHeaderRow, 1, stHeaders.length, {
    font: { bold: true, size: 10, color: { argb: "FFFFFFFF" } },
    fill: FILLS.tableHeader,
    alignment: { horizontal: "center", vertical: "middle" },
  });

  if (filteredStations.length === 0) {
    const emptyRow = ws2.addRow([
      "No pending stations/items found for the selected date range and filter.",
    ]);
    emptyRow.height = 22;
    ws2.mergeCells(emptyRow.number, 1, emptyRow.number, stHeaders.length);
    styleRange(emptyRow, 1, stHeaders.length, {
      font: { italic: true, size: 10, color: { argb: "FF64748B" } },
      alignment: { horizontal: "center", vertical: "middle" },
    });
  } else {
    filteredStations.forEach((st, idx) => {
      const dateList = Array.isArray(st.pendingDates)
        ? st.pendingDates.map(formatDisplayYMD).join(", ")
        : "";
      const row = ws2.addRow([
        idx + 1,
        st.dashboardLine || st.line || "N/A",
        st.rS || "-",
        st.group || "-",
        st.processNo || "N/A",
        st.cardNo || "N/A",
        st.pendingCount || 0,
        dateList || "N/A",
        st.maxDaysOld ?? 0,
      ]);
      const zebraFill = idx % 2 === 1 ? FILLS.zebra : undefined;
      for (let c = 1; c <= stHeaders.length; c += 1) {
        const isPendingNum = c === 7 || c === 9;
        styleCell(row.getCell(c), {
          font: {
            bold: isPendingNum,
            size: 10,
            color: { argb: isPendingNum ? "FFC2410C" : "FF0F172A" },
          },
          fill: isPendingNum ? FILLS.pendingCell : zebraFill,
          alignment: {
            horizontal: c === 1 || c === 7 || c === 9 ? "center" : "left",
            vertical: "middle",
            wrapText: c === 8,
          },
        });
      }
    });

    const totalStCount = filteredStations.reduce((sum, s) => sum + (s.pendingCount || 0), 0);
    const stTotalRow = ws2.addRow(["", "TOTAL", "", "", `${filteredStations.length} Stations`, "", totalStCount, "", ""]);
    stTotalRow.height = 20;
    styleRange(stTotalRow, 1, stHeaders.length, {
      font: { bold: true, size: 10, color: { argb: "FF0F172A" } },
      fill: FILLS.total,
      alignment: { horizontal: "center", vertical: "middle" },
    });
    styleCell(stTotalRow.getCell(2), {
      font: { bold: true, size: 10, color: { argb: "FF0F172A" } },
      fill: FILLS.total,
      alignment: { horizontal: "left", vertical: "middle" },
    });
  }

  ws2.views = [{ state: "frozen", ySplit: 4 }];
  ws2.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: 4, column: stHeaders.length },
  };
  ws2.columns = [
    { width: 9 },
    { width: 26 },
    { width: 16 },
    { width: 14 },
    { width: 22 },
    { width: 14 },
    { width: 20 },
    { width: 32 },
    { width: 15 },
  ];

  // ---------------- Sheet 3: Pending Task Details ----------------
  const ws3 = workbook.addWorksheet("Pending Task Details");
  const detHeaders = [
    "SL NO",
    "PENDING DATE",
    entityLabel.toUpperCase(),
    "SUB-LINE",
    "GROUP",
    "OP NO / EQUIPMENT",
    "CARD NO",
    "WORK DETAIL",
    "ACTION",
    "FREQUENCY",
    "MEASUREMENT",
    "STANDARD VALUE",
    "LATEST ACTUAL VALUE",
    "LAST COMPLETED DATE",
    "DAYS OLD",
  ];
  const detMeta = new Array(detHeaders.length).fill("");
  detMeta[0] = "FROM DATE";
  detMeta[1] = formatDisplayYMD(fromDate);
  detMeta[2] = "TO DATE";
  detMeta[3] = formatDisplayYMD(toDate);
  detMeta[4] = "DEPARTMENT";
  detMeta[5] = deptLabel;
  detMeta[6] = "FILTER";
  detMeta[7] = filterViewLabel;
  detMeta[detHeaders.length - 1] = `TOTAL ITEMS: ${filteredDetails.length}`;

  addMetaBanner(ws3, detHeaders.length, "PENDING TASK DETAILS (CHECK-ITEM LEVEL)", detMeta);

  const detHeaderRow = ws3.addRow(detHeaders);
  detHeaderRow.height = 22;
  styleRange(detHeaderRow, 1, detHeaders.length, {
    font: { bold: true, size: 10, color: { argb: "FFFFFFFF" } },
    fill: FILLS.tableHeader,
    alignment: { horizontal: "center", vertical: "middle" },
  });

  if (filteredDetails.length === 0) {
    const emptyRow = ws3.addRow([
      "No pending check items found for the selected date range and filter.",
    ]);
    emptyRow.height = 22;
    ws3.mergeCells(emptyRow.number, 1, emptyRow.number, detHeaders.length);
    styleRange(emptyRow, 1, detHeaders.length, {
      font: { italic: true, size: 10, color: { argb: "FF64748B" } },
      alignment: { horizontal: "center", vertical: "middle" },
    });
  } else {
    filteredDetails.forEach((item, idx) => {
      const row = ws3.addRow([
        idx + 1,
        formatDisplayYMD(item.pendingDate),
        item.dashboardLine || item.line || "N/A",
        item.rS || "-",
        item.group || "-",
        item.processNo || "N/A",
        item.cardNo || "N/A",
        item.workDetail || "N/A",
        item.action || "N/A",
        item.frequency || "N/A",
        item.measurement || "N/A",
        item.standardValue || "N/A",
        item.latestActualValue || "N/A",
        formatDisplayYMD(item.lastCompletedDate || "N/A"),
        item.daysOld ?? 0,
      ]);
      const zebraFill = idx % 2 === 1 ? FILLS.zebra : undefined;
      for (let c = 1; c <= detHeaders.length; c += 1) {
        const isPendingAccent = c === 2 || c === detHeaders.length;
        const wrapCol = c === 8 || c === 9 || c === 11 || c === 12;
        styleCell(row.getCell(c), {
          font: {
            bold: isPendingAccent,
            size: 10,
            color: { argb: isPendingAccent ? "FFC2410C" : "FF0F172A" },
          },
          fill: isPendingAccent ? FILLS.pendingCell : zebraFill,
          alignment: {
            horizontal: c === 1 || c === 2 || c === 14 || c === 15 ? "center" : "left",
            vertical: "middle",
            wrapText: wrapCol,
          },
        });
      }
    });
  }

  ws3.views = [{ state: "frozen", ySplit: 4 }];
  ws3.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: 4, column: detHeaders.length },
  };
  ws3.columns = [
    { width: 8 },
    { width: 15 },
    { width: 24 },
    { width: 14 },
    { width: 12 },
    { width: 20 },
    { width: 12 },
    { width: 38 },
    { width: 28 },
    { width: 13 },
    { width: 22 },
    { width: 22 },
    { width: 18 },
    { width: 18 },
    { width: 12 },
  ];

  return workbook;
}
