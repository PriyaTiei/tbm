"""Shared daily email & Excel report builder for Utility and Facility TBM plants.

Runs 7 days a week (including Saturday and Sunday):
- Scorecard for yesterday (Inhouse pS=P and Vendor pS=S)
- Last 3 days pending card details (from today - 3 days through yesterday)
- Next 7 days upcoming scheduled cards (from today through today + 6 days, including weekends)
- Conditional Pending Verification Queue (TL / GL / AM & PIC 1 / PIC 2) — included in the report
  and emailed to specific TL/GL/AM approvers ONLY when they have queued approvals awaiting action.
"""

from collections import defaultdict
from datetime import datetime, timedelta
from email.mime.application import MIMEApplication
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
import html
import os
import smtplib
import sys

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
import requests

import config


PLANT_SETTINGS = {
    "UTILITY": {
        "title": "UTILITY",
        "server_url_attr": "utility_server_url",
        "default_server_url": "http://10.82.126.73:5082",
        "email_attr": "utility_to_email",
        "tl_email_attr": "utility_tl_email",
        "location_label": "Plant",
        "equipment_label": "Equipment",
        "excel_filename": "card_status_utility.xlsx",
        "verify_roles": ["tl", "gl", "am"],
    },
    "FACILITY": {
        "title": "FACILITY",
        "server_url_attr": "facility_server_url",
        "default_server_url": "http://10.82.126.73:5083",
        "email_attr": "facility_to_email",
        "location_label": "Area",
        "equipment_label": "Sub Area",
        "excel_filename": "card_status_facility.xlsx",
        "verify_roles": ["gl", "am"],
    },
}

DEPT_LABELS = {
    "P": "Inhouse",
    "S": "Vendor",
}

ROLE_VERIFY_CFG = {
    "tl": {"endpoint": "/reports/tlVerifyItems", "listKey": "tlList", "label": "Team Leader (TL)"},
    "gl": {"endpoint": "/reports/glVerifyItems", "listKey": "glList", "label": "Group Leader (GL)"},
    "am": {"endpoint": "/reports/amVerifyItems", "listKey": "amList", "label": "Assistant Manager (AM)"},
}


def js_weekday(dt):
    """Return weekday matching JavaScript getDay(): 0=Sun, 1=Mon, ..., 6=Sat."""
    return (dt.weekday() + 1) % 7


