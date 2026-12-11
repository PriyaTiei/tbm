const catchAsyncError = require("../middleware/catchAsyncError");
const HeadModel = require("../mongoSchema/chekItemModel");
const DailyStatus = require("../mongoSchema/dailyStatusModel");
const PendingTask = require("../mongoSchema/pendingTaskModel");
const ErrorHandler = require("../util/errorHandling");
const {
  normalizeYMD,
  ymdToParts,
  addDaysYMD,
  eachYMDInRange,
  getMonthStartYMD,
  calculateDaysOld,
  computeLivePendingData,
  isItemScheduledForDate,
  buildEntryForMonthQueries,
  buildCheckItemMatchCriteria,
} = require("../util/pendingCalculator");
// const { checkout } = require("../Router/pendingTaskRouter");

//original code
// exports.generatePendingTaskList = catchAsyncError(async (req, res, next) => {
//   let date = new Date();
//   date.setUTCDate(date.getUTCDate() - 1);

//   const year = date.getUTCFullYear();
//   const month = date.getUTCMonth() + 1;
//   const week = Math.ceil(date.getUTCDate() / 7);
//   const day = date.getUTCDate();
//   const dated = date.getUTCDate();

//   const pendingTaskObject = new ApiFeaturePendingTask(HeadModel, {
//     d: day,
//     m: month,
//     w: week,
//     y: year,
//   }).match();
//   const dailyStatusObject = new ApiFeatureDailyStatus(DailyStatus, {
//     entryFor: `${year}-${month}-${dated}`,
//   }).match();
//   const machineTaskList = await pendingTaskObject.query;

//   const dailyStatusList = await dailyStatusObject.query;
//   console.log("dailyStatusLis :", dailyStatusList);

//   console.log(machineTaskList);

//   if (machineTaskList.length === 0) {
//     return next(new ErrorHandler("could not find check list", 404));
//   }

//   const pendingTaskList = [];
//   machineTaskList.forEach((task) => {
//     let entryDates = [];
//     entryDates.push(date);
//     var newTask = {
//       checkItem: task._id,
//       line: task.line,
//       processNo: task.processNo,
//       workDetail: task.workDetail,
//       pS: task.pS,
//       result: task.result,
//       entryDates: entryDates,
//       rS: task.rS,
//     };

//     const matchingDailyStatus = dailyStatusList.find(
//       (status) => status.checkItem.toString() === task._id.toString()
//     );

//     if (matchingDailyStatus) {
//       newTask.result = matchingDailyStatus.result;
//       if (newTask.result === "PENDING") {
//         matchingDailyStatus.entryDates.push(date);
//       }
//     }
//     pendingTaskList.push(newTask);
//   });

//   const updatedPendingTaskList = pendingTaskList.filter(
//     (task) => task.result === "PENDING"
//   );

//   const bulkOps = updatedPendingTaskList.map(
//     (task) => (
//       {
//         updateOne: {
//           filter: { checkItem: task.checkItem },
//           update: { $set: task },
//           upsert: true,
//         },
//       }
//     )
//   );

//   await deletePendingTasks();
//   deleteOkTasks();

//   PendingTask.bulkWrite(bulkOps, (err, result) => {
//     if (err) {
//       console.error(err);
//     } else {
//       console.log(
//         `Updated ${result.modifiedCount} documents and inserted ${result.upsertedCount} documents in the Pending collection`
//       );
//     }
//   });

//   return res.status(200).json({
//     success: true,
//     dailyStatusList,
//     pendingTaskList,
//   });
// });


// const deleteOkTasks = async () => {
//   try {
//     const resultOk = await PendingTask.deleteMany({ result: "OK" });
//     const resultNG = await PendingTask.deleteMany({ result: "NG" });
//     console.log(
//       `Deleted ${resultOk.deletedCount} documents from PendingTask collection`
//     );
//     console.log(
//       `Deleted ${resultNG.deletedCount} documents from PendingTask collection`
//     );
//   } catch (err) {
//     console.error(err);
//   }
// };

