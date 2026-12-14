import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import axios from "axios";
import { saveAs } from "file-saver";
import "./TbmOverallStatus.css";
import { getActivePlantInfo } from "../../config/plantEquipmentMaster";
import {
  buildTbmDashboardWorkbook,
  deriveDashboardView,
  normalizeFallbackPendingData,
} from "./tbmDashboardExport";

export default function TbmOverallStatus() {
  const location = useLocation();
  const { plant, isUtility, isFacility, isUtilityOrFacility, masterMap } = getActivePlantInfo();
  const entityLabel = isUtility ? "Plant" : isFacility ? "Area" : "Line";
  const allFilterLabel = isUtility ? "All Plants" : isFacility ? "All Areas" : "All Lines";
  const sectionLabel = isUtility ? "Utility Plants" : "Facility Areas";
  // Format today as YYYY-MM-DD
  const getTodayStr = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  };

  const [fromDate, setFromDate] = useState(getTodayStr());
  const [toDate, setToDate] = useState(getTodayStr());
  // Department: 'P' = Maintenance (TBM), 'S' = Production (Smile Card)
  const [department, setDepartment] = useState("P");
  // Line Filter: 'ALL' | '3C' (Machining) | 'ASSEMBLY'
  const [lineFilter, setLineFilter] = useState("ALL");

  const isDateRange = fromDate !== toDate;

  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState(null);
  const [dashboardData, setDashboardData] = useState(null);

  // Compute base API URL
  const getApiBaseUrl = () => {
    if (process.env.REACT_APP_HOST && process.env.REACT_APP_PORT) {
      return `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}`;
    }
    if (window.location.port) {
      return `http://${window.location.hostname}:${window.location.port}`;
    }
    return `http://${window.location.hostname || "localhost"}:5070`;
  };

  const apiBaseUrl = getApiBaseUrl();

  // Fetch Dashboard Data
  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const res = await axios.get(`${apiBaseUrl}/reports/overallTbmStatus`, {
        params: {
          fromDate: fromDate,
          toDate: toDate,
          pS: department,
          plant: plant,
        },
        timeout: 10000,
      });

      if (res.data && res.data.success) {
        setDashboardData(res.data);
        setLoading(false);
        return;
      }
    } catch (apiErr) {
      console.warn("Backend /reports/overallTbmStatus error, falling back:", apiErr.message);
    }

    // Client-side fallback
    try {
      const actualTodayStr = getTodayStr();
      const rangeStart = fromDate <= toDate ? fromDate : toDate;
      const rangeEnd = fromDate <= toDate ? toDate : fromDate;
      const fetchStart = rangeStart < actualTodayStr ? rangeStart : actualTodayStr;
      const fetchEnd = rangeEnd > actualTodayStr ? rangeEnd : actualTodayStr;

      const lines = isUtilityOrFacility
        ? Array.from(
            new Set(
              Object.keys(masterMap || {})
                .map((k) => String(k).toUpperCase().trim())
                .filter(Boolean)
            )
          )
        : ["BLOCK", "CRANK", "HEAD"];
      const linesData = [];
      const totals = {
        todaysPlan: 0,
        todaysActual: 0,
        cumPlanAod: 0,
        cumActualAod: 0,
        cumPendingAod: 0,
      };

      const normalizeEntryYMD = (rawDate) => {
        if (!rawDate) return "";
        const parts = String(rawDate).trim().split("T")[0].split(/[-/]/).map(Number);
        if (parts.length < 3 || parts.some(isNaN)) return "";
        const [y, m, d] = parts[0] > 1000 ? [parts[0], parts[1], parts[2]] : [parts[2], parts[1], parts[0]];
        return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      };

      for (const lineName of lines) {
        let todaysPlan = 0;
        let todaysActual = 0;
        let cumPlanAod = 0;
        let cumActualAod = 0;
        let pendingPlan = 0;
        let pendingActual = 0;

        try {
          const titleLine = lineName.charAt(0).toUpperCase() + lineName.slice(1).toLowerCase();
          const graphRes = await axios.post(`${apiBaseUrl}/dailyStatus/getGraphData`, {
            startDate: fetchStart,
            endDate: fetchEnd,
            pS: department,
            line: titleLine,
          });

          const totalData = graphRes.data?.totalData || {};

          Object.values(totalData).forEach((entry) => {
            const plan = Number(entry.total) || 0;
            const ok = Number(entry.totalOK) || 0;
            const ng = Number(entry.totalNG) || 0;
            const actual = ok + ng;
            const entryYMD = normalizeEntryYMD(entry.date);
            if (!entryYMD) return;

            if (entryYMD === actualTodayStr) {
              todaysPlan += plan;
              todaysActual += actual;
            }
            if (entryYMD >= rangeStart && entryYMD <= rangeEnd) {
              cumPlanAod += plan;
              cumActualAod += actual;
              if (entryYMD <= actualTodayStr) {
                pendingPlan += plan;
                pendingActual += actual;
              }
            }
          });
        } catch (lineErr) {
          console.warn(`Fallback error for line ${lineName}:`, lineErr.message);
        }

        const cumPendingAod = rangeStart > actualTodayStr ? 0 : Math.max(0, pendingPlan - pendingActual);

        totals.todaysPlan += todaysPlan;
        totals.todaysActual += todaysActual;
        totals.cumPlanAod += cumPlanAod;
        totals.cumActualAod += cumActualAod;
        totals.cumPendingAod += cumPendingAod;

        linesData.push({
          line: lineName,
          todaysPlan,
          todaysActual,
          cumPlanAod,
          cumActualAod,
          cumPendingAod,
        });
      }

      const todaysCompleted = { TOTAL: totals.cumActualAod };
      const otherDaysCompleted = { TOTAL: 0 };
      linesData.forEach((l) => {
        todaysCompleted[l.line] = l.cumActualAod || 0;
        otherDaysCompleted[l.line] = 0;
      });

      setDashboardData({
        success: true,
        plant: plant,
        todayDate: actualTodayStr,
        date: fromDate === toDate ? fromDate : `${fromDate} to ${toDate}`,
        fromDate: fromDate,
        toDate: toDate,
        isRange: fromDate !== toDate,
        pS: department,
        departmentName: department === "P"
          ? (isUtilityOrFacility ? "Inhouse" : "Maintenance (TBM)")
          : (isUtilityOrFacility ? "Vendor" : "Production (Smile Card)"),
        lines: linesData,
        total: totals,
        todaysTbmStatus: {
          todaysCompleted,
          otherDaysCompleted,
        },
      });
    } catch (fallbackErr) {
      setError("Failed to load dashboard data. Please verify your connection.");
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, department, apiBaseUrl, plant, isUtilityOrFacility, masterMap]);

  useEffect(() => {
    fetchData();
  }, [fetchData, location.key]);

  const {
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
  } = useMemo(
    () => deriveDashboardView(dashboardData, { lineFilter, isUtilityOrFacility }),
    [dashboardData, lineFilter, isUtilityOrFacility]
  );

  const actualTodayStr = dashboardData?.todayDate || getTodayStr();
  const selectedRangeLabel = isDateRange ? `${fromDate} to ${toDate}` : fromDate;
  const isSelectedToday = !isDateRange && fromDate === actualTodayStr;

  const renderMatrixRow = (label, row, { key = label, className = "", boldLabel = false } = {}) => (
    <tr key={key} className={className || undefined}>
      <td className={`cell-line${boldLabel ? " font-bold" : ""}`}>{label}</td>
      <td className="cell-num">{row.todaysPlan}</td>
      <td className="cell-num">{row.todaysActual}</td>
      <td className="cell-num">{row.cumPlanAod}</td>
      <td className="cell-num">{row.cumActualAod}</td>
      <td className="cell-num cell-pending">{row.cumPendingAod}</td>
    </tr>
  );

  // Export multi-sheet Excel Workbook (Overall Status + Pending Station Summary + Pending Task Details)
  const handleExportExcel = async () => {
    if (!dashboardData || exporting) return;
    setExporting(true);

    try {
      let exportDashboardData = dashboardData;

      try {
        const res = await axios.get(`${apiBaseUrl}/reports/overallTbmStatus`, {
          params: {
            fromDate,
            toDate,
            pS: department,
            plant,
            includeDetails: true,
          },
          timeout: 30000,
        });
        if (res.data && res.data.success) {
          exportDashboardData = res.data;
          setDashboardData(res.data);
        }
      } catch (detailErr) {
        console.warn("Failed to load backend pending details for export:", detailErr.message);
      }

      if (!Array.isArray(exportDashboardData?.pendingDetails)) {
        const rangeStart = fromDate <= toDate ? fromDate : toDate;
        const rangeEnd = fromDate <= toDate ? toDate : fromDate;
        const effectivePendingEnd = rangeEnd > actualTodayStr ? actualTodayStr : rangeEnd;

        if (rangeStart <= actualTodayStr) {
          try {
            const pendingRes = await axios.get(`${apiBaseUrl}/pendingTasks/all`, {
              params: {
                pS: department,
                fromDate: rangeStart,
                toDate: effectivePendingEnd,
              },
              timeout: 30000,
            });
            const normalized = normalizeFallbackPendingData(pendingRes.data?.pendingData || [], {
              isUtilityOrFacility,
              todayYMD: actualTodayStr,
            });
            exportDashboardData = {
              ...exportDashboardData,
              ...normalized,
            };
          } catch (fallbackErr) {
            console.warn("Fallback /pendingTasks/all export fetch failed:", fallbackErr.message);
          }
        } else {
          exportDashboardData = {
            ...exportDashboardData,
            pendingDetails: [],
            pendingStationSummary: [],
          };
        }
      }

      const workbook = await buildTbmDashboardWorkbook({
        dashboardData: exportDashboardData,
        fromDate,
        toDate,
        department,
        plant,
        isUtilityOrFacility,
        entityLabel,
        allFilterLabel,
        sectionLabel,
        lineFilter,
        actualTodayStr: exportDashboardData?.todayDate || actualTodayStr,
        selectedRangeLabel,
        isSelectedToday,
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const filename = isDateRange
        ? `TBM_Dashboard_${fromDate}_to_${toDate}.xlsx`
        : `TBM_Dashboard_${fromDate}.xlsx`;
      saveAs(blob, filename);
    } catch (exportErr) {
      console.error("Failed to export TBM Dashboard Excel:", exportErr);
      setError("Failed to generate Excel export. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="excel-dashboard-container">
      {/* Top Bar: All Controls in One Single Compact Row */}
      <div className="excel-top-bar">
        <div className="excel-header-left">
          <button
            type="button"
            className="excel-btn"
            onClick={() => {
              if (window.history.length > 1) {
                window.history.back();
              } else {
                window.location.href = "/";
              }
            }}
            title="Back to previous page"
            style={{
              textDecoration: "none",
              border: "none",
              cursor: "pointer",
              background: "transparent",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px"
            }}
          >
            <i className="bi bi-arrow-left"></i> Back
          </button>
          <h1 className="excel-main-title">TBM DASHBOARD</h1>

          {/* Department Segmented Switch */}
          <div className="segmented-group">
            <button
              className={`segmented-btn ${department === "P" ? "active" : ""}`}
              onClick={() => setDepartment("P")}
              title={isUtilityOrFacility ? "Inhouse" : "Maintenance TBM"}
            >
              <i className="bi bi-tools"></i> {isUtilityOrFacility ? "Inhouse" : "Mnt (TBM)"}
            </button>
            <button
              className={`segmented-btn ${department === "S" ? "active-blue" : ""}`}
              onClick={() => setDepartment("S")}
              title={isUtilityOrFacility ? "Vendor" : "Production Smile Card"}
            >
              <i className="bi bi-person-check"></i> {isUtilityOrFacility ? "Vendor" : "Prod (Smile Card)"}
            </button>
          </div>

          {/* Quick Line/Plant/Area Filter Controls (page-specific) */}
          {isUtilityOrFacility ? (
            <div className="segmented-group" style={{ gap: "4px", alignItems: "center" }}>
              <button
                className={`segmented-btn ${effectiveLineFilter === "ALL" ? "active" : ""}`}
                onClick={() => setLineFilter("ALL")}
              >
                {allFilterLabel}
              </button>
              <select
                className="excel-date-input"
                style={{ fontSize: "12px", padding: "3px 8px", maxWidth: "240px" }}
                value={effectiveLineFilter}
                onChange={(e) => setLineFilter(e.target.value)}
                aria-label={`Filter by ${entityLabel}`}
              >
                <option value="ALL">{allFilterLabel}</option>
                {availableLines.map((row) => (
                  <option key={row.line} value={row.line}>
                    {row.line}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="segmented-group">
              <button
                className={`segmented-btn ${effectiveLineFilter === "ALL" ? "active" : ""}`}
                onClick={() => setLineFilter("ALL")}
              >
                All Lines
              </button>
              <button
                className={`segmented-btn ${effectiveLineFilter === "3C" ? "active" : ""}`}
                onClick={() => setLineFilter("3C")}
              >
                3C Machining
              </button>
              <button
                className={`segmented-btn ${effectiveLineFilter === "ASSEMBLY" ? "active" : ""}`}
                onClick={() => setLineFilter("ASSEMBLY")}
              >
                Assembly
              </button>
            </div>
          )}
        </div>

        <div className="excel-actions">
          {/* From - To Date Filter Box */}
          <div className="excel-date-box">
            <span className="excel-date-label">From:</span>
            <input
              type="date"
              className="excel-date-input"
              value={fromDate}
              onChange={(e) => {
                const val = e.target.value;
                setFromDate(val);
                if (toDate && val > toDate) {
                  setToDate(val);
                }
              }}
            />
            <span className="excel-date-label" style={{ marginLeft: "4px" }}>To:</span>
            <input
              type="date"
              className="excel-date-input"
              value={toDate}
              min={fromDate}
              onChange={(e) => {
                const val = e.target.value;
                setToDate(val);
                if (fromDate && val < fromDate) {
                  setFromDate(val);
                }
              }}
            />
            <button
              className="excel-btn"
              style={{ padding: "2px 8px", fontSize: "11px" }}
              onClick={() => {
                const today = getTodayStr();
                setFromDate(today);
                setToDate(today);
              }}
              title="Set to Today"
            >
              Today
            </button>
            <button
              className="excel-btn"
              style={{ padding: "2px 8px", fontSize: "11px" }}
              onClick={() => {
                const now = new Date();
                const startOfMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
                setFromDate(startOfMonth);
                setToDate(getTodayStr());
              }}
              title="From start of this month to Today"
            >
              This Month
            </button>
          </div>

          <button className="excel-btn excel-btn-success" onClick={handleExportExcel} disabled={loading || exporting}>
            <i className="bi bi-file-earmark-excel"></i> {exporting ? "Exporting..." : "Export"}
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger py-1 mb-2 font-13">{error}</div>}

      {/* Main Sheet Container */}
      <div className="excel-sheet-card">
        {/* Table 1: Overall Line Status Matrix */}
        <table className="excel-grid-table">
          <thead>
            <tr>
              <th rowSpan={2} style={{ width: "25%" }}>{entityLabel}</th>
              <th colSpan={2} className="header-dark" style={{ width: "30%" }}>
                {`TODAY'S TARGET (${actualTodayStr})`}
              </th>
              <th colSpan={3} className="header-dark" style={{ width: "45%" }}>
                {`FILTERED STATUS (${selectedRangeLabel})`}
              </th>
            </tr>
            <tr>
              <th>Todays plan</th>
              <th>Todays actual</th>
              <th>Plan</th>
              <th>Actual</th>
              <th style={{ backgroundColor: "#fce4d6" }}>Pending</th>
            </tr>
          </thead>
          <tbody>
            {isUtilityOrFacility ? (
              <>
                {effectiveLineFilter === "ALL" && visibleLines.length > 0 && (
                  <tr className="excel-section-header">
                    <td colSpan={6}>{sectionLabel}</td>
                  </tr>
                )}
                {visibleLines.map((row) => renderMatrixRow(row.line, row))}
                {!loading && visibleLines.length === 0 && (
                  <tr>
                    <td colSpan={6} className="text-muted text-center py-2">
                      No records found.
                    </td>
                  </tr>
                )}
              </>
            ) : (
              <>
                {/* Production: If ALL, render 3C Machining with Subtotal, then Assembly with Subtotal */}
                {effectiveLineFilter === "ALL" && machiningLines.length > 0 && (
                  <>
                    <tr className="excel-section-header">
                      <td colSpan={6}>Machining Lines (3C)</td>
                    </tr>
                    {machiningLines.map((row) => renderMatrixRow(row.line, row))}
                    {renderMatrixRow("SUBTOTAL (3C MACHINING)", machiningTotals, {
                      key: "subtotal-3c",
                      className: "excel-subtotal-row",
                      boldLabel: true,
                    })}
                  </>
                )}

                {effectiveLineFilter === "ALL" && assemblyLines.length > 0 && (
                  <>
                    <tr className="excel-section-header">
                      <td colSpan={6}>Assembly Sublines</td>
                    </tr>
                    {assemblyLines.map((row) => renderMatrixRow(row.line, row))}
                    {renderMatrixRow("SUBTOTAL (ASSEMBLY)", assemblyTotals, {
                      key: "subtotal-assembly",
                      className: "excel-subtotal-row",
                      boldLabel: true,
                    })}
                  </>
                )}

                {/* If filtered to 3C or ASSEMBLY specifically, render visible lines directly */}
                {effectiveLineFilter !== "ALL" &&
                  visibleLines.map((row) => renderMatrixRow(row.line, row))}
              </>
            )}

            {/* Grand Total Row */}
            {renderMatrixRow(
              effectiveLineFilter === "ALL" ? "GRAND TOTAL" : `TOTAL (${effectiveLineFilter})`,
              computedTotals,
              { key: "grand-total", className: "excel-total-row", boldLabel: true }
            )}
          </tbody>
        </table>

        {/* Table 2: Today's TBM Execution Status Breakdown (Rows 10-12) */}
        <div className="excel-sub-section">
          <div style={{ flex: "1 1 auto", maxWidth: "100%", overflowX: "auto" }}>
            <h3 className="excel-sub-title">
              <i className="bi bi-card-checklist text-success"></i>{" "}
              {isSelectedToday ? "Todays TBM STATUS" : `TBM STATUS (${selectedRangeLabel})`}
            </h3>
            <table className="excel-grid-table" style={{ marginBottom: 0, width: "auto", minWidth: "500px" }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", paddingLeft: "12px", minWidth: "180px" }}>
                    Status Category
                  </th>
                  {table2Columns.map((col) => (
                    <th key={col} style={{ minWidth: "75px" }}>
                      {col}
                    </th>
                  ))}
                  <th style={{ minWidth: "75px" }}>TOTAL</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="cell-line" style={{ fontWeight: 600 }}>
                    {isSelectedToday ? "Todays: No of TBMs completed" : "In-Period: No of TBMs completed"}
                  </td>
                  {table2Columns.map((col) => (
                    <td key={col} className="cell-num">
                      {todaysCompletedMap[col] || 0}
                    </td>
                  ))}
                  <td className="cell-num font-bold">{table2Totals.todays}</td>
                </tr>
                <tr>
                  <td className="cell-line" style={{ fontWeight: 600 }}>
                    Other days: No of TBMs completed
                  </td>
                  {table2Columns.map((col) => (
                    <td key={col} className="cell-num">
                      {otherDaysCompletedMap[col] || 0}
                    </td>
                  ))}
                  <td className="cell-num font-bold">{table2Totals.other}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
