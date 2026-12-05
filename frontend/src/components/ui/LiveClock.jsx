import useNow from "../../hooks/useNow";
import { pad2 } from "../../utils/format";

export default function LiveClock({ className = "inline-flex" }) {
  const now = useNow(1000);
  return (
    <span className={`items-center gap-2 font-mono text-[11px] tracking-[0.18em] text-muted ${className}`}>
      <span className="dot dot-live" aria-hidden="true" />
      <span>
        SYS {pad2(now.getHours())}:{pad2(now.getMinutes())}:{pad2(now.getSeconds())}
      </span>
    </span>
  );
}
