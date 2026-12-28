const catchAsyncError = require("../middleware/catchAsyncError");
const UserModel = require("../mongoSchema/userModel");
const ErrorHandler = require("../util/errorHandling");
const { sendToken } = require("../util/sendToken");
const { normalizeId, toUtcDayBoundary } = require("../util/verificationRouting");
const jwt = require("jsonwebtoken")

const ROLE_TO_LEVEL = {
  admin: 100,
  am: 40,
  gl: 30,
  operator: 10,
  user: 10,
};

const resolveUserRoleAndLevel = (roleInput, levelInput) => {
  const normalizedRole = String(roleInput || "").trim().toLowerCase();
  const level =
    levelInput !== undefined && levelInput !== null && levelInput !== ""
      ? Number(levelInput)
      : ROLE_TO_LEVEL[normalizedRole] || 10;

  let role = normalizedRole;
  if (!role) {
    if (level >= 100) role = "admin";
    else if (level >= 40) role = "am";
    else if (level >= 30) role = "gl";
    else role = "user";
  }

  return { role, level };
};

exports.createUser = catchAsyncError(async (req, res, next) => {
  
  const { name, password, confirmPassword, role, level, email } = req.body;
  if (!name || !password) {
    return next(new ErrorHandler("Please enter user Name & Password", 400));
  }
  if (password !== confirmPassword) {
    return next(
      new ErrorHandler(
        "Entered password & Confirm password should be same",
        400
      )
    );
  }

  const normalizedRole = String(role || "").trim().toLowerCase();
  if (normalizedRole === "tl" || normalizedRole === "teamleader" || normalizedRole === "team lead") {
    return next(
      new ErrorHandler("TL role is not supported; please use GL or AM", 400)
    );
  }

  const { role: userRole, level: userLevel } = resolveUserRoleAndLevel(role, level);

  const user = await UserModel.create({
    name,
    password,
    role: userRole,
    level: userLevel,
    ...(email ? { email: String(email).trim().toLowerCase() } : {}),
  });
  if (!user) {
    return next(
      new ErrorHandler(
        `Name "${name}" already exists, please enter different name`
      )
    );
  }
  res
    .status(201)
    .json({ success: true, message: `user ${user.name} created successfully` });
});

exports.login = catchAsyncError(async (req, res, next) => {
  const { name, password } = req.body;
  const identifier = String(name || "").trim();
  const user = await UserModel.findOne({
    $or: [{ name: identifier }, { email: identifier.toLowerCase() }],
  }).select("+password");
  if (!user) {
    return next(new ErrorHandler("user not found", 404));
  }
  const passwordMatch = await user.comparePassword(password);
  if (!passwordMatch) {
    return next(new ErrorHandler("Password incorrect", 404));
  }

  sendToken(user, res, 200);
});

exports.loginWithToken = catchAsyncError(async (req, res, next) => {
  const { userId, token } = req.body;
  const user = await UserModel.findById(userId);
  if (!user) {
    return next(new ErrorHandler("User not found", 404));
  }

  try { 
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
 
    if (decoded.id !== userId) {
      return next(new ErrorHandler("Invalid token", 401));
    }

    return res.status(200).json({ success: true, message: "Authentication successful", user });
  } catch (error) {
    return next(new ErrorHandler(error, 401));
  }
});

exports.logout = catchAsyncError((req, res, next) => {
  const options = {
    httpOnly: true,
    expires: new Date(Date.now()),
  };
  res
    .status(200)
    .json({ success: true, message: "Logout successfully" });
});

exports.getUsers = catchAsyncError(async (req, res, next) => {
  const users = await UserModel.find();
  if (users.length === 0) {
    return next(new ErrorHandler("No users available", 401));
  }
  const totalUsers = users.length;

  return  res.status(201).json({ success: true, totalUsers, users });
});