// async function deletePendingTasks(pendingTaskList) {
//   if(pendingTaskList) {
//     pendingTaskList.forEach((pendingTask) => {
//       PendingTask.remove({checkItem: pendingTask.checkItem});
//     });
//   }
// } 
























exports.generatePendingTaskList = catchAsyncError(async (req, res, next) => {
  const upToYMD = normalizeYMD(req.query.upToDate);
  const singleYMD = normalizeYMD(req.query.date);

  if (upToYMD || (!singleYMD && req.query.syncAll === "true")) {
    const endYMD = upToYMD || normalizeYMD(new Date());
    const lookbackFloorYMD = addDaysYMD(endYMD, -90);
    const monthStartYMD = getMonthStartYMD(endYMD);

    const itemCriteria = buildCheckItemMatchCriteria(req.query);
    const checkItems = await HeadModel.find(itemCriteria).lean();
    const checkItemIds = checkItems.map((ci) => ci._id);

    const earliestCandidate = lookbackFloorYMD < monthStartYMD ? lookbackFloorYMD : monthStartYMD;
    const datePartsList = eachYMDInRange(earliestCandidate, endYMD);

    const completedSet = new Set();
    if (checkItemIds.length > 0) {
      const entryForOr = buildEntryForMonthQueries(earliestCandidate, endYMD);
      if (entryForOr.length > 0) {
        const completedDocs = await DailyStatus.find({
          checkItem: { $in: checkItemIds },
          result: { $in: ["OK", "NG", "ok", "ng"] },
          $or: entryForOr,
        })
          .select("checkItem entryFor")
          .lean();
        completedDocs.forEach((doc) => {
          const ymd = normalizeYMD(doc.entryFor);
          if (ymd) completedSet.add(`${String(doc.checkItem)}|${ymd}`);
        });
      }
    }

    const pendingTaskList = [];
    const bulkOps = [];
    const clearedItemIds = [];

    checkItems.forEach((item) => {
      const itemIdStr = String(item._id);
      const createdYMD = normalizeYMD(item.createdAt);
      let startYMD = createdYMD || monthStartYMD;
      if (startYMD < lookbackFloorYMD) startYMD = lookbackFloorYMD;

      const missedDates = [];
      for (let i = 0; i < datePartsList.length; i += 1) {
        const dp = datePartsList[i];
        if (dp.ymd < startYMD || dp.ymd > endYMD) continue;
        if (!isItemScheduledForDate(item, dp)) continue;
        if (completedSet.has(`${itemIdStr}|${dp.ymd}`)) continue;

        missedDates.push(new Date(`${dp.ymd}T00:00:00.000Z`));
        pendingTaskList.push({
          checkItem: item._id,
          line: item.line,
          processNo: item.processNo,
          workDetail: item.workDetail,
          pS: item.pS,
          rS: item.rS,
          result: "PENDING",
          entryDates: [new Date(`${dp.ymd}T00:00:00.000Z`)],
        });
      }

      if (missedDates.length > 0) {
        bulkOps.push({
          updateOne: {
            filter: { checkItem: item._id },
            update: {
              $set: {
                checkItem: item._id,
                line: item.line,
                processNo: item.processNo,
                workDetail: item.workDetail,
                pS: item.pS,
                rS: item.rS,
                result: "PENDING",
                entryDates: missedDates,
              },
            },
            upsert: true,
          },
        });
      } else {
        clearedItemIds.push(item._id);
      }
    });

    await deleteOkTasks();
    if (clearedItemIds.length > 0) {
      await PendingTask.deleteMany({ checkItem: { $in: clearedItemIds } });
    }
    if (bulkOps.length > 0) {
      await PendingTask.bulkWrite(bulkOps);
    }

    return res.status(200).json({
      success: true,
      message: `Synced ${pendingTaskList.length} pending items up to ${endYMD}`,
      count: pendingTaskList.length,
      pendingTaskList,
    });
  }

  // Single-date generation (preserves backwards-compatible ?date=YYYY-MM-DD or yesterday)
  const targetYMD =
    singleYMD || addDaysYMD(normalizeYMD(new Date()), -1);
  const dp = ymdToParts(targetYMD);

  const checkItems = await HeadModel.find(buildCheckItemMatchCriteria(req.query)).lean();
  const machineTaskList = checkItems.filter((item) => isItemScheduledForDate(item, dp));

  await deleteOkTasks();

  if (machineTaskList.length === 0) {
    return res.status(200).json({
      success: true,
      message: `No scheduled tasks found for ${targetYMD}`,
      count: 0,
      pendingTaskList: [],
    });
  }

  const entryForOr = buildEntryForMonthQueries(targetYMD, targetYMD);
  const itemIds = machineTaskList.map((t) => t._id);
  const dailyStatusList = entryForOr.length
    ? await DailyStatus.find({
        checkItem: { $in: itemIds },
        $or: entryForOr,
      }).lean()
    : [];

  const statusByItem = new Map();
  dailyStatusList.forEach((st) => {
    if (normalizeYMD(st.entryFor) === targetYMD) {
      statusByItem.set(String(st.checkItem), st);
    }
  });

  const existingPendingTasks = await PendingTask.find({
    checkItem: { $in: itemIds },
  }).lean();
  const existingByItem = new Map(
    existingPendingTasks.map((pt) => [String(pt.checkItem), pt])
  );

  const pendingTaskList = [];
  const resolvedIds = [];

  machineTaskList.forEach((task) => {
    const taskIdStr = String(task._id);
    const matchingDailyStatus = statusByItem.get(taskIdStr);
    const existingPendingTask = existingByItem.get(taskIdStr);

    if (
      matchingDailyStatus &&
      ["OK", "NG"].includes(String(matchingDailyStatus.result || "").toUpperCase())
    ) {
      resolvedIds.push(task._id);
      return;
    }

    const existingDates = Array.isArray(existingPendingTask?.entryDates)
      ? existingPendingTask.entryDates
      : [];
    const seenYMDs = new Set(existingDates.map(normalizeYMD).filter(Boolean));
    seenYMDs.add(targetYMD);
    const mergedDates = [...seenYMDs]
      .sort()
      .map((ymd) => new Date(`${ymd}T00:00:00.000Z`));

    pendingTaskList.push({
      checkItem: task._id,
      line: task.line,
      processNo: task.processNo,
      workDetail: task.workDetail,
      pS: task.pS,
      result: "PENDING",
      entryDates: mergedDates,
      rS: task.rS,
    });
  });

  if (resolvedIds.length > 0) {
    await PendingTask.deleteMany({ checkItem: { $in: resolvedIds } });
  }

  const bulkOps = pendingTaskList.map((task) => ({
    updateOne: {
      filter: { checkItem: task.checkItem },
      update: { $set: task },
      upsert: true,
    },
  }));

  if (bulkOps.length > 0) {
    await PendingTask.bulkWrite(bulkOps);
  }

  return res.status(200).json({
    success: true,
    count: pendingTaskList.length,
    dailyStatusList,
    pendingTaskList,
  });
});


