import type { IconName } from "../types";
import { Icon } from "./Icon";
export function Stat({
  icon,
  label,
  value,
  note,
  tone = "green",
}: {
  icon: IconName;
  label: string;
  value: string;
  note: string;
  tone?: string;
}) {
  return (
    <article className={`stat ${tone}`}>
      <div className="stat-icon">
        <Icon name={icon} />
      </div>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
        <small>{note}</small>
      </div>
    </article>
  );
}