def tbm_week_no(dt):
    """Return month week index used by TBM schedules (int(day // 7.1) + 1)."""
    return int(dt.day // 7.1) + 1


def safe_get_json(url, params=None, timeout=15):
    """Fetch JSON from backend safely; treat HTTP 404 or network errors as empty responses."""
    try:
        resp = requests.get(url, params=params, timeout=timeout)
    except requests.RequestException as exc:
        print(f"[WARN] Request failed for {url}: {exc}")
        return {"success": False, "_error": str(exc)}

    try:
        data = resp.json()
        if isinstance(data, dict):
            data.setdefault("_status", resp.status_code)
            return data
        return {"success": resp.ok, "data": data, "_status": resp.status_code}
    except ValueError:
        return {"success": False, "_status": resp.status_code}


def matches_schedule(item, target_dt):
    """Check whether an active check item is scheduled on target_dt (weekends included)."""
    if not item or item.get("isDeleted") is True:
        return False

    yr = target_dt.year
    mo = target_dt.month
    dw = js_weekday(target_dt)
    wk = tbm_week_no(target_dt)

    y_list = [int(v) for v in (item.get("y") or [9999])]
    if 9999 not in y_list and yr not in y_list:
        return False

    m_list = [int(v) for v in (item.get("m") or [9999])]
    if 9999 not in m_list and 99 not in m_list and mo not in m_list:
        return False

    w_list = [int(v) for v in (item.get("w") or [9999])]
    if 9999 not in w_list and 9 not in w_list and wk not in w_list:
        return False

    d_list = [int(v) for v in (item.get("d") or [9999])]
    if 9999 in d_list or 9 in d_list or dw in d_list:
        return True
    if dw == 0 and 7 in d_list:
        return True
    return False


def format_dept(ps_val):
    code = str(ps_val or "").strip().upper()
    return DEPT_LABELS.get(code, code or "-")


def approver_matches_role(user, role):
    u_role = str(user.get("role") or "").strip().lower()
    u_level = int(user.get("level") or 0)
    if role == "tl":
        return u_role == "tl" or (20 <= u_level < 30)
    if role == "gl":
        return u_role == "gl" or (30 <= u_level < 40)
    if role == "am":
        return u_role == "am" or (40 <= u_level < 100)
    return False


def fetch_verification_queue(server_url, verify_roles):
    """Fetch queued approvals for TL/GL/AM grouped by PIC 1 / PIC 2 and per approver."""
    approvers_res = safe_get_json(f"{server_url}/user/approvers")
    approvers = approvers_res.get("approvers") or []
    approvers_by_id = {str(u.get("_id")): u for u in approvers if u.get("_id")}

    summary_counts = defaultdict(int)
    detail_rows = []
    per_approver_items = defaultdict(list)
    seen_per_approver = defaultdict(set)

    for role in verify_roles:
        rcfg = ROLE_VERIFY_CFG.get(role)
        if not rcfg:
            continue
        role_upper = role.upper()
        seen_ids = set()

        for ps_code in ("P", "S"):
            res = safe_get_json(f"{server_url}{rcfg['endpoint']}", params={"ps": ps_code})
            for entry in res.get(rcfg["listKey"]) or []:
                entry_id = str(entry.get("_id") or "")
                if entry_id and entry_id in seen_ids:
                    continue
                if entry_id:
                    seen_ids.add(entry_id)

                item = (entry.get("item") or [{}])[0] or {}
                ds = entry.get("dailystatus") or {}
                route_reason = entry.get("routeReason") or "unassigned"
                pic1_id = str(entry.get("assignedPic1Id") or "").strip() or None
                pic2_id = str(entry.get("assignedPic2Id") or "").strip() or None
                pic1_name = entry.get("assignedPic1Name") or (approvers_by_id.get(pic1_id, {}).get("name") if pic1_id else None)
                pic2_name = entry.get("assignedPic2Name") or (approvers_by_id.get(pic2_id, {}).get("name") if pic2_id else None)

                if route_reason == "pic2_delegated" and pic2_id:
                    active_label = f"{pic2_name or pic2_id} (PIC 2)"
                    target_ids = [pic2_id]
                    assignment_note = f"PIC 2 (Delegated by {pic1_name or 'PIC 1'})"
                elif pic1_id:
                    active_label = f"{pic1_name or pic1_id} (PIC 1)"
                    target_ids = [pic1_id]
                    assignment_note = f"PIC 1 ({pic1_name or pic1_id})"
                else:
                    active_label = f"All {role_upper}s (Unassigned)"
                    target_ids = [
                        str(u["_id"])
                        for u in approvers
                        if u.get("_id") and approver_matches_role(u, role)
                    ]
                    assignment_note = f"All {role_upper}s"

                summary_key = (
                    role_upper,
                    pic1_name or f"All {role_upper}s",
                    pic2_name or "--",
                    active_label,
                )
                summary_counts[summary_key] += 1

                row = {
                    "role": role_upper,
                    "roleLabel": rcfg["label"],
                    "dept": format_dept(item.get("pS") or ps_code),
                    "line": item.get("line") or "-",
                    "processNo": item.get("processNo") or "-",
                    "cardNo": item.get("cardNo") or "-",
                    "workDetail": item.get("workDetail") or "-",
                    "entryFor": ds.get("entryFor") or entry.get("entryFor") or "-",
                    "result": entry.get("result") or ds.get("result") or "-",
                    "pic1Name": pic1_name or f"All {role_upper}s",
                    "pic2Name": pic2_name or "--",
                    "activeVerifier": active_label,
                    "assignmentNote": assignment_note,
                }
                detail_rows.append(row)

                dedupe_item_key = (role_upper, entry_id or f"{row['entryFor']}|{row['line']}|{row['workDetail']}")
                for uid in target_ids:
                    if uid in approvers_by_id and dedupe_item_key not in seen_per_approver[uid]:
                        seen_per_approver[uid].add(dedupe_item_key)
                        per_approver_items[uid].append(row)

    role_order = {"TL": 1, "GL": 2, "AM": 3}
    pic_summary = [
        (r, p1, p2, act, cnt)
        for (r, p1, p2, act), cnt in sorted(
            summary_counts.items(),
            key=lambda kv: (role_order.get(kv[0][0], 9), -kv[1], kv[0][3]),
        )
    ]

    per_approver_list = []
    for uid, items in per_approver_items.items():
        if not items:
            continue
        user_doc = approvers_by_id[uid]
        per_approver_list.append({
            "user": user_doc,
            "items": sorted(items, key=lambda r: (role_order.get(r["role"], 9), str(r["entryFor"]), r["line"])),
        })

    return {
        "pic_summary": pic_summary,
        "detail_rows": detail_rows,
        "per_approver": per_approver_list,
    }


def fetch_dept_scorecard(server_url, target_dt, ps_code, all_lines):
    """Build [(line, total, ok, ng, pending), ...] for one department (P or S) on target_dt."""
    dw = js_weekday(target_dt)
    wk = tbm_week_no(target_dt)
    entry_for = f"{target_dt.year}-{target_dt.month}-{target_dt.day}"

    mc_res = safe_get_json(
        f"{server_url}/head/headMachineList",
        params={"d": dw, "w": wk, "m": target_dt.month, "y": target_dt.year, "pS": ps_code},
    )
    ds_res = safe_get_json(
        f"{server_url}/dailyStatus",
        params={"entryFor": entry_for, "pS": ps_code},
    )

    daily_by_line = {}
    for entry in ds_res.get("sortedDailyStatus") or []:
        line_name = entry.get("line")
        if not line_name:
            continue
        ok_cnt = 0
        ng_cnt = 0
        for proc in entry.get("processes") or []:
            res = proc.get("result") or {}
            ok_cnt += int(res.get("OK") or 0)
            ng_cnt += int(res.get("NG") or 0)
        daily_by_line[line_name] = (ok_cnt, ng_cnt)

    rows = []
    seen_lines = set()
    if mc_res.get("success"):
        for item in mc_res.get("machineData") or []:
            line_name = item.get("line")
            if not line_name:
                continue
            counts = item.get("counts") or {}
            total = sum(int(v or 0) for v in counts.values())
            ok_cnt, ng_cnt = daily_by_line.get(line_name, (0, 0))
            pending_cnt = max(0, total - ok_cnt - ng_cnt)
            rows.append((line_name, total, ok_cnt, ng_cnt, pending_cnt))
            seen_lines.add(line_name)

    for line_name in all_lines:
        if line_name not in seen_lines:
            rows.append((line_name, "-", "-", "-", "-"))

    return rows


def extract_pending_rows(pending_res):
    """Flatten /pendingTasks/getPendingTaskReport payload across live and legacy schemas."""
    rows = []
    for line_block in pending_res.get("pendingData") or []:
        block_line = line_block.get("line") or ""
        for proc in line_block.get("processList") or []:
            proc_name = proc.get("processNo") or ""
            for entry in proc.get("processData") or []:
                if "checkItem" in entry and isinstance(entry.get("checkItem"), dict):
                    ci = entry["checkItem"]
                    raw_last = entry.get("lastCompletedDate") or "N/A"
                    if isinstance(raw_last, str) and "T" in raw_last:
                        last_date = "/".join(raw_last.split("T")[0].split("-")[::-1])
                    else:
                        last_date = str(raw_last)
                    rows.append({
                        "pendingDate": entry.get("pendingDate") or "",
                        "daysOld": entry.get("daysOld") if entry.get("daysOld") is not None else "",
                        "dept": format_dept(entry.get("pS") or ci.get("pS")),
                        "line": ci.get("line") or block_line,
                        "processNo": ci.get("processNo") or entry.get("processNo") or proc_name,
                        "cardNo": entry.get("cardNo") or ci.get("cardNo") or "-",
                        "workDetail": entry.get("workDetail") or ci.get("workDetail") or "",
                        "frequency": entry.get("frequency") or ci.get("cycle") or "",
                        "measurement": entry.get("measurement") or "N/A",
                        "standardValue": entry.get("standardValue") or "N/A",
                        "latestActualValue": entry.get("latestActualValue") or "N/A",
                        "lastCompletedDate": last_date,
                    })
                elif isinstance(entry.get("checkitems"), list) and entry["checkitems"]:
                    ci = entry["checkitems"][0]
                    spec_doc = entry.get("itemSpec") or {}
                    mspec = spec_doc.get("m_spec") or []
                    meas = ", ".join(
                        f"{s.get('m_lable', '')}({s.get('m_unit', 'na')})" for s in mspec if s.get("m_lable")
                    ) or "N/A"
                    std = ", ".join(str(s.get("m_criteria", "")) for s in mspec if s.get("m_criteria")) or "N/A"
                    act = ", ".join(str(s.get("m_value", "")) for s in mspec if s.get("m_value") is not None) or "N/A"
                    raw_checked = spec_doc.get("checkedAt")
                    last_date = "/".join(raw_checked.split("T")[0].split("-")[::-1]) if raw_checked else "N/A"
                    rows.append({
                        "pendingDate": "",
                        "daysOld": "",
                        "dept": format_dept(ci.get("pS")),
                        "line": ci.get("line") or block_line,
                        "processNo": ci.get("processNo") or proc_name,
                        "cardNo": ci.get("cardNo") or "-",
                        "workDetail": ci.get("workDetail") or "",
                        "frequency": ci.get("cycle") or "",
                        "measurement": meas,
                        "standardValue": std,
                        "latestActualValue": act,
                        "lastCompletedDate": last_date,
                    })

    rows.sort(key=lambda r: (str(r["pendingDate"]), r["dept"], r["line"], r["processNo"], r["workDetail"]))
    return rows


def collect_upcoming_week(all_machines_res, start_dt, num_days=7):
    """Evaluate next `num_days` (today through today+6) across all active check items."""
    catalog = []
    for line_block in all_machines_res.get("machineData") or []:
        line_name = line_block.get("_id") or line_block.get("line") or ""
        for proc in line_block.get("processList") or []:
            proc_no = proc.get("processNo") or ""
            for item in proc.get("processData") or []:
                catalog.append((line_name, proc_no, item))

    upcoming_rows = []
    day_summary = []

    for offset in range(num_days):
        cur_dt = start_dt + timedelta(days=offset)
        day_name = cur_dt.strftime("%a")
        date_str = cur_dt.strftime("%Y-%m-%d")
        is_weekend = cur_dt.weekday() >= 5

        inhouse_cnt = 0
        vendor_cnt = 0

        for line_name, proc_no, item in catalog:
            if not matches_schedule(item, cur_dt):
                continue
            ps_code = str(item.get("pS") or "").strip().upper()
            if ps_code == "P":
                inhouse_cnt += 1
            elif ps_code == "S":
                vendor_cnt += 1

            upcoming_rows.append({
                "scheduledDate": date_str,
                "dayName": f"{day_name} (Weekend)" if is_weekend else day_name,
                "dept": format_dept(ps_code),
                "line": line_name,
                "processNo": proc_no,
                "cardNo": item.get("cardNo") or "-",
                "workDetail": item.get("workDetail") or "",
                "frequency": item.get("cycle") or "",
                "criterion": item.get("criterion") or "-",
                "tool": item.get("tool") or "-",
            })

        day_summary.append({
            "date": cur_dt.strftime("%d-%m-%Y"),
            "day": day_name,
            "isWeekend": is_weekend,
            "inhouse": inhouse_cnt,
            "vendor": vendor_cnt,
            "total": inhouse_cnt + vendor_cnt,
        })

    upcoming_rows.sort(
        key=lambda r: (r["scheduledDate"], r["dept"], r["line"], r["processNo"], r["workDetail"])
    )
    return upcoming_rows, day_summary


def write_styled_header(ws, headers, widths):
    header_fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
    header_font = Font(bold=True, color="FFFFFF")
    for idx, title in enumerate(headers, start=1):
        cell = ws.cell(row=1, column=idx, value=title)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        ws.column_dimensions[cell.column_letter].width = widths[idx - 1]
    ws.freeze_panes = "A2"


def build_excel_workbook(cfg, pending_rows, upcoming_rows, verify_detail_rows, output_path):
    """Write Excel workbook with Pending, Upcoming 7d, and (when queued) Pending Verifications."""
    wb = Workbook()
    loc_label = cfg["location_label"].upper()
    eq_label = cfg["equipment_label"].upper()

    ws_pending = wb.active
    ws_pending.title = "Pending (Last 3 Days)"
    pending_headers = [
        "SL NO",
        "PENDING DATE",
        "DAYS OLD",
        "DEPARTMENT",
        loc_label,
        eq_label,
        "CARD NO",
        "WORK DETAIL",
        "FREQUENCY",
        "MEASUREMENT",
        "STANDARD VALUE",
        "LATEST ACTUAL VALUE",
        "LAST COMPLETED DATE",
    ]
    pending_widths = [8, 14, 11, 13, 24, 26, 16, 36, 14, 22, 22, 20, 18]
    write_styled_header(ws_pending, pending_headers, pending_widths)

    for idx, r in enumerate(pending_rows, start=1):
        vals = [
            idx, r["pendingDate"], r["daysOld"], r["dept"], r["line"], r["processNo"],
            r["cardNo"], r["workDetail"], r["frequency"], r["measurement"],
            r["standardValue"], r["latestActualValue"], r["lastCompletedDate"],
        ]
        for col_idx, val in enumerate(vals, start=1):
            c = ws_pending.cell(row=idx + 1, column=col_idx, value=val)
            c.alignment = Alignment(
                horizontal="center" if col_idx in (1, 2, 3, 4, 7, 9, 13) else "left",
                vertical="center",
                wrap_text=True,
            )

    ws_upcoming = wb.create_sheet("Upcoming (Next 7 Days)")
    upcoming_headers = [
        "SL NO",
        "SCHEDULED DATE",
        "DAY",
        "DEPARTMENT",
        loc_label,
        eq_label,
        "CARD NO",
        "WORK DETAIL",
        "FREQUENCY",
        "CRITERION",
        "TOOLS",
    ]
    upcoming_widths = [8, 15, 16, 13, 24, 26, 16, 38, 14, 28, 22]
    write_styled_header(ws_upcoming, upcoming_headers, upcoming_widths)

    for idx, r in enumerate(upcoming_rows, start=1):
        vals = [
            idx, r["scheduledDate"], r["dayName"], r["dept"], r["line"], r["processNo"],
            r["cardNo"], r["workDetail"], r["frequency"], r["criterion"], r["tool"],
        ]
        for col_idx, val in enumerate(vals, start=1):
            c = ws_upcoming.cell(row=idx + 1, column=col_idx, value=val)
            c.alignment = Alignment(
                horizontal="center" if col_idx in (1, 2, 3, 4, 7, 9) else "left",
                vertical="center",
                wrap_text=True,
            )

    # Only include Pending Verifications sheet when TL/GL/AM actually have queued items
    if verify_detail_rows:
        ws_verify = wb.create_sheet("Pending Verifications")
        verify_headers = [
            "SL NO",
            "STAGE (ROLE)",
            "DATE",
            "DEPARTMENT",
            loc_label,
            eq_label,
            "WORK DETAIL",
            "RESULT",
            "PIC 1",
            "PIC 2",
            "ACTIVE VERIFIER",
        ]
        verify_widths = [8, 14, 13, 13, 24, 24, 34, 10, 20, 20, 24]
        write_styled_header(ws_verify, verify_headers, verify_widths)

        for idx, r in enumerate(verify_detail_rows, start=1):
            vals = [
                idx, r["role"], r["entryFor"], r["dept"], r["line"], r["processNo"],
                r["workDetail"], r["result"], r["pic1Name"], r["pic2Name"], r["activeVerifier"],
            ]
            for col_idx, val in enumerate(vals, start=1):
                c = ws_verify.cell(row=idx + 1, column=col_idx, value=val)
                c.alignment = Alignment(
                    horizontal="center" if col_idx in (1, 2, 3, 4, 8) else "left",
                    vertical="center",
                    wrap_text=True,
                )

    wb.save(output_path)
    return output_path


def render_scorecard_table_html(location_label, rows):
    if not rows:
        return "<p><em>No locations found.</em></p>"
    body_rows = []
    for line_name, total, ok_cnt, ng_cnt, pending_cnt in rows:
        body_rows.append(
            f"<tr>"
            f"<td>{html.escape(str(line_name))}</td>"
            f"<td style='text-align:center'>{html.escape(str(total))}</td>"
            f"<td style='text-align:center;color:#15803d;font-weight:bold'>{html.escape(str(ok_cnt))}</td>"
            f"<td style='text-align:center;color:#b91c1c;font-weight:bold'>{html.escape(str(ng_cnt))}</td>"
            f"<td style='text-align:center;color:#b45309;font-weight:bold'>{html.escape(str(pending_cnt))}</td>"
            f"</tr>"
        )
    return (
        "<table>"
        f"<thead><tr><th>{html.escape(location_label)}</th><th>Total</th><th>OK</th><th>NG</th><th>Pending</th></tr></thead>"
        f"<tbody>{''.join(body_rows)}</tbody>"
        "</table>"
    )


def render_upcoming_summary_html(day_summary):
    body_rows = []
    for d in day_summary:
        tag = " (Weekend)" if d["isWeekend"] else ""
        row_style = "background-color:#f8fafc;" if d["isWeekend"] else ""
        body_rows.append(
            f"<tr style='{row_style}'>"
            f"<td>{html.escape(d['date'])}</td>"
            f"<td>{html.escape(d['day'] + tag)}</td>"
            f"<td style='text-align:center'>{d['inhouse']}</td>"
            f"<td style='text-align:center'>{d['vendor']}</td>"
            f"<td style='text-align:center;font-weight:bold'>{d['total']}</td>"
            f"</tr>"
        )
    return (
        "<table>"
        "<thead><tr><th>Date</th><th>Day</th><th>Inhouse</th><th>Vendor</th><th>Total Upcoming</th></tr></thead>"
        f"<tbody>{''.join(body_rows)}</tbody>"
        "</table>"
    )


def render_verification_queue_html(pic_summary, total_queued):
    if not pic_summary:
        return ""
    body_rows = []
    for role_code, pic1_name, pic2_name, active_label, cnt in pic_summary:
        body_rows.append(
            f"<tr>"
            f"<td style='text-align:center;font-weight:bold'>{html.escape(role_code)}</td>"
            f"<td>{html.escape(pic1_name)}</td>"
            f"<td>{html.escape(pic2_name)}</td>"
            f"<td>{html.escape(active_label)}</td>"
            f"<td style='text-align:center;font-weight:bold;color:#b45309'>{cnt}</td>"
            f"</tr>"
        )
    return (
        f"<h3>5. Pending Verification Queue (Total Waiting: {total_queued})</h3>"
        "<table>"
        "<thead><tr><th>Role</th><th>PIC 1</th><th>PIC 2</th><th>Assigned To Verify</th><th>Queued</th></tr></thead>"
        f"<tbody>{''.join(body_rows)}</tbody>"
        "</table>"
        "<p><em>Full item details are in the attached Excel tab <strong>\"Pending Verifications\"</strong>.</em></p>"
    )


def build_combined_email_html(
    cfg,
    yesterday_str,
    pending_from_str,
    pending_to_str,
    inhouse_rows,
    vendor_rows,
    pending_rows,
    upcoming_rows,
    day_summary,
    verify_queue,
):
    plant_title = cfg["title"]
    loc_label = cfg["location_label"]
    pending_inhouse = sum(1 for r in pending_rows if r["dept"] == "Inhouse")
    pending_vendor = sum(1 for r in pending_rows if r["dept"] == "Vendor")

    inhouse_html = render_scorecard_table_html(loc_label, inhouse_rows)
    vendor_html = render_scorecard_table_html(loc_label, vendor_rows)
    upcoming_html = render_upcoming_summary_html(day_summary)
    verify_html = render_verification_queue_html(
        verify_queue["pic_summary"], len(verify_queue["detail_rows"])
    )

    return f"""\
<html>
<head>
<style>
  body {{ font-family: Arial, sans-serif; color: #1e293b; font-size: 13px; }}
  h3 {{ margin: 16px 0 6px 0; color: #0f172a; font-size: 14px; }}
  table {{ border-collapse: collapse; width: 100%; max-width: 760px; margin-bottom: 12px; }}
  th, td {{ border: 1px solid #475569; padding: 6px 8px; text-align: left; }}
  th {{ background-color: #e2e8f0; color: #0f172a; }}
  .box {{ background: #f8fafc; border: 1px solid #cbd5e1; padding: 10px 12px; max-width: 740px; margin: 12px 0; }}
</style>
</head>
<body>
  <p>Good Morning,<br>
  <strong>SUMMARY OF PREVIOUS DAY ({html.escape(yesterday_str)}) TBM CHECK ACTIVITY — {html.escape(plant_title)}</strong>
  </p>

  <h3>1. {html.escape(plant_title)} — INHOUSE (pS=P)</h3>
  {inhouse_html}

  <h3>2. {html.escape(plant_title)} — VENDOR (pS=S)</h3>
  {vendor_html}

  <div class="box">
    <strong>3. Pending Cards (Last 3 Days: {html.escape(pending_from_str)} to {html.escape(pending_to_str)})</strong><br>
    Total Overdue Checks: <strong>{len(pending_rows)}</strong>
    (Inhouse: <strong>{pending_inhouse}</strong> | Vendor: <strong>{pending_vendor}</strong>)<br>
    <em>Full item details are listed in the attached Excel tab <strong>"Pending (Last 3 Days)"</strong>.</em>
  </div>

  <h3>4. Upcoming Scheduled Cards (Next 7 Days, including Weekends)</h3>
  {upcoming_html}
  <p>Total Upcoming Scheduled Checks (Next 7 Days): <strong>{len(upcoming_rows)}</strong><br>
  <em>Full list of cards to note down is in the attached Excel tab <strong>"Upcoming (Next 7 Days)"</strong>.</em></p>

  {verify_html}

  <p>Thank You,<br>MNT-MES</p>
</body>
</html>
"""


def build_verifier_alert_html(cfg, user_doc, items):
    loc_label = cfg["location_label"]
    eq_label = cfg["equipment_label"]
    name = html.escape(str(user_doc.get("name") or "Approver"))
    plant_title = html.escape(cfg["title"])

    rows_html = []
    for r in items:
        res_style = "color:#b91c1c;font-weight:bold" if r["result"] == "NG" else "color:#15803d;font-weight:bold"
        rows_html.append(
            f"<tr>"
            f"<td style='text-align:center;font-weight:bold'>{html.escape(r['role'])}</td>"
            f"<td style='text-align:center'>{html.escape(str(r['entryFor']))}</td>"
            f"<td style='text-align:center'>{html.escape(r['dept'])}</td>"
            f"<td>{html.escape(r['line'])}</td>"
            f"<td>{html.escape(r['processNo'])}</td>"
            f"<td>{html.escape(r['workDetail'])}</td>"
            f"<td style='text-align:center;{res_style}'>{html.escape(str(r['result']))}</td>"
            f"<td>{html.escape(r['assignmentNote'])}</td>"
            f"</tr>"
        )

    return f"""\
<html>
<head>
<style>
  body {{ font-family: Arial, sans-serif; color: #1e293b; font-size: 13px; }}
  table {{ border-collapse: collapse; width: 100%; max-width: 820px; margin: 12px 0; }}
  th, td {{ border: 1px solid #475569; padding: 6px 8px; text-align: left; }}
  th {{ background-color: #e2e8f0; color: #0f172a; }}
</style>
</head>
<body>
  <p>Hi {name},</p>
  <p>You have <strong>{len(items)}</strong> queued TBM verification item(s) awaiting your approval in <strong>{plant_title}</strong>:</p>
  <table>
    <thead>
      <tr>
        <th>Role</th>
        <th>Date</th>
        <th>Dept</th>
        <th>{html.escape(loc_label)}</th>
        <th>{html.escape(eq_label)}</th>
        <th>Work Detail</th>
        <th>Result</th>
        <th>PIC Assignment</th>
      </tr>
    </thead>
    <tbody>{''.join(rows_html)}</tbody>
  </table>
  <p>Please review and approve/comment on these items in the Verification portal.</p>
  <p>Thank You,<br>MNT-MES</p>
</body>
</html>
"""


def parse_recipients(raw_value):
    if not raw_value:
        return []
    if isinstance(raw_value, (list, tuple)):
        items = raw_value
    else:
        items = str(raw_value).split(",")
    return [addr.strip() for addr in items if addr and addr.strip()]


def open_smtp_connection():
    if not config.password:
        raise RuntimeError("EMAIL_PASSWORD environment variable is not set.")
    server = smtplib.SMTP(host=config.smtp, port=587)
    server.starttls()
    server.login(config.username, config.password)
    return server


def build_mime_message(recipients, subject, html_body, attachment_path=None):
    message = MIMEMultipart()
    message["From"] = config.from_email
    message["To"] = ", ".join(recipients)
    message["Subject"] = subject
    message.attach(MIMEText(html_body, "html"))

    if attachment_path:
        filename = os.path.basename(attachment_path)
        with open(attachment_path, "rb") as fh:
            file_part = MIMEApplication(fh.read(), Name=filename)
        file_part["Content-Disposition"] = f'attachment; filename="{filename}"'
        message.attach(file_part)
    return message


def parse_cli_args(argv):
    opts = {
        "dry_run": "--dry-run" in argv,
        "no_email": "--no-email" in argv,
        "date": None,
    }
    for arg in argv:
        if arg.startswith("--date="):
            opts["date"] = datetime.strptime(arg.split("=", 1)[1].strip(), "%Y-%m-%d")
    return opts


def run_plant_report(plant_key, argv=None):
    key = str(plant_key or "").strip().upper()
    if key not in PLANT_SETTINGS:
        raise ValueError(f"Unsupported plant '{plant_key}'. Expected UTILITY or FACILITY.")

    cfg = PLANT_SETTINGS[key]
    opts = parse_cli_args(argv if argv is not None else sys.argv[1:])

    today = opts["date"] or datetime.now()
    # Utility and Facility run 7 days/week (including Saturday and Sunday), so yesterday is always today - 1 day.
    yesterday = today - timedelta(days=1)
    pending_from = today - timedelta(days=3)
    pending_to = yesterday

    server_url = getattr(config, cfg["server_url_attr"], cfg["default_server_url"]).rstrip("/")
    recipients = parse_recipients(getattr(config, cfg["email_attr"], config.production_to_email))

    print(f"[{cfg['title']}] Backend: {server_url}")
    print(f"[{cfg['title']}] Yesterday scorecard date: {yesterday.strftime('%Y-%m-%d (%a)')}")
    print(f"[{cfg['title']}] Pending window (last 3 days): {pending_from.strftime('%Y-%m-%d')} -> {pending_to.strftime('%Y-%m-%d')}")
    print(f"[{cfg['title']}] Upcoming window (next 7 days): {today.strftime('%Y-%m-%d')} -> {(today + timedelta(days=6)).strftime('%Y-%m-%d')}")

    catalog_res = safe_get_json(f"{server_url}/head/headMachineList")
    all_lines = sorted({m.get("line") for m in (catalog_res.get("machineData") or []) if m.get("line")})

    inhouse_rows = fetch_dept_scorecard(server_url, yesterday, "P", all_lines)
    vendor_rows = fetch_dept_scorecard(server_url, yesterday, "S", all_lines)

    pending_res = safe_get_json(
        f"{server_url}/pendingTasks/getPendingTaskReport",
        params={
            "fromDate": pending_from.strftime("%Y-%m-%d"),
            "toDate": pending_to.strftime("%Y-%m-%d"),
        },
    )
    pending_rows = extract_pending_rows(pending_res)

    all_machines_res = safe_get_json(f"{server_url}/head/allMachineList")
    upcoming_rows, day_summary = collect_upcoming_week(all_machines_res, today, num_days=7)

    verify_queue = fetch_verification_queue(server_url, cfg["verify_roles"])
    verify_detail_rows = verify_queue["detail_rows"]

    excel_path = build_excel_workbook(
        cfg, pending_rows, upcoming_rows, verify_detail_rows, cfg["excel_filename"]
    )
    print(
        f"[{cfg['title']}] Saved workbook: {excel_path} "
        f"(Pending: {len(pending_rows)}, Upcoming 7d: {len(upcoming_rows)}, Verify Queue: {len(verify_detail_rows)})"
    )

    html_body = build_combined_email_html(
        cfg=cfg,
        yesterday_str=yesterday.strftime("%d-%m-%Y (%a)"),
        pending_from_str=pending_from.strftime("%d-%m-%Y"),
        pending_to_str=pending_to.strftime("%d-%m-%Y"),
        inhouse_rows=inhouse_rows,
        vendor_rows=vendor_rows,
        pending_rows=pending_rows,
        upcoming_rows=upcoming_rows,
        day_summary=day_summary,
        verify_queue=verify_queue,
    )

    subject = f"{cfg['title']} Daily TBM Activity Report ({yesterday.strftime('%d-%m-%Y')})"

    send_verifier_alerts = getattr(config, "send_verifier_alerts", True)
    tl_fallback_emails = (
        parse_recipients(getattr(config, cfg["tl_email_attr"], None))
        if cfg.get("tl_email_attr")
        else []
    )
    verifier_targets = [
        entry
        for entry in verify_queue["per_approver"]
        if entry["items"] and str(entry["user"].get("email") or "").strip()
    ]
    if tl_fallback_emails:
        covered_tl_row_ids = {
            id(r)
            for entry in verifier_targets
            for r in entry["items"]
            if r["role"] == "TL"
        }
        fallback_tl_items = [
            r
            for r in verify_queue["detail_rows"]
            if r["role"] == "TL" and id(r) not in covered_tl_row_ids
        ]
        if fallback_tl_items:
            for addr in tl_fallback_emails:
                verifier_targets.append({
                    "user": {"name": f"{cfg['title']} TL", "email": addr},
                    "items": fallback_tl_items,
                })

    if opts["dry_run"] or opts["no_email"]:
        preview_path = f"email_preview_{key.lower()}.html"
        with open(preview_path, "w", encoding="utf-8") as fh:
            fh.write(html_body)
        print(
            f"[{cfg['title']}] Dry-run/No-email mode: saved preview to {preview_path} "
            f"(Recipients: {', '.join(recipients)}; Verifier alerts queued: {len(verifier_targets)})"
        )
        return {
            "excel_path": excel_path,
            "preview_path": preview_path,
            "pending_count": len(pending_rows),
            "upcoming_count": len(upcoming_rows),
            "verify_queue_count": len(verify_detail_rows),
            "verifier_emails_sent": 0,
            "sent": False,
        }

    if not recipients:
        raise ValueError("No email recipients configured.")

    server = open_smtp_connection()
    verifier_emails_sent = 0
    try:
        main_msg = build_mime_message(recipients, subject, html_body, attachment_path=excel_path)
        server.send_message(main_msg)
        print(f"[{cfg['title']}] Main report email sent to: {', '.join(recipients)}")

        # Only email TL / GL / AM approvers who actually have >= 1 queued item awaiting their approval
        if send_verifier_alerts and verifier_targets:
            for entry in verifier_targets:
                u = entry["user"]
                items = entry["items"]
                to_addr = str(u["email"]).strip()
                roles_str = "/".join(sorted({r["role"] for r in items}))
                v_subject = (
                    f"{cfg['title']} Pending Verification Reminder — "
                    f"{len(items)} item(s) awaiting your {roles_str} approval"
                )
                v_html = build_verifier_alert_html(cfg, u, items)
                v_msg = build_mime_message([to_addr], v_subject, v_html)
                server.send_message(v_msg)
                verifier_emails_sent += 1
                print(f"[{cfg['title']}] Sent {roles_str} reminder ({len(items)} items) to {u.get('name')} <{to_addr}>")
    finally:
        server.quit()

    return {
        "excel_path": excel_path,
        "pending_count": len(pending_rows),
        "upcoming_count": len(upcoming_rows),
        "verify_queue_count": len(verify_detail_rows),
        "verifier_emails_sent": verifier_emails_sent,
        "sent": True,
    }
