import mongoose from "mongoose";

/**
 * Audiences:
 *  - event                : registered participants (incl. guests) of an
 *                           event, or of one subevent when `subevent` is set,
 *                           plus the event's managers, HOD and admin
 *  - general              : every logged-in user
 *  - faculty_coordinators : coordinators, faculty, HOD (and admin)
 *  - faculty_only         : faculty and HOD (and admin)
 *
 * Records created before `audience` existed only have `type`
 * ("general" | "event"); the controller treats them accordingly.
 */
export const ANNOUNCEMENT_AUDIENCES = [
  "event",
  "general",
  "faculty_coordinators",
  "faculty_only",
];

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
