import { useEffect, useState } from "react"
import { AdminIcon } from "./components/Icons"
import Sidebar from "./components/Sidebar"
import DispatchPage from "./pages/DispatchPage"
import FleetPage from "./pages/FleetPage"
import KnowledgePage from "./pages/KnowledgePage"
import OverviewPage from "./pages/OverviewPage"
import {
  buildAssignmentForFleet,
  runFleetAllocation,
  summarizeAssignments,
} from "./services/adminEngine"
import {
  generateManifestScenario,
  INITIAL_FLEET,
  INITIAL_SOP_DOCUMENTS,
} from "./services/mockData"
import type {
  AdminPage,
  DispatchSummary,
  FleetUnit,
  ManifestPackage,
  PackageScenario,
  SopDocument,
  ThemeMode,
} from "./types/logistics"

const PAGE_META: Record<AdminPage, { title: string; subtitle: string }> = {
  overview: {
    title: "Ringkasan Depot",
    subtitle: "Pantau sebaran pengiriman, armada aktif, dan estimasi BBM harian.",
  },
  dispatch: {
    title: "Alokasi & Rute",
    subtitle: "Bagikan paket harian sesuai kapasitas kendaraan dan batas 8 jam kerja.",
  },
  fleet: {
    title: "Armada & Kurir",
    subtitle: "Kelola unit motor dan mobil box yang bertugas di Hub Laguboti.",
  },
  knowledge: {
    title: "Pustaka SOP",
    subtitle: "Kelola 28 dokumen resmi yang menjadi rujukan cepat kurir di lapangan.",
  },
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return (localStorage.getItem("pardalani_admin_theme") as ThemeMode) || "light"
    } catch {
      return "light"
    }
  })
  const [activePage, setActivePage] = useState<AdminPage>("overview")
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("pardalani_admin_sidebar") === "collapsed"
    } catch {
      return false
    }
  })
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [scenario, setScenario] = useState<PackageScenario>("15")
  const [fleet, setFleet] = useState<FleetUnit[]>(INITIAL_FLEET)
  const [packages, setPackages] = useState<ManifestPackage[]>(() =>
    generateManifestScenario("15"),
  )
  const [documents, setDocuments] = useState<SopDocument[]>(
    INITIAL_SOP_DOCUMENTS,
  )
  const [selectedFleetOnMap, setSelectedFleetOnMap] = useState<string | null>(
    null,
  )
  const [inspectedFleetId, setInspectedFleetId] = useState<string | null>(null)
  const [isAllocating, setIsAllocating] = useState(false)
  const [toast, setToast] = useState("")

  const [summary, setSummary] = useState<DispatchSummary>(() =>
    summarizeAssignments(
      INITIAL_FLEET.map((f) => buildAssignmentForFleet(f, [])),
      [],
    ),
  )

  const showToast = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast(""), 2600)
  }

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme)
    try {
      localStorage.setItem("pardalani_admin_theme", theme)
    } catch {}
  }, [theme])

  // Re-run clean automatic allocation whenever packages or fleet availability changes
  useEffect(() => {
    let active = true
    runFleetAllocation(packages, fleet).then((res) => {
      if (active) setSummary(res)
    })
    return () => {
      active = false
    }
  }, [packages, fleet])

  const handleChangeScenario = (next: PackageScenario) => {
    setScenario(next)
    setFleet((prev) =>
      prev.map((u) => (u.status === "dispatched" ? { ...u, status: "ready" } : u)),
    )
    setPackages(generateManifestScenario(next))
    setSelectedFleetOnMap(null)
    showToast(`Manifest ${next} paket dimuat dan dialokasikan otomatis`)
  }

  const handleManualReallocate = async () => {
    setIsAllocating(true)
    const nextSummary = await runFleetAllocation(packages, fleet)
    window.setTimeout(() => {
      setSummary(nextSummary)
      setIsAllocating(false)
      showToast("Alokasi armada dan urutan rute diperbarui")
    }, 240)
  }

  const handleImportPackages = (imported: ManifestPackage[]) => {
    setPackages(imported)
    showToast(`${imported.length} paket dari CSV berhasil dimuat`)
  }

  const handleAddManualPackage = (pkg: ManifestPackage) => {
    setPackages((prev) => [pkg, ...prev])
    showToast(`Paket ${pkg.trackingNo} ditambahkan ke manifest`)
  }

  const handleMovePackage = (pkgId: string, targetFleetId: string) => {
    setSummary((prev) => {
      let movedPkg: ManifestPackage | undefined
      const cleaned = prev.assignments.map((a) => {
        const found = a.packages.find((p) => p.id === pkgId)
        if (found) movedPkg = found
        return {
          ...a,
          packages: a.packages.filter((p) => p.id !== pkgId),
        }
      })
      if (!movedPkg) return prev
      const targetUnit = fleet.find((f) => f.id === targetFleetId)
      if (!targetUnit) return prev

      const updatedAssignments = cleaned.map((a) => {
        const unit = fleet.find((f) => f.id === a.fleetId)!
        const nextPkgs =
          a.fleetId === targetFleetId ? [...a.packages, movedPkg!] : a.packages
        return buildAssignmentForFleet(unit, nextPkgs, a.dispatchedAt)
      })
      return summarizeAssignments(updatedAssignments, prev.unassigned)
    })
    showToast("Paket dipindahkan dan rute armada dihitung ulang")
  }

  const handleDispatchFleet = (fleetId: string) => {
    const unit = fleet.find((f) => f.id === fleetId)
    if (!unit) return
    setFleet((prev) =>
      prev.map((f) =>
        f.id === fleetId ? { ...f, status: "dispatched" } : f,
      ),
    )
    showToast(`Rute & tugas berhasil dikirim ke HP ${unit.courierName}`)
  }

  const handleDispatchAll = () => {
    const usedIds = new Set(
      summary.assignments
        .filter((a) => a.packages.length > 0)
        .map((a) => a.fleetId),
    )
    setFleet((prev) =>
      prev.map((f) =>
        usedIds.has(f.id) && f.status !== "rest"
          ? { ...f, status: "dispatched" }
          : f,
      ),
    )
    showToast(`Tugas dikirim ke ${usedIds.size} kurir aktif`)
  }

  const handleToggleRest = (fleetId: string) => {
    setFleet((prev) =>
      prev.map((f) =>
        f.id === fleetId
          ? { ...f, status: f.status === "rest" ? "ready" : "rest" }
          : f,
      ),
    )
    showToast("Status armada diperbarui · alokasi disesuaikan otomatis")
  }

  const handleAddFleetUnit = (unit: FleetUnit) => {
    setFleet((prev) => [...prev, unit])
    showToast(`Armada ${unit.code} (${unit.courierName}) ditambahkan`)
  }

  const handleToggleDocument = (docId: string) => {
    setDocuments((prev) =>
      prev.map((d) => (d.id === docId ? { ...d, active: !d.active } : d)),
    )
    showToast("Status dokumen panduan diperbarui")
  }

  const handleUploadDocument = (doc: SopDocument) => {
    setDocuments((prev) => [doc, ...prev])
    showToast(`Dokumen "${doc.title}" ditambahkan ke pustaka`)
  }

  const openFleetFromAnywhere = (fleetId: string) => {
    setInspectedFleetId(fleetId)
    setActivePage("dispatch")
  }

  const currentMeta = PAGE_META[activePage]
  const activeFleetCount = fleet.filter((f) => f.status !== "rest").length
  const activeDocCount = documents.filter((d) => d.active).length

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem(
          "pardalani_admin_sidebar",
          next ? "collapsed" : "expanded",
        )
      } catch {}
      return next
    })
  }

  return (
    <div className="admin-shell" data-theme={theme}>
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        theme={theme}
        onToggleTheme={() =>
          setTheme((prev) => (prev === "dark" ? "light" : "dark"))
        }
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        packageCount={summary.totalPackages}
        activeFleetCount={activeFleetCount}
        docCount={activeDocCount}
      />

      <div className="admin-main">
        <header className="admin-topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="topbar-sidebar-btn mobile-only"
              aria-label="Buka menu navigasi"
              onClick={() => setMobileMenuOpen(true)}
            >
              <AdminIcon name="panelLeft" size={17} />
            </button>
            <div className="topbar-title-group">
              <h1>{currentMeta.title}</h1>
              <p>{currentMeta.subtitle}</p>
            </div>
          </div>
          <div className="topbar-right">
            <span className="status-pill-inline">
              <span
                className={`status-dot ${
                  summary.allCompliant ? "ok" : "danger"
                }`}
              />
              <span>
                {summary.allCompliant
                  ? "Semua Armada Aman"
                  : "Perlu Penyesuaian Armada"}
              </span>
            </span>
          </div>
        </header>

        <main className="admin-content">
          {activePage === "overview" && (
            <OverviewPage
              fleet={fleet}
              summary={summary}
              selectedFleetId={selectedFleetOnMap}
              onSelectFleet={setSelectedFleetOnMap}
              onOpenFleetDetail={openFleetFromAnywhere}
              onNavigate={setActivePage}
            />
          )}

          {activePage === "dispatch" && (
            <DispatchPage
              scenario={scenario}
              onChangeScenario={handleChangeScenario}
              fleet={fleet}
              summary={summary}
              isAllocating={isAllocating}
              onRunAllocation={handleManualReallocate}
              onImportPackages={handleImportPackages}
              onAddManualPackage={handleAddManualPackage}
              onMovePackage={handleMovePackage}
              onDispatchFleet={handleDispatchFleet}
              onDispatchAll={handleDispatchAll}
              inspectedFleetId={inspectedFleetId}
              onInspectFleet={setInspectedFleetId}
            />
          )}

          {activePage === "fleet" && (
            <FleetPage
              fleet={fleet}
              summary={summary}
              onToggleRest={handleToggleRest}
              onAddFleetUnit={handleAddFleetUnit}
              onOpenFleetDetail={openFleetFromAnywhere}
            />
          )}

          {activePage === "knowledge" && (
            <KnowledgePage
              documents={documents}
              onToggleDocument={handleToggleDocument}
              onUploadDocument={handleUploadDocument}
            />
          )}
        </main>
      </div>

      {toast && (
        <div className="admin-toast" role="status" aria-live="polite">
          <AdminIcon name="check" size={15} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  )
}
