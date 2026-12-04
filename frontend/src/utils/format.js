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