const deleteOkTasks = async () => {
  try {
    const resultOk = await PendingTask.deleteMany({ result: "OK" });
    const resultNG = await PendingTask.deleteMany({ result: "NG" });
    // Also clean up any orphaned pending tasks where checkItem is null
    await PendingTask.deleteMany({ checkItem: null });
    console.log(
      `Deleted ${resultOk.deletedCount} OK tasks and ${resultNG.deletedCount} NG tasks from PendingTask collection`
    );
  } catch (err) {
    console.error(err);
  }
};

async function deletePendingTasks(pendingTaskList) {
  if (pendingTaskList && pendingTaskList.length > 0) {
    const itemIds = pendingTaskList.map((pt) => pt.checkItem).filter(Boolean);
    if (itemIds.length > 0) {
      await PendingTask.deleteMany({ checkItem: { $in: itemIds } });
    }
  }
} 






















exports.getPendingTaskList = catchAsyncError(async (req, res, next) => {
  try {
    const result = await computeLivePendingData({
      CheckItemModel: HeadModel,
      DailyStatusModel: DailyStatus,
      query: req.query,
    });

    return res.status(200).json({
      success: true,
      pendingData: result.pendingData,
      totalCount: result.totalCount,
      ageSummary: result.ageSummary,
      totalFiltered: result.totalFiltered,
      targetDate: result.targetDate,
    });
  } catch (error) {
    console.error("Error in getPendingTaskList:", error);
    console.error("Error stack:", error.stack);
    return next(new ErrorHandler(`Failed to fetch pending tasks: ${error.message}`, 500));
  }
});
















