const express = require("express");
const {
  createUser,
  login,
  logout,
  getUsers,
  getApprovers,
  updateUserLeave,
  deleteUser,
  loginWithToken,
} = require("../controller/userController");
const userRouter = express.Router();

const {
  isAuthenticated,
  authorizedRole,
} = require("../middleware/isAuthenticated");

userRouter.route("/login").post(login);
userRouter.route("/tokenlogin").post(loginWithToken);
userRouter.route("/logout").get(logout);
userRouter.route("/approvers").get(getApprovers);
userRouter.route("/:id/leave").put(isAuthenticated, updateUserLeave);

//admin & AM routes
userRouter
  .route("/admin/create")
  .post(isAuthenticated, authorizedRole("admin", "am"), createUser);
userRouter
  .route("/admin/getusers")
  .get(isAuthenticated, authorizedRole("admin", "am"), getUsers);
userRouter
  .route("/admin/delete/:id")
  .delete(isAuthenticated, authorizedRole("admin", "am"), deleteUser);

module.exports = userRouter;
