// Shared helpers for client-side tables: sortable header + pagination bar.

export function SortHeader({ label, col, sort, onSort, className = "" }) {
  const active = sort.col === col;
  return (
    <th className={className} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button
        type="button"
        onClick={() => onSort(col)}
        className={`inline-flex items-center gap-1.5 uppercase tracking-[0.12em] transition-colors hover:text-fg ${active ? "text-fg" : ""}`}
      >
        {label}
        <span aria-hidden="true" className={active ? "text-accent-text" : "text-faint"}>
          {active ? (sort.dir === "asc" ? "▲" : "▼") : "↕"}
        </span>
      </button>
    </th>
  );
}

export function Pagination({ page, pages, total, onPage, label = "rows" }) {
  if (total === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
      <span className="meta">
        {total} {label}
      </span>
      <div className="flex items-center gap-1.5">
        <button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          ‹ Prev
        </button>
        <span className="px-2 font-mono text-[11px] tracking-[0.12em] text-muted">
          {String(page).padStart(2, "0")} / {String(pages).padStart(2, "0")}
        </span>
        <button type="button" className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
          Next ›
        </button>
      </div>
    </div>
  );
}