exports.getApprovers = catchAsyncError(async (req, res, next) => {
  const roleParam = String(req.query.role || "").trim().toLowerCase();
  let filter;
  if (roleParam === "gl") {
    filter = {
      $or: [
        { role: "gl" },
        { level: { $gte: 30, $lt: 40 } },
      ],
    };
  } else if (roleParam === "am") {
    filter = {
      $or: [
        { role: "am" },
        { level: { $gte: 40, $lt: 100 } },
      ],
    };
  } else {
    filter = {
      $or: [
        { role: { $in: ["gl", "am"] } },
        { level: { $gte: 30, $lt: 100 } },
      ],
    };
  }

  const query = UserModel.find(filter);
  const rawUsers =
    query && typeof query.select === "function"
      ? await query
          .select("_id name email role level isOnLeave leaveFrom leaveTo backupUser")
          .sort({ name: 1 })
          .lean()
      : await query;

  const approvers = (Array.isArray(rawUsers) ? rawUsers : []).map((u) => ({
    _id: u._id,
    name: u.name,
    email: u.email || null,
    role: u.role,
    level: u.level,
    isOnLeave: Boolean(u.isOnLeave),
    leaveFrom: u.leaveFrom || null,
    leaveTo: u.leaveTo || null,
    backupUser: u.backupUser || null,
  }));

  return res.status(200).json({ success: true, approvers });
});

exports.updateUserLeave = catchAsyncError(async (req, res, next) => {
  const targetUserId = normalizeId(req.params.id);
  const actorId = normalizeId(req.user?._id);

  if (!targetUserId) {
    return next(new ErrorHandler("Valid user id is required", 400));
  }
  if (!actorId || actorId !== targetUserId) {
    return next(new ErrorHandler("Only PIC 1 can update their own leave and PIC 2 backup", 403));
  }

  const { isOnLeave, leaveFrom, leaveTo, backupUser } = req.body || {};
  const enabled = isOnLeave === true || String(isOnLeave || "").trim().toLowerCase() === "true";
  const parsedFrom = enabled && leaveFrom ? toUtcDayBoundary(leaveFrom, false) : null;
  const parsedTo = enabled && leaveTo ? toUtcDayBoundary(leaveTo, true) : null;
  const parsedBackup = normalizeId(backupUser);

  if (parsedFrom && parsedTo && parsedFrom.getTime() > parsedTo.getTime()) {
    return next(new ErrorHandler("Leave 'From' date cannot be after 'To' date", 400));
  }
  if (enabled && !parsedBackup) {
    return next(new ErrorHandler("Please select PIC 2 (Backup) when marking On Leave", 400));
  }
  if (parsedBackup && parsedBackup === targetUserId) {
    return next(new ErrorHandler("PIC 2 (Backup) cannot be the same as PIC 1", 400));
  }

  const targetUser = await UserModel.findById(targetUserId);
  if (!targetUser) {
    return next(new ErrorHandler("User not found", 404));
  }

  targetUser.isOnLeave = enabled;
  targetUser.leaveFrom = parsedFrom;
  targetUser.leaveTo = parsedTo;
  targetUser.backupUser = parsedBackup || null;
  await targetUser.save({ validateBeforeSave: false });

  return res.status(200).json({
    success: true,
    message: enabled ? "Leave status updated" : "Leave status cleared",
    user: {
      _id: targetUser._id,
      name: targetUser.name,
      email: targetUser.email || null,
      role: targetUser.role,
      level: targetUser.level,
      isOnLeave: Boolean(targetUser.isOnLeave),
      leaveFrom: targetUser.leaveFrom || null,
      leaveTo: targetUser.leaveTo || null,
      backupUser: targetUser.backupUser || null,
    },
  });
});

exports.deleteUser = catchAsyncError(async (req, res, next) => {
  const id = req.params.id;
  const user = await UserModel.findById(id);
  if (!user) {
    return next(new ErrorHandler("User not found", 401));
  }
  await user.remove();
  res
    .status(201)
    .json({ success: true, message: `user ${user.name} removed successfully` });
});
