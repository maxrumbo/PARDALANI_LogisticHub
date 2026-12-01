import { useEffect, useMemo, useState } from "react"
import { AdminIcon, VehicleIcon } from "../components/Icons"
import TablePagination from "../components/TablePagination"
import TobaMap, {
  getFleetRouteColor,
  type MapTileStyle,
} from "../components/TobaMap"
import type {
  AdminPage,
  DispatchSummary,
  FleetUnit,
  ManifestPackage,
  PackageScenario,
  ThemeMode,
} from "../types/logistics"

interface OverviewPageProps {
  theme: ThemeMode
  scenario: PackageScenario
  onChangeScenario: (s: PackageScenario) => void
  fleet: FleetUnit[]
  summary: DispatchSummary
  selectedFleetId: string | null
  onSelectFleet: (fleetId: string | null) => void
  onOpenFleetDetail: (fleetId: string) => void
  onDispatchFleet: (fleetId: string) => void
  onNavigate: (page: AdminPage) => void
}

function MiniSparkline({
  points,
  stroke = "var(--ink)",
}: {
  points: number[]
  stroke?: string
}) {
  const max = Math.max(...points, 1)
  const min = Math.min(...points, 0)
  const range = Math.max(1, max - min)
  const coords = points
    .map((val, idx) => {
      const x = (idx / Math.max(1, points.length - 1)) * 120
      const y = 26 - ((val - min) / range) * 20
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(" ")

  return (
    <svg
      className="spark-svg"
      viewBox="0 0 120 30"
      fill="none"
      aria-hidden="true"
    >
      <polyline
        points={coords}
        stroke={stroke}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.72"
      />
    </svg>
  )
}

export default function OverviewPage({
  theme,
  scenario,
  onChangeScenario,
  fleet,
  summary,
  selectedFleetId,
  onSelectFleet,
  onOpenFleetDetail,
  onDispatchFleet,
}: OverviewPageProps) {
  const [zoneFilter, setZoneFilter] = useState<
    "all" | "Laguboti" | "Balige" | "Porsea"
  >("all")
  const [tileStyle, setTileStyle] = useState<MapTileStyle>("minimal")
  const [tableSearch, setTableSearch] = useState("")
  const [tableFilter, setTableFilter] = useState<"all" | "priority" | "cod">(
    "all",
  )
  const [statsTab, setStatsTab] = useState<"capacity" | "shift">("capacity")
  const [page, setPage] = useState(1)

  const fleetMap = useMemo(
    () => new Map(fleet.map((f) => [f.id, f])),
    [fleet],
  )
  const assignmentMap = useMemo(
    () => new Map(summary.assignments.map((a) => [a.fleetId, a])),
    [summary.assignments],
  )
  const activeAssignments = summary.assignments.filter(
    (a) => a.packages.length > 0,
  )

  const selectedUnit = selectedFleetId ? fleetMap.get(selectedFleetId) : null
  const selectedAssignment = selectedFleetId
    ? assignmentMap.get(selectedFleetId)
    : null

  // Flatten assigned packages for bottom priority/exception table
  const allRows = useMemo(() => {
    const rows: {
      pkg: ManifestPackage
      unit: FleetUnit | undefined
      stopOrder: number
    }[] = []
    summary.assignments.forEach((a) => {
      const unit = fleetMap.get(a.fleetId)
      a.packages.forEach((pkg, idx) => {
        rows.push({ pkg, unit, stopOrder: idx + 1 })
      })
    })
    summary.unassigned.forEach((pkg) => {
      rows.push({ pkg, unit: undefined, stopOrder: 0 })
    })
    return rows
  }, [summary, fleetMap])

  const filteredRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase()
    return allRows.filter(({ pkg, unit }) => {
      if (zoneFilter !== "all" && pkg.zone !== zoneFilter) return false
      if (selectedFleetId && unit?.id !== selectedFleetId) return false
      if (tableFilter === "priority" && !pkg.isPriority) return false
      if (tableFilter === "cod" && !pkg.isCod) return false
      if (q) {
        const hay =
          `${pkg.recipientName} ${pkg.trackingNo} ${pkg.address} ${pkg.zone} ${unit?.courierName || ""}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [allRows, zoneFilter, selectedFleetId, tableFilter, tableSearch])

  useEffect(() => {
    setPage(1)
  }, [tableSearch, tableFilter, zoneFilter, selectedFleetId, scenario])

  const PAGE_SIZE = 6
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginatedRows = filteredRows.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )

  // Fleet stats for sparklines & right panel
  const activeUnits = fleet.filter((f) => f.status !== "rest")
  const totalCapKg = activeUnits.reduce((s, f) => s + f.maxWeightKg, 0)
  const avgUtilPct =
    totalCapKg > 0 ? Math.round((summary.totalWeightKg / totalCapKg) * 100) : 0

  const statCounts = useMemo(() => {
    let safe = 0
    let tight = 0
    let alert = 0
    activeAssignments.forEach((a) => {
      const pct = statsTab === "capacity" ? a.capacityPct : a.hoursPct
      if (pct > 100 || !a.isWithinLimit) alert++
      else if (pct >= 80) tight++
      else safe++
    })
    return { safe, tight, alert, total: Math.max(1, safe + tight + alert) }
  }, [activeAssignments, statsTab])

  const handleInspectPackage = (
    _pkg: ManifestPackage,
    unit: FleetUnit | undefined,
  ) => {
    if (unit) onSelectFleet(unit.id)
  }

  return (
    <>
      {/* REFERENCE 1 HERO: Full-Width Real Interactive Map + Floating Overlays + Sparkline Strip */}
      <section className="cmd-hero-stage">
        <div className="cmd-map-frame">
          <TobaMap
            theme={theme}
            fleet={fleet}
            assignments={summary.assignments}
            selectedFleetId={selectedFleetId}
            onSelectFleet={onSelectFleet}
            onInspectPackage={handleInspectPackage}
            tileStyle={tileStyle}
            onChangeTileStyle={setTileStyle}
            height={445}
            showLegend={false}
            showStyleSwitcher={false}
            zoneFilter={zoneFilter}
          />

          {/* Floating Top-Left Glass Title */}
          <div className="cmd-float-title">
            <strong>Pantauan Koridor</strong>
            <span>Porsea · Laguboti · Balige</span>
          </div>

          {/* Floating Top-Right Filter Pills */}
          <div className="cmd-float-filters">
            <select
              className="cmd-float-select"
              aria-label="Skenario paket"
              value={scenario}
              onChange={(e) =>
                onChangeScenario(e.target.value as PackageScenario)
              }
            >
              <option value="15">15 Paket · Harian</option>
              <option value="30">30 Paket · Koridor</option>
              <option value="50">50 Paket · Puncak</option>
            </select>

            <select
              className="cmd-float-select"
              aria-label="Filter wilayah"
              value={zoneFilter}
              onChange={(e) =>
                setZoneFilter(
                  e.target.value as "all" | "Laguboti" | "Balige" | "Porsea",
                )
              }
            >
              <option value="all">Semua Wilayah</option>
              <option value="Laguboti">Laguboti</option>
              <option value="Balige">Balige</option>
              <option value="Porsea">Porsea</option>
            </select>

            <div className="cmd-float-pills" role="group" aria-label="Gaya peta">
              {(
                [
                  ["minimal", "Minimalis"],
                  ["osm", "Standar"],
                  ["satellite", "Satelit"],
                ] as [MapTileStyle, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={tileStyle === id ? "active" : ""}
                  onClick={() => setTileStyle(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Floating Glass Inspector Card (Reference 1 style when a fleet is focused) */}
          {selectedUnit && selectedAssignment && (
            <div className="cmd-float-inspector" role="region" aria-label="Detail armada terpilih">
              <div className="cmd-inspector-top">
                <span className="cmd-inspector-status">
                  <span
                    className={`status-dot ${
                      selectedAssignment.isWithinLimit ? "ok" : "danger"
                    }`}
                  />
                  <span>
                    {selectedUnit.status === "dispatched"
                      ? "Di Lapangan"
                      : selectedAssignment.isWithinLimit
                        ? "Siap Jalan"
                        : "Melebihi Batas"}
                  </span>
                </span>
                <button
                  type="button"
                  className="cmd-inspector-close"
                  aria-label="Tutup kartu"
                  onClick={() => onSelectFleet(null)}
                >
                  <AdminIcon name="close" size={13} />
                </button>
              </div>

              <div className="cmd-inspector-main">
                <div>
                  <h3>
                    {selectedUnit.code} · {selectedUnit.courierName}
                  </h3>
                  <p>
                    {selectedUnit.vehicleLabel} · {selectedUnit.plateNo}
                  </p>
                </div>
                <div className="cmd-inspector-metric">
                  <strong>{selectedAssignment.capacityPct}%</strong>
                  <span>Kapasitas</span>
                </div>
              </div>

              <div className="cmd-inspector-foot">
                <div className="cmd-inspector-sub">
                  <span>
                    {selectedAssignment.packages.length} titik ·{" "}
                    {selectedAssignment.totalDistanceKm} km
                  </span>
                  <strong>
                    Rp{" "}
                    {selectedAssignment.estimatedFuelCostRp.toLocaleString(
                      "id-ID",
                    )}
                  </strong>
                </div>
                <div style={{ display: "flex", gap: "6px" }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onOpenFleetDetail(selectedUnit.id)}
                  >
                    Detail
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onDispatchFleet(selectedUnit.id)}
                  >
                    Kirim
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Floating Bottom-Left Route Filter Chips */}
          <div className="cmd-float-routes">
            <button
              type="button"
              className={`cmd-route-chip ${selectedFleetId === null ? "active" : ""}`}
              onClick={() => onSelectFleet(null)}
            >
              Semua ({summary.totalPackages})
            </button>
            {activeAssignments.map((a) => {
              const unit = fleetMap.get(a.fleetId)
              if (!unit) return null
              return (
                <button
                  key={unit.id}
                  type="button"
                  className={`cmd-route-chip ${
                    selectedFleetId === unit.id ? "active" : ""
                  }`}
                  onClick={() =>
                    onSelectFleet(selectedFleetId === unit.id ? null : unit.id)
                  }
                >
                  <span
                    className="map-color-dot"
                    style={{ background: getFleetRouteColor(unit, theme) }}
                  />
                  <span>
                    {unit.code} · {unit.courierName.split(" ")[0]} ({a.packages.length})
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Seamless Sparkline Metric Strip Attached Under Map (Reference 1) */}
        <div className="cmd-spark-strip" aria-label="Metrik Operasional Harian">
          <div className="cmd-spark-cell">
            <div className="cmd-spark-top">
              <AdminIcon name="file" size={14} />
              <MiniSparkline points={[10, 14, 12, 18, 15, summary.totalPackages]} />
            </div>
            <div className="cmd-spark-bottom">
              <strong>{summary.totalPackages}</strong>
              <span>Total Paket</span>
            </div>
          </div>

          <div className="cmd-spark-cell">
            <div className="cmd-spark-top">
              <AdminIcon name="truck" size={14} />
              <MiniSparkline
                points={[28, 36, 31, 44, 39, summary.totalWeightKg]}
              />
            </div>
            <div className="cmd-spark-bottom">
              <strong>
                {summary.totalWeightKg}
                <small> kg</small>
              </strong>
              <span>Total Muatan</span>
            </div>
          </div>

          <div className="cmd-spark-cell">
            <div className="cmd-spark-top">
              <AdminIcon name="sliders" size={14} />
              <MiniSparkline points={[45, 58, 52, 69, 64, avgUtilPct]} />
            </div>
            <div className="cmd-spark-bottom">
              <strong>
                {avgUtilPct}
                <small>%</small>
              </strong>
              <span>Utilisasi Armada</span>
            </div>
          </div>

          <div className="cmd-spark-cell">
            <div className="cmd-spark-top">
              <AdminIcon name="clock" size={14} />
              <MiniSparkline
                points={[96, 98, 100, 97, 100, summary.compliancePct]}
                stroke="var(--success)"
              />
            </div>
            <div className="cmd-spark-bottom">
              <strong>
                {summary.compliancePct}
                <small>%</small>
              </strong>
              <span>Kepatuhan 8 Jam</span>
            </div>
          </div>

          <div className="cmd-spark-cell">
            <div className="cmd-spark-top">
              <AdminIcon name="route" size={14} />
              <MiniSparkline
                points={[42, 48, 39, 52, 46, summary.totalDistanceKm]}
              />
            </div>
            <div className="cmd-spark-bottom">
              <strong>
                Rp {(summary.totalFuelCostRp / 1000).toFixed(1)}
                <small>rb</small>
              </strong>
              <span>Estimasi BBM ({summary.totalDistanceKm} km)</span>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Split Panel: Scannable Delivery Ticket Cards (Left) + Fleet Compliance Stats (Right) */}
      <section className="cmd-bottom-split">
        <div className="card" style={{ padding: "18px 18px 12px" }}>
          <div className="cmd-table-head-bar">
            <div className="list-title-group">
              <h2 className="card-title">Daftar Pengiriman Hari Ini</h2>
              <span className="list-count-subtle">
                {filteredRows.length} paket
              </span>
            </div>
            <div className="cmd-table-tools">
              <div
                className="search-input-box"
                style={{ height: "35px", minWidth: "200px" }}
              >
                <AdminIcon name="search" size={14} />
                <input
                  type="text"
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  placeholder="Cari penerima atau resi..."
                />
              </div>
              <div className="pill-group">
                {(
                  [
                    ["all", "Semua"],
                    ["priority", "Prioritas"],
                    ["cod", "COD"],
                  ] as ["all" | "priority" | "cod", string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`pill-tab ${tableFilter === id ? "active" : ""}`}
                    style={{ padding: "4px 10px", fontSize: "11.5px" }}
                    onClick={() => setTableFilter(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {paginatedRows.length === 0 ? (
            <div className="cards-empty-state">
              <AdminIcon name="search" size={18} />
              <span>Tidak ada pengiriman yang cocok dengan filter ini.</span>
            </div>
          ) : (
            <div className="shipment-card-grid">
              {paginatedRows.map(({ pkg, unit, stopOrder }) => {
                const routeColor = unit
                  ? getFleetRouteColor(unit, theme)
                  : "var(--border)"
                const isSelected = Boolean(
                  unit && selectedFleetId === unit.id,
                )
                return (
                  <article
                    key={pkg.id}
                    className={`shipment-ticket ${isSelected ? "selected" : ""}`}
                    style={{
                      borderLeftColor: routeColor,
                    }}
                    onClick={() => unit && onSelectFleet(unit.id)}
                  >
                    <div className="shipment-ticket-top">
                      <span className="shipment-resi">
                        {pkg.trackingNo} · {pkg.zone}
                      </span>
                      {pkg.isCod ? (
                        <span className="ticket-flag cod">
                          COD Rp {(pkg.codAmount / 1000).toFixed(0)}rb
                        </span>
                      ) : pkg.isPriority ? (
                        <span className="ticket-flag priority">Prioritas</span>
                      ) : pkg.isLarge ? (
                        <span className="ticket-flag">Barang Besar</span>
                      ) : null}
                    </div>

                    <div className="shipment-ticket-body">
                      <h3 className="shipment-recipient">
                        {pkg.recipientName}
                      </h3>
                      <p className="shipment-address">
                        <AdminIcon name="mapPin" size={12} />
                        <span>{pkg.address}</span>
                      </p>
                    </div>

                    <div className="shipment-ticket-foot">
                      <div className="shipment-meta-inline">
                        {unit ? (
                          <span className="shipment-courier-chip">
                            <span
                              className="map-color-dot"
                              style={{ background: routeColor }}
                            />
                            <strong>{unit.code}</strong>
                            <span>· #{stopOrder}</span>
                          </span>
                        ) : (
                          <span className="shipment-muted">Belum dibagi</span>
                        )}
                        <span className="shipment-dot-sep">·</span>
                        <span className="shipment-weight">
                          {pkg.weightKg} kg
                        </span>
                      </div>

                      {unit && (
                        <button
                          type="button"
                          className="shipment-route-link"
                          onClick={(e) => {
                            e.stopPropagation()
                            onOpenFleetDetail(unit.id)
                          }}
                        >
                          <span>Rute</span>
                          <AdminIcon name="chevron" size={13} />
                        </button>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}

          <TablePagination
            currentPage={safePage}
            totalItems={filteredRows.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>

        {/* Right: Fleet Stats Card (Reference 1 "Exception Stats" style) */}
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Statistik Armada</h2>
            <div className="pill-group">
              <button
                type="button"
                className={`pill-tab ${statsTab === "capacity" ? "active" : ""}`}
                style={{ padding: "4px 10px", fontSize: "11px" }}
                onClick={() => setStatsTab("capacity")}
              >
                Muatan
              </button>
              <button
                type="button"
                className={`pill-tab ${statsTab === "shift" ? "active" : ""}`}
                style={{ padding: "4px 10px", fontSize: "11px" }}
                onClick={() => setStatsTab("shift")}
              >
                Shift
              </button>
            </div>
          </div>

          <div className="cmd-stat-trio">
            <div className="cmd-stat-item">
              <span className="status-dot ok" />
              <strong>{statCounts.safe}</strong>
              <span>Aman</span>
            </div>
            <div className="cmd-stat-item">
              <span className="status-dot warn" />
              <strong>{statCounts.tight}</strong>
              <span>Mepet</span>
            </div>
            <div className="cmd-stat-item">
              <span className="status-dot danger" />
              <strong>{statCounts.alert}</strong>
              <span>Melebihi</span>
            </div>
          </div>

          <div className="cmd-segment-bar" aria-hidden="true">
            <div
              style={{
                width: `${(statCounts.safe / statCounts.total) * 100}%`,
                background: "var(--success)",
              }}
            />
            <div
              style={{
                width: `${(statCounts.tight / statCounts.total) * 100}%`,
                background: "var(--warning)",
              }}
            />
            <div
              style={{
                width: `${(statCounts.alert / statCounts.total) * 100}%`,
                background: "var(--danger)",
              }}
            />
          </div>

          <div className="fleet-compact-list" style={{ marginTop: "14px" }}>
            {fleet.map((unit) => {
              const a = assignmentMap.get(unit.id)
              const pct =
                statsTab === "capacity"
                  ? (a?.capacityPct ?? 0)
                  : (a?.hoursPct ?? 0)
              const isSelected = selectedFleetId === unit.id

              return (
                <div
                  key={unit.id}
                  className={`fleet-compact-row ${isSelected ? "selected-row" : ""}`}
                  style={{ opacity: unit.status === "rest" ? 0.5 : 1 }}
                  onClick={() =>
                    onSelectFleet(isSelected ? null : unit.id)
                  }
                >
                  <div className="fleet-compact-top">
                    <div className="assignment-courier">
                      <span className="fleet-icon-box" style={{ width: "32px", height: "32px" }}>
                        <VehicleIcon kind={unit.vehicleKind} size={15} />
                      </span>
                      <div>
                        <strong>
                          {unit.code} · {unit.courierName.split(" ")[0]}
                        </strong>
                        <span>
                          {unit.vehicleLabel} · {a?.packages.length ?? 0} titik
                        </span>
                      </div>
                    </div>
                    <strong style={{ fontSize: "12px" }}>
                      {statsTab === "capacity"
                        ? `${a?.totalWeightKg ?? 0}/${unit.maxWeightKg} kg`
                        : `${(a?.totalWorkHours ?? 0).toFixed(1)}/${unit.maxWorkHours} j`}
                    </strong>
                  </div>
                  <div className="meter-track">
                    <div
                      className={`meter-fill ${
                        pct > 100 ? "danger" : pct >= 80 ? "warn" : ""
                      }`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>
    </>
  )
}
