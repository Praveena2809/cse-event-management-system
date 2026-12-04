import ScrambleText from "./ScrambleText";
import { ChromeShape } from "./Chrome";

// Standard page / section header: index + eyebrow, pixel title, description, actions.
export default function PageHeader({ index, eyebrow, title, description, actions, className = "" }) {
  return (
    <header className={`flex flex-col gap-5 border-b border-line pb-6 md:flex-row md:items-end md:justify-between ${className}`}>
      <div className="min-w-0">
        {(index || eyebrow) && (
          <p className="eyebrow mb-3 flex items-center gap-3">
            {index && <span className="text-accent-text">{index}</span>}
            {index && eyebrow && <span className="h-px w-6 bg-line-strong" />}
            {eyebrow && <span>{eyebrow}</span>}
          </p>
        )}
        <div className="flex items-center gap-4">
          {typeof title === "string" ? <ScrambleText as="h1" text={title} className="page-title" duration={650} /> : <h1 className="page-title">{title}</h1>}
          <span className="spin-slow hidden shrink-0 sm:inline-block" aria-hidden="true">
            <ChromeShape shape="sparkle" size={26} />
          </span>
        </div>
        {description && <p className="mt-3 max-w-2xl text-[15px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
