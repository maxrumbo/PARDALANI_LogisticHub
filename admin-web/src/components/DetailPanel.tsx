import type { ReactNode } from "react"
import { AdminIcon } from "./Icons"

interface DetailPanelProps {
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}

export default function DetailPanel({
  title,
  subtitle,
  onClose,
  children,
  footer,
}: DetailPanelProps) {
  return (
    <div
      className="drawer-backdrop"
      role="presentation"
      onMouseDown={onClose}
    >
      <aside
        className="drawer-panel"
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="drawer-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            aria-label="Tutup panel"
            onClick={onClose}
          >
            <AdminIcon name="close" size={15} />
          </button>
        </div>
        <div className="drawer-body">{children}</div>
        {footer && <div className="drawer-foot">{footer}</div>}
      </aside>
    </div>
  )
}
