import { Icon } from "./Icon";
export function Logo({ light = false }: { light?: boolean }) {
  return (
    <div className={`logo ${light ? "light" : ""}`}>
      <span>
        <Icon name="leaf" />
      </span>
      <b>Campo</b>Bodega
    </div>
  );
}
