import NoiseCanvas from "./NoiseCanvas";

// "No signal" empty state with a strip of static.
export default function EmptyState({ title = "Nothing here yet", description, action, compact = false }) {
  return (
    <div className="card overflow-hidden">
      <div className={`relative ${compact ? "h-20" : "h-28"} border-b border-line opacity-70`}>
        <NoiseCanvas />
        <div className="absolute inset-0 grid place-items-center">
          <span className="border border-line-strong bg-bg px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-fg">
            {title}
          </span>
        </div>
      </div>
      {(description || action) && (
        <div className="flex flex-col items-center gap-3 p-5 text-center">
          {description && <p className="max-w-md text-sm text-muted">{description}</p>}
          {action}
        </div>
      )}
    </div>
  );
}
