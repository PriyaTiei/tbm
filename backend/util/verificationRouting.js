const normalizeId = (value) => {
  if (!value) return null;
  if (typeof value === "object" && value._id) {
    return normalizeId(value._id);
  }
  const str = String(value).trim();
  if (!str || str === "null" || str === "undefined") return null;
  return str;
};

const resolveStageVisibility = ({
  role,
  entry,
  checkItem,
  viewerId,
  usersById,
}) => {
  const pic1Key = `${role}Pic1`;
  const pic2Key = `${role}Pic2`;

  // Prefer the current checkItem assignment so modifying a card updates queued items immediately
  const pic1Id = normalizeId(checkItem?.[pic1Key] || entry?.[pic1Key]);
  const rawPic2Id = normalizeId(checkItem?.[pic2Key] || entry?.[pic2Key]);
  const pic2Id = rawPic2Id && rawPic2Id !== pic1Id ? rawPic2Id : null;

  const pic1User = pic1Id && usersById ? usersById.get(pic1Id) || null : null;
  const pic2User = pic2Id && usersById ? usersById.get(pic2Id) || null : null;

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
    };
  }

  const meta = {
    pic1Id,
    pic2Id,
    assignedPic1Name,
    assignedPic2Name,
  };

  const normalizedViewerId = normalizeId(viewerId);
  if (!normalizedViewerId) {
    return {
      visible: true,
      routeReason: pic2Id ? "pic2_delegated" : "pic1",
      ...meta,
    };
  }

  if (pic2Id) {
    if (normalizedViewerId === pic2Id) {
      return { visible: true, routeReason: "pic2_delegated", ...meta };
    }
    if (normalizedViewerId === pic1Id) {
      return { visible: true, routeReason: "delegated_by_pic1", ...meta };
    }
    return { visible: false, routeReason: "assigned_other", ...meta };
  }

  if (normalizedViewerId === pic1Id) {
    return { visible: true, routeReason: "pic1", ...meta };
  }

  return { visible: false, routeReason: "assigned_other", ...meta };
};

module.exports = {
  normalizeId,
  resolveStageVisibility,
};
