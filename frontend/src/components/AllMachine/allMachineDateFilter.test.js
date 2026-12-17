import {
  buildDatePartsRange,
  filterMachineDataByDateRange,
  filterProcessDataByDateRange,
  getOrderedDateRangeYMD,
  getTbmWeekOfMonth,
  isCardScheduledForDateParts,
  isCardVisibleInDateRange,
  parseYMDToDateParts,
} from "./allMachineDateFilter";

describe("allMachineDateFilter", () => {
  test("parses YYYY-MM-DD as pure calendar dates without timezone shift or invalid dates", () => {
    expect(parseYMDToDateParts("2026-12-14")).toEqual({ year: 2026, month: 12, day: 14 });
    expect(parseYMDToDateParts("2026-02-29")).toBeNull(); // 2026 is not leap year
    expect(parseYMDToDateParts("2024-02-29")).toEqual({ year: 2024, month: 2, day: 29 });
    expect(parseYMDToDateParts("0002-12-14")).toBeNull(); // partial year while typing
  });

  test("computes TBM week of month consistently (Math.floor(day / 7.1) + 1)", () => {
    expect(getTbmWeekOfMonth(1)).toBe(1);
    expect(getTbmWeekOfMonth(7)).toBe(1);
    expect(getTbmWeekOfMonth(14)).toBe(2);
    expect(getTbmWeekOfMonth(15)).toBe(3);
    expect(getTbmWeekOfMonth(21)).toBe(3);
    expect(getTbmWeekOfMonth(22)).toBe(4);
    expect(getTbmWeekOfMonth(28)).toBe(4);
    expect(getTbmWeekOfMonth(29)).toBe(5);
    expect(getTbmWeekOfMonth(31)).toBe(5);
  });

  test("matches single-day range accurately (previously failed in IST due to UTC midnight parse)", () => {
    const dailyCard = { id: "c1", y: [9999], m: [9999], w: [9999], d: [9999] };
    // 2026-12-14 is Monday, TBM week 2
    const mondayWeek2Card = { id: "c2", y: [9999], m: [9999], w: [2], d: [1] };
    const mondayWeek3Card = { id: "c3", y: [9999], m: [9999], w: [3], d: [1] };

    expect(isCardVisibleInDateRange(dailyCard, "2026-12-14", "2026-12-14")).toBe(true);
    expect(isCardVisibleInDateRange(mondayWeek2Card, "2026-12-14", "2026-12-14")).toBe(true);
    expect(isCardVisibleInDateRange(mondayWeek3Card, "2026-12-14", "2026-12-14")).toBe(false);
  });

  test("handles Sunday explicitly (both d:[7] and d:[0]) while excluding daily 9999 on Sunday", () => {
    // 2026-12-13 is Sunday, week 2
    const dailyCard = { id: "daily", y: [9999], m: [9999], w: [9999], d: [9999] };
    const sunday7Card = { id: "sun7", y: [9999], m: [9999], w: [9999], d: [7] };
    const sunday0Card = { id: "sun0", y: [9999], m: [9999], w: [2], d: [0] };

    expect(isCardVisibleInDateRange(dailyCard, "2026-12-13", "2026-12-13")).toBe(false);
    expect(isCardVisibleInDateRange(sunday7Card, "2026-12-13", "2026-12-13")).toBe(true);
    expect(isCardVisibleInDateRange(sunday0Card, "2026-12-13", "2026-12-13")).toBe(true);
  });

  test("handles legacy wildcards (99 for month, 9 for week/day), string numbers, and distant years", () => {
    const legacyCard = { id: "leg", y: ["9999"], m: ["99"], w: ["9"], d: ["5"] }; // Friday
    const distantCard = { id: "fut", y: [2032], m: [5], w: [2], d: [9999] };
    const emptyArrCard = { id: "emp", y: [9999], m: [9999], w: [9999], d: [] };
    const emptyStrCard = { id: "empStr", y: [9999], m: [9999], w: [9999], d: [""] };

    // 2026-12-18 is Friday
    expect(isCardVisibleInDateRange(legacyCard, "2026-12-18", "2026-12-18")).toBe(true);
    // 2032-05-11 is Tuesday, TBM week 2 (beyond currentYear +/- 2)
    expect(isCardVisibleInDateRange(distantCard, "2032-05-11", "2032-05-11")).toBe(true);
    expect(isCardVisibleInDateRange(emptyArrCard, "2026-12-14", "2026-12-20")).toBe(false);
    // Empty string inside d array must not coerce to 0 (Sunday)
    expect(isCardVisibleInDateRange(emptyStrCard, "2026-12-13", "2026-12-13")).toBe(false);
  });

  test("handles reversed start/end dates cleanly", () => {
    const parts = buildDatePartsRange("2026-12-18", "2026-12-14");
    expect(parts).toHaveLength(5);
    expect(getOrderedDateRangeYMD("2026-12-18", "2026-12-14")).toEqual({
      startYMD: "2026-12-14",
      endYMD: "2026-12-18",
    });
  });

  test("filterMachineDataByDateRange preserves already-filtered baseData lines and updates counts", () => {
    // baseData already filtered by line ("Block")
    const baseData = {
      success: true,
      machineData: [
        {
          line: "Block",
          counts: { OP10: 2, OP20: 1 },
          processList: [
            {
              processNo: "OP10",
              processData: [
                { id: "match", y: [9999], m: [9999], w: [2], d: [1] }, // Mon Dec 14
                { id: "skip", y: [9999], m: [9999], w: [3], d: [1] }, // Mon Dec 21
              ],
            },
            {
              processNo: "OP20",
              processData: [{ id: "skip2", y: [9999], m: [1], w: [1], d: [1] }], // Jan
            },
          ],
        },
      ],
    };

    const result = filterMachineDataByDateRange(baseData, {
      enabled: true,
      applied: true,
      startDate: "2026-12-14",
      endDate: "2026-12-14",
    });

    expect(result.machineData).toHaveLength(1);
    expect(result.machineData[0].line).toBe("Block");
    expect(result.machineData[0].processList).toHaveLength(1);
    expect(result.machineData[0].processList[0].processNo).toBe("OP10");
    expect(result.machineData[0].processList[0].processData.map((c) => c.id)).toEqual(["match"]);
    expect(result.machineData[0].counts).toEqual({ OP10: 1 });
  });

  test("filterProcessDataByDateRange returns original list when dateParts range is empty", () => {
    const list = [{ id: "x", y: [9999], m: [9999], w: [9999], d: [1] }];
    expect(filterProcessDataByDateRange(list, "", "")).toBe(list);
    expect(isCardScheduledForDateParts(null, { year: 2026, month: 12, dayOfWeek: 1, weekNo: 2 })).toBe(false);
  });
});