//original get pending code and the above is modified



// exports.getPendingTaskList = catchAsyncError(async (req, res, next) => {
//   const pendingTaskObject = new ApiFeaturePendingTask(PendingTask, {
//     ...req.query,
//     result: "PENDING"
//   });
//   const pendingTaskObjectWithLine = pendingTaskObject.newLine();
//   const pendingTaskList = await pendingTaskObjectWithLine.query;

//   const totalCountBlock = await PendingTask.countDocuments({
//     line: "Block",
//   });

//   const totalCountCrank = await PendingTask.countDocuments({
//     line: "Crank",
//   });

//   const totalCountHead = await PendingTask.countDocuments({
//     line: "Head",
//   });

//   let pendingData = [];

//   pendingTaskList.forEach((item) => {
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

//     pendingData = [...pendingData, { line, processList, counts }];
//   });

//   pendingData.sort((a, b) => {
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

  /*
  pendingData.forEach((pData) => {
    pData.processList.forEach((pl) => {
      pl.processData.forEach((pd) => {
        console.log(pd.checkItem);
        var ckItem = CheckItemModel.find({_id: pd.checkItem});
        console.log(ckItem);
      });
    });
  });
  */

//   return res.status(200).json({
//     success: true,
//     pendingData,
//     totalCount: { totalCountBlock, totalCountCrank, totalCountHead },
//   });
// });

exports.getPendingTaskReport = catchAsyncError(async (req, res, next) => {
  // Use the same robust query and date filtering as getPendingTaskList
  return exports.getPendingTaskList(req, res, next);
});

exports.updateResult = async (req, res) => {
  try {
    const { id } = req.params;
    const { result } = req.body;

    const data = await PendingTask.findByIdAndUpdate(id, { result: result });

    if (!data) {
      return res.status(404).send("Data not found");
    }

    res.send(data);
  } catch (error) {
    console.error(error);
    return res.status(500).send("Server Error");
  }
};




//age filtering code by sanjana

// exports.getPendingTasksByAge = catchAsyncError(async (req, res, next) => {
//   const { ageRange } = req.query; // Expected values: '1-10', '11-20', '20+'
  
//   const currentDate = new Date();
  
//   // Helper function to calculate days difference
//   const calculateDaysOld = (entryDates) => {
//     if (!entryDates || entryDates.length === 0) return 0;
    
//     // Get the earliest entry date
//     const earliestDate = new Date(Math.min(...entryDates.map(date => new Date(date))));
//     const timeDiff = currentDate.getTime() - earliestDate.getTime();
//     return Math.ceil(timeDiff / (1000 * 3600 * 24));
//   };

//   // Helper function to check if task falls within age range
//   const isInAgeRange = (daysOld, range) => {
//     switch (range) {
//       case '1-10':
//         return daysOld >= 1 && daysOld <= 10;
//       case '11-20':
//         return daysOld >= 11 && daysOld <= 20;
//       case '20+':
//         return daysOld > 20;
//       default:
//         return true; // If no range specified, return all
//     }
//   };

