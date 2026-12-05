import mongoose from "mongoose";

/**
 * Audiences:
 *  - event                : registered participants (incl. guests) of an
 *                           event, or of one subevent when `subevent` is set,
 *                           plus the event's managers, HOD and admin
 *  - general              : every logged-in user
 *  - faculty_coordinators : coordinators, faculty, HOD (and admin)
 *  - faculty_only         : faculty and HOD (and admin)
 *  - roles                : one or more user groups (targetRoles). The
 *                           recipients are resolved from users' actual roles
 *                           when it is sent and stored in `recipients`.
 *
 * Records created before `audience` existed only have `type`
 * ("general" | "event"); the controller treats them accordingly.
 */
export const ANNOUNCEMENT_AUDIENCES = [
  "event",
  "general",
  "faculty_coordinators",
  "faculty_only",
  "roles",
];

// Groups an announcement can target (audience "roles").
//   coordinator includes faculty coordinators.
export const TARGET_GROUPS = ["participant", "coordinator", "head_coordinator", "hod"];
export const GROUP_ROLES = {
  participant: ["participant"],
  coordinator: ["coordinator", "faculty"],
  head_coordinator: ["head_coordinator"],
  hod: ["hod"],
};

const announcementSchema =
  new mongoose.Schema(
    {
      title: {
        type: String,
        required: true,
        trim: true,
        maxlength: 150,
      },

      message: {
        type: String,
        required: true,
        trim: true,
        maxlength: 5000,
      },

      audience: {
        type: String,
        enum: ANNOUNCEMENT_AUDIENCES,
        index: true,
      },

      // Legacy field, still written for "general" and "event" audiences.
      type: {
        type: String,
        enum: [
          "general",
          "event",
        ],
      },

      createdBy: {
        type:
          mongoose.Schema
            .Types
            .ObjectId,
        ref: "User",
        required: true,
      },

      event: {
        type:
          mongoose.Schema
            .Types
            .ObjectId,
        ref: "Event",
        index: true,
      },

      subevent: {
        type:
          mongoose.Schema
            .Types
            .ObjectId,
        ref: "Subevent",
        index: true,
      },

      // audience "roles": the selected groups and the users they resolved to
      targetRoles: {
        type: [{ type: String, enum: TARGET_GROUPS }],
        default: undefined,
      },
      recipients: {
        type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
        default: undefined,
        index: true,
      },
      recipientCount: {
        type: Number,
        default: 0,
      },

      // optional attachment (PDF or image, stored like other uploads)
      attachment: {
        url: { type: String },
        name: { type: String, maxlength: 200 },
        mimeType: { type: String },
      },

      emailRequested: {
        type: Boolean,
        default: false,
      },
      emailedCount: {
        type: Number,
        default: 0,
      },

      // scheduled announcements are invisible to recipients until published
      state: {
        type: String,
        enum: ["published", "scheduled"],
        default: "published",
        index: true,
      },
      scheduledFor: { type: Date, default: null },
      publishedAt: { type: Date, default: null },

      // users who have read it (in-app unread state)
      readBy: {
        type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
        default: [],
      },
    },
    {
      timestamps: true,
    }
  );

export const Announcement =
  mongoose.model(
    "Announcement",
    announcementSchema
  );
