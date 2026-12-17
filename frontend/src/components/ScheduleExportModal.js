import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Modal, Button } from "react-bootstrap";
import axios from "axios";
import { saveAs } from "file-saver";
import { getActivePlantInfo } from "../config/plantEquipmentMaster";
import {
  formatYMDDisplay,
  formatDateInputYMD,
  getSchedulePresetRange,
  buildScheduledRangeWorkbook,
} from "./scheduleRangeExport";

const getApiBaseUrl = () => {
  if (process.env.REACT_APP_HOST && process.env.REACT_APP_PORT) {
    return `http://${process.env.REACT_APP_HOST}:${process.env.REACT_APP_PORT}`;
  }
  if (window.location.port) {
    return `http://${window.location.hostname}:${window.location.port}`;
  }
  return `http://${window.location.hostname || "localhost"}:5070`;
};

const PREVIEW_ROW_LIMIT = 100;

const STATUS_BADGE_CLASSES = {
  OK: "bg-success text-white",
  NG: "bg-danger text-white",
  Pending: "bg-warning text-dark",
  Upcoming: "bg-primary text-white",
};

export default function ScheduleExportModal({ show, onHide, filters }) {
  const { plant, isUtility, isFacility, isUtilityOrFacility } = getActivePlantInfo();

  const initialRange = useMemo(() => getSchedulePresetRange("NEXT_7_DAYS"), []);
  const [fromDate, setFromDate] = useState(initialRange.fromDate);
  const [toDate, setToDate] = useState(initialRange.toDate);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [excludeHolidays, setExcludeHolidays] = useState(false);
  const [ignoreLineFilter, setIgnoreLineFilter] = useState(false);

  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState(null);
  const [scheduleData, setScheduleData] = useState(null);

  const departmentLabel = useMemo(() => {
    const pS = String(filters?.pS || "").toUpperCase();
    if (isUtilityOrFacility) {
      return pS === "P" ? "Inhouse" : "Vendor";
    }
    return pS === "P" ? "Maint Dept" : "Production Dept";
  }, [filters?.pS, isUtilityOrFacility]);

  const effectiveLineLabel = useMemo(() => {
    if (ignoreLineFilter) return "All Lines (Toolbar line filter ignored)";
    const parts = [];
    if (filters?.line) parts.push(filters.line);
    if (filters?.processNo) parts.push(filters.processNo);
    if (filters?.rS) parts.push(`Check: ${filters.rS}`);
    if (filters?.group) parts.push(`Group: ${filters.group}`);
    if (filters?.cardNo) parts.push(`Card: ${filters.cardNo}`);
    return parts.length > 0 ? parts.join(" | ") : "All";
  }, [ignoreLineFilter, filters]);

  const fetchSchedulePreview = useCallback(async () => {
    if (!show || !fromDate || !toDate) return;

    setLoading(true);
    setError(null);
    try {
      const params = {
        fromDate,
        toDate,
        statusFilter,
        excludeHolidays: excludeHolidays ? "true" : "false",
      };
      if (filters?.pS) params.pS = filters.pS;
      if (filters?.rS) params.rS = filters.rS;
      if (filters?.group) params.group = filters.group;
      if (!ignoreLineFilter) {
        if (filters?.line) params.line = filters.line;
        if (filters?.processNo) params.processNo = filters.processNo;
        if (filters?.cardNo) params.cardNo = filters.cardNo;
      }

      const res = await axios.get(`${getApiBaseUrl()}/reports/scheduledRange`, {
        params,
        timeout: 20000,
      });
      setScheduleData(res.data || null);
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to load scheduled cards for the selected date range.";
      setError(msg);
      setScheduleData(null);
    } finally {
      setLoading(false);
    }
  }, [
    show,
    fromDate,
    toDate,
    statusFilter,
    excludeHolidays,
    ignoreLineFilter,
    filters?.pS,
    filters?.line,
    filters?.processNo,
    filters?.rS,
    filters?.group,
    filters?.cardNo,
  ]);

  useEffect(() => {
    if (show) {
      fetchSchedulePreview();
    }
  }, [show, fetchSchedulePreview]);

  const applyPreset = (presetKey) => {
    const { fromDate: nextFrom, toDate: nextTo } = getSchedulePresetRange(presetKey);
    setFromDate(nextFrom);
    setToDate(nextTo);
  };

  const handleDownloadExcel = async () => {
    if (!scheduleData || !Array.isArray(scheduleData.items) || scheduleData.items.length === 0) {
      return;
    }
    setDownloading(true);
    try {
      const { workbook, fileName } = await buildScheduledRangeWorkbook({
        scheduleData,
        plantLabel: plant || "TBM",
        departmentLabel,
        lineLabel: effectiveLineLabel,
        isUtility,
        isFacility,
      });
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      saveAs(blob, fileName);
    } catch (err) {
      setError(err?.message || "Failed to generate Excel workbook.");
    } finally {
      setDownloading(false);
    }
  };

  const summary = scheduleData?.summary || {};
  const allItems = Array.isArray(scheduleData?.items) ? scheduleData.items : [];
  const previewItems = allItems.slice(0, PREVIEW_ROW_LIMIT);
  const holidaysInRange = Array.isArray(scheduleData?.holidaysInRange)
    ? scheduleData.holidaysInRange
    : [];
  const todayYMD = formatDateInputYMD(new Date());

  return (
    <Modal show={show} onHide={onHide} size="xl" centered backdrop="static">
      <Modal.Header closeButton className="bg-light border-bottom">
        <Modal.Title className="fs-5 fw-bold text-dark d-flex align-items-center gap-2">
          <i className="bi bi-calendar2-week-fill text-primary"></i>
          <span>Schedule List &amp; Date-Range Excel Export (Day-by-Day)</span>
        </Modal.Title>
      </Modal.Header>

      <Modal.Body style={{ maxHeight: "76vh", overflowY: "auto" }}>
        {/* Active Toolbar Context */}
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 p-2 px-3 mb-3 rounded border bg-light small">
          <div className="d-flex flex-wrap align-items-center gap-2">
            <span className="fw-semibold text-secondary">Active Scope:</span>
            <span className="badge bg-primary">{departmentLabel}</span>
            <span className="badge bg-secondary">{effectiveLineLabel}</span>
          </div>
          {(filters?.line || filters?.processNo || filters?.cardNo) && (
            <div className="form-check form-switch mb-0">
              <input
                className="form-check-input"
                type="checkbox"
                id="scheduleIgnoreLineFilter"
                checked={ignoreLineFilter}
                onChange={(e) => setIgnoreLineFilter(e.target.checked)}
              />
              <label className="form-check-label text-dark fw-medium" htmlFor="scheduleIgnoreLineFilter">
                Include all {isUtility ? "Plants" : isFacility ? "Areas" : "Lines"} in {departmentLabel}
              </label>
            </div>
          )}
        </div>

        {/* Date Range, Quick Presets, Status Filter & Holiday Toggle */}
        <div className="row g-2 align-items-end mb-3">
          <div className="col-6 col-md-2">
            <label className="form-label small fw-semibold mb-1" htmlFor="scheduleFromDate">
              From Date
            </label>
            <input
              id="scheduleFromDate"
              type="date"
              className="form-control form-control-sm"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </div>
          <div className="col-6 col-md-2">
            <label className="form-label small fw-semibold mb-1" htmlFor="scheduleToDate">
              To Date
            </label>
            <input
              id="scheduleToDate"
              type="date"
              className="form-control form-control-sm"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>
          <div className="col-12 col-md-4">
            <label className="form-label small fw-semibold mb-1" htmlFor="scheduleStatusFilter">
              Status Filter
            </label>
            <select
              id="scheduleStatusFilter"
              className="form-select form-select-sm"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Scheduled (Completed + Pending + Upcoming)</option>
              <option value="REMAINING">Remaining Work Only (Pending + Upcoming)</option>
              <option value="UPCOMING">Upcoming Only (Future &gt; {formatYMDDisplay(todayYMD)})</option>
              <option value="PENDING">Pending Only (Due &lt;= {formatYMDDisplay(todayYMD)})</option>
              <option value="COMPLETED">Completed Only (OK / NG)</option>
            </select>
          </div>
          <div className="col-12 col-md-4 d-flex flex-column justify-content-end">
            <div className="form-check mb-1">
              <input
                className="form-check-input"
                type="checkbox"
                id="scheduleExcludeHolidays"
                checked={excludeHolidays}
                onChange={(e) => setExcludeHolidays(e.target.checked)}
              />
              <label className="form-check-label small fw-medium" htmlFor="scheduleExcludeHolidays">
                Exclude Holiday Dates from List &amp; Excel
              </label>
            </div>
            <div className="d-flex flex-wrap gap-1">
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm py-0 px-2"
                onClick={() => applyPreset("NEXT_7_DAYS")}
              >
                Next 7 Days
              </button>
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm py-0 px-2"
                onClick={() => applyPreset("NEXT_30_DAYS")}
              >
                Next 30 Days
              </button>
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm py-0 px-2"
                onClick={() => applyPreset("THIS_MONTH")}
              >
                This Month
              </button>
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm py-0 px-2"
                onClick={() => applyPreset("NEXT_MONTH")}
              >
                Next Month
              </button>
            </div>
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="alert alert-danger py-2 small" role="alert">
            <i className="bi bi-exclamation-triangle-fill me-2"></i>
            {error}
          </div>
        )}

        {/* Summary Strip */}
        {!loading && scheduleData && (
          <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
            <span className="badge rounded-pill bg-dark px-3 py-2">
              Total Scheduled: {summary.totalScheduled ?? 0}
            </span>
            <span className="badge rounded-pill bg-primary px-3 py-2">
              Upcoming (Future): {summary.upcomingCount ?? 0}
            </span>
            <span className="badge rounded-pill bg-warning text-dark px-3 py-2">
              Pending (&lt;= Today): {summary.pendingCount ?? 0}
            </span>
            <span className="badge rounded-pill bg-success px-3 py-2">
              Completed OK: {summary.okCount ?? 0}
            </span>
            <span className="badge rounded-pill bg-danger px-3 py-2">
              Completed NG: {summary.ngCount ?? 0}
            </span>
            <span className="badge rounded-pill bg-info text-dark px-3 py-2">
              Showing: {allItems.length} rows ({summary.uniqueCardCount ?? 0} cards)
            </span>
          </div>
        )}

        {/* Holidays Notice */}
        {!loading && holidaysInRange.length > 0 && (
          <div className="alert alert-warning py-2 small mb-3" role="alert">
            <strong>Holidays in range ({holidaysInRange.length}):</strong>{" "}
            {holidaysInRange.map((h) => `${formatYMDDisplay(h.date)} (${h.reason})`).join(", ")}
            {excludeHolidays
              ? " — Excluded because 'Exclude Holiday Dates' is checked."
              : " — Included & flagged in the Holiday column."}
          </div>
        )}

        {/* Preview Table */}
        {loading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-primary mb-2" role="status"></div>
            <div className="text-muted small">Calculating scheduled items...</div>
          </div>
        ) : previewItems.length > 0 ? (
          <>
            <div className="table-responsive border rounded" style={{ maxHeight: "42vh" }}>
              <table className="table table-sm table-bordered table-hover mb-0 align-middle small">
                <thead className="table-light" style={{ position: "sticky", top: 0, zIndex: 1 }}>
                  <tr>
                    <th>#</th>
                    <th>Date</th>
                    <th>Day</th>
                    <th>Status</th>
                    <th>Holiday</th>
                    <th>{isUtility ? "Plant" : isFacility ? "Area" : "Line"}</th>
                    <th>{isUtility ? "Equipment" : isFacility ? "Sub Area" : "Station / OP No"}</th>
                    <th>Card No</th>
                    <th>Work Detail</th>
                    <th>Cycle</th>
                    <th>Holiday Op</th>
                  </tr>
                </thead>
                <tbody>
                  {previewItems.map((row, idx) => (
                    <tr key={`${row.scheduledDate}_${row.checkItemId}_${idx}`}>
                      <td>{idx + 1}</td>
                      <td className="text-nowrap fw-semibold">{formatYMDDisplay(row.scheduledDate)}</td>
                      <td>{row.dayName}</td>
                      <td>
                        <span
                          className={`badge ${
                            STATUS_BADGE_CLASSES[row.status] || "bg-secondary text-white"
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td>
                        {row.isHoliday ? (
                          <span className="badge bg-danger bg-opacity-10 text-danger border border-danger">
                            {row.holidayDisplay}
                          </span>
                        ) : (
                          <span className="text-muted">No</span>
                        )}
                      </td>
                      <td>{row.line}</td>
                      <td>{row.processNo}</td>
                      <td>{row.cardNo}</td>
                      <td style={{ minWidth: "200px" }}>{row.workDetail}</td>
                      <td className="text-nowrap">{row.cycle}</td>
                      <td>{row.holidayOperation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {allItems.length > PREVIEW_ROW_LIMIT && (
              <div className="text-muted small mt-2">
                Previewing first {PREVIEW_ROW_LIMIT} of {allItems.length} scheduled rows. Click{" "}
                <strong>Download Excel</strong> to export all {allItems.length} rows.
              </div>
            )}
          </>
        ) : (
          scheduleData && (
            <div className="text-center text-muted py-5 border rounded bg-light">
              <i className="bi bi-calendar-x fs-3 d-block mb-2"></i>
              No scheduled check items found for the selected date range and filters.
            </div>
          )
        )}
      </Modal.Body>

      <Modal.Footer className="bg-light border-top d-flex justify-content-between">
        <div className="small text-muted">
          Sundays are skipped unless explicitly configured (day 0 / 7) in card schedule.
        </div>
        <div className="d-flex gap-2">
          <Button variant="outline-secondary" size="sm" onClick={onHide}>
            Close
          </Button>
          <Button
            variant="success"
            size="sm"
            className="fw-semibold d-flex align-items-center gap-1"
            onClick={handleDownloadExcel}
            disabled={loading || downloading || allItems.length === 0}
          >
            <i className="bi bi-file-earmark-excel-fill"></i>
            <span>
              {downloading
                ? "Generating Excel..."
                : `Download Excel (${allItems.length} rows)`}
            </span>
          </Button>
        </div>
      </Modal.Footer>
    </Modal>
  );
}
