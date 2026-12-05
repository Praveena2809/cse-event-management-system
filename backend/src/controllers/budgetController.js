import { asyncHandler } from "../utils/asyncHandler.js";
import { HttpError } from "../utils/httpError.js";
import { Expense, EXPENSE_CATEGORIES } from "../models/Expense.js";
import { Event } from "../models/Event.js";
import { canManageEvent, getManagedScope, isValidId } from "../utils/eventAccess.js";
import { uploadToCloudinaryIfConfigured } from "../utils/upload.js";

/*
 * BUDGETS: planned (event.budgetEstimate) vs spent (sum of expenses)
 *   event team         log / delete expenses for events they manage
 *   HOD, head coords   every event, department totals
 */

const overseer = (user) => ["hod", "head_coordinator"].includes(user.role);

const loadTeamEvent = async (req, id) => {
  if (!isValidId(id)) throw new HttpError(404, "Event not found");
  const event = await Event.findById(id);
  if (!event) throw new HttpError(404, "Event not found");
  if (!canManageEvent(req.user, event)) throw new HttpError(403, "Only the event's team can see its budget");
  return event;
};

/** Planned vs spent for the events the user can see. */
export const listBudgets = asyncHandler(async (req, res) => {
  const filter = overseer(req.user)
    ? { deletedAt: null }
    : { _id: { $in: (await getManagedScope(req.user._id)).eventIds }, deletedAt: null };
  const events = await Event.find(filter)
    .select("name date status budgetEstimate createdBy")
    .populate("createdBy", "name")
    .sort({ date: -1 })
    .lean();
  const sums = await Expense.aggregate([
    { $match: { event: { $in: events.map((e) => e._id) } } },
    { $group: { _id: "$event", spent: { $sum: "$amount" }, count: { $sum: 1 } } },
  ]);
  const byEvent = new Map(sums.map((s) => [String(s._id), s]));
  const rows = events.map((e) => {
    const s = byEvent.get(String(e._id));
    const planned = Number(e.budgetEstimate || 0);
    const spent = s?.spent || 0;
    return { ...e, planned, spent, expenses: s?.count || 0, remaining: planned - spent, overBudget: planned > 0 && spent > planned };
  });
  res.json({
    events: rows,
    totals: {
      planned: rows.reduce((t, r) => t + r.planned, 0),
      spent: rows.reduce((t, r) => t + r.spent, 0),
      overBudget: rows.filter((r) => r.overBudget).length,
    },
    categories: EXPENSE_CATEGORIES,
  });
});

export const listExpenses = asyncHandler(async (req, res) => {
  const event = await loadTeamEvent(req, req.params.id);
  const expenses = await Expense.find({ event: event._id }).populate("createdBy", "name").sort({ spentAt: -1 }).lean();
  const byCategory = {};
  for (const x of expenses) byCategory[x.category] = (byCategory[x.category] || 0) + x.amount;
  res.json({
    event: { _id: event._id, name: event.name, planned: Number(event.budgetEstimate || 0) },
    expenses,
    spent: expenses.reduce((t, x) => t + x.amount, 0),
    byCategory,
  });
});

export const addExpense = asyncHandler(async (req, res) => {
  const event = await loadTeamEvent(req, req.params.id);
  if (event.deletedAt) throw new HttpError(410, "This event has been deleted");
  const { title, category = "Other", notes = "" } = req.body || {};
  const amount = Number(req.body?.amount);
  if (typeof title !== "string" || !title.trim() || title.trim().length > 150) throw new HttpError(400, "Describe the expense (max 150 characters)");
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10000000) throw new HttpError(400, "Enter a valid amount");
  if (!EXPENSE_CATEGORIES.includes(category)) throw new HttpError(400, "Invalid category");
  const spentAt = req.body?.spentAt ? new Date(req.body.spentAt) : new Date();
  if (Number.isNaN(+spentAt)) throw new HttpError(400, "Invalid date");

  let receipt;
  if (req.file?.path) {
    let url = `/uploads/${req.file.filename}`;
    if (req.file.mimetype?.startsWith("image/")) {
      const up = await uploadToCloudinaryIfConfigured(req.file.path, "cse-events/receipts");
      url = up.url || url;
    }
    receipt = { url, name: String(req.file.originalname || "receipt").slice(0, 200), mimeType: req.file.mimetype };
  }
  const expense = await Expense.create({
    event: event._id,
    title: title.trim(),
    category,
    amount: Math.round(amount * 100) / 100,
    spentAt,
    notes: String(notes).trim().slice(0, 500),
    receipt,
    createdBy: req.user._id,
  });
  res.status(201).json({ expense });
});

export const deleteExpense = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw new HttpError(404, "Expense not found");
  const expense = await Expense.findById(req.params.id);
  if (!expense) throw new HttpError(404, "Expense not found");
  const event = await Event.findById(expense.event);
  const mayDelete = overseer(req.user) || (String(expense.createdBy) === String(req.user._id) && canManageEvent(req.user, event));
  if (!mayDelete) throw new HttpError(403, "Only whoever logged it, a head coordinator or the HOD can delete an expense");
  await expense.deleteOne();
  res.json({ message: "Expense deleted" });
});
