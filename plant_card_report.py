"""Shared daily email & Excel report builder for Utility and Facility TBM plants.

Runs 7 days a week (including Saturday and Sunday):
- Scorecard for yesterday (Inhouse pS=P and Vendor pS=S)
- Last 3 days pending card details (from today - 3 days through yesterday)
- Next 7 days upcoming scheduled cards (from today through today + 6 days, including weekends)
- Sends 1 combined email per plant with an attached 2-sheet Excel workbook.
"""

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
        "location_label": "Plant",
        "equipment_label": "Equipment",
        "excel_filename": "card_status_utility.xlsx",
    },
    "FACILITY": {
        "title": "FACILITY",
        "server_url_attr": "facility_server_url",
        "default_server_url": "http://10.82.126.73:5083",
        "email_attr": "facility_to_email",
        "location_label": "Area",
        "equipment_label": "Sub Area",
        "excel_filename": "card_status_facility.xlsx",
    },
}

DEPT_LABELS = {
    "P": "Inhouse",
    "S": "Vendor",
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
                # Live computeLivePendingData format uses singular `checkItem`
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
                # Legacy schema fallback (`checkitems` array + `itemSpec`)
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
        col_letter = cell.column_letter
        ws.column_dimensions[col_letter].width = widths[idx - 1]
    ws.freeze_panes = "A2"


def build_excel_workbook(cfg, pending_rows, upcoming_rows, output_path):
    """Write a 2-sheet Excel workbook: Pending (Last 3 Days) and Upcoming (Next 7 Days)."""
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
            idx,
            r["pendingDate"],
            r["daysOld"],
            r["dept"],
            r["line"],
            r["processNo"],
            r["cardNo"],
            r["workDetail"],
            r["frequency"],
            r["measurement"],
            r["standardValue"],
            r["latestActualValue"],
            r["lastCompletedDate"],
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
            idx,
            r["scheduledDate"],
            r["dayName"],
            r["dept"],
            r["line"],
            r["processNo"],
            r["cardNo"],
            r["workDetail"],
            r["frequency"],
            r["criterion"],
            r["tool"],
        ]
        for col_idx, val in enumerate(vals, start=1):
            c = ws_upcoming.cell(row=idx + 1, column=col_idx, value=val)
            c.alignment = Alignment(
                horizontal="center" if col_idx in (1, 2, 3, 4, 7, 9) else "left",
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
):
    plant_title = cfg["title"]
    loc_label = cfg["location_label"]
    pending_inhouse = sum(1 for r in pending_rows if r["dept"] == "Inhouse")
    pending_vendor = sum(1 for r in pending_rows if r["dept"] == "Vendor")

    inhouse_html = render_scorecard_table_html(loc_label, inhouse_rows)
    vendor_html = render_scorecard_table_html(loc_label, vendor_rows)
    upcoming_html = render_upcoming_summary_html(day_summary)

    return f"""\
<html>
<head>
<style>
  body {{ font-family: Arial, sans-serif; color: #1e293b; font-size: 13px; }}
  h3 {{ margin: 16px 0 6px 0; color: #0f172a; font-size: 14px; }}
  table {{ border-collapse: collapse; width: 100%; max-width: 720px; margin-bottom: 12px; }}
  th, td {{ border: 1px solid #475569; padding: 6px 8px; text-align: left; }}
  th {{ background-color: #e2e8f0; color: #0f172a; }}
  .box {{ background: #f8fafc; border: 1px solid #cbd5e1; padding: 10px 12px; max-width: 700px; margin: 12px 0; }}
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


def send_report_email(recipients, subject, html_body, attachment_path):
    if not recipients:
        raise ValueError("No email recipients configured.")
    if not config.password:
        raise RuntimeError("EMAIL_PASSWORD environment variable is not set.")

    message = MIMEMultipart()
    message["From"] = config.from_email
    message["To"] = ", ".join(recipients)
    message["Subject"] = subject
    message.attach(MIMEText(html_body, "html"))

    filename = os.path.basename(attachment_path)
    with open(attachment_path, "rb") as fh:
        file_part = MIMEApplication(fh.read(), Name=filename)
    file_part["Content-Disposition"] = f'attachment; filename="{filename}"'
    message.attach(file_part)

    server = smtplib.SMTP(host=config.smtp, port=587)
    server.starttls()
    server.login(config.username, config.password)
    server.send_message(message)
    server.quit()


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

    excel_path = build_excel_workbook(cfg, pending_rows, upcoming_rows, cfg["excel_filename"])
    print(f"[{cfg['title']}] Saved workbook: {excel_path} (Pending: {len(pending_rows)}, Upcoming 7d: {len(upcoming_rows)})")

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
    )

    subject = f"{cfg['title']} Daily TBM Activity Report ({yesterday.strftime('%d-%m-%Y')})"

    if opts["dry_run"] or opts["no_email"]:
        preview_path = f"email_preview_{key.lower()}.html"
        with open(preview_path, "w", encoding="utf-8") as fh:
            fh.write(html_body)
        print(f"[{cfg['title']}] Dry-run/No-email mode: saved preview to {preview_path} (Recipients: {', '.join(recipients)})")
        return {
            "excel_path": excel_path,
            "preview_path": preview_path,
            "pending_count": len(pending_rows),
            "upcoming_count": len(upcoming_rows),
            "sent": False,
        }

    send_report_email(recipients, subject, html_body, excel_path)
    print(f"[{cfg['title']}] Email sent to: {', '.join(recipients)}")
    return {
        "excel_path": excel_path,
        "pending_count": len(pending_rows),
        "upcoming_count": len(upcoming_rows),
        "sent": True,
    }
