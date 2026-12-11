const assert = require("assert");
const fs = require("fs");
const path = require("path");

const {
  normalizeYMD,
  isItemScheduledForDate,
  ymdToParts,
  computeLivePendingData,
} = require("../util/pendingCalculator");

function makeMockCheckItemModel(items) {
  return {
    find(criteria) {
      const filtered = items.filter((it) => {
        if (it.isDeleted === true) return false;
        if (criteria.pS && criteria.pS.$regex && !criteria.pS.$regex.test(it.pS || "")) {
          return false;
        }
        if (criteria.rS && criteria.rS.$regex && !criteria.rS.$regex.test(it.rS || "")) {
          return false;
        }
        if (criteria.group && criteria.group.$regex && !criteria.group.$regex.test(it.group || "")) {
          return false;
        }
        if (criteria.processNo && criteria.processNo.$regex) {
          const re = new RegExp(criteria.processNo.$regex, criteria.processNo.$options || "");
          if (!re.test(it.processNo || "")) return false;
        }
        if (criteria.cardNo && criteria.cardNo.$regex) {
          const re = new RegExp(criteria.cardNo.$regex, criteria.cardNo.$options || "");
          if (!re.test(it.cardNo || "")) return false;
        }
        if (criteria.line) {
          if (typeof criteria.line === "string" && it.line !== criteria.line) return false;
          if (criteria.line.$regex) {
            const re = new RegExp(criteria.line.$regex, criteria.line.$options || "");
            if (!re.test(it.line || "")) return false;
          }
          if (criteria.line.$not && criteria.line.$not.$regex) {
            const re = new RegExp(criteria.line.$not.$regex, criteria.line.$not.$options || "");
            if (re.test(it.line || "")) return false;
          }
        }
        return true;
      });
      return {
        lean: async () => filtered,
      };
    },
  };
}

function makeMockDailyStatusModel(statuses) {
  return {
    find(query) {
      const idSet = new Set((query.checkItem?.$in || []).map(String));
      const resSet = new Set((query.result?.$in || []).map((r) => String(r).toUpperCase()));
      const orRegexes = (query.$or || []).map((cond) => cond.entryFor?.$regex).filter(Boolean);

      const matched = statuses.filter((st) => {
        if (!idSet.has(String(st.checkItem))) return false;
        if (!resSet.has(String(st.result || "").toUpperCase())) return false;
        if (orRegexes.length > 0 && !orRegexes.some((re) => re.test(String(st.entryFor || "")))) {
          return false;
        }
        return true;
      });

      return {
        select() {
          return {
            lean: async () => matched,
          };
        },
      };
    },
    async aggregate(pipeline) {
      const matchStage = pipeline.find((s) => s.$match)?.$match || {};
      const idSet = new Set((matchStage.checkItem?.$in || []).map(String));
      const resSet = new Set((matchStage.result?.$in || []).map((r) => String(r).toUpperCase()));
      const filtered = statuses
        .filter((st) => idSet.has(String(st.checkItem)) && resSet.has(String(st.result || "").toUpperCase()))
        .sort((a, b) => new Date(b.checkedAt || b.updatedAt || 0) - new Date(a.checkedAt || a.updatedAt || 0));

      const grouped = new Map();
      filtered.forEach((st) => {
        const key = String(st.checkItem);
        if (!grouped.has(key)) {
          grouped.set(key, { _id: st.checkItem, latestStatus: st });
        }
      });
      return [...grouped.values()];
    },
  };
}

