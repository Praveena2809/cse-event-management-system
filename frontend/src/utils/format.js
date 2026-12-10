// Shared date/time formatting in the terminal style used across the UI.
const pad = (n) => String(n).padStart(2, "0");

export const fmtDate = (d) => {
  if (!d) return "—";
  const x = new Date(d);
  if (Number.isNaN(x.getTime())) return "—";
  return `${pad(x.getDate())}.${pad(x.getMonth() + 1)}.${x.getFullYear()}`;
};

export const fmtTime = (d) => {
  if (!d) return "";
  const x = new Date(d);
  if (Number.isNaN(x.getTime())) return "";
  return `${pad(x.getHours())}:${pad(x.getMinutes())}`;
};

export const fmtDateTime = (d) => (d ? `${fmtDate(d)} · ${fmtTime(d)}` : "—");

export const fmtShortTime = (d) => {
  const x = new Date(d);
  let h = x.getHours();
  const m = pad(x.getMinutes());
  const ap = h >= 12 ? "p" : "a";
  h = h % 12 || 12;
  return `${h}:${m}${ap}`;
};

export const pad2 = pad;

// The days an event runs on: its day list, or (older events) its single date.
export const eventDayList = (e) => (e?.eventDays?.length ? e.eventDays : e?.date ? [e.date] : []);

export const fmtEventDays = (e) => {
  const days = eventDayList(e);
  if (!days.length) return "—";
  if (days.length <= 4) return days.map(fmtDate).join(", ");
  return `${days.length} days · ${fmtDate(days[0])} – ${fmtDate(days[days.length - 1])}`;
};

// prize pools are free text ("₹5,000 + goodies"): count the number in them
const amountIn = (v) => Number(String(v ?? "").replace(/,/g, "").match(/\d+(\.\d+)?/)?.[0] || 0);
export const sumAmounts = (subs, key) => (subs || []).reduce((t, s) => t + amountIn(s[key]), 0);
