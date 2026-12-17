import ExcelJS from "exceljs";

const FILLS = {
  banner: { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A5F" } },
  metaLabel: { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } },
  tableHeader: { type: "pattern", pattern: "solid", fgColor: { argb: "FF2C4D75" } },
  zebra: { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } },
  statusOK: { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCFCE7" } },
  statusNG: { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } },
  statusPending: { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF3C7" } },
  statusUpcoming: { type: "pattern", pattern: "solid", fgColor: { argb: "FFDBEAFE" } },
  holidayYes: { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFE4E6" } },
};

const STATUS_FONT_COLORS = {
  OK: "FF166534",
  NG: "FF991B1B",
  Pending: "FF92400E",
  Upcoming: "FF1E40AF",
};

const THIN_BORDER = {
  top: { style: "thin", color: { argb: "FFCBD5E1" } },
  left: { style: "thin", color: { argb: "FFCBD5E1" } },
  bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
  right: { style: "thin", color: { argb: "FFCBD5E1" } },
};

export const formatYMDDisplay = (ymd) => {
  if (!ymd || ymd === "-") return ymd || "-";
  const clean = String(ymd).trim().split("T")[0];
  const parts = clean.split("-");
  if (parts.length !== 3) return clean;
  const [yyyy, mm, dd] = parts;
  return `${dd.padStart(2, "0")}/${mm.padStart(2, "0")}/${yyyy}`;
};

export const formatDateInputYMD = (dateObj) => {
  if (!dateObj || isNaN(dateObj.getTime())) return "";
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

export const addDaysToYMD = (ymd, deltaDays) => {
  if (!ymd || typeof ymd !== "string") return "";
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return "";
  const dt = new Date(Date.UTC(y, m - 1, d) + deltaDays * 86400000);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
};

export const getSchedulePresetRange = (presetKey, baseDate = new Date()) => {
  const todayYMD = formatDateInputYMD(baseDate);
  const year = baseDate.getFullYear();
  const monthIdx = baseDate.getMonth();

  switch (presetKey) {
    case "NEXT_7_DAYS":
      return { fromDate: todayYMD, toDate: addDaysToYMD(todayYMD, 6) };
    case "NEXT_30_DAYS":
      return { fromDate: todayYMD, toDate: addDaysToYMD(todayYMD, 29) };
    case "THIS_MONTH": {
      const start = formatDateInputYMD(new Date(year, monthIdx, 1));
      const end = formatDateInputYMD(new Date(year, monthIdx + 1, 0));
      return { fromDate: start, toDate: end };
    }
    case "NEXT_MONTH": {
      const start = formatDateInputYMD(new Date(year, monthIdx + 1, 1));
      const end = formatDateInputYMD(new Date(year, monthIdx + 2, 0));
      return { fromDate: start, toDate: end };
    }
    default:
      return { fromDate: todayYMD, toDate: addDaysToYMD(todayYMD, 6) };
  }
};

export const getScheduleFilterLabels = (statusFilter) => {
  switch (String(statusFilter || "ALL").toUpperCase()) {
    case "REMAINING":
      return "Remaining Only (Pending + Upcoming)";
    case "UPCOMING":
      return "Upcoming Only (Future > Today)";
    case "PENDING":
      return "Pending Only (Due <= Today)";
    case "COMPLETED":
      return "Completed Only (OK / NG)";
    default:
      return "All Scheduled (Completed + Pending + Upcoming)";
  }
};

export const buildScheduledRangeSheetSpec = ({
  scheduleData = {},
  plantLabel = "TBM",
  departmentLabel = "All",
  lineLabel = "All",
  isUtility = false,
  isFacility = false,
} = {}) => {
  const entityLabel = isUtility ? "Plant" : isFacility ? "Area" : "Line";
  const stationLabel = isUtility ? "Equipment" : isFacility ? "Sub Area" : "Station / OP No";
  const items = Array.isArray(scheduleData.items) ? scheduleData.items : [];
  const summary = scheduleData.summary || {};

  const headers = [
    "SL No",
    "Scheduled Date",
    "Day",
    "Status",
    "Holiday",
    "Holiday Operation",
    entityLabel,
    stationLabel,
    "Card No",
    "Model",
    "Group",
    "Work Detail",
    "Cycle",
    "Action / Method",
    "Criterion / Standard",
    "Measurement Spec",
    "Actual Value",
    "Remarks",
    "Checked By",
    "Verification (TL/GL/AM)",
    "Work Hours",
    "Work Manpower",
  ];

  const rows = items.map((item, idx) => {
    const actionParts = [item.action, item.methodWssNo].filter(
      (v) => v && v !== "-" && v !== "N/A"
    );
    const uniqueActionMethod = [...new Set(actionParts)].join(" / ") || "-";

    return [
      idx + 1,
      formatYMDDisplay(item.scheduledDate),
      item.dayName || "-",
      item.status || "-",
      item.holidayDisplay || (item.isHoliday ? `Yes - ${item.holidayReason || "Holiday"}` : "No"),
      item.holidayOperation || "-",
      item.line || "-",
      item.processNo || "-",
      item.cardNo || "-",
      item.model || "-",
      item.group || "-",
      item.workDetail || "-",
      item.cycle || "-",
      uniqueActionMethod,
      item.standardValue && item.standardValue !== "-" ? item.standardValue : item.criterion || "-",
      item.measurement || "-",
      item.actualValue || "-",
      item.remarks || "-",
      item.checkedBy || "-",
      item.verification || "-",
      item.wHr || "-",
      item.workManpower || "-",
    ];
  });

  const startStr = scheduleData.startDate || "start";
  const endStr = scheduleData.endDate || "end";
  const safePlant = String(plantLabel || "TBM").replace(/[^a-zA-Z0-9_-]/g, "_");
  const fileName = `${safePlant}_Day_By_Day_Schedule_${startStr}_to_${endStr}.xlsx`;

  const metadata = {
    title: `${plantLabel || "TBM"} — Day-by-Day Inspection Schedule (${formatYMDDisplay(startStr)} to ${formatYMDDisplay(endStr)})`,
    departmentLabel,
    lineLabel,
    statusFilterLabel: getScheduleFilterLabels(scheduleData.statusFilter),
    holidaysMode: scheduleData.excludeHolidays ? "Excluded" : "Included & Flagged",
    summaryLine:
      `Total Scheduled: ${summary.totalScheduled ?? items.length}   |   ` +
      `OK: ${summary.okCount ?? 0}   |   NG: ${summary.ngCount ?? 0}   |   ` +
      `Pending: ${summary.pendingCount ?? 0}   |   Upcoming: ${summary.upcomingCount ?? 0}   |   ` +
      `Exported Rows: ${items.length}`,
  };

  return { headers, rows, items, metadata, fileName };
};

export const buildScheduledRangeWorkbook = async (options = {}, WorkbookCtor = ExcelJS.Workbook) => {
  const { headers, rows, items, metadata, fileName } = buildScheduledRangeSheetSpec(options);

  const workbook = new WorkbookCtor();
  workbook.creator = "TBM System";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Day-by-Day Schedule", {
    views: [{ state: "frozen", ySplit: 5 }],
  });

  const lastCol = headers.length;
  sheet.mergeCells(1, 1, 1, lastCol);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = metadata.title;
  titleCell.fill = FILLS.banner;
  titleCell.font = { bold: true, size: 13, color: { argb: "FFFFFFFF" } };
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  sheet.getRow(1).height = 28;

  sheet.mergeCells(2, 1, 2, lastCol);
  const metaCell = sheet.getCell(2, 1);
  metaCell.value = `Department: ${metadata.departmentLabel}   |   Filter: ${metadata.lineLabel}   |   Status: ${metadata.statusFilterLabel}   |   Holidays: ${metadata.holidaysMode}`;
  metaCell.fill = FILLS.metaLabel;
  metaCell.font = { bold: true, size: 10, color: { argb: "FF1E293B" } };
  metaCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  sheet.getRow(2).height = 20;

  sheet.mergeCells(3, 1, 3, lastCol);
  const summaryCell = sheet.getCell(3, 1);
  summaryCell.value = metadata.summaryLine;
  summaryCell.fill = FILLS.metaLabel;
  summaryCell.font = { size: 10, color: { argb: "FF334155" } };
  summaryCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  sheet.getRow(3).height = 20;

  sheet.getRow(4).height = 8;

  const headerRow = sheet.getRow(5);
  headerRow.values = headers;
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.fill = FILLS.tableHeader;
    cell.font = { bold: true, size: 10, color: { argb: "FFFFFFFF" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = THIN_BORDER;
  });

  rows.forEach((rowVals, idx) => {
    const row = sheet.addRow(rowVals);
    const sourceItem = items[idx] || {};
    const statusVal = sourceItem.status || "";
    const isHoliday = Boolean(sourceItem.isHoliday);

    row.eachCell((cell, colNum) => {
      cell.border = THIN_BORDER;
      cell.font = { size: 10, color: { argb: "FF0F172A" } };
      cell.alignment = {
        vertical: "middle",
        horizontal: colNum <= 4 || colNum === 13 ? "center" : "left",
        wrapText: true,
      };
      if (idx % 2 === 1) {
        cell.fill = FILLS.zebra;
      }

      if (colNum === 4) {
        const fillMap = {
          OK: FILLS.statusOK,
          NG: FILLS.statusNG,
          Pending: FILLS.statusPending,
          Upcoming: FILLS.statusUpcoming,
        };
        if (fillMap[statusVal]) {
          cell.fill = fillMap[statusVal];
        }
        cell.font = {
          bold: true,
          size: 10,
          color: { argb: STATUS_FONT_COLORS[statusVal] || "FF0F172A" },
        };
      }

      if (colNum === 5 && isHoliday) {
        cell.fill = FILLS.holidayYes;
        cell.font = { bold: true, size: 10, color: { argb: "FF9F1239" } };
      }
    });
  });

  const colWidths = [
    7, 14, 12, 12, 22, 18, 22, 26, 14, 14,
    10, 38, 12, 26, 26, 22, 16, 24, 18, 18, 12, 14,
  ];
  colWidths.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
  });

  sheet.autoFilter = {
    from: { row: 5, column: 1 },
    to: { row: 5, column: lastCol },
  };

  return { workbook, fileName };
};
