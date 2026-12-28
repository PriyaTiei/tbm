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
  require.cache[require.resolve("../mongoSchema/userModel")] = {
    id: require.resolve("../mongoSchema/userModel"),
    filename: require.resolve("../mongoSchema/userModel"),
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

  // 13. Monthly Performance Chart (reportTBMStatus / buildTbmStatusReport) & Sunday d=9999 rules
  const matchFilterDoc = (doc, crit = {}) => {
    for (const [k, v] of Object.entries(crit)) {
      if (k === "$or") {
        if (!v.some((sub) => matchFilterDoc(doc, sub))) return false;
      } else if (k === "isDeleted") {
        if (v && typeof v === "object" && v.$exists === false) {
          if (Object.prototype.hasOwnProperty.call(doc, "isDeleted")) return false;
        } else if (doc.isDeleted !== v) {
          return false;
        }
      } else if (v && typeof v === "object" && !Array.isArray(v)) {
        const docVal = doc[k];
        if (v.$in) {
          const arrVal = Array.isArray(docVal) ? docVal : [docVal];
          const inUpper = v.$in.map((x) => (typeof x === "string" ? x : x));
          if (!arrVal.some((dv) => inUpper.includes(dv))) return false;
        }
        if (v.$regex) {
          const re = v.$regex instanceof RegExp ? v.$regex : new RegExp(v.$regex, v.$options || "");
          if (!re.test(String(docVal || ""))) return false;
        }
        if (v.$not && v.$not.$regex) {
          const re = v.$not.$regex instanceof RegExp ? v.$not.$regex : new RegExp(v.$not.$regex, v.$not.$options || "");
          if (re.test(String(docVal || ""))) return false;
        }
      } else if (doc[k] !== v) {
        return false;
      }
    }
    return true;
  };

  const chartCheckItems = [
    {
      _id: "c_daily_s",
      line: "LineA",
      processNo: "OP10",
      workDetail: "Daily inspection",
      pS: "S",
      rS: "S",
      y: [9999],
      m: [9999],
      w: [9999],
      d: [9999],
      isDeleted: false,
      createdAt: new Date("2026-12-01T00:00:00Z"),
    },
    {
      _id: "c_daily_s_2",
      line: "LineA",
      processNo: "OP20",
      workDetail: "Daily inspection 2",
      pS: "S",
      rS: "S",
      y: [9999],
      m: [9999],
      w: [9999],
      d: [9999],
      isDeleted: false,
      createdAt: new Date("2026-12-01T00:00:00Z"),
    },
    {
      _id: "c_sun_s",
      line: "LineA",
      processNo: "OP30",
      workDetail: "Explicit Sunday check",
      pS: "S",
      rS: "S",
      y: [9999],
      m: [9999],
      w: [9999],
      d: [7],
      isDeleted: false,
      createdAt: new Date("2026-12-01T00:00:00Z"),
    },
  ];

  // Ensure computeLivePendingData also skips d:[9999] on Sunday while keeping d:[7]
  const liveDailyPendingDec = await computeLivePendingData({
    CheckItemModel: makeMockCheckItemModel(chartCheckItems),
    DailyStatusModel: EmptyDailyStatus,
    query: { pS: "S", fromDate: "2026-12-06", toDate: "2026-12-07" },
  });
  // Dec 6 (Sunday): only c_sun_s (1 item). Dec 7 (Monday): c_daily_s + c_daily_s_2 (2 items). Total = 3.
  assert.strictEqual(liveDailyPendingDec.totalFiltered, 3);

  const chartStatuses = [
    // Unpadded Dec 7 OK (c_daily_s) + duplicate format DD-MM-YYYY for same item (must deduplicate to 1 OK)
    { _id: "cs1", checkItem: "c_daily_s", entryFor: "2026-12-7", result: "OK", pS: "S" },
    { _id: "cs2", checkItem: "c_daily_s", entryFor: "07-12-2026", result: "ok", pS: "s" },
    // Unpadded Dec 8 NG
    { _id: "cs3", checkItem: "c_daily_s_2", entryFor: "2026-12-8", result: "NG", pS: "S" },
    // DMY Dec 9 OK
    { _id: "cs4", checkItem: "c_daily_s", entryFor: "09-12-2026", result: "OK", pS: "S" },
    // Non-judged statuses on Dec 11 must NOT count as completed
    { _id: "cs5", checkItem: "c_daily_s", entryFor: "2026-12-11", result: "not judge", pS: "S" },
    { _id: "cs6", checkItem: "c_daily_s_2", entryFor: "2026-12-11", result: "PENDING", pS: "S" },
  ];

  const chartHolidays = [
    // IST midnight for Dec 10 (2026-12-09T18:30:00Z -> 2026-12-10 IST)
    { date: new Date("2026-12-09T18:30:00.000Z"), deleted: false },
    // Soft-deleted holiday on Dec 11 must be ignored
    { date: new Date("2026-12-11T00:00:00.000Z"), deleted: true },
  ];

  const makeReportCheckItemModel = (items) => ({
    async aggregate(pipeline) {
      const matchStage = pipeline.find((s) => s.$match)?.$match || {};
      const matched = items.filter((it) => matchFilterDoc(it, matchStage));
      const grouped = new Map();
      matched.forEach((it) => {
        if (!grouped.has(it.line)) grouped.set(it.line, []);
        grouped.get(it.line).push(it.processNo);
      });
      return [...grouped.entries()].map(([line, processList]) => ({
        _id: { line },
        processList,
      }));
    },
  });

  const makeReportDailyStatusModel = (statuses, items) => ({
    async aggregate(pipeline) {
      let rows = statuses.map((st) => ({ ...st }));
      const itemMap = new Map(items.map((it) => [String(it._id), it]));

      for (const stage of pipeline) {
        if (stage.$match) {
          rows = rows.filter((r) => {
            if (r.checkItemData) {
              const flattened = { ...r };
              Object.keys(stage.$match).forEach((k) => {
                if (k.startsWith("checkItemData.")) {
                  flattened[k] = r.checkItemData[k.slice("checkItemData.".length)];
                }
              });
              return matchFilterDoc(flattened, stage.$match);
            }
            return matchFilterDoc(r, stage.$match);
          });
        } else if (stage.$lookup) {
          rows = rows.map((r) => ({
            ...r,
            checkItemData: itemMap.has(String(r.checkItem)) ? [itemMap.get(String(r.checkItem))] : [],
          }));
        } else if (stage.$unwind) {
          const next = [];
          rows.forEach((r) => {
            (r.checkItemData || []).forEach((ci) => next.push({ ...r, checkItemData: ci }));
          });
          rows = next;
        } else if (stage.$group) {
          const grouped = new Map();
          rows.forEach((r) => {
            const eFor = r.entryFor;
            const line = r.checkItemData?.line;
            const key = `${eFor}|${line}`;
            if (!grouped.has(key)) {
              grouped.set(key, { _id: { entryFor: eFor, line }, itemSet: new Set() });
            }
            grouped.get(key).itemSet.add(r.checkItem);
          });
          rows = [...grouped.values()].map((g) => ({
            _id: g._id,
            items: [...g.itemSet],
          }));
        }
      }
      return rows;
    },
  });

  delete require.cache[require.resolve("../util/apiFeatureHead")];
  delete require.cache[require.resolve("../controller/reportsController")];
  require.cache[require.resolve("../mongoSchema/chekItemModel")].exports = makeReportCheckItemModel(chartCheckItems);
  require.cache[require.resolve("../mongoSchema/dailyStatusModel")].exports = makeReportDailyStatusModel(chartStatuses, chartCheckItems);
  require.cache[require.resolve("../mongoSchema/holidayCalendarModel")].exports = {
    async find(query) {
      return chartHolidays.filter((h) => {
        if (query.deleted?.$ne === true && h.deleted === true) return false;
        if (query.date?.$gte && h.date < query.date.$gte) return false;
        if (query.date?.$lte && h.date > query.date.$lte) return false;
        return true;
      });
    },
  };

  let reportsCtrl2;
  const origLoad3 = Module._load;
  Module._load = function patchedLoad3(request) {
    if (request === "mongoose") return { Types: { ObjectId: (v) => v } };
    return origLoad3.apply(this, arguments);
  };
  try {
    reportsCtrl2 = require("../controller/reportsController");
  } finally {
    Module._load = origLoad3;
  }

  const decReport = await reportsCtrl2.buildTbmStatusReport({
    month: 12,
    year: 2026,
    pS: "S",
    asOfDate: "2026-12-11",
  });
  assert.strictEqual(decReport.data.length, 28); // Dec 7 .. Jan 3
  const byDate = new Map(decReport.data.map((d) => [d.entryFor, d]));

  // Dec 7: 2 scheduled, 1 OK (deduped across unpadded + DMY), 1 pending
  assert.strictEqual(byDate.get("2026-12-07").okCount, 1);
  assert.strictEqual(byDate.get("2026-12-07").pendingCount, 1);
  // Dec 8: 2 scheduled, 1 NG, 1 pending
  assert.strictEqual(byDate.get("2026-12-08").ngCount, 1);
  assert.strictEqual(byDate.get("2026-12-08").pendingCount, 1);
  // Dec 9: 2 scheduled, 1 OK (DMY), 1 pending
  assert.strictEqual(byDate.get("2026-12-09").okCount, 1);
  assert.strictEqual(byDate.get("2026-12-09").pendingCount, 1);
  // Dec 10: Active holiday (IST normalized) -> holiday: true, and scheduled items still count as pending (2)
  assert.strictEqual(byDate.get("2026-12-10").holiday, true);
  assert.strictEqual(byDate.get("2026-12-10").pendingCount, 2);
  // Dec 11: Deleted holiday ignored, non-judged statuses ignored -> 2 pending, cumPendingCount = 7
  assert.strictEqual(byDate.get("2026-12-11").holiday, false);
  assert.strictEqual(byDate.get("2026-12-11").okCount, 0);
  assert.strictEqual(byDate.get("2026-12-11").ngCount, 0);
  assert.strictEqual(byDate.get("2026-12-11").pendingCount, 2);
  assert.strictEqual(byDate.get("2026-12-11").cumPendingCount, 7);
  // Future dates Dec 12..Jan 3: pendingCount = 0 and cumPendingCount stays capped at 7
  assert.strictEqual(byDate.get("2026-12-12").pendingCount, 0);
  assert.strictEqual(byDate.get("2026-12-13").totalItemCount, 1); // Only explicit d:[7], d:[9999] skipped on Sunday
  assert.strictEqual(byDate.get("2026-12-13").pendingCount, 0);
  assert.strictEqual(byDate.get("2026-12-20").totalItemCount, 1);
  assert.strictEqual(byDate.get("2027-01-03").pendingCount, 0);
  assert.strictEqual(byDate.get("2027-01-03").cumPendingCount, 7);

  // Facility ground truth: explicit d:[7] Sunday items still give 39 on Nov 2..Dec 6 chart
  delete require.cache[require.resolve("../controller/reportsController")];
  require.cache[require.resolve("../mongoSchema/chekItemModel")].exports = makeReportCheckItemModel(facilityItems);
  require.cache[require.resolve("../mongoSchema/dailyStatusModel")].exports = makeReportDailyStatusModel([], facilityItems);
  require.cache[require.resolve("../mongoSchema/holidayCalendarModel")].exports = {
    async find() {
      return [];
    },
  };
  let reportsCtrlFacility;
  const origLoad4 = Module._load;
  Module._load = function patchedLoad4(request) {
    if (request === "mongoose") return { Types: { ObjectId: (v) => v } };
    return origLoad4.apply(this, arguments);
  };
  try {
    reportsCtrlFacility = require("../controller/reportsController");
  } finally {
    Module._load = origLoad4;
  }

  const novFacilityReport = await reportsCtrlFacility.buildTbmStatusReport({
    month: 11,
    year: 2026,
    pS: "P",
    asOfDate: "2026-12-11",
  });
  const totalNovFacilityPending = novFacilityReport.data.reduce((s, d) => s + d.pendingCount, 0);
  assert.strictEqual(totalNovFacilityPending, 39, "Facility Nov chart total pending must equal 39");

  const apiRes = await makeCall(reportsCtrlFacility.reportTBMStatus, {
    body: { month: 11, year: 2026, pS: "P" },
  });
  assert.strictEqual(apiRes.statusCode, 200);
  assert.strictEqual(apiRes.body.success, true);

  // 14. TBM Dashboard (getTbmOverallStatus) plant/page-specific lines
  const overallCheckItems = [
    ...facilityItems,
    // Already in facilityItems: "DC Prod, Block line, Kaizen" contains "block"!
  ];
  const makeOverallCheckItemModel = (items) => ({
    find(query) {
      const filtered = items.filter((it) => {
        if (it.isDeleted === true) return false;
        if (query.pS?.$regex && !query.pS.$regex.test(it.pS || "")) return false;
        return true;
      });
      return {
        select: async () => filtered,
      };
    },
  });
  const makeOverallDailyStatusModel = (statuses) => ({
    find(query) {
      const matched = statuses.filter((st) => {
        if (query.pS?.$regex && !query.pS.$regex.test(st.pS || "")) return false;
        if (query.result?.$in && !query.result.$in.includes(st.result)) return false;
        return true;
      });
      return {
        select: async () => matched,
      };
    },
  });

  delete require.cache[require.resolve("../controller/reportsController")];
  require.cache[require.resolve("../mongoSchema/chekItemModel")].exports = makeOverallCheckItemModel(overallCheckItems);
  require.cache[require.resolve("../mongoSchema/dailyStatusModel")].exports = makeOverallDailyStatusModel([]);
  let reportsCtrlOverall;
  const origLoad5 = Module._load;
  Module._load = function patchedLoad5(request) {
    if (request === "mongoose") return { Types: { ObjectId: (v) => v } };
    return origLoad5.apply(this, arguments);
  };
  try {
    reportsCtrlOverall = require("../controller/reportsController");
  } finally {
    Module._load = origLoad5;
  }

  // (a) FACILITY page: no BLOCK/CRANK/HEAD rows; "DC Prod, Block line, Kaizen" stays intact
  const facDashboardRes = await makeCall(reportsCtrlOverall.getTbmOverallStatus, {
    query: { fromDate: "2026-12-11", toDate: "2026-12-11", pS: "P", plant: "FACILITY" },
  });
  assert.strictEqual(facDashboardRes.statusCode, 200);
  assert.strictEqual(facDashboardRes.body.plant, "FACILITY");
  assert.strictEqual(facDashboardRes.body.departmentName, "Inhouse");
  const facLineNames = facDashboardRes.body.lines.map((l) => l.line);
  assert.ok(!facLineNames.includes("BLOCK"), "Facility must not show BLOCK");
  assert.ok(!facLineNames.includes("CRANK"), "Facility must not show CRANK");
  assert.ok(!facLineNames.includes("HEAD"), "Facility must not show HEAD");
  assert.ok(
    facLineNames.includes("DC PROD, BLOCK LINE, KAIZEN"),
    "Facility area with 'Block' in name must keep its own area name"
  );

  // (b) UTILITY page: shows only Utility plants (7 default plants + DB lines), no BLOCK/CRANK/HEAD
  const utilItems = [
    { _id: "u1", line: "Engine", processNo: "DG 2000 Kva", pS: "P", y: [9999], m: [9999], w: [9999], d: [5] },
    { _id: "u2", line: "Common", processNo: "Air Blower", pS: "P", y: [9999], m: [9999], w: [9999], d: [5] },
  ];
  delete require.cache[require.resolve("../controller/reportsController")];
  require.cache[require.resolve("../mongoSchema/chekItemModel")].exports = makeOverallCheckItemModel(utilItems);
  let reportsCtrlUtil;
  const origLoad6 = Module._load;
  Module._load = function patchedLoad6(request) {
    if (request === "mongoose") return { Types: { ObjectId: (v) => v } };
    return origLoad6.apply(this, arguments);
  };
  try {
    reportsCtrlUtil = require("../controller/reportsController");
  } finally {
    Module._load = origLoad6;
  }

  const utilDashboardRes = await makeCall(reportsCtrlUtil.getTbmOverallStatus, {
    query: { fromDate: "2026-12-11", toDate: "2026-12-11", pS: "P", plant: "UTILITY", asOfDate: "2026-12-11" },
  });
  assert.strictEqual(utilDashboardRes.statusCode, 200);
  assert.strictEqual(utilDashboardRes.body.plant, "UTILITY");
  assert.strictEqual(utilDashboardRes.body.departmentName, "Inhouse");
  const utilLineNames = utilDashboardRes.body.lines.map((l) => l.line);
  assert.deepStrictEqual(utilLineNames, [
    "66KV SUB STATION",
    "ENGINE",
    "COMMON",
    "GD",
    "QC",
    "TNGA",
    "TNGA/DC",
  ]);
  assert.strictEqual(utilDashboardRes.body.lines.find((l) => l.line === "ENGINE").todaysPlan, 1);

  // (c) PRODUCTION page (TNGA/GD): keeps BLOCK, CRANK, HEAD + Assembly lines
  const prodItems = [
    { _id: "p1", line: "GD Block Line", processNo: "OP10", pS: "P", y: [9999], m: [9999], w: [9999], d: [5] },
    { _id: "p2", line: "Assembly", processNo: "ST1", pS: "P", y: [9999], m: [9999], w: [9999], d: [5] },
  ];
  delete require.cache[require.resolve("../controller/reportsController")];
  require.cache[require.resolve("../mongoSchema/chekItemModel")].exports = makeOverallCheckItemModel(prodItems);
  let reportsCtrlProd;
  const origLoad7 = Module._load;
  Module._load = function patchedLoad7(request) {
    if (request === "mongoose") return { Types: { ObjectId: (v) => v } };
    return origLoad7.apply(this, arguments);
  };
  try {
    reportsCtrlProd = require("../controller/reportsController");
  } finally {
    Module._load = origLoad7;
  }

  const prodDashboardRes = await makeCall(reportsCtrlProd.getTbmOverallStatus, {
    query: { fromDate: "2026-12-11", toDate: "2026-12-11", pS: "P", plant: "GD" },
  });
  assert.strictEqual(prodDashboardRes.statusCode, 200);
  assert.strictEqual(prodDashboardRes.body.plant, "GD");
  assert.strictEqual(prodDashboardRes.body.departmentName, "Maintenance (TBM)");
  assert.deepStrictEqual(
    prodDashboardRes.body.lines.map((l) => l.line),
    ["BLOCK", "CRANK", "HEAD", "ASSEMBLY"]
  );

  // 15. TBM Dashboard date-filter alignment: Today's Target stays Today; Filtered Status/Pending follows From..To + Holidays
  const rangeItems = [
    { _id: "r1", line: "Block Line", processNo: "OP1", pS: "P", y: [9999], m: [9999], w: [9999], d: [9999] },
    { _id: "r2", line: "Block Line", processNo: "OP2", pS: "P", y: [9999], m: [9999], w: [9999], d: [9999] },
  ];
  const rangeStatuses = [
    // Completed 1 check on Dec 8, and 1 check on Today (Dec 11)
    { _id: "rs1", checkItem: "r1", entryFor: "2026-12-8", result: "OK", pS: "P" },
    { _id: "rs2", checkItem: "r1", entryFor: "2026-12-11", result: "OK", pS: "P" },
  ];
  const rangeHolidays = [
    // Dec 10 is an active holiday; Dec 9 deleted holiday ignored
    { date: new Date("2026-12-10T00:00:00.000Z"), deleted: false },
    { date: new Date("2026-12-09T00:00:00.000Z"), deleted: true },
  ];

  delete require.cache[require.resolve("../controller/reportsController")];
  require.cache[require.resolve("../mongoSchema/chekItemModel")].exports = makeOverallCheckItemModel(rangeItems);
  require.cache[require.resolve("../mongoSchema/dailyStatusModel")].exports = {
    find(query) {
      const orRegexes = (query.$or || []).map((c) => c.entryFor?.$regex).filter(Boolean);
      const matched = rangeStatuses.filter((st) => {
        if (query.pS?.$regex && !query.pS.$regex.test(st.pS || "")) return false;
        if (query.result?.$in && !query.result.$in.includes(st.result)) return false;
        if (orRegexes.length > 0 && !orRegexes.some((re) => re.test(String(st.entryFor || "")))) {
          return false;
        }
        return true;
      });
      return { select: async () => matched };
    },
  };
  require.cache[require.resolve("../mongoSchema/holidayCalendarModel")].exports = {
    async find(query) {
      return rangeHolidays.filter((h) => {
        if (query.deleted?.$ne === true && h.deleted === true) return false;
        if (query.date?.$gte && h.date < query.date.$gte) return false;
        if (query.date?.$lte && h.date > query.date.$lte) return false;
        return true;
      });
    },
  };

  let reportsCtrlRange;
  const origLoad8 = Module._load;
  Module._load = function patchedLoad8(request) {
    if (request === "mongoose") return { Types: { ObjectId: (v) => v } };
    return origLoad8.apply(this, arguments);
  };
  try {
    reportsCtrlRange = require("../controller/reportsController");
  } finally {
    Module._load = origLoad8;
  }

  // (a) Selected "Today" (2026-12-11 .. 2026-12-11): Pending must be ONLY today's (2 - 1 = 1), NOT Dec 1..11
  const todayOnlyRes = await reportsCtrlRange.buildTbmOverallStatus({
    fromDate: "2026-12-11",
    toDate: "2026-12-11",
    pS: "P",
    plant: "GD",
    asOfDate: "2026-12-11",
  });
  const blockTodayOnly = todayOnlyRes.lines.find((l) => l.line === "BLOCK");
  assert.strictEqual(todayOnlyRes.todayDate, "2026-12-11");
  assert.strictEqual(blockTodayOnly.todaysPlan, 2);
  assert.strictEqual(blockTodayOnly.todaysActual, 1);
  assert.strictEqual(blockTodayOnly.cumPlanAod, 2);
  assert.strictEqual(blockTodayOnly.cumActualAod, 1);
  assert.strictEqual(blockTodayOnly.cumPendingAod, 1);

  // (b) Selected "This Month" (2026-12-01 .. 2026-12-11):
  // Dec 1..11 = 11 days - Dec 6 (Sun) = 10 Mon-Sat days (holiday Dec 10 included) * 2 = 20 plan; 2 actual (Dec 8, Dec 11) -> 18 pending.
  // Today's Target stays Today (2 plan, 1 actual)!
  const monthToDateRes = await reportsCtrlRange.buildTbmOverallStatus({
    fromDate: "2026-12-01",
    toDate: "2026-12-11",
    pS: "P",
    plant: "GD",
    asOfDate: "2026-12-11",
  });
  const blockMtd = monthToDateRes.lines.find((l) => l.line === "BLOCK");
  assert.strictEqual(blockMtd.todaysPlan, 2);
  assert.strictEqual(blockMtd.todaysActual, 1);
  assert.strictEqual(blockMtd.cumPlanAod, 20);
  assert.strictEqual(blockMtd.cumActualAod, 2);
  assert.strictEqual(blockMtd.cumPendingAod, 18);

  // (c) Selected past range (2026-12-07 .. 2026-12-10) on Dec 11:
  // Today's Target still shows Dec 11 (2 plan, 1 actual); Filtered range shows Dec 7..10 (holiday Dec 10 included) = 8 plan - 1 actual = 7 pending!
  const pastRangeRes = await reportsCtrlRange.buildTbmOverallStatus({
    fromDate: "2026-12-07",
    toDate: "2026-12-10",
    pS: "P",
    plant: "GD",
    asOfDate: "2026-12-11",
  });
  const blockPastRange = pastRangeRes.lines.find((l) => l.line === "BLOCK");
  assert.strictEqual(blockPastRange.todaysPlan, 2);
  assert.strictEqual(blockPastRange.todaysActual, 1);
  assert.strictEqual(blockPastRange.cumPlanAod, 8);
  assert.strictEqual(blockPastRange.cumActualAod, 1);
  assert.strictEqual(blockPastRange.cumPendingAod, 7);

  // (d) Range extending into future (2026-12-11 .. 2026-12-15 on asOfDate 2026-12-11):
  // Future days Dec 12..15 must NOT count toward Pending (Pending remains Dec 11 only = 1)
  const futureMixRes = await reportsCtrlRange.buildTbmOverallStatus({
    fromDate: "2026-12-11",
    toDate: "2026-12-15",
    pS: "P",
    plant: "GD",
    asOfDate: "2026-12-11",
    includeDetails: true,
  });
  const blockFutureMix = futureMixRes.lines.find((l) => l.line === "BLOCK");
  assert.strictEqual(blockFutureMix.cumPendingAod, 1);
  assert.strictEqual(futureMixRes.pendingDetails.length, 1);
  assert.strictEqual(futureMixRes.pendingDetails[0].pendingDate, "2026-12-11");

  // 16. TBM Dashboard includeDetails: check-item & station breakdown reconciles 1-to-1 with Pending counts
  assert.strictEqual(todayOnlyRes.pendingDetails, undefined, "Default call stays lightweight without pendingDetails");

  const detailItems = [
    {
      _id: "r1",
      line: "Block Line",
      rS: "133",
      group: "A",
      processNo: "OP1",
      cardNo: "C-01",
      workDetail: "Check oil level",
      action: "Top up oil",
      criterion: "Full mark",
      cycle: "Daily",
      m_spec: [{ m_lable: "Temp", m_unit: "C", m_criteria: "<60" }],
      pS: "P",
      y: [9999],
      m: [9999],
      w: [9999],
      d: [9999],
    },
    {
      _id: "r2",
      line: "Block Line",
      rS: "133",
      group: "B",
      processNo: "OP2",
      cardNo: "C-02",
      workDetail: "Inspect belt tension",
      action: "Adjust belt",
      criterion: "Tight",
      cycle: "Daily",
      m_spec: [],
      pS: "P",
      y: [9999],
      m: [9999],
      w: [9999],
      d: [9999],
    },
  ];
  delete require.cache[require.resolve("../controller/reportsController")];
  require.cache[require.resolve("../mongoSchema/chekItemModel")].exports = makeOverallCheckItemModel(detailItems);
  let reportsCtrlDetails;
  const origLoad9 = Module._load;
  Module._load = function patchedLoad9(request) {
    if (request === "mongoose") return { Types: { ObjectId: (v) => v } };
    return origLoad9.apply(this, arguments);
  };
  try {
    reportsCtrlDetails = require("../controller/reportsController");
  } finally {
    Module._load = origLoad9;
  }

  const todayDetailsRes = await reportsCtrlDetails.buildTbmOverallStatus({
    fromDate: "2026-12-11",
    toDate: "2026-12-11",
    pS: "P",
    plant: "GD",
    asOfDate: "2026-12-11",
    includeDetails: true,
  });
  assert.strictEqual(todayDetailsRes.total.cumPendingAod, 1);
  assert.strictEqual(todayDetailsRes.pendingDetails.length, 1);
  assert.strictEqual(todayDetailsRes.pendingDetails[0].checkItemId, "r2");
  assert.strictEqual(todayDetailsRes.pendingDetails[0].dashboardLine, "BLOCK");
  assert.strictEqual(todayDetailsRes.pendingDetails[0].processNo, "OP2");
  assert.strictEqual(todayDetailsRes.pendingDetails[0].daysOld, 0);
  assert.strictEqual(todayDetailsRes.pendingStationSummary.length, 1);
  assert.strictEqual(todayDetailsRes.pendingStationSummary[0].pendingCount, 1);
  assert.strictEqual(todayDetailsRes.pendingStationSummary[0].latestPendingDate, "2026-12-11");

  const mtdDetailsRes = await reportsCtrlDetails.buildTbmOverallStatus({
    fromDate: "2026-12-01",
    toDate: "2026-12-11",
    pS: "P",
    plant: "GD",
    asOfDate: "2026-12-11",
    includeDetails: true,
  });
  assert.strictEqual(mtdDetailsRes.total.cumPendingAod, 18);
  assert.strictEqual(mtdDetailsRes.pendingDetails.length, 18);
  assert.strictEqual(mtdDetailsRes.pendingStationSummary.length, 2);
  const op1Station = mtdDetailsRes.pendingStationSummary.find((s) => s.processNo === "OP1");
  const op2Station = mtdDetailsRes.pendingStationSummary.find((s) => s.processNo === "OP2");
  assert.strictEqual(op1Station.pendingCount, 8);
  const op1Detail = mtdDetailsRes.pendingDetails.find((d) => d.processNo === "OP1");
  assert.strictEqual(op1Detail.measurement, "Temp(C)");
  assert.strictEqual(op1Detail.standardValue, "Full mark");
  assert.strictEqual(op1Detail.workDetail, "Check oil level");
  assert.strictEqual(op2Station.pendingCount, 10);
  assert.strictEqual(op2Station.maxDaysOld, 10);
  assert.strictEqual(op1Station.pendingDates.includes("2026-12-06"), false);
  assert.strictEqual(op1Station.pendingDates.includes("2026-12-10"), true);

  // Verify controller HTTP handler parses req.query.includeDetails="true"
  const httpDetailsRes = await makeCall(reportsCtrlDetails.getTbmOverallStatus, {
    query: {
      fromDate: "2026-12-01",
      toDate: "2026-12-11",
      pS: "P",
      plant: "GD",
      includeDetails: "true",
    },
  });
  assert.strictEqual(httpDetailsRes.statusCode, 200);
  assert.strictEqual(Array.isArray(httpDetailsRes.body.pendingDetails), true);
  assert.strictEqual(Array.isArray(httpDetailsRes.body.pendingStationSummary), true);

  // 17. headCheckListController uploadImage / saveData / insertData validation & image array normalization
  const headDocs = [
    { _id: "item1", line: "General Facility", processNo: "All Area", cycle: "1/1W", images: [] },
  ];
  let createdHeadDoc = null;
  let lastUpdatedHeadArgs = null;

  delete require.cache[require.resolve("../controller/headCheckListController")];
  require.cache[require.resolve("../mongoSchema/chekItemModel")].exports = {
    async findById(id) {
      return headDocs.find((d) => d._id === id) || null;
    },
    async findByIdAndUpdate(id, update) {
      lastUpdatedHeadArgs = { id, update };
      const idx = headDocs.findIndex((d) => d._id === id);
      if (idx === -1) return null;
      headDocs[idx] = { ...headDocs[idx], ...update };
      return headDocs[idx];
    },
    async create(doc) {
      createdHeadDoc = doc;
      return doc;
    },
  };
  const cardRaisedId = require.resolve("../mongoSchema/cardRaisedModel");
  require.cache[cardRaisedId] = { id: cardRaisedId, filename: cardRaisedId, loaded: true, exports: {} };

  let headCtrl;
  const origLoad10 = Module._load;
  Module._load = function patchedLoad10(request) {
    if (request === "jsonwebtoken") return { verify: () => ({ id: "1" }) };
    if (request === "mongoose") return { Types: { ObjectId: (v) => v } };
    return origLoad10.apply(this, arguments);
  };
  try {
    headCtrl = require("../controller/headCheckListController");
  } finally {
    Module._load = origLoad10;
  }

  // (a) uploadImage rejects missing file with 400
  const missingFileRes = await makeCall(headCtrl.uploadImage, { body: { _id: "item1" } });
  assert.strictEqual(missingFileRes.statusCode, 400);
  assert.strictEqual(missingFileRes.body.success, false);

  // (b) uploadImage succeeds without _id (SmileCardAdd flow)
  const addUploadRes = await makeCall(headCtrl.uploadImage, {
    body: {},
    file: { filename: "170000-tiei.jpg", originalname: "TIEI LOGO-1.jpg" },
  });
  assert.strictEqual(addUploadRes.statusCode, 200);
  assert.strictEqual(addUploadRes.body.file.filename, "170000-tiei.jpg");

  // (c) uploadImage updates existing checkitem when _id is provided (SmileCardModify flow)
  const modUploadRes = await makeCall(headCtrl.uploadImage, {
    body: { _id: "item1" },
    file: { filename: "170001-tiei.jpg", originalname: "TIEI LOGO-1.jpg" },
  });
  assert.strictEqual(modUploadRes.statusCode, 200);
  assert.deepStrictEqual(headDocs[0].images, ["170001-tiei.jpg"]);

  // (d) uploadImage returns 404 for unknown _id
  const unknownUploadRes = await makeCall(headCtrl.uploadImage, {
    body: { _id: "nonexistent" },
    file: { filename: "170002-tiei.jpg", originalname: "TIEI LOGO-1.jpg" },
  });
  assert.strictEqual(unknownUploadRes.statusCode, 404);

  // (e) saveData normalizes empty schedule strings cleanly (no NaN) and preserves images array
  const saveRes = await makeCall(headCtrl.saveData, {
    body: {
      _id: "item1",
      action: "Inspect",
      criterion: "No leakage",
      cycle: "1/1W",
      line: "General Facility",
      processNo: "All Area",
      pS: "P",
      rS: "R",
      d: "",
      w: "9999",
      m: "9999",
      y: "9999",
      images: "170001-tiei.jpg",
      m_spec: JSON.stringify([{ m_lable: "Temp", m_unit: "C", m_criteria: "<50" }]),
    },
  });
  assert.strictEqual(saveRes.statusCode, 200);
  assert.deepStrictEqual(lastUpdatedHeadArgs.update.d, [9999]);
  assert.deepStrictEqual(lastUpdatedHeadArgs.update.images, ["170001-tiei.jpg"]);
  assert.strictEqual(lastUpdatedHeadArgs.update.m_spec.length, 1);

  // (f) insertData converts empty images string to [] instead of [""]
  const insertRes = await makeCall(headCtrl.insertData, {
    body: {
      action: "Inspect",
      criterion: "No leakage",
      cycle: "1/1W",
      line: "General Facility",
      processNo: "All Area",
      pS: "P",
      rS: "R",
      d: "7",
      w: "9999",
      m: "9999",
      y: "9999",
      images: "",
      m_spec: "[]",
    },
  });
  assert.strictEqual(insertRes.statusCode, 200);
  assert.deepStrictEqual(createdHeadDoc.d, [7]);
  assert.deepStrictEqual(createdHeadDoc.images, []);

  // (g) removeImage clears stored images on existing checkitem & unlinks disk file
  const fsMod = require("fs");
  const pathMod = require("path");
  const testUploadDir = pathMod.resolve(pathMod.join(__dirname, "../public/images"));
  fsMod.mkdirSync(testUploadDir, { recursive: true });
  const tempFilePath = pathMod.join(testUploadDir, "170001-tiei.jpg");
  fsMod.writeFileSync(tempFilePath, "fake-image-bytes");

  const removeModRes = await makeCall(headCtrl.removeImage, {
    body: { _id: "item1", filename: "170001-tiei.jpg" },
  });
  assert.strictEqual(removeModRes.statusCode, 200);
  assert.deepStrictEqual(headDocs[0].images, []);
  assert.strictEqual(fsMod.existsSync(tempFilePath), false);

  // (h) removeImage works without _id (SmileCardAdd cleanup) and returns 404 for unknown _id
  const tempAddFile = pathMod.join(testUploadDir, "170000-tiei.jpg");
  fsMod.writeFileSync(tempAddFile, "fake-image-bytes");
  const removeAddRes = await makeCall(headCtrl.removeImage, {
    body: { filename: "170000-tiei.jpg" },
  });
  assert.strictEqual(removeAddRes.statusCode, 200);
  assert.strictEqual(fsMod.existsSync(tempAddFile), false);

  const removeMissingRes = await makeCall(headCtrl.removeImage, {
    body: { _id: "nonexistent", filename: "x.jpg" },
  });
  assert.strictEqual(removeMissingRes.statusCode, 404);

  // 18. Judgement History date-range filter & unlimited streaming CSV export
  const { EventEmitter } = require("events");
  const csvCheckItems = [
    {
      _id: "c_csv_1",
      line: "General Facility",
      processNo: "All Area",
      cardNo: "CARD-1",
      workDetail: 'Inspect "valve", line 1\nfloor',
      pS: "P",
      rS: "R",
      isDeleted: false,
    },
  ];
  const csvStatuses = [];
  for (let idx = 0; idx < 650; idx += 1) {
    const day = (idx % 12) + 1; // Dec 1..12, 2026
    const isNg = idx % 10 === 0;
    csvStatuses.push({
      _id: `csv_${idx}`,
      checkItem: "c_csv_1",
      entryFor: `2026-12-${day}`,
      checkedAt: new Date(`2026-12-${String(day).padStart(2, "0")}T04:30:00Z`), // 10:00 IST
      result: isNg ? "NG" : "OK",
      value: isNg ? "Leak" : "OK",
      remarks: idx === 0 ? 'Loose "cap", check' : "Good",
      checkedBy: "UserA",
      tl: isNg,
      tlComment: isNg ? "Fix soon" : "",
      gl: false,
      glComment: "",
      am: false,
      amComment: "",
    });
  }
  csvStatuses.push({
    _id: "csv_oct",
    checkItem: "c_csv_1",
    entryFor: "2026-10-05",
    checkedAt: new Date("2026-10-05T05:00:00Z"),
    result: "NG",
    value: "Old",
    remarks: "Oct issue",
    checkedBy: "UserB",
    tl: true,
    gl: true,
    am: true,
  });

  delete require.cache[require.resolve("../controller/dailyStatusController")];
  require.cache[require.resolve("../mongoSchema/chekItemModel")].exports = {
    find() {
      return {
        select() {
          return { lean: async () => csvCheckItems };
        },
      };
    },
  };
  require.cache[require.resolve("../mongoSchema/dailyStatusModel")].exports = {
    _matchDocs(filter) {
      return csvStatuses.filter((doc) => {
        if (filter.result?.$in && !filter.result.$in.includes(doc.result)) return false;
        if (filter.entryFor?.$in && !filter.entryFor.$in.includes(doc.entryFor)) return false;
        if (filter.$or) {
          const orPass = filter.$or.some((cond) => {
            if (cond.tl === true) return doc.tl === true;
            if (cond.gl === true) return doc.gl === true;
            if (cond.am === true) return doc.am === true;
            if (cond.entryFor?.$regex) return cond.entryFor.$regex.test(doc.entryFor);
            return false;
          });
          if (!orPass) return false;
        }
        return true;
      });
    },
    find(filter) {
      const matched = this._matchDocs(filter);
      return {
        select() {
          return {
            sort() {
              return {
                lean() {
                  return {
                    cursor() {
                      return {
                        async *[Symbol.asyncIterator]() {
                          for (const doc of matched) yield doc;
                        },
                        async close() {},
                      };
                    },
                  };
                },
              };
            },
          };
        },
        sort() {
          return {
            skip(s) {
              return {
                limit(l) {
                  return { lean: async () => matched.slice(s, s + l) };
                },
              };
            },
            lean: async () => matched,
          };
        },
      };
    },
    async countDocuments(filter) {
      return this._matchDocs(filter).length;
    },
  };

  let dailyCtrlCsv;
  const origLoad11 = Module._load;
  Module._load = function patchedLoad11(request) {
    if (request === "mongoose") return { Types: { ObjectId: (v) => v } };
    return origLoad11.apply(this, arguments);
  };
  try {
    dailyCtrlCsv = require("../controller/dailyStatusController");
  } finally {
    Module._load = origLoad11;
  }

  const runStreamCall = (fn, query) =>
    new Promise((resolve, reject) => {
      const req = new EventEmitter();
      req.query = query;
      let output = "";
      const headers = {};
      const res = {
        writableEnded: false,
        setHeader(k, v) {
          headers[k.toLowerCase()] = v;
        },
        write(chunk) {
          output += chunk;
          return true;
        },
        end() {
          res.writableEnded = true;
          resolve({ headers, output });
        },
        status(code) {
          return {
            json(body) {
              resolve({ statusCode: code, body, headers, output });
            },
          };
        },
      };
      fn(req, res, (err) => (err ? reject(err) : null));
    });

  // (a) Full CSV export streams all 651 rows (>500 limit) with BOM and proper CSV escaping
  const allCsvRes = await runStreamCall(dailyCtrlCsv.exportCompletedTasksCsv, {
    byData: "yes",
    pS: "P",
  });
  assert.ok(allCsvRes.output.startsWith("\uFEFF"), "Must include UTF-8 BOM for Excel");
  const allLines = allCsvRes.output.replace(/^\uFEFF/, "").trim().split(/\r\n/);
  assert.strictEqual(allLines.length, 652); // 1 header + 651 data rows
  assert.ok(allLines[0].includes("TL Verified") && allLines[0].includes("TL Comment"));
  assert.ok(allLines[0].includes("GL Verified") && allLines[0].includes("AM Verified"));
  assert.ok(allLines[1].includes('"Inspect ""valve"", line 1 floor"'), "Escapes quotes, commas, newlines");
  assert.ok(allLines[1].includes('"Loose ""cap"", check"'));

  // (b) Range + result + verification filter on CSV export
  const filteredCsvRes = await runStreamCall(dailyCtrlCsv.exportCompletedTasksCsv, {
    byData: "yes",
    pS: "P",
    fromDate: "2026-12-01",
    toDate: "2026-12-05",
    result: "NG",
    verification: "VERIFIED",
  });
  const filteredLines = filteredCsvRes.output.replace(/^\uFEFF/, "").trim().split(/\r\n/);
  assert.ok(filteredCsvRes.headers["content-disposition"].includes("Completed_Tasks_2026-12-01_to_2026-12-05.csv"));
  assert.strictEqual(filteredLines.length > 1 && filteredLines.length < 652, true);
  assert.ok(filteredLines.slice(1).every((line) => line.includes(",NG,") && line.includes("2026-12-0")));

  // (c) Wide date range (>45 days) in getDailyStatusByCheckItem accurately counts & includes Oct item
  const wideRangeOut = await makeCall(dailyCtrlCsv.getDailyStatusByCheckItem, {
    query: { byData: "yes", pS: "P", fromDate: "2026-10-01", toDate: "2026-12-12", limit: "100" },
  });
  assert.strictEqual(wideRangeOut.body.total, 651);
  assert.strictEqual(wideRangeOut.body.dailyStatusAll.length, 100);

  // 19. AM Role & Sequential Verification Flow (GL -> AM, TL removed)
  const createdUsers = [];
  const userModelId = require.resolve("../mongoSchema/userModel");
  require.cache[userModelId] = {
    id: userModelId,
    filename: userModelId,
    loaded: true,
    exports: {
      async create(doc) {
        createdUsers.push(doc);
        return doc;
      },
      findOne(query) {
        return {
          select() {
            const match = createdUsers.find((u) =>
              (query.$or || []).some((cond) =>
                (cond.name && cond.name === u.name) ||
                (cond.email && cond.email === u.email)
              )
            );
            return match
              ? {
                  ...match,
                  comparePassword: async (pw) => pw === match.password,
                  getJsonWebToken: async () => "mock_jwt_token",
                }
              : null;
          },
        };
      },
    },
  };
  delete require.cache[require.resolve("../controller/userController")];
  let userCtrl;
  const origLoad12 = Module._load;
  Module._load = function patchedLoad12(request) {
    if (request === "jsonwebtoken") return { sign: () => "tok", verify: () => ({ id: "1" }) };
    if (request === "mongoose") return { Types: { ObjectId: (v) => v } };
    return origLoad12.apply(this, arguments);
  };
  try {
    userCtrl = require("../controller/userController");
  } finally {
    Module._load = origLoad12;
  }

  const amCreateRes = await makeCall(userCtrl.createUser, {
    body: {
      name: "Rajbabu m",
      password: "secret",
      confirmPassword: "secret",
      role: "am",
      email: "RAJBABU@tiei.toyota-industries.com",
    },
  });
  assert.strictEqual(amCreateRes.statusCode, 201);
  assert.strictEqual(createdUsers[0].role, "am");
  assert.strictEqual(createdUsers[0].level, 40);
  assert.strictEqual(createdUsers[0].email, "rajbabu@tiei.toyota-industries.com");

  const emailLoginRes = await new Promise((resolve, reject) => {
    const req = { body: { name: "RAJBABU@tiei.toyota-industries.com", password: "secret" } };
    const res = {
      status(code) {
        return {
          cookie() {
            return {
              json(body) {
                resolve({ statusCode: code, body });
              },
            };
          },
          json(body) {
            resolve({ statusCode: code, body });
          },
        };
      },
    };
    userCtrl.login(req, res, (err) => (err ? reject(err) : null));
  });
  assert.strictEqual(emailLoginRes.statusCode, 200);
  assert.strictEqual(emailLoginRes.body.user.role, "am");

  // TL role creation is supported on utility (level 20)
  const tlCreateRes = await makeCall(userCtrl.createUser, {
    body: {
      name: "utility_tl",
      password: "secret",
      confirmPassword: "secret",
      role: "tl",
    },
  });
  assert.strictEqual(tlCreateRes.statusCode, 201);
  assert.strictEqual(createdUsers[1].role, "tl");
  assert.strictEqual(createdUsers[1].level, 20);

  // Stateful mock DB for sequential verification (TL -> GL -> AM)
  const seqItems = [
    { _id: "ci_seq", line: "UTILITY", processNo: "OP1", pS: "P", d: [9999], w: [9999], m: [9999], y: [9999], tlVerify: true, glVerify: true, amVerify: true },
    { _id: "ci_am_only", line: "UTILITY", processNo: "OP2", pS: "P", d: [9999], w: [9999], m: [9999], y: [9999], tlVerify: false, glVerify: false, amVerify: true },
    { _id: "ci_ng", line: "UTILITY", processNo: "OP3", pS: "P", d: [9999], w: [9999], m: [9999], y: [9999], tlVerify: false, glVerify: false, amVerify: false },
  ];
  const seqDailyStatuses = [
    { _id: "ds_1", checkItem: "ci_seq", entryFor: "2026-12-17", result: "OK", pS: "P", tl: false, gl: false, am: false, tlBy: null, glBy: null, amBy: null, tlAt: null, glAt: null, amAt: null },
    { _id: "ds_2", checkItem: "ci_am_only", entryFor: "2026-12-17", result: "OK", pS: "P", tl: false, gl: false, am: false, tlBy: null, glBy: null, amBy: null, tlAt: null, glAt: null, amAt: null },
    { _id: "ds_3", checkItem: "ci_ng", entryFor: "2026-12-17", result: "NG", pS: "P", tl: false, gl: false, am: false, tlBy: null, glBy: null, amBy: null, tlAt: null, glAt: null, amAt: null },
  ];
  let seqVerifications = [
    { _id: "dsv_1", dailyStatusItemId: "ds_1", checkItem: "ci_seq", entryFor: "2026-12-17", result: "OK", pS: "P", tlVerify: true, glVerify: true, amVerify: true },
    { _id: "dsv_2", dailyStatusItemId: "ds_2", checkItem: "ci_am_only", entryFor: "2026-12-17", result: "OK", pS: "P", tlVerify: false, glVerify: false, amVerify: true },
    { _id: "dsv_3", dailyStatusItemId: "ds_3", checkItem: "ci_ng", entryFor: "2026-12-17", result: "NG", pS: "P", tlVerify: false, glVerify: false, amVerify: false },
  ];

  require.cache[require.resolve("../mongoSchema/chekItemModel")].exports = {
    find() {
      const chain = {
        select: () => ({ lean: async () => seqItems }),
        find: () => chain,
        skip: () => chain,
        limit: () => chain,
        then: (resolve, reject) => Promise.resolve(seqItems).then(resolve, reject),
      };
      return chain;
    },
    aggregate: async () => seqItems,
    findOne: async ({ _id }) => seqItems.find((c) => c._id === _id) || null,
  };
  require.cache[require.resolve("../mongoSchema/dailyStatusModel")].exports = {
    async updateMany(query, update) {
      const idSet = new Set((query._id?.$in || []).map(String));
      seqDailyStatuses.forEach((ds) => {
        if (idSet.has(String(ds._id))) Object.assign(ds, update.$set);
      });
      return { modifiedCount: idSet.size };
    },
    find(query) {
      const idSet = new Set((query._id?.$in || []).map(String));
      const matched = seqDailyStatuses.filter((ds) => idSet.has(String(ds._id)));
      return {
        select: () => ({ lean: async () => matched }),
        then: (resolve, reject) => Promise.resolve(matched).then(resolve, reject),
      };
    },
    async findOneAndUpdate(query, update) {
      const ds = seqDailyStatuses.find((d) => String(d._id) === String(query._id));
      if (!ds) return null;
      Object.assign(ds, update.$set);
      return ds;
    },
  };
  const dsvModelId = require.resolve("../mongoSchema/dailyStatusVerificationModel");
  require.cache[dsvModelId] = {
    id: dsvModelId,
    filename: dsvModelId,
    loaded: true,
    exports: {
      find(query) {
        const idSet = new Set((query._id?.$in || []).map(String));
        const matched = seqVerifications
          .filter((v) => idSet.has(String(v._id)))
          .map((v) => ({
            ...v,
            checkItem: seqItems.find((c) => c._id === v.checkItem) || null,
          }));
        return {
          populate: async () => matched,
        };
      },
      async deleteMany(query) {
        const idSet = new Set((query._id?.$in || []).map(String));
        seqVerifications = seqVerifications.filter((v) => !idSet.has(String(v._id)));
      },
      async aggregate(pipeline) {
        const pS = pipeline[0]?.$match?.pS;
        return seqVerifications
          .filter((v) => !pS || v.pS === pS)
          .map((v) => ({
            ...v,
            item: seqItems.filter((c) => c._id === v.checkItem),
            dailystatus: seqDailyStatuses.find((d) => d._id === v.dailyStatusItemId),
          }));
      },
    },
  };
  const abModelId = require.resolve("../mongoSchema/abnormalityModel");
  require.cache[abModelId] = {
    id: abModelId,
    filename: abModelId,
    loaded: true,
    exports: { find: async () => [] },
  };
  require.cache[require.resolve("../mongoSchema/cardRaisedModel")].exports = {
    find: async () => [],
  };

  delete require.cache[require.resolve("../controller/dailyStatusController")];
  delete require.cache[require.resolve("../controller/reportsController")];
  let seqDailyCtrl;
  let seqReportsCtrl;
  const origLoad13 = Module._load;
  Module._load = function patchedLoad13(request) {
    if (request === "mongoose") return { Types: { ObjectId: (v) => v } };
    return origLoad13.apply(this, arguments);
  };
  try {
    seqDailyCtrl = require("../controller/dailyStatusController");
    seqReportsCtrl = require("../controller/reportsController");
  } finally {
    Module._load = origLoad13;
  }

  // Initial queue state: TL sees dsv_1 + dsv_3 (NG); GL sees nothing (waiting on TL); AM sees ONLY dsv_2 (amVerify-only)
  let tlQ = await makeCall(seqReportsCtrl.tlVerifyItems, { query: { ps: "P" } });
  let glQ = await makeCall(seqReportsCtrl.glVerifyItems, { query: { ps: "P" } });
  let amQ = await makeCall(seqReportsCtrl.amVerifyItems, { query: { ps: "P" } });
  assert.deepStrictEqual(tlQ.body.tlList.map((x) => x._id).sort(), ["dsv_1", "dsv_3"]);
  assert.strictEqual(glQ.body.glList.length, 0);
  assert.deepStrictEqual(amQ.body.amList.map((x) => x._id), ["dsv_2"]);

  // AM approves dsv_2 (only AM was required -> deleted from queue immediately)
  await makeCall(seqDailyCtrl.updateAmConfirm, { body: { ids: ["dsv_2"], user: "am_user" } });
  assert.strictEqual(seqDailyStatuses.find((d) => d._id === "ds_2").am, true);
  assert.strictEqual(seqVerifications.some((v) => v._id === "dsv_2"), false);

  // TL approves dsv_1 & dsv_3 -> stays in queue for GL, AM still cannot see until GL approves
  await makeCall(seqDailyCtrl.updateTlConfirm, { body: { ids: ["dsv_1", "dsv_3"], user: "tl_user" } });
  assert.strictEqual(seqVerifications.length, 2);
  tlQ = await makeCall(seqReportsCtrl.tlVerifyItems, { query: { ps: "P" } });
  glQ = await makeCall(seqReportsCtrl.glVerifyItems, { query: { ps: "P" } });
  amQ = await makeCall(seqReportsCtrl.amVerifyItems, { query: { ps: "P" } });
  assert.strictEqual(tlQ.body.tlList.length, 0);
  assert.deepStrictEqual(glQ.body.glList.map((x) => x._id).sort(), ["dsv_1", "dsv_3"]);
  assert.strictEqual(amQ.body.amList.length, 0);

  // GL approves dsv_1 & dsv_3 -> stays in queue for AM, now AM sees both!
  await makeCall(seqDailyCtrl.updateGlConfirm, { body: { ids: ["dsv_1", "dsv_3"], user: "gl_user" } });
  assert.strictEqual(seqVerifications.length, 2);
  glQ = await makeCall(seqReportsCtrl.glVerifyItems, { query: { ps: "P" } });
  amQ = await makeCall(seqReportsCtrl.amVerifyItems, { query: { ps: "P" } });
  assert.strictEqual(glQ.body.glList.length, 0);
  assert.deepStrictEqual(amQ.body.amList.map((x) => x._id).sort(), ["dsv_1", "dsv_3"]);

  // AM confirms dsv_1 & comments dsv_3 -> queue completely cleared!
  await makeCall(seqDailyCtrl.updateAmConfirm, { body: { ids: ["dsv_1"], user: "am_user" } });
  await makeCall(seqDailyCtrl.updateAmComment, { body: { ids: ["dsv_3"], user: "am_user", comment: "Verified NG" } });
  assert.strictEqual(seqVerifications.length, 0);
  assert.strictEqual(seqDailyStatuses.find((d) => d._id === "ds_1").am, true);
  assert.strictEqual(seqDailyStatuses.find((d) => d._id === "ds_3").amComment, "Verified NG");

  // changeVerified supports role=tl and role=am, and rejects unknown role
  const toggleTlRes = await makeCall(seqDailyCtrl.changeVerified, {
    query: { id: "ds_1", role: "tl", status: "false" },
  });
  assert.strictEqual(toggleTlRes.statusCode, 201);
  assert.strictEqual(seqDailyStatuses.find((d) => d._id === "ds_1").tl, false);

  const toggleAmRes = await makeCall(seqDailyCtrl.changeVerified, {
    query: { id: "ds_1", role: "am", status: "false" },
  });
  assert.strictEqual(toggleAmRes.statusCode, 201);
  assert.strictEqual(seqDailyStatuses.find((d) => d._id === "ds_1").am, false);

  let badRoleErr = null;
  try {
    await makeCall(seqDailyCtrl.changeVerified, {
      query: { id: "ds_1", role: "badRole", status: "true" },
    });
  } catch (err) {
    badRoleErr = err;
  }
  assert.ok(badRoleErr);
  assert.strictEqual(badRoleErr.statusCode, 400);

  // 20. dailyStatusController handles padded vs unpadded entryFor strings uniformly (e.g. "2026-12-7" vs "2026-12-07")
  const checkItem20 = {
    _id: "ci_engraving_1",
    line: "Assembly-BS",
    processNo: "E/G NO.&Type Engraving",
    pS: "P",
    rS: "133",
    async save() {
      return this;
    },
  };
  const ds20Records = [
    {
      _id: "ds20_1",
      checkItem: checkItem20,
      user: { _id: "u1", name: "Operator 1" },
      result: "OK",
      value: "42",
      remarks: "Measured fine",
      entryFor: "2026-12-7",
      pS: "P",
      rS: "133",
      toObject() {
        return { ...this };
      },
      async save() {
        return this;
      },
    },
  ];

  function MockObjectId20(v) {
    if (!(this instanceof MockObjectId20)) return String(v || "oid_20");
    this._v = String(v || "oid_20");
  }
  MockObjectId20.prototype.toString = function () {
    return this._v;
  };

  const matchesEntryForFilter = (docEntryFor, filterVal) => {
    if (filterVal === undefined) return true;
    if (filterVal && Array.isArray(filterVal.$in)) {
      return filterVal.$in.includes(docEntryFor);
    }
    return String(docEntryFor) === String(filterVal);
  };

  const makeQueryChain20 = (rows) => {
    const chain = {
      populate() {
        return chain;
      },
      sort() {
        return chain;
      },
      select() {
        return chain;
      },
      lean: async () => rows,
      then(resolve, reject) {
        return Promise.resolve(rows).then(resolve, reject);
      },
    };
    return chain;
  };

  const MockDailyStatus20 = function (doc) {
    return {
      ...doc,
      async save() {
        ds20Records.push(this);
        return this;
      },
    };
  };
  MockDailyStatus20.findOne = async (q = {}) =>
    ds20Records.find((d) => {
      const ciId = String(d.checkItem?._id || d.checkItem);
      if (q.checkItem && String(q.checkItem) !== ciId) return false;
      if (!matchesEntryForFilter(d.entryFor, q.entryFor)) return false;
      return true;
    }) || null;
  MockDailyStatus20.find = (q = {}) => {
    const matched = ds20Records.filter((d) => {
      if (q.pS && d.pS !== q.pS) return false;
      if (!matchesEntryForFilter(d.entryFor, q.entryFor)) return false;
      return true;
    });
    return makeQueryChain20(matched);
  };
  MockDailyStatus20.create = async (doc) => {
    const created = {
      _id: `ds20_${ds20Records.length + 1}`,
      ...doc,
      async save() {
        return this;
      },
    };
    ds20Records.push(created);
    return created;
  };

  const MockHeadModel20 = {
    findById: async (id) => (String(id) === String(checkItem20._id) ? checkItem20 : null),
    findOne: async (q = {}) => (q._id && String(q._id) === String(checkItem20._id) ? checkItem20 : null),
    find: () => makeQueryChain20([checkItem20]),
  };

  const origLoad20 = Module._load;
  delete require.cache[require.resolve("../controller/dailyStatusController")];
  let dailyCtrl20;
  Module._load = function (request, parent, isMain) {
    if (request.includes("dailyStatusModel")) return MockDailyStatus20;
    if (request.includes("chekItemModel") || request.includes("headCheckListModel")) return MockHeadModel20;
    if (request.includes("dailyGraphModel")) return { findOne: async () => null };
    if (request.includes("pendingTaskModel")) {
      return {
        deleteMany: async () => ({ deletedCount: 0 }),
        find: () => makeQueryChain20([]),
        findOne: async () => null,
      };
    }
    if (request.includes("dailyStatusVerificationModel")) {
      return { deleteMany: async () => ({}), create: async () => ({}) };
    }
    if (request.includes("abnormalityModel")) {
      return { findOne: async () => null, find: () => makeQueryChain20([]) };
    }
    if (request.includes("cardRaisedModel")) {
      return { find: () => makeQueryChain20([]) };
    }
    if (request.includes("getObjectType")) return { ObjectId: MockObjectId20 };
    if (request === "mongoose") return { Types: { ObjectId: MockObjectId20 } };
    if (request.includes("catchAsyncError")) return (fn) => fn;
    if (request.includes("errorHandling") || request.includes("errorHandler")) {
      return class ErrorHandler extends Error {
        constructor(msg, code) {
          super(msg);
          this.statusCode = code;
        }
      };
    }
    return origLoad20.apply(this, arguments);
  };
  try {
    dailyCtrl20 = require("../controller/dailyStatusController");
  } finally {
    Module._load = origLoad20;
  }

  for (const variant of ["2026-12-07", "2026-12-7", "07-12-2026"]) {
    const foundRes = await makeCall(dailyCtrl20.getDailyStatus, {
      params: { idCheckItem: "ci_engraving_1", entryFor: variant },
    });
    assert.strictEqual(foundRes.body.success, true);
    assert.strictEqual(
      foundRes.body.dailyStatus.result,
      "OK",
      `getDailyStatus with entryFor=${variant} must find stored "2026-12-7" OK status instead of returning decisionPending`
    );
  }

  const allPaddedRes = await makeCall(dailyCtrl20.getDailyStatusAll, {
    query: { pS: "P", entryFor: "2026-12-07" },
  });
  assert.strictEqual(allPaddedRes.body.success, true);
  assert.strictEqual(allPaddedRes.body.totalDailyStatus, 1);
  const bsLineEntry = allPaddedRes.body.sortedDailyStatus.find((d) => d.line === "Assembly-BS");
  assert.ok(bsLineEntry, "getDailyStatusAll should include Assembly-BS line");
  const engravingProc = bsLineEntry.processes.find((p) => p.processNo === "E/G NO.&Type Engraving");
  assert.strictEqual(
    engravingProc.result.OK,
    1,
    "getDailyStatusAll with padded entryFor=2026-12-07 must match stored unpadded 2026-12-7"
  );

  const upsertRes = await makeCall(dailyCtrl20.createDailyStatus, {
    body: {
      cItemId: "ci_engraving_1",
      checkItem: "ci_engraving_1",
      result: "NG",
      value: "99",
      user: "u1",
      entryFor: "2026-12-07",
      pS: "P",
      rS: "133",
      remarks: "Updated via padded date",
    },
  });
  assert.strictEqual(upsertRes.body.success, true);
  assert.strictEqual(ds20Records.length, 1, "createDailyStatus with padded date must update existing unpadded doc");
  assert.strictEqual(ds20Records[0].result, "NG");
  assert.strictEqual(ds20Records[0].remarks, "Updated via padded date");

  // 21. computeScheduledRangeData + /reports/scheduledRange + frontend Excel builder
  const { computeScheduledRangeData } = require("../util/pendingCalculator");
  const schedItems = [
    {
      _id: "sched_daily_1",
      line: "Assembly-BS",
      processNo: "E/G NO.&Type Engraving",
      cardNo: "C-101",
      model: "TNGA",
      group: "A",
      pS: "P",
      rS: "133",
      workDetail: "Relay check",
      cycle: "1/1D",
      action: "Inspect",
      methodWssNo: "Visual",
      criterion: "No damage",
      holidayOperation: "Shift to next working day",
      wHr: "0.5",
      workManpower: "1",
      m_spec: [{ m_lable: "Temp", m_unit: "C", m_criteria: "<50" }],
      y: [9999],
      m: [9999],
      w: [9999],
      d: [9999],
      isDeleted: false,
    },
    {
      _id: "sched_friday_1",
      line: "Assembly-BS",
      processNo: "Piston insertion support",
      cardNo: "C-102",
      model: "TNGA",
      group: "B",
      pS: "P",
      rS: "133",
      workDetail: "Weekly belt check",
      cycle: "1/1W",
      action: "Check tension",
      criterion: "Tight",
      holidayOperation: "Must run on holiday",
      y: [9999],
      m: [9999],
      w: [9999],
      d: [5], // Friday (Dec 4, Dec 11, Dec 18 in Dec 2026)
      isDeleted: false,
    },
    {
      _id: "sched_sunday_1",
      line: "Head",
      processNo: "OP100B",
      cardNo: "C-103",
      model: "TNGA",
      group: "A",
      pS: "P",
      rS: "133",
      workDetail: "Sunday special check",
      cycle: "1/1W",
      action: "Clean filter",
      criterion: "Clean",
      y: [9999],
      m: [9999],
      w: [9999],
      d: [7], // Explicit Sunday (Dec 6, Dec 13 in Dec 2026)
      isDeleted: false,
    },
  ];

  const schedStatuses = [
    {
      _id: "sds_1",
      checkItem: "sched_daily_1",
      entryFor: "2026-12-3", // unpadded should still normalize to 2026-12-03
      result: "OK",
      value: "42",
      remarks: "Done on time",
      checkedBy: "Operator A",
      tl: true,
      gl: false,
      am: false,
      m_spec: [{ m_lable: "Temp", m_value: 42, m_unit: "C" }],
      checkedAt: new Date("2026-12-03T10:00:00Z"),
    },
    {
      _id: "sds_2",
      checkItem: "sched_friday_1",
      entryFor: "2026-12-04",
      result: "NG",
      value: "Loose",
      remarks: "Belt slack",
      checkedBy: "Operator B",
      tl: true,
      gl: true,
      am: false,
      checkedAt: new Date("2026-12-04T11:00:00Z"),
    },
    {
      _id: "sds_3",
      checkItem: "sched_daily_1",
      entryFor: "2026-12-17",
      result: "PENDING", // explicit PENDING record still counts as Pending on 2026-12-17
    },
  ];

  const schedHolidays = [
    { _id: "hol_1", date: new Date("2026-12-18T00:00:00.000Z"), reason: "Annual Shutdown", deleted: false },
    { _id: "hol_2", date: new Date("2026-12-19T00:00:00.000Z"), reason: "Deleted Holiday", deleted: true },
  ];

  const MockSchedCheckItem = makeMockCheckItemModel(schedItems);
  const MockSchedDailyStatus = {
    find(q = {}) {
      const idSet = new Set((q.checkItem?.$in || []).map(String));
      const matched = schedStatuses.filter((d) => idSet.has(String(d.checkItem)));
      const chain = {
        populate() {
          return chain;
        },
        lean: async () => matched,
        then(res, rej) {
          return Promise.resolve(matched).then(res, rej);
        },
      };
      return chain;
    },
  };
  const MockHolidayModel = {
    find(q = {}) {
      const active = schedHolidays.filter((h) => !h.deleted);
      return {
        lean: async () => active,
      };
    },
  };

  // Range 2026-12-01..2026-12-19 with asOfDate=2026-12-17:
  // Daily item (Mon-Sat in Dec 1..19): 17 days (Sundays Dec 6, Dec 13 skipped)
  // Friday item (Dec 4, 11, 18): 3 occurrences
  // Sunday item (Dec 6, 13): 2 occurrences -> total 22 scheduled
  const rangeAll = await computeScheduledRangeData({
    CheckItemModel: MockSchedCheckItem,
    DailyStatusModel: MockSchedDailyStatus,
    HolidayCalendarModel: MockHolidayModel,
    query: { fromDate: "2026-12-01", toDate: "2026-12-19", pS: "P" },
    asOfDate: "2026-12-17",
  });
  assert.strictEqual(rangeAll.success, true);
  assert.strictEqual(rangeAll.summary.totalScheduled, 22);
  assert.strictEqual(rangeAll.summary.okCount, 1);
  assert.strictEqual(rangeAll.summary.ngCount, 1);
  assert.strictEqual(rangeAll.summary.upcomingCount, 3); // Dec 18 (daily + friday) + Dec 19 (daily)
  assert.strictEqual(rangeAll.summary.pendingCount, 17);
  assert.strictEqual(rangeAll.summary.holidayDatesCount, 1);
  assert.strictEqual(rangeAll.holidaysInRange.length, 1);
  assert.strictEqual(rangeAll.holidaysInRange[0].reason, "Annual Shutdown");

  const dec3OkRow = rangeAll.items.find(
    (r) => r.scheduledDate === "2026-12-03" && r.checkItemId === "sched_daily_1"
  );
  assert.strictEqual(dec3OkRow.status, "OK");
  assert.strictEqual(dec3OkRow.actualValue, "42");
  assert.strictEqual(dec3OkRow.verification, "TL");

  const dec4NgRow = rangeAll.items.find(
    (r) => r.scheduledDate === "2026-12-04" && r.checkItemId === "sched_friday_1"
  );
  assert.strictEqual(dec4NgRow.status, "NG");
  assert.strictEqual(dec4NgRow.actualValue, "Loose");
  assert.strictEqual(dec4NgRow.verification, "TL / GL");

  const dec18HolRows = rangeAll.items.filter((r) => r.scheduledDate === "2026-12-18");
  assert.strictEqual(dec18HolRows.length, 2);
  assert.strictEqual(dec18HolRows.every((r) => r.isHoliday === true && r.status === "Upcoming"), true);
  assert.strictEqual(dec18HolRows[0].holidayDisplay, "Yes - Annual Shutdown");

  // Sundays skipped for wildcard item, included for explicit d:[7]
  assert.strictEqual(rangeAll.items.some((r) => r.scheduledDate === "2026-12-06" && r.checkItemId === "sched_daily_1"), false);
  assert.strictEqual(rangeAll.items.some((r) => r.scheduledDate === "2026-12-06" && r.checkItemId === "sched_sunday_1"), true);

  // excludeHolidays=true skips 2026-12-18 occurrences
  const rangeNoHol = await computeScheduledRangeData({
    CheckItemModel: MockSchedCheckItem,
    DailyStatusModel: MockSchedDailyStatus,
    HolidayCalendarModel: MockHolidayModel,
    query: { fromDate: "2026-12-01", toDate: "2026-12-19", pS: "P", excludeHolidays: "true" },
    asOfDate: "2026-12-17",
  });
  assert.strictEqual(rangeNoHol.items.some((r) => r.scheduledDate === "2026-12-18"), false);
  assert.strictEqual(rangeNoHol.summary.totalScheduled, 20);

  // statusFilter modes: REMAINING, UPCOMING, COMPLETED
  const rangeRemaining = await computeScheduledRangeData({
    CheckItemModel: MockSchedCheckItem,
    DailyStatusModel: MockSchedDailyStatus,
    HolidayCalendarModel: MockHolidayModel,
    query: { fromDate: "2026-12-01", toDate: "2026-12-19", pS: "P", statusFilter: "REMAINING" },
    asOfDate: "2026-12-17",
  });
  assert.strictEqual(rangeRemaining.items.length, 20);
  assert.strictEqual(rangeRemaining.items.every((r) => r.status === "Pending" || r.status === "Upcoming"), true);

  const rangeUpcoming = await computeScheduledRangeData({
    CheckItemModel: MockSchedCheckItem,
    DailyStatusModel: MockSchedDailyStatus,
    HolidayCalendarModel: MockHolidayModel,
    query: { fromDate: "2026-12-01", toDate: "2026-12-19", pS: "P", statusFilter: "UPCOMING" },
    asOfDate: "2026-12-17",
  });
  assert.strictEqual(rangeUpcoming.items.length, 3);
  assert.strictEqual(rangeUpcoming.items.every((r) => r.status === "Upcoming"), true);

  // Controller endpoint /reports/scheduledRange
  const origLoad21 = Module._load;
  delete require.cache[require.resolve("../controller/reportsController")];
  let reportsCtrl21;
  Module._load = function (request, parent, isMain) {
    if (request.includes("chekItemModel")) return MockSchedCheckItem;
    if (request.includes("dailyStatusModel")) return MockSchedDailyStatus;
    if (request.includes("holidayCalendarModel")) return MockHolidayModel;
    if (request.includes("pendingTaskModel") || request.includes("dailyStatusVerificationModel")) return {};
    if (request.includes("apiFeature")) return function () {};
    if (request.includes("getObjectType")) return { ObjectId: MockObjectId20 };
    if (request.includes("catchAsyncError")) return (fn) => fn;
    if (request.includes("errorHandling")) {
      return class ErrorHandler extends Error {
        constructor(msg, code) {
          super(msg);
          this.statusCode = code;
        }
      };
    }
    return origLoad21.apply(this, arguments);
  };
  try {
    reportsCtrl21 = require("../controller/reportsController");
  } finally {
    Module._load = origLoad21;
  }

  const ctrlRangeRes = await makeCall(reportsCtrl21.getScheduledCardsByDateRange, {
    query: { fromDate: "2026-12-18", toDate: "2026-12-19", pS: "P" },
  });
  assert.strictEqual(ctrlRangeRes.statusCode, 200);
  assert.strictEqual(ctrlRangeRes.body.success, true);
  assert.strictEqual(ctrlRangeRes.body.items.length, 3);

  let tooLongErr = null;
  try {
    await makeCall(reportsCtrl21.getScheduledCardsByDateRange, {
      query: { fromDate: "2026-01-01", toDate: "2027-06-01", pS: "P" },
    });
  } catch (err) {
    tooLongErr = err;
  }
  assert.ok(tooLongErr);
  assert.strictEqual(tooLongErr.statusCode, 400);

  // Frontend scheduleRangeExport.js pure Excel spec + preset check
  const vm = require("vm");
  const exportHelperPath = path.join(__dirname, "../../frontend/src/components/scheduleRangeExport.js");
  const exportHelperSrc = fs
    .readFileSync(exportHelperPath, "utf8")
    .replace(/import\s+ExcelJS\s+from\s+["']exceljs["'];?\r?\n/, "const ExcelJS = { Workbook: function () {} };\n")
    .replace(/export\s+const\s+/g, "const ") +
    "\nmodule.exports = { formatYMDDisplay, formatDateInputYMD, addDaysToYMD, getSchedulePresetRange, getScheduleFilterLabels, buildScheduledRangeSheetSpec, buildScheduledRangeWorkbook };";
  const exportMod = { exports: {} };
  vm.runInNewContext(exportHelperSrc, { module: exportMod, exports: exportMod.exports, Date, Set, Array, String, Math, Object });
  const schedExport = exportMod.exports;

  const preset7 = schedExport.getSchedulePresetRange("NEXT_7_DAYS", new Date(2026, 11, 17));
  assert.strictEqual(preset7.fromDate, "2026-12-17");
  assert.strictEqual(preset7.toDate, "2026-12-23");

  const nextMonth = schedExport.getSchedulePresetRange("NEXT_MONTH", new Date(2026, 11, 17));
  assert.strictEqual(nextMonth.fromDate, "2027-01-01");
  assert.strictEqual(nextMonth.toDate, "2027-01-31");

  const sheetSpec = schedExport.buildScheduledRangeSheetSpec({
    scheduleData: rangeAll,
    plantLabel: "TNGA_TBM",
    departmentLabel: "Maint Dept",
    lineLabel: "Assembly-BS",
  });
  assert.strictEqual(sheetSpec.headers.length, 22);
  assert.strictEqual(sheetSpec.headers[1], "Scheduled Date");
  assert.strictEqual(sheetSpec.headers[3], "Status");
  assert.strictEqual(sheetSpec.headers[4], "Holiday");
  assert.strictEqual(sheetSpec.rows.length, rangeAll.items.length);
  assert.strictEqual(sheetSpec.fileName, "TNGA_TBM_Day_By_Day_Schedule_2026-12-01_to_2026-12-19.xlsx");

  class MockWorkbook {
    addWorksheet() {
      const cells = new Map();
      const rowsList = [];
      const makeCell = () => ({ value: null, fill: null, font: null, alignment: null, border: null });
      return {
        mergeCells() {},
        getCell(r, c) {
          const k = `${r},${c}`;
          if (!cells.has(k)) cells.set(k, makeCell());
          return cells.get(k);
        },
        getRow() {
          const rowCells = [];
          return {
            height: 0,
            set values(arr) {
              arr.forEach((v, idx) => {
                const c = makeCell();
                c.value = v;
                rowCells[idx] = c;
              });
            },
            eachCell(fn) {
              rowCells.forEach((c, idx) => fn(c, idx + 1));
            },
          };
        },
        addRow(arr) {
          const rowCells = arr.map((v) => {
            const c = makeCell();
            c.value = v;
            return c;
          });
          rowsList.push(rowCells);
          return {
            eachCell(fn) {
              rowCells.forEach((c, idx) => fn(c, idx + 1));
            },
          };
        },
        getColumn() {
          return { width: 10 };
        },
        _rows: rowsList,
      };
    }
  }
  const builtWb = await schedExport.buildScheduledRangeWorkbook(
    {
      scheduleData: rangeAll,
      plantLabel: "FACILITY_TBM",
      departmentLabel: "Inhouse",
      lineLabel: "All",
      isFacility: true,
    },
    MockWorkbook
  );
  assert.strictEqual(builtWb.fileName, "FACILITY_TBM_Day_By_Day_Schedule_2026-12-01_to_2026-12-19.xlsx");

  // 22. Judgement History full-DB search (old records beyond limit=500, cardNo, DD/MM/YYYY, user.name fallback)
  const histSearchItems = [
    {
      _id: "hci_recent",
      line: "Assembly-BS",
      processNo: "OP10",
      workDetail: "Routine check",
      cardNo: "CARD-NEW-1",
      pS: "P",
      rS: "R",
      group: "A",
      isDeleted: false,
    },
    {
      _id: "hci_old_plc",
      line: "Assembly-BS",
      processNo: "Block/piston collation control panel",
      workDetail: "PLC & HMI Backup.",
      cardNo: "CARD-OLD-77",
      pS: "P",
      rS: "R",
      group: "C",
      isDeleted: false,
    },
  ];

  // Create 520 recent docs + 1 old doc (#521) from 2026-03-07 ("2026-3-7" unpadded, checkedBy fallback from user.name)
  const histSearchDocs = Array.from({ length: 520 }, (_, i) => ({
    _id: `hds_new_${i}`,
    checkItem: "hci_recent",
    entryFor: "2026-12-15",
    checkedAt: new Date(Date.UTC(2026, 11, 15, 10, 0, 0) - i * 1000),
    result: "OK",
    value: "10",
    remarks: "Routine OK",
    checkedBy: "Inspector",
    tl: false,
    gl: false,
    am: false,
  }));
  histSearchDocs.push({
    _id: "hds_old_plc",
    checkItem: "hci_old_plc",
    entryFor: "2026-3-7",
    checkedAt: new Date("2026-03-07T04:00:00.000Z"),
    result: "NG",
    value: "82C",
    remarks: "Temp high on panel",
    checkedBy: "",
    user: { _id: "u_old", name: "Ramesh Gowda" },
    tl: true,
    gl: false,
    am: false,
  });

  const makeHistFindMock22 = (docsArr) => ({
    find(filter = {}) {
      let rows = [...docsArr];
      let skipN = 0;
      let limitN = null;
      const chain = {
        select() {
          return chain;
        },
        populate() {
          return chain;
        },
        sort() {
          rows.sort((a, b) => new Date(b.checkedAt) - new Date(a.checkedAt));
          return chain;
        },
        skip(n) {
          skipN = n;
          return chain;
        },
        limit(n) {
          limitN = n;
          return chain;
        },
        lean: async () => (limitN !== null ? rows.slice(skipN, skipN + limitN) : rows),
      };
      return chain;
    },
    async countDocuments() {
      return docsArr.length;
    },
  });

  const MockHistCheck22 = {
    find() {
      const chain = {
        select: () => ({ lean: async () => histSearchItems }),
      };
      return chain;
    },
    findOne: async ({ _id }) => histSearchItems.find((x) => x._id === _id) || null,
  };
  const MockHistDs22 = makeHistFindMock22(histSearchDocs);

  const origLoad22 = Module._load;
  delete require.cache[require.resolve("../controller/dailyStatusController")];
  let dailyCtrl22;
  Module._load = function (request) {
    if (request.includes("dailyStatusModel")) return MockHistDs22;
    if (request.includes("chekItemModel")) return MockHistCheck22;
    if (request.includes("pendingTaskModel") || request.includes("dailyGraphModel") || request.includes("dailyStatusVerificationModel") || request.includes("abnormalityModel") || request.includes("cardRaisedModel")) {
      return { find: async () => [], findOne: async () => null };
    }
    if (request.includes("getObjectType")) return { ObjectId: MockObjectId20 };
    if (request === "mongoose") return { Types: { ObjectId: MockObjectId20 } };
    if (request.includes("catchAsyncError")) return (fn) => fn;
    if (request.includes("errorHandling")) {
      return class ErrorHandler extends Error {
        constructor(msg, code) {
          super(msg);
          this.statusCode = code;
        }
      };
    }
    return origLoad22.apply(this, arguments);
  };
  try {
    dailyCtrl22 = require("../controller/dailyStatusController");
  } finally {
    Module._load = origLoad22;
  }

  // Without search, page=1 limit=500 skips old #521
  const page1NoSearch = await makeCall(dailyCtrl22.getDailyStatusByCheckItem, {
    query: { byData: "yes", pS: "P", limit: "500", page: "1" },
  });
  assert.strictEqual(page1NoSearch.body.total, 521);
  assert.strictEqual(page1NoSearch.body.dailyStatusAll.length, 500);
  assert.strictEqual(
    page1NoSearch.body.dailyStatusAll.some((d) => d._id === "hds_old_plc"),
    false
  );

  // Server search finds old record #521 by workDetail, cardNo, DD/MM/YYYY, and user.name fallback
  for (const q of [
    "  PLC & HMI Backup.  ",
    "CARD-OLD-77",
    "07/03/2026",
    "ramesh gowda 07/03/2026",
  ]) {
    const foundOldRes = await makeCall(dailyCtrl22.getDailyStatusByCheckItem, {
      query: { byData: "yes", pS: "P", limit: "500", page: "1", search: q },
    });
    assert.strictEqual(foundOldRes.body.total, 1, `Search "${q}" must find old log beyond 500`);
    assert.strictEqual(foundOldRes.body.dailyStatusAll[0]._id, "hds_old_plc");
    assert.strictEqual(foundOldRes.body.dailyStatusAll[0].checkedBy, "Ramesh Gowda");
  }

  // exportCompletedTasksCsv shares exact cardNo / alternate date search matching
  const runStream22 = (fn, query) =>
    new Promise((resolve, reject) => {
      const req = new EventEmitter();
      req.query = query;
      let output = "";
      const res = {
        setHeader() {},
        write(c) {
          output += c;
          return true;
        },
        end() {
          resolve(output);
        },
      };
      fn(req, res, (err) => (err ? reject(err) : null));
    });

  const csvCardOut = await runStream22(dailyCtrl22.exportCompletedTasksCsv, {
    byData: "yes",
    pS: "P",
    search: "CARD-OLD-77",
  });
  const csvCardLines = csvCardOut.replace(/^\uFEFF/, "").trim().split(/\r\n/);
  assert.strictEqual(csvCardLines.length, 2, "CSV export search by cardNo must match header + 1 old row");
  assert.ok(csvCardLines[1].includes("PLC & HMI Backup."));
  assert.ok(csvCardLines[1].includes("Ramesh Gowda"));

  // 23. Per-card PIC 1 / PIC 2 delegation routing & saveData enforcement (TL + GL)
  const { resolveStageVisibility } = require("../util/verificationRouting");

  const picUsers = [
    { _id: "tl_1", name: "TL One", role: "tl", level: 20, email: "tl1@test.com", password: "secret" },
    { _id: "tl_2", name: "TL Two", role: "tl", level: 20, email: "tl2@test.com", password: "secret" },
    { _id: "gl_1", name: "GL One", role: "gl", level: 30, email: "gl1@test.com", password: "secret" },
    { _id: "gl_2", name: "GL Two", role: "gl", level: 30, email: "gl2@test.com", password: "secret" },
    { _id: "gl_3", name: "GL Three", role: "gl", level: 30, email: "gl3@test.com", password: "secret" },
    { _id: "am_1", name: "AM One", role: "am", level: 40, email: "am1@test.com", password: "secret" },
  ];
  const picUsersMap = new Map(picUsers.map((u) => [u._id, u]));

  // (a0) TL stage PIC 1 exclusivity & direct PIC 2 delegation routing
  const tlPic1Entry = { entryFor: "2026-12-28", tlPic1: "tl_1", tlPic2: null };
  assert.strictEqual(resolveStageVisibility({ role: "tl", entry: tlPic1Entry, checkItem: tlPic1Entry, viewerId: "tl_1", usersById: picUsersMap }).routeReason, "pic1");
  assert.strictEqual(resolveStageVisibility({ role: "tl", entry: tlPic1Entry, checkItem: tlPic1Entry, viewerId: "tl_2", usersById: picUsersMap }).visible, false);
  const tlDelegatedEntry = { entryFor: "2026-12-28", tlPic1: "tl_1", tlPic2: "tl_2" };
  assert.strictEqual(resolveStageVisibility({ role: "tl", entry: tlDelegatedEntry, checkItem: tlDelegatedEntry, viewerId: "tl_2", usersById: picUsersMap }).routeReason, "pic2_delegated");
  assert.strictEqual(resolveStageVisibility({ role: "tl", entry: tlDelegatedEntry, checkItem: tlDelegatedEntry, viewerId: "tl_1", usersById: picUsersMap }).routeReason, "delegated_by_pic1");

  // (a) GL PIC 1 set, PIC 2 empty -> visible ONLY to gl_1
  const pic1OnlyEntry = { entryFor: "2026-12-28", glPic1: "gl_1", glPic2: null };
  assert.strictEqual(resolveStageVisibility({ role: "gl", entry: pic1OnlyEntry, checkItem: pic1OnlyEntry, viewerId: "gl_1", usersById: picUsersMap }).routeReason, "pic1");
  assert.strictEqual(resolveStageVisibility({ role: "gl", entry: pic1OnlyEntry, checkItem: pic1OnlyEntry, viewerId: "gl_2", usersById: picUsersMap }).visible, false);
  assert.strictEqual(resolveStageVisibility({ role: "gl", entry: pic1OnlyEntry, checkItem: pic1OnlyEntry, viewerId: "gl_3", usersById: picUsersMap }).visible, false);

  // (b) GL PIC 2 set on card -> routes immediately to gl_2 (pic2_delegated), gl_1 sees delegated_by_pic1, gl_3 hidden
  const delegatedEntry = { entryFor: "2026-12-28", glPic1: "gl_1", glPic2: "gl_2" };
  const visPic2 = resolveStageVisibility({ role: "gl", entry: delegatedEntry, checkItem: delegatedEntry, viewerId: "gl_2", usersById: picUsersMap });
  assert.strictEqual(visPic2.visible, true);
  assert.strictEqual(visPic2.routeReason, "pic2_delegated");
  assert.strictEqual(visPic2.assignedPic2Name, "GL Two");
  assert.strictEqual(resolveStageVisibility({ role: "gl", entry: delegatedEntry, checkItem: delegatedEntry, viewerId: "gl_1", usersById: picUsersMap }).routeReason, "delegated_by_pic1");
  assert.strictEqual(resolveStageVisibility({ role: "gl", entry: delegatedEntry, checkItem: delegatedEntry, viewerId: "gl_3", usersById: picUsersMap }).visible, false);

  // (c) Clearing PIC 2 back to null returns exclusively to PIC 1
  const clearedEntry = { entryFor: "2026-12-28", glPic1: "gl_1", glPic2: null };
  assert.strictEqual(resolveStageVisibility({ role: "gl", entry: clearedEntry, checkItem: clearedEntry, viewerId: "gl_1", usersById: picUsersMap }).routeReason, "pic1");
  assert.strictEqual(resolveStageVisibility({ role: "gl", entry: clearedEntry, checkItem: clearedEntry, viewerId: "gl_2", usersById: picUsersMap }).visible, false);

  // (d) Legacy self-delegation edge case treated as PIC 1 only
  const selfDelegatedEntry = { entryFor: "2026-12-28", glPic1: "gl_1", glPic2: "gl_1" };
  const visSelf = resolveStageVisibility({ role: "gl", entry: selfDelegatedEntry, checkItem: selfDelegatedEntry, viewerId: "gl_1", usersById: picUsersMap });
  assert.strictEqual(visSelf.routeReason, "pic1");
  assert.strictEqual(visSelf.pic2Id, null);

  // (e) Unassigned card -> visible to everyone in role
  const unassignedEntry = { entryFor: "2026-12-28", glPic1: null, glPic2: null };
  assert.strictEqual(resolveStageVisibility({ role: "gl", entry: unassignedEntry, checkItem: unassignedEntry, viewerId: "gl_3", usersById: picUsersMap }).routeReason, "unassigned");

  // (f) userController.getApprovers omits password & leave fields; filters TL/GL; updateUserLeave removed
  const mockUsers23 = picUsers.map((u) => ({ ...u }));
  require.cache[require.resolve("../mongoSchema/userModel")].exports = {
    find(query = {}) {
      const matched = mockUsers23.filter((u) => {
        if (!query.$or) return true;
        return query.$or.some((cond) => {
          if (cond.role === "tl") return u.role === "tl";
          if (cond.role === "gl") return u.role === "gl";
          if (cond.role === "am") return u.role === "am";
          if (cond.role?.$in) return cond.role.$in.includes(u.role);
          return false;
        });
      });
      return {
        select() {
          return {
            lean: async () => matched,
            sort() {
              return { lean: async () => matched };
            },
          };
        },
      };
    },
    async findById(id) {
      return mockUsers23.find((u) => String(u._id) === String(id)) || null;
    },
  };
  delete require.cache[require.resolve("../controller/userController")];
  let userCtrl23;
  const origLoad23 = Module._load;
  Module._load = function patchedLoad23(request) {
    if (request === "jsonwebtoken") return { sign: () => "tok", verify: () => ({ id: "1" }) };
    if (request === "mongoose") return { Types: { ObjectId: (v) => v } };
    return origLoad23.apply(this, arguments);
  };
  try {
    userCtrl23 = require("../controller/userController");
  } finally {
    Module._load = origLoad23;
  }

  const tlApproversRes = await makeCall(userCtrl23.getApprovers, { query: { role: "tl" } });
  assert.strictEqual(tlApproversRes.statusCode, 200);
  assert.strictEqual(tlApproversRes.body.approvers.length, 2);
  assert.strictEqual(tlApproversRes.body.approvers[0].password, undefined);
  assert.strictEqual(tlApproversRes.body.approvers[0].isOnLeave, undefined);

  const glApproversRes = await makeCall(userCtrl23.getApprovers, { query: { role: "gl" } });
  assert.strictEqual(glApproversRes.statusCode, 200);
  assert.strictEqual(glApproversRes.body.approvers.length, 3);
  assert.strictEqual(glApproversRes.body.approvers[0].password, undefined);
  assert.strictEqual(userCtrl23.updateUserLeave, undefined);

  // (g) headCheckListController.saveData restricts tlPic2 to doc.tlPic1 and glPic2 to doc.glPic1
  const mockCards23 = new Map([
    ["card_23", { _id: "card_23", workDetail: "Initial", tlVerify: true, glVerify: true, amVerify: false, tlPic1: "tl_1", tlPic2: null, glPic1: "gl_1", glPic2: null }],
  ]);
  const createdCards23 = [];
  require.cache[require.resolve("../mongoSchema/chekItemModel")].exports = {
    async findById(id) {
      return mockCards23.get(String(id)) || null;
    },
    async findByIdAndUpdate(id, update) {
      const existing = mockCards23.get(String(id));
      if (!existing) return null;
      const updated = { ...existing, ...update };
      mockCards23.set(String(id), updated);
      return updated;
    },
    async create(payload) {
      createdCards23.push(payload);
      return payload;
    },
  };
  delete require.cache[require.resolve("../controller/headCheckListController")];
  let headCtrl23;
  const origLoadHead23 = Module._load;
  Module._load = function patchedLoadHead23(request) {
    if (request === "jsonwebtoken") {
      return {
        verify(token) {
          if (token === "tok_tl_1") return { id: "tl_1" };
          if (token === "tok_tl_2") return { id: "tl_2" };
          if (token === "tok_gl_1") return { id: "gl_1" };
          if (token === "tok_gl_2") return { id: "gl_2" };
          if (token === "tok_admin_1") return { id: "admin_1" };
          throw new Error("Invalid token");
        },
      };
    }
    if (request === "mongoose") return { Types: { ObjectId: (v) => v } };
    return origLoadHead23.apply(this, arguments);
  };
  try {
    headCtrl23 = require("../controller/headCheckListController");
  } finally {
    Module._load = origLoadHead23;
  }

  // TL PIC 2: missing token -> 401; Admin -> 403; self -> 400; TL PIC 1 -> 200
  let tlNoTokErr = null;
  try {
    await makeCall(headCtrl23.saveData, {
      body: { _id: "card_23", tlVerify: true, tlPic1: "tl_1", tlPic2: "tl_2" },
    });
  } catch (err) { tlNoTokErr = err; }
  assert.strictEqual(tlNoTokErr.statusCode, 401);

  let tlAdminErr = null;
  try {
    await makeCall(headCtrl23.saveData, {
      headers: { authorization: "Bearer tok_admin_1" },
      body: { _id: "card_23", tlVerify: true, tlPic1: "admin_1", tlPic2: "tl_2" },
    });
  } catch (err) { tlAdminErr = err; }
  assert.strictEqual(tlAdminErr.statusCode, 403);

  let tlSelfErr = null;
  try {
    await makeCall(headCtrl23.saveData, {
      headers: { authorization: "Bearer tok_tl_1" },
      body: { _id: "card_23", tlVerify: true, tlPic1: "tl_1", tlPic2: "tl_1" },
    });
  } catch (err) { tlSelfErr = err; }
  assert.strictEqual(tlSelfErr.statusCode, 400);

  const tlSetRes = await makeCall(headCtrl23.saveData, {
    headers: { authorization: "Bearer tok_tl_1" },
    body: { _id: "card_23", tlVerify: true, tlPic1: "tl_1", tlPic2: "tl_2" },
  });
  assert.strictEqual(tlSetRes.statusCode, 200);
  assert.strictEqual(mockCards23.get("card_23").tlPic2, "tl_2");

  // GL PIC 2: another GL -> 403; Admin -> 403; self -> 400; GL PIC 1 -> 200
  let glOtherErr = null;
  try {
    await makeCall(headCtrl23.saveData, {
      headers: { authorization: "Bearer tok_gl_2" },
      body: { _id: "card_23", glVerify: true, glPic1: "gl_1", glPic2: "gl_3" },
    });
  } catch (err) { glOtherErr = err; }
  assert.strictEqual(glOtherErr.statusCode, 403);

  let glAdminErr = null;
  try {
    await makeCall(headCtrl23.saveData, {
      headers: { authorization: "Bearer tok_admin_1" },
      body: { _id: "card_23", glVerify: true, glPic1: "gl_1", glPic2: "gl_2" },
    });
  } catch (err) { glAdminErr = err; }
  assert.strictEqual(glAdminErr.statusCode, 403);

  let glSelfErr = null;
  try {
    await makeCall(headCtrl23.saveData, {
      headers: { authorization: "Bearer tok_gl_1" },
      body: { _id: "card_23", glVerify: true, glPic1: "gl_1", glPic2: "gl_1" },
    });
  } catch (err) { glSelfErr = err; }
  assert.strictEqual(glSelfErr.statusCode, 400);

  const glSetRes = await makeCall(headCtrl23.saveData, {
    headers: { authorization: "Bearer tok_gl_1" },
    body: { _id: "card_23", glVerify: true, glPic1: "gl_1", glPic2: "gl_2" },
  });
  assert.strictEqual(glSetRes.statusCode, 200);
  assert.strictEqual(mockCards23.get("card_23").glPic2, "gl_2");

  // Non-PIC-1 editing unrelated field with tlPic2/glPic2 omitted -> 200, keeps delegations
  const opEditRes = await makeCall(headCtrl23.saveData, {
    headers: { authorization: "Bearer tok_admin_1" },
    body: { _id: "card_23", workDetail: "Admin edit", tlVerify: true, tlPic1: "tl_1", glVerify: true, glPic1: "gl_1" },
  });
  assert.strictEqual(opEditRes.statusCode, 200);
  assert.strictEqual(mockCards23.get("card_23").tlPic2, "tl_2");
  assert.strictEqual(mockCards23.get("card_23").glPic2, "gl_2");

  // GL PIC 1 clears glPic2 via cookie -> 200; TL PIC 2 untouched
  const clearGlRes = await makeCall(headCtrl23.saveData, {
    cookies: { token: "tok_gl_1" },
    body: { _id: "card_23", glVerify: true, glPic1: "gl_1", glPic2: "" },
  });
  assert.strictEqual(clearGlRes.statusCode, 200);
  assert.strictEqual(mockCards23.get("card_23").glPic2, null);
  assert.strictEqual(mockCards23.get("card_23").tlPic2, "tl_2");

  // insertData ignores tlPic2 & glPic2
  const insertRes23 = await makeCall(headCtrl23.insertData, {
    body: { cycle: "Daily", tlVerify: true, tlPic1: "tl_1", tlPic2: "tl_2", glVerify: true, glPic1: "gl_1", glPic2: "gl_2" },
  });
  assert.strictEqual(insertRes23.statusCode, 200);
  assert.strictEqual(createdCards23[0].tlPic1, "tl_1");
  assert.strictEqual(createdCards23[0].tlPic2, null);
  assert.strictEqual(createdCards23[0].glPic1, "gl_1");
  assert.strictEqual(createdCards23[0].glPic2, null);

  // (h) reportsController.glVerifyItems filters by viewerId with card.glPic2 routing
  const picItems23 = [
    { _id: "pic_ci_1", line: "UTILITY", processNo: "OP1", pS: "P", d: [9999], w: [9999], m: [9999], y: [9999], glVerify: true, amVerify: false, glPic1: "gl_1", glPic2: null },
  ];
  const picDsv23 = [
    { _id: "pic_dsv_1", dailyStatusItemId: "pic_ds_1", checkItem: "pic_ci_1", entryFor: "2026-12-28", result: "OK", pS: "P", glVerify: true, amVerify: false, glPic1: "gl_1", glPic2: null },
  ];
  const picDs23 = [
    { _id: "pic_ds_1", checkItem: "pic_ci_1", entryFor: "2026-12-28", result: "OK", pS: "P", gl: false, am: false, checkedAt: "2026-12-28T06:00:00.000Z" },
  ];
  require.cache[require.resolve("../mongoSchema/chekItemModel")].exports = {
    find() {
      const chain = {
        select: () => ({ lean: async () => picItems23 }),
        find: () => chain,
        skip: () => chain,
        limit: () => chain,
        then: (resolve, reject) => Promise.resolve(picItems23).then(resolve, reject),
      };
      return chain;
    },
    aggregate: async () => picItems23,
  };
  require.cache[require.resolve("../mongoSchema/dailyStatusVerificationModel")].exports = {
    async aggregate() {
      return picDsv23.map((v) => ({
        ...v,
        item: picItems23.filter((c) => c._id === v.checkItem),
        dailystatus: picDs23.find((d) => d._id === v.dailyStatusItemId),
      }));
    },
  };
  delete require.cache[require.resolve("../controller/reportsController")];
  let repCtrl23;
  const origLoad23b = Module._load;
  Module._load = function patchedLoad23b(request) {
    if (request === "mongoose") return { Types: { ObjectId: (v) => v } };
    return origLoad23b.apply(this, arguments);
  };
  try {
    repCtrl23 = require("../controller/reportsController");
  } finally {
    Module._load = origLoad23b;
  }

  const qGl1Only = await makeCall(repCtrl23.glVerifyItems, { query: { ps: "P", userId: "gl_1" } });
  const qGl2Only = await makeCall(repCtrl23.glVerifyItems, { query: { ps: "P", userId: "gl_2" } });
  const qGl3Only = await makeCall(repCtrl23.glVerifyItems, { query: { ps: "P", userId: "gl_3" } });
  assert.strictEqual(qGl1Only.body.glList.length, 1);
  assert.strictEqual(qGl1Only.body.glList[0].routeReason, "pic1");
  assert.strictEqual(qGl2Only.body.glList.length, 0);
  assert.strictEqual(qGl3Only.body.glList.length, 0);

  picItems23[0].glPic2 = "gl_2";
  const qGl1Delegated = await makeCall(repCtrl23.glVerifyItems, { query: { ps: "P", userId: "gl_1" } });
  const qGl2Delegated = await makeCall(repCtrl23.glVerifyItems, { query: { ps: "P", userId: "gl_2" } });
  const qGl3Delegated = await makeCall(repCtrl23.glVerifyItems, { query: { ps: "P", userId: "gl_3" } });
  assert.strictEqual(qGl1Delegated.body.glList.length, 1);
  assert.strictEqual(qGl1Delegated.body.glList[0].routeReason, "delegated_by_pic1");
  assert.strictEqual(qGl2Delegated.body.glList.length, 1);
  assert.strictEqual(qGl2Delegated.body.glList[0].routeReason, "pic2_delegated");
  assert.strictEqual(qGl3Delegated.body.glList.length, 0);

  // Changing card glVerify -> false hides old OK snapshot, but keeps NG snapshot (after TL stage on utility)
  picItems23[0].glVerify = false;
  const qGlDisabledOk = await makeCall(repCtrl23.glVerifyItems, { query: { ps: "P", userId: "gl_1" } });
  assert.strictEqual(qGlDisabledOk.body.glList.length, 0);

  picDsv23[0].result = "NG";
  picDs23[0].tl = true;
  const qGlDisabledNg = await makeCall(repCtrl23.glVerifyItems, { query: { ps: "P", userId: "gl_1" } });
  assert.strictEqual(qGlDisabledNg.body.glList.length, 1);
  picItems23[0].glVerify = true;
  picDsv23[0].result = "OK";
  delete picDs23[0].tl;

  // (i) reportsController.getVerifyItems attaches TL/GL PIC 1 & PIC 2 display names
  const userMod23 = require("../mongoSchema/userModel");
  const origUserFind23 = userMod23.find;
  userMod23.find = () => {
    const users = [
      { _id: "tl_1", name: "Raju TL", role: "tl", level: 25 },
      { _id: "gl_1", name: "Siva GL", role: "gl", level: 30 },
      { _id: "gl_2", name: "Anil GL", role: "gl", level: 30 },
    ];
    return { select: () => ({ lean: async () => users }) };
  };
  const dsMod23 = require("../mongoSchema/dailyStatusModel");
  const origDsAgg23 = dsMod23.aggregate;
  dsMod23.aggregate = async () => [
    {
      _id: "ds_gv_1",
      entryFor: "2026-12-28",
      result: "OK",
      pS: "P",
      checkItem: {
        _id: "pic_ci_1",
        line: "UTILITY",
        processNo: "OP1",
        pS: "P",
        d: [9999],
        w: [9999],
        m: [9999],
        y: [9999],
        tlVerify: true,
        glVerify: true,
        amVerify: false,
        tlPic1: "tl_1",
        tlPic2: null,
        glPic1: "gl_1",
        glPic2: "gl_2",
      },
    },
  ];
  const gvRes23 = await makeCall(repCtrl23.getVerifyItems, { query: { ps: "P" } });
  dsMod23.aggregate = origDsAgg23;
  userMod23.find = origUserFind23;
  assert.strictEqual(gvRes23.statusCode, 200);
  assert.strictEqual(gvRes23.body.dailyItemsWithGlTlVerify.length, 1);
  assert.strictEqual(gvRes23.body.dailyItemsWithGlTlVerify[0].tlPic1Name, "Raju TL");
  assert.strictEqual(gvRes23.body.dailyItemsWithGlTlVerify[0].tlPic2Name, null);
  assert.strictEqual(gvRes23.body.dailyItemsWithGlTlVerify[0].glPic1Name, "Siva GL");
  assert.strictEqual(gvRes23.body.dailyItemsWithGlTlVerify[0].glPic2Name, "Anil GL");

  console.log("All pendingCalculator, controller, dailyStatus & reports tests passed!");
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
