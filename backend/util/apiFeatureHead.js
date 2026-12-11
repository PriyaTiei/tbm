class ApiFeatureHead {
  constructor(query, queryStr) {
    this.query = query;
    this.queryStr = queryStr;
    this.newQueryStr = queryStr;
  }

  search() {
    const keyword = this.queryStr.dept
      ? {
        pS: {
          $regex: this.queryStr.dept,
          $options: "i",
        },
      }
      : {};

    this.query = this.query.find({ ...keyword });
    this.newQueryStr = { ...keyword };

    return this;
  }
  filter() {
    let newQueryStr = { ...this.queryStr };
    const removeItems = ["dept", "page", "limit"];
    removeItems.forEach((item) => delete newQueryStr[item]);

    if (newQueryStr.d !== undefined && newQueryStr.d !== null && newQueryStr.d !== "") {
      const dNum = Number(newQueryStr.d);
      const dArr = [9999, dNum];
      if (dNum === 0 && !dArr.includes(7)) dArr.push(7);
      if (dNum === 7 && !dArr.includes(0)) dArr.push(0);
      newQueryStr = { ...newQueryStr, d: { $in: dArr } };
    }

    newQueryStr = newQueryStr.w
      ? { ...newQueryStr, w: { $in: [9999, Number(newQueryStr.w)] } }
      : { ...newQueryStr };

    newQueryStr = newQueryStr.m
      ? { ...newQueryStr, m: { $in: [9999, Number(newQueryStr.m)] } }
      : { ...newQueryStr };

    newQueryStr = newQueryStr.y
      ? { ...newQueryStr, y: { $in: [9999, Number(newQueryStr.y)] } }
      : { ...newQueryStr };

    if (newQueryStr.line) {
      const lineLower = String(newQueryStr.line).toLowerCase().trim();
      if (lineLower === "assembly" || lineLower === "all assembly") {
        newQueryStr.line = { $regex: "assembly", $options: "i" };
      } else if (lineLower === "machining" || lineLower === "all machining") {
        newQueryStr.line = { $regex: "block|crank|head|cam", $options: "i" };
      } else if (lineLower === "other lines" || lineLower === "other parts") {
        newQueryStr.line = { $not: { $regex: "assembly|block|crank|head|cam", $options: "i" } };
      }
    }

    if (!newQueryStr.hasOwnProperty("isDeleted") && !newQueryStr.$or) {
      newQueryStr.$or = [
        { isDeleted: { $exists: false } },
        { isDeleted: false },
      ];
    }

    this.query = this.query.find(newQueryStr);
    this.newQueryStr = { ...newQueryStr };
    return this;
  }
  pagination(docPerPage) {
    let page = this.queryStr.page || 1;
    const skip = docPerPage * (page - 1);
    this.query = this.query.find().skip(skip).limit(docPerPage);
    return this;
  }

  match(options = {}) {
    let newQueryStr = { ...this.queryStr };
    const removeItems = ["dept", "page", "limit"];
    removeItems.forEach((item) => delete newQueryStr[item]);
    console.log(newQueryStr);

    if (newQueryStr.d !== undefined && newQueryStr.d !== null && newQueryStr.d !== "") {
      const dNum = Number(newQueryStr.d);
      const isSunday = dNum === 0 || dNum === 7;
      let dArr;
      if (options.excludeDailyOnSunday && isSunday) {
        // Daily/wildcard (9999) items do not apply on Sundays unless Sunday (0 or 7) is explicit.
        dArr = [0, 7];
      } else {
        dArr = [9999, dNum];
        if (dNum === 0 && !dArr.includes(7)) dArr.push(7);
        if (dNum === 7 && !dArr.includes(0)) dArr.push(0);
      }
      newQueryStr = { ...newQueryStr, d: { $in: dArr } };
    }

    newQueryStr = newQueryStr.w
      ? { ...newQueryStr, w: { $in: [9999, Number(newQueryStr.w)] } }
      : { ...newQueryStr };

    newQueryStr = newQueryStr.m
      ? { ...newQueryStr, m: { $in: [9999, Number(newQueryStr.m)] } }
      : { ...newQueryStr };

    newQueryStr = newQueryStr.y
      ? { ...newQueryStr, y: { $in: [9999, Number(newQueryStr.y)] } }
      : { ...newQueryStr };



    // The below line of code is to search cards based on OP number
    const keyword1 = this.newQueryStr.processNo
      ? {
        processNo: {
          $regex: this.newQueryStr.processNo,
          $options: "i",
        },
      }
      : {};
    // The below line of code is to search cards based on card number
    const keyword2 = this.newQueryStr.cardNo
      ? {
        cardNo: {
          $regex: this.newQueryStr.cardNo,
          $options: "i",
        },
      }
      : {};

    // Updating the search query with revised filter parameters
    newQueryStr = { ...newQueryStr, ...keyword1, ...keyword2 };

    if (newQueryStr.line) {
      const lineLower = String(newQueryStr.line).toLowerCase().trim();
      if (lineLower === "assembly" || lineLower === "all assembly") {
        newQueryStr.line = { $regex: "assembly", $options: "i" };
      } else if (lineLower === "machining" || lineLower === "all machining") {
        newQueryStr.line = { $regex: "block|crank|head|cam", $options: "i" };
      } else if (lineLower === "other lines" || lineLower === "other parts") {
        newQueryStr.line = { $not: { $regex: "assembly|block|crank|head|cam", $options: "i" } };
      }
    }

    if (!newQueryStr.hasOwnProperty("isDeleted") && !newQueryStr.$or) {
      newQueryStr.$or = [
        { isDeleted: { $exists: false } },
        { isDeleted: false },
      ];
    }

    this.newQueryStr = { ...newQueryStr };

    //    console.log(this.newQueryStr);

    this.query = this.query.aggregate([
      { $match: newQueryStr },
      {
        $group: {
          _id: { line: "$line" },
          processList: { $push: "$processNo" },
          // itemCount: { $sum: 1 },
        },
      },
    ]);
    //    console.log(this.query);
    console.log("this.newQueryStr", this.newQueryStr)
    return this;
  }
}

module.exports = ApiFeatureHead;
