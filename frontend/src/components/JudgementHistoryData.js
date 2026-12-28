import React, { useState, useEffect, useMemo, useRef } from "react";
import { useLocation } from "react-router-dom";
import axios from "axios";
import { useSelector } from "react-redux";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import { toast } from "react-toastify";
import { getActivePlantInfo } from "../config/plantEquipmentMaster";
import "./trend.css";

const formatEntryYMD = (entryFor, checkedAt) => {
  if (entryFor) {
    const str = String(entryFor).trim();
    const ymdMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (ymdMatch) {
      return `${ymdMatch[1]}-${ymdMatch[2].padStart(2, "0")}-${ymdMatch[3].padStart(2, "0")}`;
    }
    const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (dmyMatch) {
      return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, "0")}-${dmyMatch[1].padStart(2, "0")}`;
    }
  }
  if (checkedAt) {
    const dt = new Date(checkedAt);
    if (!isNaN(dt.getTime())) {
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    }
  }
  return "--";
};

const formatMeasurementValue = (item) => {
  if (item.value !== undefined && item.value !== null && String(item.value).trim() !== "") {
    return item.value;
  }
  if (Array.isArray(item.m_spec) && item.m_spec.length > 0) {
    const vals = item.m_spec
      .map((s) => (s.m_value !== undefined && s.m_value !== null && s.m_value !== "" ? `${s.m_lable ? s.m_lable + ": " : ""}${s.m_value}${s.m_unit ? " " + s.m_unit : ""}` : ""))
      .filter(Boolean);
    if (vals.length > 0) return vals.join(", ");
  }
  return "-";
};

const matchesClientSearch = (item, rawSearch) => {
  const trimmed = String(rawSearch || "").trim().toLowerCase();
  if (!trimmed) return true;

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const entryDate = formatEntryYMD(item.entryFor, item.checkedAt);
  const dmySlash =
    entryDate && entryDate.length === 10
      ? `${entryDate.slice(8, 10)}/${entryDate.slice(5, 7)}/${entryDate.slice(0, 4)}`
      : "";
  const dmyDash =
    entryDate && entryDate.length === 10
      ? `${entryDate.slice(8, 10)}-${entryDate.slice(5, 7)}-${entryDate.slice(0, 4)}`
      : "";
  const checkedAtStr = item.checkedAt
    ? new Date(item.checkedAt).toLocaleString([], {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "";

  const combined = [
    item.checkedBy,
    item.user?.name,
    item.remarks,
    item.result,
    formatMeasurementValue(item),
    entryDate,
    item.entryFor,
    dmySlash,
    dmyDash,
    checkedAtStr,
    item.checkItemInfo?.line,
    item.checkItemInfo?.processNo,
    item.checkItemInfo?.workDetail,
    item.checkItemInfo?.cardNo,
    item.checkItemInfo?.group,
  ]
    .filter((v) => v !== undefined && v !== null && v !== "")
    .join(" ")
    .toLowerCase();

  return tokens.every((tok) => combined.includes(tok));
};

const JudgementHistoryData = ({ checkItem, byData = "no" }) => {
  const location = useLocation();
  const auth = useSelector((state) => state.auth);
  const filters = useSelector((state) => state.filters);
  const role = auth.user ? auth.user.role : 0;

  const { isUtilityOrFacility } = getActivePlantInfo();
  const effectiveLine = isUtilityOrFacility
    ? (filters.mainLine ?? (filters.line && filters.line !== filters.processNo ? filters.line : null))
    : filters.line;
  const selectedDateStr =
    filters.y && filters.m && filters.dt
      ? `${filters.y}-${String(filters.m).padStart(2, "0")}-${String(filters.dt).padStart(2, "0")}`
      : "";

  const [rawList, setRawList] = useState([]);
  const [totalDbCount, setTotalDbCount] = useState(0);
  const [serverPage, setServerPage] = useState(1);
  const [totalServerPages, setTotalServerPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [error, setError] = useState(null);

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [resultFilter, setResultFilter] = useState("ALL"); // ALL, OK, NG
  const [verificationFilter, setVerificationFilter] = useState("ALL"); // ALL, VERIFIED, UNVERIFIED
  const [dateScope, setDateScope] = useState(byData === "yes" ? "SELECTED" : "ALL"); // ALL | SELECTED (global mode only)
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const prevSelectedDateRef = useRef(selectedDateStr);

  // Debounce typed search so older database records beyond the latest 500 are queried cleanly
  useEffect(() => {
    const trimmed = searchTerm.trim();
    if (trimmed === submittedSearch) return undefined;
    const timer = setTimeout(() => {
      setServerPage(1);
      setSubmittedSearch(trimmed);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchTerm, submittedSearch]);

  const handleSearchSubmit = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setServerPage(1);
    setSubmittedSearch(searchTerm.trim());
  };

  const clearInlineSearch = () => {
    setSearchTerm("");
    setServerPage(1);
    setSubmittedSearch("");
  };

  // When the header date filter changes in global mode, filter logs strictly to that selected date
  useEffect(() => {
    if (
      byData === "yes" &&
      selectedDateStr &&
      selectedDateStr !== prevSelectedDateRef.current
    ) {
      setDateScope("SELECTED");
      setFromDate("");
      setToDate("");
      setServerPage(1);
    }
    prevSelectedDateRef.current = selectedDateStr;
  }, [byData, selectedDateStr]);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const handleFromDateChange = (val) => {
    setFromDate(val || "");
    setServerPage(1);
    if (val) {
      setDateScope("ALL");
      if (toDate && val > toDate) {
        setToDate(val);
      }
    }
  };

  const handleToDateChange = (val) => {
    setToDate(val || "");
    setServerPage(1);
    if (val) {
      setDateScope("ALL");
      if (fromDate && val < fromDate) {
        setFromDate(val);
      }
    }
  };

  const clearDateRange = () => {
    setFromDate("");
    setToDate("");
    setServerPage(1);
  };

  const baseFilterParams = useMemo(() => {
    const params = new URLSearchParams();
    params.set("byData", byData);

    if (byData === "yes") {
      if (filters.pS) params.set("pS", filters.pS);
      if (effectiveLine) params.set("line", effectiveLine);
      if (filters.rS) params.set("rS", filters.rS);
      if (filters.group) params.set("group", filters.group);
      if (filters.processNo) params.set("processNo", filters.processNo);
      if (filters.cardNo) params.set("cardNo", filters.cardNo);
      if (fromDate || toDate) {
        if (fromDate) params.set("fromDate", fromDate);
        if (toDate) params.set("toDate", toDate);
      } else if (dateScope === "SELECTED" && selectedDateStr) {
        params.set("date", selectedDateStr);
      }
    } else if (checkItem && checkItem !== "undefined" && checkItem !== "null") {
      params.set("checkItem", checkItem);
      if (fromDate) params.set("fromDate", fromDate);
      if (toDate) params.set("toDate", toDate);
    }
    return params.toString();
  }, [
    byData,
    checkItem,
    filters.pS,
    effectiveLine,
    filters.rS,
    filters.group,
    filters.processNo,
    filters.cardNo,
    fromDate,
    toDate,
    dateScope,
    selectedDateStr,
  ]);

  const historyQueryStr = useMemo(() => {
    const params = new URLSearchParams(baseFilterParams);
    params.set("limit", "500");
    params.set("page", String(serverPage));
    if (submittedSearch) params.set("search", submittedSearch);
    if (resultFilter !== "ALL") params.set("result", resultFilter);
    if (verificationFilter !== "ALL") params.set("verification", verificationFilter);
    return params.toString();
  }, [baseFilterParams, serverPage, submittedSearch, resultFilter, verificationFilter]);

  const prevBaseParamsRef = useRef(baseFilterParams);
  useEffect(() => {
    if (baseFilterParams !== prevBaseParamsRef.current) {
      prevBaseParamsRef.current = baseFilterParams;
      if (serverPage !== 1) {
        setServerPage(1);
      }
    }
  }, [baseFilterParams, serverPage]);

  // Fetch data - safe, never queries DB with empty checkItem when byData !== "yes"
  useEffect(() => {
    if (byData !== "yes" && (!checkItem || checkItem === "undefined" || checkItem === "null")) {
      setRawList([]);
      setTotalDbCount(0);
      setTotalServerPages(1);
      setLoading(false);
      setError(null);
      return undefined;
    }

    let isMounted = true;
    setLoading(true);
    setError(null);

    const url = `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/dailyStatus/dailyStatusByCheckItem?${historyQueryStr}`;

    axios
      .get(url)
      .then((result) => {
        if (!isMounted) return;
        if (result.data.success) {
          const rows = result.data.dailyStatusAll || [];
          setRawList(rows);
          setTotalDbCount(
            result.data.total !== undefined ? Number(result.data.total) : rows.length
          );
          setTotalServerPages(Math.max(1, Number(result.data.totalPages) || 1));
        } else {
          setRawList([]);
          setTotalDbCount(0);
          setTotalServerPages(1);
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error("Error fetching judgement history:", err);
        setError("Unable to load judgement history. Please check connection.");
      })
      .finally(() => {
        if (isMounted) {
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [checkItem, byData, historyQueryStr, location.key]);

  // Toggle Verification (TL/GL/AM)
  const verifyToggle = (targetRole, currentStatus, id) => {
    const nextStatus = !currentStatus;
    // Optimistic update
    setRawList((prev) =>
      prev.map((item) =>
        item._id === id ? { ...item, [targetRole]: nextStatus } : item
      )
    );

    axios
      .put(
        `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/dailyStatus/changeVerified?role=${targetRole}&status=${nextStatus}&id=${id}`
      )
      .then((result) => {
        if (!result.data.success) {
          // Revert if failed
          setRawList((prev) =>
            prev.map((item) =>
              item._id === id ? { ...item, [targetRole]: currentStatus } : item
            )
          );
        }
      })
      .catch((err) => {
        console.error("Error updating verification:", err);
        // Revert
        setRawList((prev) =>
          prev.map((item) =>
            item._id === id ? { ...item, [targetRole]: currentStatus } : item
          )
        );
      });
  };

  // Render Verification Cell
  const renderVerificationCell = (item, targetRoleName) => {
    const isTargetRole = String(role || "").toLowerCase() === targetRoleName;
    const status = Boolean(item[targetRoleName]);

    if (isTargetRole) {
      return (
        <div className="d-inline-flex align-items-center gap-1">
          {status && (
            <i className="bi bi-check-circle-fill text-success" title="Verified"></i>
          )}
          <button
            type="button"
            className={`btn btn-sm rounded-pill px-2.5 py-0 fw-semibold ${
              status ? "btn-outline-secondary" : "btn-primary"
            }`}
            style={{ fontSize: "11px", height: "26px" }}
            onClick={() => verifyToggle(targetRoleName, status, item._id)}
          >
            {status ? "Unverify" : "Verify"}
          </button>
        </div>
      );
    }

    if (status) {
      return (
        <span className="badge bg-success-subtle text-success border border-success-subtle px-2 py-1 fw-semibold d-inline-flex align-items-center gap-1">
          <i className="bi bi-check-circle-fill"></i> Verified
        </span>
      );
    }

    return (
      <span className="badge bg-light text-muted border px-2 py-1">
        Not Verified
      </span>
    );
  };

  // Render Result Badge
  const renderResultBadge = (res) => {
    if (!res) return <span className="text-muted">--</span>;
    const upper = String(res).trim().toUpperCase();
    if (upper === "OK" || upper === "PASS") {
      return (
        <span className="badge bg-success-subtle text-success border border-success-subtle px-2.5 py-1 fw-semibold d-inline-flex align-items-center gap-1">
          <i className="bi bi-check-circle-fill"></i> OK
        </span>
      );
    }
    if (upper === "NG" || upper === "FAIL") {
      return (
        <span className="badge bg-danger text-white px-2.5 py-1 fw-semibold shadow-sm d-inline-flex align-items-center gap-1">
          <i className="bi bi-exclamation-triangle-fill"></i> NG
        </span>
      );
    }
    return (
      <span className="badge bg-warning-subtle text-warning border border-warning-subtle px-2 py-1 fw-semibold">
        {res}
      </span>
    );
  };

  // Filtered List calculation
  const filteredList = useMemo(() => {
    return rawList.filter((item) => {
      // 1. Result filter
      if (resultFilter !== "ALL") {
        const itemResult = String(item.result || "").trim().toUpperCase();
        if (resultFilter === "OK" && itemResult !== "OK" && itemResult !== "PASS") return false;
        if (resultFilter === "NG" && itemResult !== "NG" && itemResult !== "FAIL") return false;
      }

      // 2. Verification filter
      if (verificationFilter === "VERIFIED") {
        if (!item.tl && !item.gl && !item.am) return false;
      } else if (verificationFilter === "UNVERIFIED") {
        if (item.tl && item.gl && item.am) return false;
      }

      // 3. Instant local search (matches cardNo, alternate dates, multi-token, etc.)
      if (searchTerm.trim() !== "" && !matchesClientSearch(item, searchTerm)) {
        return false;
      }

      return true;
    });
  }, [rawList, resultFilter, verificationFilter, searchTerm]);

  // Counts for pills
  const okCount = useMemo(() => {
    return rawList.filter((i) => {
      const r = String(i.result || "").trim().toUpperCase();
      return r === "OK" || r === "PASS";
    }).length;
  }, [rawList]);

  const ngCount = useMemo(() => {
    return rawList.filter((i) => {
      const r = String(i.result || "").trim().toUpperCase();
      return r === "NG" || r === "FAIL";
    }).length;
  }, [rawList]);

  // Reset to page 1 on filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchTerm,
    submittedSearch,
    resultFilter,
    verificationFilter,
    pageSize,
    serverPage,
    dateScope,
    fromDate,
    toDate,
    selectedDateStr,
    filters.pS,
    effectiveLine,
    filters.rS,
    filters.group,
    filters.processNo,
    filters.cardNo,
  ]);

  // Paginated List
  const totalItems = filteredList.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);
  const currentItems = filteredList.slice(startIndex, endIndex);

  // Stream all matching completed tasks from backend as CSV (supports large datasets)
  const exportAllToCsv = async () => {
    if (exportingCsv) return;
    if (byData !== "yes" && (!checkItem || checkItem === "undefined" || checkItem === "null")) {
      toast.warning("No check item selected to export.");
      return;
    }

    setExportingCsv(true);
    try {
      const params = new URLSearchParams(baseFilterParams);
      if (resultFilter !== "ALL") params.set("result", resultFilter);
      if (verificationFilter !== "ALL") params.set("verification", verificationFilter);
      if (searchTerm.trim() !== "") params.set("search", searchTerm.trim());

      const url = `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}/dailyStatus/exportCompleted?${params.toString()}`;
      const res = await axios.get(url, {
        responseType: "blob",
        timeout: 120000,
      });

      const blob = res.data;
      if (blob && blob.size < 512) {
        const preview = await blob.text();
        if (preview.trim().split(/\r?\n/).length <= 1) {
          toast.info("No completed tasks match the selected date range and filters.");
          return;
        }
      }

      const disposition = res.headers?.["content-disposition"] || "";
      const fnameMatch = disposition.match(/filename="?([^"]+)"?/i);
      const fallbackTag =
        fromDate || toDate
          ? `${fromDate || "start"}_to_${toDate || "latest"}`
          : dateScope === "SELECTED" && selectedDateStr
          ? selectedDateStr
          : `ALL_${new Date().toISOString().slice(0, 10)}`;
      const filename = fnameMatch ? fnameMatch[1] : `Completed_Tasks_${fallbackTag}.csv`;

      saveAs(blob, filename);
      toast.success("CSV download started.");
    } catch (err) {
      console.error("Failed to download completed tasks CSV:", err);
      toast.error(err?.response?.data?.message || "Failed to download CSV. Please try again.");
    } finally {
      setExportingCsv(false);
    }
  };

  // Download Excel (currently loaded table view)
  const exportToExcel = () => {
    if (filteredList.length === 0) {
      alert("No records to export");
      return;
    }

    const data = filteredList.map((item, index) => {
      const row = {
        "S.No": index + 1,
        "Entry Date": formatEntryYMD(item.entryFor, item.checkedAt),
      };
      if (byData === "yes") {
        row["Area / Line"] = item.checkItemInfo?.line || "--";
        row["Sub Area / OP No"] = item.checkItemInfo?.processNo || "--";
        row["Work Detail"] = item.checkItemInfo?.workDetail || "--";
      }
      row["Result"] = item.result || "--";
      row["Value"] = formatMeasurementValue(item);
      row["Remarks"] = item.remarks || "--";
      row["Checked By"] = item.checkedBy || "--";
      row["Checked At"] = item.checkedAt
        ? new Date(item.checkedAt).toLocaleString([], {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })
        : "--";
      row["TL Verified"] = item.tl ? "Verified" : "Not Verified";
      row["GL Verified"] = item.gl ? "Verified" : "Not Verified";
      row["AM Verified"] = item.am ? "Verified" : "Not Verified";
      return row;
    });

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Judgement History");
    XLSX.writeFile(wb, `Judgement_History_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="card border-0 shadow-sm rounded-4 overflow-hidden mb-3">
      {/* Header Bar */}
      <div className="d-flex flex-wrap align-items-center justify-content-between px-3 px-md-4 py-3 bg-white border-bottom gap-2">
        <div className="d-flex align-items-center gap-3">
          <div className="bg-primary bg-opacity-10 text-primary p-2 rounded-3 d-inline-flex align-items-center justify-content-center">
            <i className="bi bi-clock-history fs-5"></i>
          </div>
          <div>
            <h6 className="mb-0 fw-bold text-dark d-flex align-items-center gap-2">
              Judgement History Logs
              <span className="badge bg-light text-primary border rounded-pill fw-normal">
                {totalDbCount > rawList.length
                  ? `${rawList.length} shown of ${totalDbCount} total`
                  : `${rawList.length} total`}
              </span>
            </h6>
            <small className="text-muted">
              {byData === "yes" ? (
                fromDate || toDate ? (
                  <>
                    Showing logs from <strong>{fromDate || "start"}</strong> to{" "}
                    <strong>{toDate || "latest"}</strong>
                  </>
                ) : dateScope === "SELECTED" && selectedDateStr ? (
                  <>
                    Showing logs for <strong>{selectedDateStr}</strong> · Click{" "}
                    <strong>All Dates</strong> to view all logs
                  </>
                ) : (
                  <>
                    Showing <strong>All Dates</strong> inspection logs
                  </>
                )
              ) : (
                "Inspection results, remarks, and verification status"
              )}
            </small>
          </div>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          {/* Date Range Filter placed right before download controls */}
          <div className="d-flex align-items-center gap-1 bg-light border rounded-pill px-2.5 py-1">
            <span className="text-muted fw-semibold" style={{ fontSize: "11px" }}>
              <i className="bi bi-calendar-range me-1 text-primary"></i>From:
            </span>
            <input
              type="date"
              className="border-0 bg-transparent text-dark"
              style={{ fontSize: "11px", outline: "none" }}
              value={fromDate}
              max={toDate || undefined}
              onChange={(e) => handleFromDateChange(e.target.value)}
              aria-label="Export From Date"
            />
            <span className="text-muted fw-semibold ms-1" style={{ fontSize: "11px" }}>
              To:
            </span>
            <input
              type="date"
              className="border-0 bg-transparent text-dark"
              style={{ fontSize: "11px", outline: "none" }}
              value={toDate}
              min={fromDate || undefined}
              onChange={(e) => handleToDateChange(e.target.value)}
              aria-label="Export To Date"
            />
            {(fromDate || toDate) && (
              <button
                type="button"
                className="btn btn-link btn-sm p-0 ms-1 text-secondary text-decoration-none"
                style={{ fontSize: "11px" }}
                onClick={clearDateRange}
                title="Clear From / To date range"
              >
                <i className="bi bi-x-circle-fill"></i>
              </button>
            )}
          </div>

          <button
            type="button"
            className="btn btn-sm btn-success rounded-pill px-3 py-1.5 fw-semibold d-inline-flex align-items-center gap-1.5 shadow-sm"
            onClick={exportAllToCsv}
            disabled={exportingCsv}
            title="Download all matching completed tasks as CSV (no 500-row cap)"
          >
            <i className={`bi ${exportingCsv ? "bi-hourglass-split" : "bi-filetype-csv"}`}></i>
            <span>
              {exportingCsv
                ? "Downloading CSV..."
                : resultFilter !== "ALL" || verificationFilter !== "ALL" || searchTerm.trim() !== ""
                ? "Download Filtered CSV"
                : totalDbCount > 0
                ? `Download All CSV (${totalDbCount})`
                : "Download All CSV"}
            </span>
          </button>

          <button
            type="button"
            className="btn btn-sm btn-outline-success rounded-pill px-3 py-1.5 fw-semibold d-inline-flex align-items-center gap-1.5 shadow-sm"
            onClick={exportToExcel}
            disabled={filteredList.length === 0}
            title="Export loaded table rows to Excel (.xlsx)"
          >
            <i className="bi bi-file-earmark-excel-fill"></i>
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="d-flex flex-wrap align-items-center justify-content-between p-3 bg-light border-bottom gap-3">
        {/* Search Input + Explicit Search Button (queries full DB, not capped to latest 500) */}
        <form
          onSubmit={handleSearchSubmit}
          className="d-flex align-items-center gap-1.5"
          style={{ minWidth: "260px", maxWidth: "430px", flex: 1 }}
        >
          <div className="position-relative flex-grow-1">
            <i
              className="bi bi-search position-absolute text-muted"
              style={{ left: "10px", top: "50%", transform: "translateY(-50%)", fontSize: "12px" }}
            ></i>
            <input
              type="text"
              className="form-control form-control-sm ps-4 pe-4 rounded-pill"
              placeholder="Search OP, card no, work detail, name, date..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ fontSize: "12px", height: "32px", borderColor: "#cbd5e1" }}
            />
            {searchTerm && (
              <button
                type="button"
                className="btn btn-sm position-absolute text-muted p-0"
                style={{ right: "10px", top: "50%", transform: "translateY(-50%)" }}
                onClick={clearInlineSearch}
                title="Clear search"
              >
                <i className="bi bi-x-circle-fill"></i>
              </button>
            )}
          </div>
          <button
            type="submit"
            className="btn btn-sm btn-primary rounded-pill px-3 fw-semibold shadow-sm"
            style={{ fontSize: "11px", height: "32px", whiteSpace: "nowrap" }}
            disabled={loading}
            title="Search across all inspection logs in database"
          >
            Search
          </button>
        </form>

        {/* Result Filter Tabs */}
        <div className="d-flex align-items-center gap-1 bg-white p-1 rounded-pill border shadow-sm">
          <button
            type="button"
            className={`btn btn-sm rounded-pill px-3 py-1 fw-semibold transition-all ${
              resultFilter === "ALL"
                ? "btn-primary text-white shadow-sm"
                : "btn-light text-secondary border-0"
            }`}
            style={{ fontSize: "11px" }}
            onClick={() => {
              setServerPage(1);
              setResultFilter("ALL");
            }}
          >
            All {resultFilter === "ALL" ? `(${rawList.length})` : totalDbCount > 0 ? `(${totalDbCount})` : ""}
          </button>
          <button
            type="button"
            className={`btn btn-sm rounded-pill px-3 py-1 fw-semibold transition-all ${
              resultFilter === "OK"
                ? "btn-success text-white shadow-sm"
                : "btn-light text-secondary border-0"
            }`}
            style={{ fontSize: "11px" }}
            onClick={() => {
              setServerPage(1);
              setResultFilter("OK");
            }}
          >
            OK {resultFilter === "ALL" ? `(${okCount})` : resultFilter === "OK" ? `(${totalDbCount || rawList.length})` : ""}
          </button>
          <button
            type="button"
            className={`btn btn-sm rounded-pill px-3 py-1 fw-semibold transition-all ${
              resultFilter === "NG"
                ? "btn-danger text-white shadow-sm"
                : "btn-light text-secondary border-0"
            }`}
            style={{ fontSize: "11px" }}
            onClick={() => {
              setServerPage(1);
              setResultFilter("NG");
            }}
          >
            NG {resultFilter === "ALL" ? `(${ngCount})` : resultFilter === "NG" ? `(${totalDbCount || rawList.length})` : ""}
          </button>
        </div>

        {/* Date Scope Toggle on Global Judgement History */}
        {byData === "yes" && (
          <div className="d-flex align-items-center gap-1.5 bg-white p-1 rounded-pill border shadow-sm">
            <button
              type="button"
              className={`btn btn-sm rounded-pill px-3 py-1 fw-semibold transition-all d-inline-flex align-items-center gap-1 ${
                dateScope === "ALL" && !fromDate && !toDate
                  ? ""
                  : "btn-light text-secondary border"
              }`}
              style={
                dateScope === "ALL" && !fromDate && !toDate
                  ? {
                      fontSize: "11px",
                      background: "linear-gradient(135deg, #d97706 0%, #f59e0b 100%)",
                      color: "#ffffff",
                      border: "1px solid #d97706",
                      boxShadow: "0 2px 6px rgba(217, 119, 6, 0.35)",
                    }
                  : {
                      fontSize: "11px",
                      borderColor: "#e2e8f0",
                    }
              }
              onClick={() => {
                setDateScope("ALL");
                clearDateRange();
                setServerPage(1);
              }}
              title="Show inspection logs across all dates (ignores header date filter)"
            >
              <i className="bi bi-calendar3"></i>
              <span>All Dates</span>
            </button>
            {selectedDateStr && (
              <button
                type="button"
                className={`btn btn-sm rounded-pill px-3 py-1 fw-semibold transition-all d-inline-flex align-items-center gap-1 ${
                  dateScope === "SELECTED" && !fromDate && !toDate
                    ? "btn-primary text-white shadow-sm"
                    : "btn-light text-secondary border"
                }`}
                style={{
                  fontSize: "11px",
                  ...(dateScope === "SELECTED" && !fromDate && !toDate
                    ? {}
                    : { borderColor: "#e2e8f0" }),
                }}
                onClick={() => {
                  clearDateRange();
                  setDateScope("SELECTED");
                }}
                title={`Filter logs strictly to ${selectedDateStr}`}
              >
                <i className="bi bi-calendar-check"></i>
                <span>Date: {selectedDateStr}</span>
              </button>
            )}
          </div>
        )}

        {/* Page Size Selector */}
        <div className="d-flex align-items-center gap-2 ms-auto">
          <span className="text-muted small">Show:</span>
          <select
            className="form-select form-select-sm rounded-pill"
            style={{ width: "75px", fontSize: "12px", height: "32px" }}
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
          >
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </div>
      </div>

      {/* Table Container */}
      <div
        className="table-responsive"
        style={{
          maxHeight: "58vh",
          overflowY: "auto",
          backgroundColor: "#ffffff",
        }}
      >
        <table className="table table-hover align-middle mb-0" style={{ fontSize: "12px" }}>
          <thead
            className="table-light text-uppercase sticky-top"
            style={{
              fontSize: "11px",
              letterSpacing: "0.5px",
              backgroundColor: "#f8fafc",
              borderBottom: "2px solid #e2e8f0",
              zIndex: 2,
            }}
          >
            <tr>
              <th scope="col" style={{ minWidth: "105px" }}>Entry Date</th>
              {byData === "yes" && (
                <>
                  <th scope="col" style={{ minWidth: "140px" }}>Area / Line</th>
                  <th scope="col" style={{ minWidth: "140px" }}>Sub Area / OP No</th>
                  <th scope="col" style={{ minWidth: "180px" }}>Work Detail</th>
                </>
              )}
              <th scope="col" style={{ width: "95px", textAlign: "center" }}>Result</th>
              <th scope="col" style={{ width: "80px", textAlign: "center" }}>Value</th>
              <th scope="col" style={{ minWidth: "220px" }}>Remarks</th>
              <th scope="col" style={{ minWidth: "130px" }}>Checked By</th>
              <th scope="col" style={{ minWidth: "145px" }}>Checked At</th>
              <th scope="col" style={{ width: "130px", textAlign: "center" }}>Team Lead</th>
              <th scope="col" style={{ width: "130px", textAlign: "center" }}>Group Lead</th>
              <th scope="col" style={{ width: "130px", textAlign: "center" }}>AM</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={byData === "yes" ? 12 : 9} className="text-center py-5 text-muted">
                  <div className="spinner-border spinner-border-sm text-primary me-2" role="status"></div>
                  Loading judgement history records...
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={byData === "yes" ? 12 : 9} className="text-center py-5 text-danger">
                  <i className="bi bi-exclamation-triangle-fill fs-3 d-block mb-2"></i>
                  {error}
                </td>
              </tr>
            ) : currentItems.length > 0 ? (
              currentItems.map((item, index) => {
                const entryDate = formatEntryYMD(item.entryFor, item.checkedAt);
                const checkedTime = item.checkedAt
                  ? new Date(item.checkedAt).toLocaleString([], {
                      year: "numeric",
                      month: "2-digit",
                      day: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })
                  : "--";

                return (
                  <tr key={item._id || index} className="align-middle">
                    <td className="font-monospace text-secondary" style={{ fontSize: "12px", whiteSpace: "nowrap" }}>
                      {entryDate}
                    </td>
                    {byData === "yes" && (
                      <>
                        <td className="text-dark fw-medium" style={{ fontSize: "12px" }}>
                          {item.checkItemInfo?.line || "--"}
                        </td>
                        <td className="text-secondary" style={{ fontSize: "12px" }}>
                          {item.checkItemInfo?.processNo || "--"}
                        </td>
                        <td style={{ fontSize: "12px", maxWidth: "220px", wordBreak: "break-word" }}>
                          {item.checkItemInfo?.workDetail || "--"}
                        </td>
                      </>
                    )}
                    <td style={{ textAlign: "center" }}>
                      {renderResultBadge(item.result)}
                    </td>
                    <td className="text-muted" style={{ textAlign: "center", fontSize: "12px" }}>
                      {formatMeasurementValue(item)}
                    </td>
                    <td style={{ fontSize: "12px", maxWidth: "280px", wordBreak: "break-word" }}>
                      {item.remarks || "--"}
                    </td>
                    <td className="fw-medium text-dark" style={{ fontSize: "12px", whiteSpace: "nowrap" }}>
                      {item.checkedBy || "--"}
                    </td>
                    <td className="text-secondary font-monospace" style={{ fontSize: "12px", whiteSpace: "nowrap" }}>
                      {checkedTime}
                    </td>
                    <td style={{ textAlign: "center", whiteSpace: "nowrap" }}>
                      {renderVerificationCell(item, "tl")}
                    </td>
                    <td style={{ textAlign: "center", whiteSpace: "nowrap" }}>
                      {renderVerificationCell(item, "gl")}
                    </td>
                    <td style={{ textAlign: "center", whiteSpace: "nowrap" }}>
                      {renderVerificationCell(item, "am")}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={byData === "yes" ? 12 : 9} className="text-center py-5">
                  <div className="py-4">
                    <div
                      className="d-inline-flex align-items-center justify-content-center bg-light text-secondary rounded-circle mb-3"
                      style={{ width: 56, height: 56 }}
                    >
                      <i className="bi bi-journal-x fs-2"></i>
                    </div>
                    <h6 className="fw-bold text-dark mb-1">No Judgement Records</h6>
                    <p className="text-muted small mb-0">
                      {searchTerm || resultFilter !== "ALL" || dateScope === "SELECTED" || fromDate || toDate
                        ? "No records match the current search or filter criteria."
                        : byData === "yes"
                        ? "No judgement records found for the selected filters."
                        : "No history found for this check item."}
                    </p>
                    {byData === "yes" && dateScope === "SELECTED" && !fromDate && !toDate && selectedDateStr && (
                      <div className="mt-2">
                        <small className="text-muted d-block mb-2">
                          Currently showing logs only for <strong>{selectedDateStr}</strong>.
                        </small>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary rounded-pill px-3 fw-semibold"
                          onClick={() => {
                            clearDateRange();
                            setDateScope("ALL");
                            setServerPage(1);
                          }}
                        >
                          Search Across All Dates
                        </button>
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {!loading && totalItems > 0 && (
        <div className="d-flex flex-wrap align-items-center justify-content-between px-3 px-md-4 py-2 bg-white border-top gap-2">
          <div className="text-muted small">
            Showing <span className="fw-semibold text-dark">{startIndex + 1}</span> to{" "}
            <span className="fw-semibold text-dark">{endIndex}</span> of{" "}
            <span className="fw-semibold text-dark">{totalItems}</span>{" "}
            {totalServerPages > 1
              ? `(Batch ${serverPage} of ${totalServerPages} · ${totalDbCount} total in DB)`
              : "records"}
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            {totalServerPages > 1 && (
              <div className="d-flex align-items-center gap-1 border-end pe-2">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary rounded-pill px-2.5 py-1"
                  disabled={serverPage <= 1}
                  onClick={() => setServerPage((p) => Math.max(1, p - 1))}
                  style={{ fontSize: "11px" }}
                  title="Load newer 500 records"
                >
                  <i className="bi bi-chevron-double-left me-1"></i> Newer 500
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary rounded-pill px-2.5 py-1"
                  disabled={serverPage >= totalServerPages}
                  onClick={() => setServerPage((p) => Math.min(totalServerPages, p + 1))}
                  style={{ fontSize: "11px" }}
                  title="Load older 500 records"
                >
                  Older 500 <i className="bi bi-chevron-double-right ms-1"></i>
                </button>
              </div>
            )}

            <div className="d-flex align-items-center gap-1">
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary rounded-pill px-2.5 py-1"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                style={{ fontSize: "11px" }}
              >
                <i className="bi bi-chevron-left me-1"></i> Prev
              </button>

              <span className="px-2 small fw-semibold text-secondary">
                Page {currentPage} of {totalPages}
              </span>

              <button
                type="button"
                className="btn btn-sm btn-outline-secondary rounded-pill px-2.5 py-1"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                style={{ fontSize: "11px" }}
              >
                Next <i className="bi bi-chevron-right ms-1"></i>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default JudgementHistoryData;
