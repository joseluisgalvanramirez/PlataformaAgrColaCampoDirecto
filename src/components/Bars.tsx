export function Bars({
  values,
  color = "green",
  formatValue = (value) => `$${value}k`,
  scaleToMax = false,
}: {
  values: [string, number][];
  color?: string;
  formatValue?: (value: number) => string;
  scaleToMax?: boolean;
}) {
  const maximum = Math.max(1, ...values.map(([, value]) => value));
  return (
    <div className={`bars ${color}`}>
      {values.map(([label, value]) => {
        const height = scaleToMax ? (value / maximum) * 100 : Math.min(value, 100);
        return (
          <div key={label}>
            <span className="bar-track">
              <i style={{ height: `${height}%` }}>
                <b>{formatValue(value)}</b>
              </i>
            </span>
            <small>{label}</small>
          </div>
        );
      })}
    </div>
  );
}