//   // First, get all pending tasks and filter by age at the document level
//   let matchCriteria = { result: "PENDING" };
  
//   // Apply other filters from query parameters (pS, line, rS, etc.)
//   if (req.query.pS) {
//     matchCriteria.pS = req.query.pS;
//   }
  
//   if (req.query.line) {
//     matchCriteria.line = req.query.line;
//   }
  
//   if (req.query.rS) {
//     matchCriteria.rS = req.query.rS;
//   }
  
//   // If we have an age range, we need to filter by date
//   if (ageRange) {
//     const currentDate = new Date();
    
//     switch (ageRange) {
//       case '1-10':
//         const tenDaysAgo = new Date(currentDate);
//         tenDaysAgo.setDate(tenDaysAgo.getDate() - 10);
//         const oneDayAgo = new Date(currentDate);
//         oneDayAgo.setDate(oneDayAgo.getDate() - 1);
        
//         matchCriteria.entryDates = {
//           $elemMatch: {
//             $lte: oneDayAgo,
//             $gte: tenDaysAgo
//           }
//         };
//         break;
        
//       case '11-20':
//         const twentyDaysAgo = new Date(currentDate);
//         twentyDaysAgo.setDate(twentyDaysAgo.getDate() - 20);
//         const elevenDaysAgo = new Date(currentDate);
//         elevenDaysAgo.setDate(elevenDaysAgo.getDate() - 11);
        
//         matchCriteria.entryDates = {
//           $elemMatch: {
//             $lte: elevenDaysAgo,
//             $gte: twentyDaysAgo
//           }
//         };
//         break;
        
//       case '20+':
//         const twentyOneDaysAgo = new Date(currentDate);
//         twentyOneDaysAgo.setDate(twentyOneDaysAgo.getDate() - 21);
        
//         matchCriteria.entryDates = {
//           $elemMatch: {
//             $lte: twentyOneDaysAgo
//           }
//         };
//         break;
//     }
//   }

//   // Get filtered pending tasks with populated checkItem references
//   const filteredTasks = await PendingTask.find(matchCriteria).populate('checkItem');

//   // Now group the filtered tasks by line and process and fetch latest daily status for each
//   let pendingData = [];
//   const lineGroups = {};

//   // Process each task and fetch its latest daily status
//   for (const task of filteredTasks) {
//     const daysOld = calculateDaysOld(task.entryDates);
    
//     if (!lineGroups[task.line]) {
//       lineGroups[task.line] = {};
//     }
    
//     if (!lineGroups[task.line][task.processNo]) {
//       lineGroups[task.line][task.processNo] = [];
//     }
    
//     // Fetch latest daily status for this checkItem
//     let latestDailyStatus = null;
//     try {
//       latestDailyStatus = await DailyStatus.findOne({ 
//         checkItem: task.checkItem._id 
//       }).sort({ updatedAt: -1 });
//     } catch (error) {
//       console.error("Error fetching daily status:", error);
//     }
    
//     // Extract latest actual values from daily status
//     let latestActualValue = "N/A";
//     let lastCompletedDate = "N/A";
    
//     if (latestDailyStatus) {
//       if (latestDailyStatus.m_spec && latestDailyStatus.m_spec.length > 0) {
//         latestActualValue = latestDailyStatus.m_spec
//           .map(spec => spec.m_value || "")
//           .filter(val => val !== "")
//           .join(", ") || "N/A";
//       }
      
//       // Get last completed date from daily status
//       if (latestDailyStatus.result === "OK" || latestDailyStatus.result === "NG") {
//         lastCompletedDate = latestDailyStatus.checkedAt || latestDailyStatus.updatedAt || "N/A";
//       }
//     }
    
