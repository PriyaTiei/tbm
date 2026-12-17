/**
 * Date-range schedule matching and filtering helpers for the All CheckItems page.
 * Matches TBM calendar rules:
 * - Date strings ("YYYY-MM-DD") are parsed as pure calendar dates (no UTC midnight shift).
 * - Week of month uses `Math.floor(day / 7.1) + 1` (same as Home, Pending Items, and Reports).
 * - Sunday maps both 0 and 7 explicitly; wildcard 9999/9 daily items skip Sunday unless 0 or 7 is set.
 * - Legacy wildcards 99 (month) and 9 (week/day) are honored alongside 9999.
 */

const MIN_YEAR = 1900;
const MAX_YEAR = 2100;

export const parseYMDToDateParts = (ymdStr) => {
  if (!ymdStr || typeof ymdStr !== "string") return null;
  const match = ymdStr.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < MIN_YEAR || year > MAX_YEAR || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
};

export const getTbmWeekOfMonth = (dayOfMonth) => Math.floor(dayOfMonth / 7.1) + 1;

export const buildDatePartsRange = (startYMD, endYMD) => {
  const startParts = parseYMDToDateParts(startYMD);
  const endParts = parseYMDToDateParts(endYMD);
  if (!startParts || !endParts) return [];

  let startMs = Date.UTC(startParts.year, startParts.month - 1, startParts.day);
  let endMs = Date.UTC(endParts.year, endParts.month - 1, endParts.day);
  if (startMs > endMs) {
    [startMs, endMs] = [endMs, startMs];
  }

  const dates = [];
  for (let curMs = startMs; curMs <= endMs; curMs += 86400000) {
    const dt = new Date(curMs);
    const day = dt.getUTCDate();
    dates.push({
      year: dt.getUTCFullYear(),
      month: dt.getUTCMonth() + 1,
      day,
      dayOfWeek: dt.getUTCDay(),
      weekNo: getTbmWeekOfMonth(day),
    });
  }
  return dates;
};

const toNumericArray = (arr) => {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((v) => v !== null && v !== undefined && String(v).trim() !== "")
    .map(Number)
    .filter((n) => Number.isFinite(n));
};

export const isCardScheduledForDateParts = (cardData, dateParts) => {
  if (!cardData || !dateParts) return false;

  const years = toNumericArray(cardData.y);
  const months = toNumericArray(cardData.m);
  const weeks = toNumericArray(cardData.w);
  const days = toNumericArray(cardData.d);

  if (years.length === 0 || months.length === 0 || weeks.length === 0 || days.length === 0) {
    return false;
  }

  const { year, month, dayOfWeek, weekNo } = dateParts;

  if (!years.includes(9999) && !years.includes(year)) return false;
  if (!months.includes(9999) && !months.includes(99) && !months.includes(month)) return false;
  if (!weeks.includes(9999) && !weeks.includes(9) && !weeks.includes(weekNo)) return false;

  // Daily/wildcard (9999/9) items do not run on Sundays unless Sunday (0 or 7) is explicitly set.
  if (dayOfWeek === 0) {
    return days.includes(7) || days.includes(0);
  }

  return days.includes(9999) || days.includes(9) || days.includes(dayOfWeek);
};

export const isCardVisibleInDateRange = (cardData, startYMD, endYMD, precomputedDateParts = null) => {
  const datePartsList = precomputedDateParts || buildDatePartsRange(startYMD, endYMD);
  if (datePartsList.length === 0) return true;
  return datePartsList.some((dp) => isCardScheduledForDateParts(cardData, dp));
};

export const filterProcessDataByDateRange = (processData, startYMD, endYMD, precomputedDateParts = null) => {
  if (!Array.isArray(processData)) return processData;
  const datePartsList = precomputedDateParts || buildDatePartsRange(startYMD, endYMD);
  if (datePartsList.length === 0) return processData;

  return processData.filter((cardData) =>
    isCardVisibleInDateRange(cardData, startYMD, endYMD, datePartsList)
  );
};

export const filterMachineDataByDateRange = (baseData, dateRangeFilter) => {
  if (
    !baseData ||
    !baseData.success ||
    !Array.isArray(baseData.machineData) ||
    !dateRangeFilter?.enabled ||
    !dateRangeFilter?.applied ||
    !dateRangeFilter?.startDate ||
    !dateRangeFilter?.endDate
  ) {
    return baseData;
  }

  const datePartsList = buildDatePartsRange(dateRangeFilter.startDate, dateRangeFilter.endDate);
  if (datePartsList.length === 0) {
    return baseData;
  }

  const filteredMachineData = baseData.machineData
    .map((item) => {
      if (!Array.isArray(item.processList)) return item;

      const filteredProcessList = item.processList
        .map((processItem) => ({
          ...processItem,
          processData: filterProcessDataByDateRange(
            processItem.processData,
            dateRangeFilter.startDate,
            dateRangeFilter.endDate,
            datePartsList
          ),
        }))
        .filter((processItem) => Array.isArray(processItem.processData) && processItem.processData.length > 0);

      const newCounts = {};
      filteredProcessList.forEach((processItem) => {
        newCounts[processItem.processNo] = processItem.processData.length;
      });

      return {
        ...item,
        processList: filteredProcessList,
        counts: newCounts,
      };
    })
    .filter((item) => Array.isArray(item.processList) && item.processList.length > 0);

  return {
    ...baseData,
    machineData: filteredMachineData,
  };
};

export const getOrderedDateRangeYMD = (startYMD, endYMD) => {
  const s = parseYMDToDateParts(startYMD);
  const e = parseYMDToDateParts(endYMD);
  if (!s || !e) return { startYMD, endYMD };
  const sKey = `${String(s.year).padStart(4, "0")}-${String(s.month).padStart(2, "0")}-${String(s.day).padStart(2, "0")}`;
  const eKey = `${String(e.year).padStart(4, "0")}-${String(e.month).padStart(2, "0")}-${String(e.day).padStart(2, "0")}`;
  return sKey <= eKey ? { startYMD: sKey, endYMD: eKey } : { startYMD: eKey, endYMD: sKey };
};

export const formatYMDDisplay = (ymdStr) => {
  const parts = parseYMDToDateParts(ymdStr);
  if (!parts) return ymdStr || "";
  return new Date(parts.year, parts.month - 1, parts.day).toLocaleDateString();
};
