// Client-side table sorting helper.
export const sortRows = (rows, { col, dir }) =>
  [...rows].sort((a, b) => {
    const x = String(a[col] ?? "").toLowerCase();
    const y = String(b[col] ?? "").toLowerCase();
    return (x < y ? -1 : x > y ? 1 : 0) * (dir === "asc" ? 1 : -1);
  });
