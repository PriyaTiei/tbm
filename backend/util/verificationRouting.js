const DEFAULT_ESCALATION_DAYS = 2;

const normalizeId = (value) => {
  if (!value) return null;
  if (typeof value === "object" && value._id) {
    return normalizeId(value._id);
  }
  const str = String(value).trim();
  if (!str || str === "null" || str === "undefined") return null;
  return str;
};

const toUtcDayBoundary = (value, isEnd = false) => {
  if (!value) return null;
  if (value instanceof Date) {
    if (isNaN(value.getTime())) return null;
    const d = new Date(value.getTime());
    if (isEnd) {
      d.setUTCHours(23, 59, 59, 999);
    } else {
      d.setUTCHours(0, 0, 0, 0);
    }
    return d;
  }
  const str = String(value).trim();
  const ymd = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]) - 1;
    const day = Number(ymd[3]);
    return isEnd
      ? new Date(Date.UTC(year, month, day, 23, 59, 59, 999))
      : new Date(Date.UTC(year, month, day, 0, 0, 0, 0));
  }
  const parsed = new Date(str);
  if (isNaN(parsed.getTime())) return null;
  if (isEnd) {
    parsed.setUTCHours(23, 59, 59, 999);
  } else {
    parsed.setUTCHours(0, 0, 0, 0);
  }
  return parsed;
};

const isUserOnLeave = (userDoc, now = new Date()) => {
  if (!userDoc || !userDoc.isOnLeave) return false;
  const nowTime = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const fromDate = toUtcDayBoundary(userDoc.leaveFrom, false);
  const toDate = toUtcDayBoundary(userDoc.leaveTo, true);

  if (fromDate && nowTime < fromDate.getTime()) return false;
  if (toDate && nowTime > toDate.getTime()) return false;
  return true;
};

const getEscalationDays = () => {
  const configured = Number(process.env.VERIFICATION_ESCALATION_DAYS);
  if (Number.isFinite(configured) && configured >= 0) {
    return configured;
  }
  return DEFAULT_ESCALATION_DAYS;
};

const isItemEscalated = (entry, now = new Date(), escalationDays = getEscalationDays()) => {
  if (!Number.isFinite(escalationDays) || escalationDays <= 0) return false;
  const baseDate =
    toUtcDayBoundary(entry?.dailystatus?.checkedAt || entry?.checkedAt, false) ||
    toUtcDayBoundary(entry?.entryFor, false);
  if (!baseDate) return false;
  const nowTime = now instanceof Date ? now.getTime() : new Date(now).getTime();
  return nowTime - baseDate.getTime() >= escalationDays * 86400000;
};

const resolveStageVisibility = ({
  role,
  entry,
  checkItem,
  viewerId,
  usersById,
  now = new Date(),
  escalationDays = getEscalationDays(),
}) => {
  const pic1Key = `${role}Pic1`;
  const pic2Key = `${role}Pic2`;

  // Prefer the current checkItem assignment so editing a card updates queued items immediately
  const pic1Id = normalizeId(checkItem?.[pic1Key] || entry?.[pic1Key]);
  const cardPic2Id = normalizeId(checkItem?.[pic2Key] || entry?.[pic2Key]);
  const pic1User = pic1Id && usersById ? usersById.get(pic1Id) || null : null;
  // PIC 1's own login backupUser takes priority so PIC 1 controls leave handover directly
  const effectivePic2Id =
    normalizeId(pic1User?.backupUser) ||
    cardPic2Id ||
    null;
  const pic2User =
    effectivePic2Id && usersById ? usersById.get(effectivePic2Id) || null : null;

  const assignedPic1Name = pic1User?.name || null;
  const assignedPic2Name = pic2User?.name || null;

  if (!pic1Id) {
    return {
      visible: true,
      routeReason: "unassigned",
      pic1Id: null,
      pic2Id: null,
      assignedPic1Name: null,
      assignedPic2Name: null,
      pic1OnLeave: false,
      escalated: false,
    };
  }

  const pic1OnLeave = isUserOnLeave(pic1User, now);
  const pic2Available = Boolean(effectivePic2Id && !isUserOnLeave(pic2User, now));
  const escalated = isItemEscalated(entry, now, escalationDays);
  const normalizedViewerId = normalizeId(viewerId);

  const meta = {
    pic1Id,
    pic2Id: effectivePic2Id,
    assignedPic1Name,
    assignedPic2Name,
    pic1OnLeave,
    escalated,
  };

  // Without viewerId (legacy callers/tests), show all items with metadata attached
  if (!normalizedViewerId) {
    return {
      visible: true,
      routeReason: pic1OnLeave
        ? pic2Available
          ? "backup_leave"
          : "escalated_no_backup"
        : escalated && pic2Available
        ? "escalated"
        : "pic1",
      ...meta,
    };
  }

  if (pic1OnLeave) {
    if (pic2Available) {
      if (normalizedViewerId === effectivePic2Id) {
        return { visible: true, routeReason: "backup_leave", ...meta };
      }
      if (normalizedViewerId === pic1Id) {
        return { visible: true, routeReason: "pic1_on_leave", ...meta };
      }
      return { visible: false, routeReason: "assigned_other", ...meta };
    }

    // Both PIC 1 and PIC 2 unavailable: fall back to other active users in this role (or Admin)
    const viewerUser = usersById ? usersById.get(normalizedViewerId) || null : null;
    if (normalizedViewerId === pic1Id) {
      return { visible: true, routeReason: "pic1_on_leave", ...meta };
    }
    if (!viewerUser || !isUserOnLeave(viewerUser, now)) {
      return { visible: true, routeReason: "escalated_no_backup", ...meta };
    }
    return { visible: false, routeReason: "assigned_other", ...meta };
  }

  if (normalizedViewerId === pic1Id) {
    return { visible: true, routeReason: "pic1", ...meta };
  }

  if (escalated && pic2Available && normalizedViewerId === effectivePic2Id) {
    return { visible: true, routeReason: "escalated", ...meta };
  }

  return { visible: false, routeReason: "assigned_other", ...meta };
};

module.exports = {
  DEFAULT_ESCALATION_DAYS,
  normalizeId,
  toUtcDayBoundary,
  isUserOnLeave,
  getEscalationDays,
  isItemEscalated,
  resolveStageVisibility,
};
