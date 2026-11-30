import type { Client, Sale, StoreState } from "../types";

export const formatMoney = (value: number, decimals = 2) =>
  new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);

export const priceForClient = (price: StoreState["prices"][number], clientType: Client["tipo"]) => {
  if (clientType === "mayorista") return price.precioMayoreo;
  if (clientType === "restaurante") return price.precioRestaurante;
  return price.precioVenta;
};

export const formatNumber = (value: number, decimals = 0) =>
  new Intl.NumberFormat("es-MX", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);

export const formatDate = (value?: string, options?: Intl.DateTimeFormatOptions) => {
  if (!value) return "—";
  return new Intl.DateTimeFormat(
    "es-MX",
    options ?? { day: "numeric", month: "short", year: "numeric" },
  ).format(new Date(`${value}T12:00:00`));
};

export const addDays = (value: string, days: number) => {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, (month || 1) - 1, day || 1, 12, 0, 0);
  date.setDate(date.getDate() + days);
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export const daysBetween = (from: string, to: string) => {
  const start = new Date(`${from}T12:00:00`).getTime();
  const end = new Date(`${to}T12:00:00`).getTime();
  return Math.round((end - start) / 86_400_000);
};

export const getOperationalDate = (state: StoreState) => {
  const dates = [
    ...state.sales.map((sale) => sale.fecha),
    ...state.lots.map((lot) => lot.fechaRecepcion),
    ...state.payments.map((payment) => payment.fecha),
    ...state.movements.map((movement) => movement.fecha),
  ].filter(Boolean);
  const sortedDates = dates.sort();
  return sortedDates.length > 0
    ? sortedDates[sortedDates.length - 1]
    : new Date().toISOString().slice(0, 10);
};

export const paidForSale = (state: StoreState, saleId: string) =>
  state.payments
    .filter((payment) => payment.ventaId === saleId)
    .reduce((sum, payment) => sum + payment.monto, 0);

export const balanceForSale = (state: StoreState, sale: Sale) =>
  Math.max(0, sale.total - paidForSale(state, sale.id));

export const isInDateRange = (value: string, from?: string, to?: string) =>
  (!from || value >= from) && (!to || value <= to);

export const openBalanceForClient = (state: StoreState, clientId: string) =>
  state.sales
    .filter((sale) => sale.clienteId === clientId && sale.estado !== "cancelado")
    .reduce((sum, sale) => sum + balanceForSale(state, sale), 0);

export const availableCredit = (state: StoreState, client?: Client) => {
  if (!client?.creditoAutorizado) return 0;
  return Math.max(0, client.limiteCredito - openBalanceForClient(state, client.id));
};

export const csvCell = (value: string | number | null | undefined) => {
  const raw = value === null || value === undefined ? "" : String(value);
  const guarded = typeof value === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${guarded.replace(/"/g, '""')}"`;
};

export function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]) {
  const csv = rows.map((row) => row.map((cell) => csvCell(cell)).join(",")).join("\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
