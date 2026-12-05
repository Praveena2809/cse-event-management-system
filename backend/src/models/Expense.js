import mongoose from "mongoose";

/**
 * Actual spending against an event's budgetEstimate. Logged by the event's
 * team with an optional receipt (PDF / image); the HOD sees planned vs spent.
 */
export const EXPENSE_CATEGORIES = ["Venue", "Food & refreshments", "Prizes", "Printing", "Equipment", "Travel", "Guests", "Other"];

const expenseSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 150 },
    category: { type: String, enum: EXPENSE_CATEGORIES, default: "Other" },
    amount: { type: Number, required: true, min: 0, max: 10000000 },
    spentAt: { type: Date, default: Date.now },
    notes: { type: String, trim: true, maxlength: 500, default: "" },
    receipt: {
      url: String,
      name: String,
      mimeType: String,
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

export const Expense = mongoose.model("Expense", expenseSchema);
