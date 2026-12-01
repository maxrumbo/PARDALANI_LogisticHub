import { AdminIcon } from "./Icons"

interface TablePaginationProps {
  currentPage: number
  totalItems: number
  pageSize?: number
  onPageChange: (page: number) => void
}

export default function TablePagination({
  currentPage,
  totalItems,
  pageSize = 10,
  onPageChange,
}: TablePaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1
  const endIdx = Math.min(totalItems, safePage * pageSize)

  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1)

  return (
    <div className="table-pagination" role="navigation" aria-label="Paginasi tabel">
      <span className="pagination-info">
        {totalItems === 0
          ? "Tidak ada data"
          : `Menampilkan ${startIdx}–${endIdx} dari ${totalItems}`}
      </span>

      {totalPages > 1 && (
        <div className="pagination-controls">
          <button
            type="button"
            className="page-btn"
            disabled={safePage <= 1}
            aria-label="Halaman sebelumnya"
            onClick={() => onPageChange(safePage - 1)}
          >
            <span style={{ display: "inline-flex", transform: "rotate(180deg)" }}>
              <AdminIcon name="chevron" size={14} />
            </span>
          </button>

          {pageNumbers.map((num) => (
            <button
              key={num}
              type="button"
              className={`page-btn ${num === safePage ? "active" : ""}`}
              aria-current={num === safePage ? "page" : undefined}
              onClick={() => onPageChange(num)}
            >
              {num}
            </button>
          ))}

          <button
            type="button"
            className="page-btn"
            disabled={safePage >= totalPages}
            aria-label="Halaman berikutnya"
            onClick={() => onPageChange(safePage + 1)}
          >
            <AdminIcon name="chevron" size={14} />
          </button>
        </div>
      )}
    </div>
  )
}
