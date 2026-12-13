const mongoose = require("mongoose");

const coordinatorSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      default: "",
    },
    contact: {
      type: String,
      default: "",
    },
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
    },
    course: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    code: {
      type: String,
      required: true,
      uppercase: true,
    },
    photo: {
      type: String,
      default: "",
    },
    resetPasswordToken: {
      type: String,
      default: "",
    },
    resetPasswordExpires: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model(
  "Coordinator",
  coordinatorSchema,
  "coordinators",
);