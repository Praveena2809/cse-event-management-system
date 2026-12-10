/**
 * Normalises a sub-event's team settings from a request body.
 * Returns undefined when nothing was sent (leave unchanged), or throws a
 * message string when the values are invalid.
 */
export const normalizeTeam = (raw) => {
  if (raw === undefined || raw === null || raw === "") return undefined;
  let t = raw;
  if (typeof t === "string") {
    try {
      t = JSON.parse(t);
    } catch {
      throw new Error("Invalid team settings");
    }
  }
  const enabled = t.enabled === true || t.enabled === "true";
  if (!enabled) return { enabled: false, minSize: 2, maxSize: 4 };
  const minSize = Number(t.minSize ?? 2);
  const maxSize = Number(t.maxSize ?? 4);
  if (![minSize, maxSize].every(Number.isInteger) || minSize < 1 || maxSize > 20 || minSize > maxSize) {
    throw new Error("Team size must be between 1 and 20, and the minimum cannot exceed the maximum");
  }
  if (maxSize < 2) throw new Error("A team event needs room for at least two members");
  return { enabled: true, minSize, maxSize };
};
