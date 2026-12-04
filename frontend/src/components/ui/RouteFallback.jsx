// Shown while a lazily-loaded route chunk downloads.
export default function RouteFallback() {
  return (
    <div className="grid min-h-[40vh] place-items-center" role="status" aria-live="polite">
      <div className="w-64 space-y-3">
        <p className="eyebrow caret">Loading module</p>
        <div className="skeleton h-1.5 w-full" />
      </div>
    </div>
  );
}
