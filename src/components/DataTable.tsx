import type { ReactNode } from "react";
import { Button } from "./Button";
import { Icon } from "./Icon";

type SortDir = "asc" | "desc";

export interface DataTableProps {
  heads: string[];
  rows: ReactNode[][];
  pageSize?: number;
  onSort?: (column: string) => void;
  sortBy?: string;
  sortDir?: SortDir;
  currentPage?: number;
  totalPages?: number;
  totalItems?: number;
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
}

const DEFAULT_PAGE_SIZE = 20;

export function DataTable({
  heads,
  rows,
  pageSize = DEFAULT_PAGE_SIZE,
  onSort,
  sortBy,
  sortDir = "asc",
  currentPage = 1,
  totalPages = 1,
  totalItems = 0,
  onPageChange,
  onPageSizeChange,
}: DataTableProps) {
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const paginatedRows = rows.slice(startIndex, endIndex);

  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {heads.map((h, i) => (
              <th
                key={h}
                onClick={() => onSort?.(h)}
                className={sortBy === h ? "sortable-sorted" : "sortable"}
                style={{ cursor: onSort ? "pointer" : "default" }}
              >
                {h}
                {sortBy === h && (
                  <span style={{ marginLeft: 4, fontSize: 10, opacity: 0.7 }}>
                    {sortDir === "asc" ? "▲" : "▼"}
                  </span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {paginatedRows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j} data-label={heads[j]}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {totalItems > 0 && (
        <div className="table-pagination">
          <div className="pagination-info">
            Mostrando <b>{startIndex + 1}</b> a <b>{Math.min(endIndex, totalItems)}</b>
            de <b>{totalItems}</b> elementos
          </div>
          <div className="pagination-controls">
            <Button
              icon="chevron"
              onClick={() => onPageChange?.(Math.max(1, currentPage - 1))}
              disabled={currentPage <= 1}
            >
              Anterior
            </Button>
            <select value={pageSize} onChange={(e) => onPageSizeChange?.(Number(e.target.value))}>
              {[10, 20, 50, 100].map((ps) => (
                <option key={ps} value={ps}>
                  {ps} por página
                </option>
              ))}
            </select>
            <Button
              icon="chevron"
              onClick={() => onPageChange?.(Math.min(totalPages, currentPage + 1))}
              disabled={currentPage >= totalPages}
            >
              Siguiente
            </Button>
          </div>
          <div className="pagination-page">
            Página <b>{currentPage}</b> de <b>{totalPages}</b>
          </div>
        </div>
      )}
    </div>
  );
}