async function runTests() {
  // 1. Date normalization checks
  assert.strictEqual(normalizeYMD("2026-12-6"), "2026-12-06");
  assert.strictEqual(normalizeYMD("6-12-2026"), "2026-12-06");
  assert.strictEqual(normalizeYMD("2026/1/5"), "2026-01-05");
  assert.strictEqual(normalizeYMD("2026-12-06T00:00:00.000Z"), "2026-12-06");
  assert.strictEqual(normalizeYMD("2026-12-06T20:00:00.000Z"), "2026-12-07"); // +05:30 IST

  // 2. Month 9 (September) is NOT treated as wildcard
  const septItem = { y: [9999], m: [9], w: [9999], d: [7], isDeleted: false };
  assert.strictEqual(isItemScheduledForDate(septItem, ymdToParts("2026-09-06")), true);
  assert.strictEqual(isItemScheduledForDate(septItem, ymdToParts("2026-11-08")), false);
  assert.strictEqual(isItemScheduledForDate(septItem, ymdToParts("2026-12-06")), false);

  // 3. Facility ground-truth test matching Monthly Performance Chart (39 pending Nov 2 - Dec 6)
  const facilityFile = path.join(__dirname, "..", "data", "facility_checkitems.json");
  const rawFacility = JSON.parse(fs.readFileSync(facilityFile, "utf8"));
  const facilityItems = rawFacility.map((it, idx) => ({
    ...it,
    _id: `fac_${idx}`,
    createdAt: new Date("2026-11-02T00:00:00.000Z"),
  }));

  const CheckItemModel = makeMockCheckItemModel(facilityItems);
  const EmptyDailyStatus = makeMockDailyStatusModel([]);

  const chartWindowResult = await computeLivePendingData({
    CheckItemModel,
    DailyStatusModel: EmptyDailyStatus,
    query: { pS: "P", fromDate: "2026-11-02", toDate: "2026-12-06" },
  });
  assert.strictEqual(chartWindowResult.totalFiltered, 39, "Nov 2 to Dec 6 Inhouse pending must equal 39");

  const dec11AllOverdue = await computeLivePendingData({
    CheckItemModel,
    DailyStatusModel: EmptyDailyStatus,
    query: { pS: "P", date: "2026-12-11" },
  });
  assert.strictEqual(dec11AllOverdue.totalFiltered, 39, "All Overdue up to 2026-12-11 must equal 39");
  assert.deepStrictEqual(dec11AllOverdue.ageSummary, {
    "1-10": 20,  // Dec 6 (5d)
    "11-20": 7,  // Nov 22 (19d: 4) + Nov 29 (12d: 3)
    "20+": 12,   // Nov 8 (33d: 2) + Nov 15 (26d: 10)
  });

  // 4. Age range filter returns exact subset while keeping ageSummary intact
  const age20Plus = await computeLivePendingData({
    CheckItemModel,
    DailyStatusModel: EmptyDailyStatus,
    query: { pS: "P", date: "2026-12-11" },
    ageRange: "20+",
  });
  assert.strictEqual(age20Plus.totalFiltered, 12);
  assert.deepStrictEqual(age20Plus.ageSummary, { "1-10": 20, "11-20": 7, "20+": 12 });

  // 5. Completing one missed date leaves older missed dates pending
  const weeklyItemIdx = facilityItems.findIndex(
    (it) => it.line === "General Facility" && it.pS === "P" && it.w.includes(9999)
  );
  assert.ok(weeklyItemIdx >= 0);
  const weeklyItemId = facilityItems[weeklyItemIdx]._id;

  const partialStatuses = [
    { checkItem: weeklyItemId, entryFor: "2026-12-6", result: "OK", checkedAt: new Date("2026-12-06T10:00:00Z") },
    { checkItem: weeklyItemId, entryFor: "2026-11-29", result: "NG", checkedAt: new Date("2026-11-29T10:00:00Z") },
    { checkItem: weeklyItemId, entryFor: "2026-11-22", result: "PENDING" },
  ];
  const afterPartialCompletion = await computeLivePendingData({
    CheckItemModel,
    DailyStatusModel: makeMockDailyStatusModel(partialStatuses),
    query: { pS: "P", date: "2026-12-11" },
  });
  // Dec 6 OK (-1) and Nov 29 NG (-1) removed; Nov 22 PENDING stays
  assert.strictEqual(afterPartialCompletion.totalFiltered, 37);

  const flatWeeklyEntries = [];
  afterPartialCompletion.pendingData.forEach((l) =>
    l.processList.forEach((p) =>
      p.processData.forEach((d) => {
        if (String(d.checkItem._id) === weeklyItemId) flatWeeklyEntries.push(d.pendingDate);
      })
    )
  );
  assert.deepStrictEqual(flatWeeklyEntries, ["2026-11-08", "2026-11-15", "2026-11-22"]);

  // 6. Special regex characters in processNo filter (Facility Sub Area names)
  const fireAlarmFiltered = await computeLivePendingData({
    CheckItemModel,
    DailyStatusModel: EmptyDailyStatus,
    query: {
      pS: "P",
      line: "Fire Alarm System (Safety devices)",
      processNo: "All Area",
      date: "2026-12-11",
    },
  });
  assert.strictEqual(fireAlarmFiltered.totalFiltered, 1);

  const commaSubAreaFiltered = await computeLivePendingData({
    CheckItemModel,
    DailyStatusModel: EmptyDailyStatus,
    query: {
      pS: "P",
      processNo: "GD Head, Crank, Block, 4C area,QC Area, Groop rooms, GD Assy, Compressor room, Test bench.",
      date: "2026-12-11",
    },
  });
  assert.strictEqual(commaSubAreaFiltered.totalFiltered, 1);

  // 7. Missing createdAt falls back to target month start; old createdAt caps at lookbackDays (90d)
  const missingCreatedAtItem = {
    _id: "no_created",
    line: "TestLine",
    processNo: "OP1",
    workDetail: "Weekly check",
    pS: "P",
    rS: "S",
    y: [9999],
    m: [9999],
    w: [9999],
    d: [7],
  };
  const oldCreatedAtItem = {
    ...missingCreatedAtItem,
    _id: "old_created",
    processNo: "OP2",
    createdAt: new Date("2023-01-01T00:00:00Z"),
  };
  const lookbackRes = await computeLivePendingData({
    CheckItemModel: makeMockCheckItemModel([missingCreatedAtItem, oldCreatedAtItem]),
    DailyStatusModel: EmptyDailyStatus,
    query: { pS: "P", date: "2026-12-11" },
  });
  // missingCreatedAtItem -> only Dec 6 (1); oldCreatedAtItem -> 90d floor (2026-09-12..2026-12-11 = 13 Sundays)
  const op1Count = lookbackRes.pendingData[0].counts["OP1"];
  const op2Count = lookbackRes.pendingData[0].counts["OP2"];
  assert.strictEqual(op1Count, 1);
  assert.strictEqual(op2Count, 13);

  // 8. Explicit group filter works
  const groupItems = [
    { ...missingCreatedAtItem, _id: "g1", group: "white", createdAt: new Date("2026-12-01T00:00:00Z") },
    { ...missingCreatedAtItem, _id: "g2", group: "yellow", createdAt: new Date("2026-12-01T00:00:00Z") },
  ];
  const whiteOnly = await computeLivePendingData({
    CheckItemModel: makeMockCheckItemModel(groupItems),
    DailyStatusModel: EmptyDailyStatus,
    query: { pS: "P", group: "white", date: "2026-12-11" },
  });
  assert.strictEqual(whiteOnly.totalFiltered, 1);
  assert.strictEqual(whiteOnly.pendingData[0].processList[0].processData[0].group, "white");

  // 9. Controller integration tests (getPendingTaskList, getPendingTasksByAge, getPendingTaskReport, generatePendingTaskList)
  const pendingDocs = [];
  const mockPendingTaskModel = {
    find(query) {
      const idSet = query.checkItem?.$in ? new Set(query.checkItem.$in.map(String)) : null;
      const res = pendingDocs.filter((d) => (!idSet || idSet.has(String(d.checkItem))));
      return { lean: async () => res };
    },
    async deleteMany(query) {
      let deletedCount = 0;
      for (let i = pendingDocs.length - 1; i >= 0; i -= 1) {
        const doc = pendingDocs[i];
        const matchResult = query.result ? doc.result === query.result : true;
        const matchNull = query.checkItem === null ? doc.checkItem === null : true;
        const matchIn = query.checkItem?.$in
          ? query.checkItem.$in.map(String).includes(String(doc.checkItem))
          : true;
        if (matchResult && matchNull && matchIn) {
          pendingDocs.splice(i, 1);
          deletedCount += 1;
        }
      }
      return { deletedCount };
    },
    async bulkWrite(ops) {
      ops.forEach((op) => {
        if (op.updateOne) {
          const cid = String(op.updateOne.filter.checkItem);
          const idx = pendingDocs.findIndex((d) => String(d.checkItem) === cid);
          const nextDoc = { ...op.updateOne.update.$set };
          if (idx >= 0) pendingDocs[idx] = nextDoc;
          else pendingDocs.push(nextDoc);
        }
      });
      return { modifiedCount: ops.length, upsertedCount: 0 };
    },
  };

  require.cache[require.resolve("../mongoSchema/chekItemModel")] = {
    id: require.resolve("../mongoSchema/chekItemModel"),
    filename: require.resolve("../mongoSchema/chekItemModel"),
    loaded: true,
    exports: CheckItemModel,
  };
  require.cache[require.resolve("../mongoSchema/dailyStatusModel")] = {
    id: require.resolve("../mongoSchema/dailyStatusModel"),
    filename: require.resolve("../mongoSchema/dailyStatusModel"),
    loaded: true,
    exports: makeMockDailyStatusModel(partialStatuses),
  };
  require.cache[require.resolve("../mongoSchema/pendingTaskModel")] = {
    id: require.resolve("../mongoSchema/pendingTaskModel"),
    filename: require.resolve("../mongoSchema/pendingTaskModel"),
    loaded: true,
    exports: mockPendingTaskModel,
  };

  const controller = require("../controller/pendingTaskController");

  const makeCall = (fn, req) =>
    new Promise((resolve, reject) => {
      const out = { statusCode: null, body: null };
      const res = {
        status(code) {
          out.statusCode = code;
          return {
            json(payload) {
              out.body = payload;
              resolve(out);
              return out;
            },
          };
        },
      };
      fn(req, res, (err) => {
        if (err) reject(err);
      });
    });

  const listOut = await makeCall(controller.getPendingTaskList, {
    query: { pS: "P", date: "2026-12-11" },
  });
  assert.strictEqual(listOut.statusCode, 200);
  assert.strictEqual(listOut.body.success, true);
  assert.strictEqual(listOut.body.totalFiltered, 37);

  const reportOut = await makeCall(controller.getPendingTaskReport, {
    query: { pS: "P", date: "2026-12-11" },
  });
  assert.strictEqual(reportOut.body.totalFiltered, 37);

  const ageOut = await makeCall(controller.getPendingTasksByAge, {
    query: { pS: "P", date: "2026-12-11", ageRange: "20 " },
  });
  assert.strictEqual(ageOut.statusCode, 200);
  assert.strictEqual(ageOut.body.ageRange, "20+");
  assert.strictEqual(ageOut.body.totalFiltered, 12);

  const genOut = await makeCall(controller.generatePendingTaskList, {
    query: { pS: "P", upToDate: "2026-12-11" },
  });
  assert.strictEqual(genOut.statusCode, 200);
  assert.strictEqual(genOut.body.count, 37);
  assert.ok(pendingDocs.length > 0);

  // 10. resolvePendingDateForCheckItem removes only the completed date, keeping other dates
  let savedPendingDoc = null;
  let deletedPendingId = null;
  const multiDateDoc = {
    _id: "pt_1",
    checkItem: weeklyItemId,
    entryDates: [
      new Date("2026-11-08T00:00:00.000Z"),
      new Date("2026-11-15T00:00:00.000Z"),
    ],
    async save() {
      savedPendingDoc = this;
    },
  };
  require.cache[require.resolve("../mongoSchema/pendingTaskModel")].exports = {
    async findOne() {
      return multiDateDoc;
    },
    async deleteOne(q) {
      deletedPendingId = q._id;
    },
  };
  require.cache[require.resolve("../mongoSchema/dailyGraphModel")] = {
    id: require.resolve("../mongoSchema/dailyGraphModel"),
    filename: require.resolve("../mongoSchema/dailyGraphModel"),
    loaded: true,
    exports: {},
  };
  require.cache[require.resolve("../mongoSchema/dailyStatusVerificationModel")] = {
    id: require.resolve("../mongoSchema/dailyStatusVerificationModel"),
    filename: require.resolve("../mongoSchema/dailyStatusVerificationModel"),
    loaded: true,
    exports: {},
  };
  require.cache[require.resolve("../mongoSchema/abnormalityModel")] = {
    id: require.resolve("../mongoSchema/abnormalityModel"),
    filename: require.resolve("../mongoSchema/abnormalityModel"),
    loaded: true,
    exports: {},
  };
  require.cache[require.resolve("../mongoSchema/cardRaisedModel")] = {
    id: require.resolve("../mongoSchema/cardRaisedModel"),
    filename: require.resolve("../mongoSchema/cardRaisedModel"),
    loaded: true,
    exports: {},
  };
  const Module = require("module");
  const origLoad = Module._load;
  Module._load = function patchedLoad(request, parent, isMain) {
    if (request === "mongoose") {
      return { Types: { ObjectId: (v) => v } };
    }
    return origLoad.apply(this, arguments);
  };
  let dailyCtrl;
  let reportsCtrl;
  try {
    dailyCtrl = require("../controller/dailyStatusController");
    require.cache[require.resolve("../mongoSchema/holidayCalendarModel")] = {
      id: require.resolve("../mongoSchema/holidayCalendarModel"),
      filename: require.resolve("../mongoSchema/holidayCalendarModel"),
      loaded: true,
      exports: {
        async find() {
          return [];
        },
      },
    };
    reportsCtrl = require("../controller/reportsController");
  } finally {
    Module._load = origLoad;
  }
  await dailyCtrl.resolvePendingDateForCheckItem(weeklyItemId, "2026-11-15");
  assert.ok(savedPendingDoc, "Should save remaining dates instead of deleting doc");
  assert.strictEqual(savedPendingDoc.entryDates.length, 1);
  assert.strictEqual(normalizeYMD(savedPendingDoc.entryDates[0]), "2026-11-08");
  assert.strictEqual(deletedPendingId, null);

  await dailyCtrl.resolvePendingDateForCheckItem(weeklyItemId, "2026-11-8");
  assert.strictEqual(deletedPendingId, "pt_1", "Should delete doc once final pending date is resolved");

  // 11. reportsController pendingForLesser30Days & pendingForGreater30Days live computation
  const lt30Out = await makeCall(reportsCtrl.pendingForLesser30Days, {
    query: { pS: "P", date: "2026-12-11" },
  });
  assert.strictEqual(lt30Out.statusCode, 200);
  assert.strictEqual(lt30Out.body.success, true);
  assert.ok(lt30Out.body.pendingTasks.every((t) => t.days <= 30));

  const gt30Out = await makeCall(reportsCtrl.pendingForGreater30Days, {
    query: { pS: "P", date: "2026-12-11" },
  });
  assert.strictEqual(gt30Out.statusCode, 200);
  assert.strictEqual(gt30Out.body.success, true);
  assert.ok(gt30Out.body.pendingTasks.every((t) => t.days >= 30));
  assert.strictEqual(gt30Out.body.pendingTasks.length, 2); // 2 items on Nov 8 (33 days old on Dec 11)

  // 12. Judgement History (getDailyStatusByCheckItem & createDailyStatus validation)
  const jCheckItems = [
    { _id: "ci_active_p", line: "General Facility", processNo: "All Area", workDetail: "Roof check", pS: "P", rS: "R", isDeleted: false },
    { _id: "ci_active_s", line: "General Facility", processNo: "All Area", workDetail: "Street light", pS: "S", rS: "S", isDeleted: false },
    { _id: "ci_deleted", line: "General Facility", processNo: "All Area", workDetail: "Old item", pS: "P", rS: "R", isDeleted: true },
  ];
  const jStatuses = [
    { _id: "ds1", checkItem: "ci_active_p", entryFor: "2026-12-6", result: "OK", pS: "P", checkedAt: new Date("2026-12-06T10:00:00Z") },
    { _id: "ds2", checkItem: "ci_active_p", entryFor: "2026-12-7", result: "not judge", pS: "P", checkedAt: new Date("2026-12-07T10:00:00Z") },
    { _id: "ds3", checkItem: "ci_active_p", entryFor: "2026-12-8", result: "PENDING", pS: "P", checkedAt: new Date("2026-12-08T10:00:00Z") },
    { _id: "ds4", checkItem: "ci_active_s", entryFor: "2026-12-10", result: "OK", pS: "S", checkedAt: new Date("2026-12-10T10:00:00Z") },
    { _id: "ds5", checkItem: "ci_deleted", entryFor: "2026-12-06", result: "OK", pS: "P", checkedAt: new Date("2026-12-06T10:00:00Z") },
  ];

  // Clear cached controller so it loads with new mocks
  delete require.cache[require.resolve("../controller/dailyStatusController")];
  require.cache[require.resolve("../mongoSchema/chekItemModel")].exports = {
    find(criteria) {
      const matched = jCheckItems.filter((it) => {
        if (it.isDeleted === true) return false;
        if (criteria.pS?.$regex && !criteria.pS.$regex.test(it.pS || "")) return false;
        if (criteria.line && typeof criteria.line === "string" && it.line !== criteria.line) return false;
        return true;
      });
      return {
        select() {
          return { lean: async () => matched };
        },
      };
    },
    findOne(criteria) {
      const found =
        jCheckItems.find((it) => it._id === criteria._id && it.isDeleted !== true) || null;
      return {
        select() {
          return { lean: async () => found };
        },
        then(resolve, reject) {
          return Promise.resolve(found).then(resolve, reject);
        },
      };
    },
  };
  require.cache[require.resolve("../mongoSchema/dailyStatusModel")].exports = {
    _matchDocs(filter) {
      return jStatuses.filter((doc) => {
        if (filter.checkItem) {
          if (filter.checkItem.$in) {
            if (!filter.checkItem.$in.includes(doc.checkItem)) return false;
          } else if (doc.checkItem !== filter.checkItem) {
            return false;
          }
        }
        if (filter.result?.$in && !filter.result.$in.includes(doc.result)) return false;
        if (filter.result?.$regex && !filter.result.$regex.test(doc.result || "")) return false;
        if (filter.entryFor?.$in && !filter.entryFor.$in.includes(doc.entryFor)) return false;
        return true;
      });
    },
    find(filter) {
      const matched = this._matchDocs(filter);
      return {
        sort() {
          return {
            skip(s) {
              return {
                limit(l) {
                  return { lean: async () => matched.slice(s, s + l) };
                },
              };
            },
          };
        },
      };
    },
    async countDocuments(filter) {
      return this._matchDocs(filter).length;
    },
  };

  let dailyCtrl2;
  const origLoad2 = Module._load;
  Module._load = function patchedLoad2(request) {
    if (request === "mongoose") return { Types: { ObjectId: (v) => v } };
    return origLoad2.apply(this, arguments);
  };
  try {
    dailyCtrl2 = require("../controller/dailyStatusController");
  } finally {
    Module._load = origLoad2;
  }

  // (a) Missing/undefined/deleted checkItem in card mode must return 0 logs (never dump all DB)
  const missingCiOut = await makeCall(dailyCtrl2.getDailyStatusByCheckItem, {
    query: { checkItem: "undefined", byData: "no" },
  });
  assert.strictEqual(missingCiOut.body.dailyStatusAll.length, 0);

  const deletedCiOut = await makeCall(dailyCtrl2.getDailyStatusByCheckItem, {
    query: { checkItem: "ci_deleted", byData: "no" },
  });
  assert.strictEqual(deletedCiOut.body.dailyStatusAll.length, 0);

  // (b) Card mode excludes 'not judge' and 'PENDING'
  const cardHistoryOut = await makeCall(dailyCtrl2.getDailyStatusByCheckItem, {
    query: { checkItem: "ci_active_p", byData: "no" },
  });
  assert.strictEqual(cardHistoryOut.body.dailyStatusAll.length, 1);
  assert.strictEqual(cardHistoryOut.body.dailyStatusAll[0]._id, "ds1");

  // (c) Global mode filters by pS and excludes deleted & non-judged rows
  const globalPOut = await makeCall(dailyCtrl2.getDailyStatusByCheckItem, {
    query: { byData: "yes", pS: "P" },
  });
  assert.strictEqual(globalPOut.body.dailyStatusAll.length, 1);
  assert.strictEqual(globalPOut.body.dailyStatusAll[0]._id, "ds1");
  assert.strictEqual(globalPOut.body.dailyStatusAll[0].checkItemInfo.workDetail, "Roof check");

  // (d) Date filter handles unpadded entryFor ('2026-12-6') when queried as '2026-12-06'
  const dateMatchOut = await makeCall(dailyCtrl2.getDailyStatusByCheckItem, {
    query: { byData: "yes", pS: "P", date: "2026-12-06" },
  });
  assert.strictEqual(dateMatchOut.body.dailyStatusAll.length, 1);
  const dateEmptyOut = await makeCall(dailyCtrl2.getDailyStatusByCheckItem, {
    query: { byData: "yes", pS: "P", date: "2026-12-11" },
  });
  assert.strictEqual(dateEmptyOut.body.dailyStatusAll.length, 0);

  // (e) createDailyStatus rejects non-judgement results ('not judge', 'PENDING')
  let rejectedErr = null;
  await new Promise((resolve) => {
    dailyCtrl2.createDailyStatus(
      { body: { checkItem: "ci_active_p", result: "not judge", entryFor: "2026-12-11" } },
      {},
      (err) => {
        rejectedErr = err;
        resolve();
      }
    );
  });
  assert.ok(rejectedErr && rejectedErr.statusCode === 400);

  console.log("All pendingCalculator, controller, dailyStatus & reports tests passed!");
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