//     lineGroups[task.line][task.processNo].push({
//       id: task._id,
//       checkItem: task.checkItem,
//       result: task.result,
//       pS: task.pS,
//       entryDates: task.entryDates,
//       rS: task.rS,
//       daysOld: daysOld,
//       // Add detailed fields from populated checkItem
//       workDetail: task.checkItem?.workDetail || "N/A",
//       frequency: task.checkItem?.cycle || "N/A",
//       measurement: task.checkItem?.m_spec?.map(spec => `${spec.m_lable}(${spec.m_unit})`).join(", ") || "N/A",
//       standardValue: task.checkItem?.m_spec?.map(spec => spec.m_criteria || "").join(", ") || "N/A",
//       latestActualValue: latestActualValue,
//       lastCompletedDate: lastCompletedDate
//     });
//   }

//   // Convert grouped data to the expected format
//   Object.keys(lineGroups).forEach((line) => {
//     let processList = [];
    
//     Object.keys(lineGroups[line]).forEach((processNo) => {
//       processList.push({
//         processNo: processNo,
//         processData: lineGroups[line][processNo]
//       });
//     });
    
//     // Sort process list
//     processList.sort((a, b) => {
//       if (a.processNo < b.processNo) return -1;
//       if (a.processNo > b.processNo) return 1;
//       return 0;
//     });
    
//     const counts = {};
//     processList.forEach((el) => {
//       counts[el.processNo] = el.processData.length;
//     });
    
//     pendingData.push({
//       line: line,
//       processList: processList,
//       counts: counts
//     });
//   });

//   // Sort by line
//   pendingData.sort((a, b) => {
//     if (a.line < b.line) return -1;
//     if (a.line > b.line) return 1;
//     return 0;
//   });

//   // Calculate totals for each age range
//   const ageSummary = {
//     '1-10': 0,
//     '11-20': 0,
//     '20+': 0
//   };

//   // Get all pending tasks for summary calculation
//   const allPendingTasks = await PendingTask.find({ result: "PENDING" });
  
//   allPendingTasks.forEach((task) => {
//     const daysOld = calculateDaysOld(task.entryDates);
//     if (daysOld >= 1 && daysOld <= 10) {
//       ageSummary['1-10']++;
//     } else if (daysOld >= 11 && daysOld <= 20) {
//       ageSummary['11-20']++;
//     } else if (daysOld > 20) {
//       ageSummary['20+']++;
//     }
//   });

//   return res.status(200).json({
//     success: true,
//     pendingData: pendingData,
//     ageRange: ageRange || 'all',
//     ageSummary: ageSummary,
//     totalFiltered: pendingData.reduce((total, line) => {
//       return total + line.processList.reduce((lineTotal, process) => {
//         return lineTotal + process.processData.length;
//       }, 0);
//     }, 0)
//   });
// });



exports.getPendingTasksByAge = catchAsyncError(async (req, res, next) => {
  let { ageRange } = req.query; // Expected values: '1-10', '11-20', '20+'
  if (ageRange) {
    ageRange = String(ageRange).trim();
    // Handle URL decoding where '+' becomes a space ('20 ' -> '20+')
    if (ageRange === "20" || ageRange === "20 " || ageRange === ">20") {
      ageRange = "20+";
    }
  }

  try {
    const result = await computeLivePendingData({
      CheckItemModel: HeadModel,
      DailyStatusModel: DailyStatus,
      query: req.query,
      ageRange,
    });

    return res.status(200).json({
      success: true,
      pendingData: result.pendingData,
      ageRange: ageRange || "all",
      ageSummary: result.ageSummary,
      totalFiltered: result.totalFiltered,
      targetDate: result.targetDate,
    });
  } catch (error) {
    console.error("Error in getPendingTasksByAge:", error);
    console.error("Error stack:", error.stack);
    return next(new ErrorHandler(`Failed to fetch pending tasks by age: ${error.message}`, 500));
  }
});