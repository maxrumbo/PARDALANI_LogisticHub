import type { AdminPage, ThemeMode } from "../types/logistics"
import { AdminIcon, BrandMark, type AdminIconName } from "./Icons"

interface SidebarProps {
  activePage: AdminPage
  onSelectPage: (page: AdminPage) => void
  theme: ThemeMode
  onToggleTheme: () => void
  collapsed: boolean
  onToggleCollapse: () => void
  mobileOpen: boolean
  onCloseMobile: () => void
  packageCount: number
  activeFleetCount: number
  docCount: number
}

const NAV_ITEMS: {
  id: AdminPage
  label: string
  icon: AdminIconName
}[] = [
  { id: "overview", label: "Ringkasan", icon: "grid" },
  { id: "dispatch", label: "Alokasi & Rute", icon: "route" },
  { id: "fleet", label: "Armada & Kurir", icon: "truck" },
  { id: "knowledge", label: "Pustaka SOP", icon: "book" },
]

export default function Sidebar({
  activePage,
  onSelectPage,
  theme,
  onToggleTheme,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  packageCount,
  activeFleetCount,
  docCount,
}: SidebarProps) {
  const getBadge = (id: AdminPage) => {
    if (id === "dispatch") return String(packageCount)
    if (id === "fleet") return String(activeFleetCount)
    if (id === "knowledge") return String(docCount)
    return undefined
  }

  const isCompact = collapsed && !mobileOpen

  const handleSelect = (page: AdminPage) => {
    onSelectPage(page)
    onCloseMobile()
  }

  return (
    <>
      {mobileOpen && (
        <div
          className="sidebar-mobile-backdrop"
          role="presentation"
          onMouseDown={onCloseMobile}
        />
      )}

      <aside
        className={`admin-sidebar ${isCompact ? "collapsed" : ""} ${
          mobileOpen ? "mobile-open" : ""
        }`}
        aria-label="Navigasi Admin Depot"
      >
        <div className="sidebar-head-row">
          <button
            type="button"
            className="sidebar-brand"
            onClick={() => {
              if (isCompact) onToggleCollapse()
            }}
            title={isCompact ? "Buka sidebar" : "Pardalani Hub"}
          >
            <BrandMark size={34} />
            {!isCompact && (
              <div className="sidebar-brand-text">
                <strong>PARDALANI</strong>
                <span>Pusat Kontrol Depot</span>
              </div>
            )}
          </button>

          {!isCompact && (
            <button
              type="button"
              className="sidebar-collapse-btn desktop-only"
              aria-label="Tutup sidebar"
              title="Tutup sidebar"
              onClick={onToggleCollapse}
            >
              <AdminIcon name="panelLeft" size={16} />
            </button>
          )}

          <button
            type="button"
            className="sidebar-collapse-btn mobile-only"
            aria-label="Tutup menu"
            onClick={onCloseMobile}
          >
            <AdminIcon name="close" size={16} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {!isCompact && (
            <span className="sidebar-section-label">Operasional</span>
          )}
          {NAV_ITEMS.map((item) => {
            const badge = getBadge(item.id)
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${activePage === item.id ? "active" : ""}`}
                title={
                  isCompact
                    ? badge
                      ? `${item.label} (${badge})`
                      : item.label
                    : undefined
                }
                onClick={() => handleSelect(item.id)}
              >
                <span className="nav-item-left">
                  <AdminIcon name={item.icon} size={18} />
                  {!isCompact && <span>{item.label}</span>}
                </span>
                {!isCompact && badge && (
                  <span className="nav-badge">{badge}</span>
                )}
              </button>
            )
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={onToggleTheme}
            title={theme === "dark" ? "Mode Terang" : "Mode Gelap"}
          >
            {!isCompact && (
              <span>{theme === "dark" ? "Mode Terang" : "Mode Gelap"}</span>
            )}
            <AdminIcon name={theme === "dark" ? "sun" : "moon"} size={16} />
          </button>
        </div>
      </aside>
    </>
  )
}

