// A retro OS-style window frame: title bar with _ □ × controls.
export default function RetroWindow({ title, children, className = "", bodyClassName = "", controls = true }) {
  return (
    <div className={`win ${className}`}>
      <div className="win-bar">
        <span className="truncate">{title}</span>
        {controls && (
          <span className="flex shrink-0 gap-1" aria-hidden="true">
            <span className="win-ctrl">_</span>
            <span className="win-ctrl">□</span>
            <span className="win-ctrl">×</span>
          </span>
        )}
      </div>
      <div className={bodyClassName}>{children}</div>
    </div>
  );
}
