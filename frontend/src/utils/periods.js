// Report periods: odd semester Jul–Dec, even semester Jan–Jun (Anna University pattern).
export const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const periodPresets = (now) => {
  const y = now.getFullYear();
  const odd = now.getMonth() >= 6;
  return [
    odd ? ["This semester (odd)", `${y}-07-01`, `${y}-12-31`] : ["This semester (even)", `${y}-01-01`, `${y}-06-30`],
    odd ? ["Last semester (even)", `${y}-01-01`, `${y}-06-30`] : ["Last semester (odd)", `${y - 1}-07-01`, `${y - 1}-12-31`],
    odd ? ["Academic year", `${y}-07-01`, `${y + 1}-06-30`] : ["Academic year", `${y - 1}-07-01`, `${y}-06-30`],
    ["Last 30 days", ymd(new Date(+now - 30 * 86400000)), ymd(now)],
  ];
};
