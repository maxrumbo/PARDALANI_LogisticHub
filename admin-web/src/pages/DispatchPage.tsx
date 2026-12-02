import { useEffect, useMemo, useRef, useState } from "react"
import { AdminIcon } from "../components/Icons"
import TablePagination from "../components/TablePagination"
import TobaMap, { getFleetRouteColor } from "../components/TobaMap"
import { parseCsvManifest } from "../services/adminEngine"
import { HUB_ORIGIN } from "../services/mockData"
import type {
  DispatchSummary,
  FleetAssignment,
  FleetUnit,
  ManifestPackage,
  PackageScenario,
  ThemeMode,
  VehicleKind,
} from "../types/logistics"

interface DispatchPageProps {
  theme: ThemeMode
  scenario: PackageScenario
  onChangeScenario: (s: PackageScenario) => void
  fleet: FleetUnit[]
  summary: DispatchSummary
  isAllocating: boolean
  onRunAllocation: () => void
  onImportPackages: (pkgs: ManifestPackage[]) => void
  onAddManualPackage: (pkg: ManifestPackage) => void
  onMovePackage: (pkgId: string, targetFleetId: string) => void
  onDispatchFleet: (fleetId: string) => void
  onDispatchAll: () => void
  inspectedFleetId: string | null
  onInspectFleet: (fleetId: string | null) => void
}

const VEHICLE_STUDIO_IMAGE: Record<VehicleKind, string> = {
  motor_bebek: "/vehicles/motor-bebek.jpg",
  motor_matik: "/vehicles/motor-matik.jpg",
  mobil_box: "/vehicles/mobil-box.jpg",
}

function computeEtaString(index: number): string {
  const startMinutes = 8 * 60 + 18 + index * 18
  const hh = Math.floor(startMinutes / 60) % 24
  const mm = startMinutes % 60
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")} WIB`
}

export default function DispatchPage({
  theme,
  scenario,
  onChangeScenario,
  fleet,
  summary,
  isAllocating,
  onRunAllocation,
  onImportPackages,
  onAddManualPackage,
  onMovePackage,
  onDispatchFleet,
  onDispatchAll,
  inspectedFleetId,
  onInspectFleet,
}: DispatchPageProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [showAddModal, setShowAddModal] = useState(false)
  const [formName, setFormName] = useState("")
  const [formAddress, setFormAddress] = useState("")
  const [formZone, setFormZone] = useState<"Laguboti" | "Balige" | "Porsea">(
    "Laguboti",
  )
  const [formWeight, setFormWeight] = useState("3.5")
  const [formCod, setFormCod] = useState("0")

  // Bottom Manifest History Table filter + pagination (max 10 rows)
  const [manifestTab, setManifestTab] = useState<
    "all" | "priority" | "cod" | "large"
  >("all")
  const [manifestSearch, setManifestSearch] = useState("")
  const [manifestPage, setManifestPage] = useState(1)

  const fleetMap = useMemo(
    () => new Map(fleet.map((f) => [f.id, f])),
    [fleet],
  )
  const activeFleetUnits = fleet.filter((f) => f.status !== "rest")

  // Ensure a default courier is always showcased in the Reference 2 Bento
  const defaultFleetId =
    summary.assignments.find((a) => a.packages.length > 0)?.fleetId ||
    fleet[0]?.id ||
    null
  const focusedFleetId =
    inspectedFleetId && fleetMap.has(inspectedFleetId)
      ? inspectedFleetId
      : defaultFleetId

  const focusedUnit: FleetUnit | undefined = focusedFleetId
    ? fleetMap.get(focusedFleetId)
    : undefined
  const focusedAssignment: FleetAssignment | undefined = focusedFleetId
    ? summary.assignments.find((a) => a.fleetId === focusedFleetId)
    : undefined

  const getDynamicHeadroom = (a: FleetAssignment, u: FleetUnit) => {
    if (u.status === "rest") return "Istirahat"
    if (a.packages.length === 0) return "Kosong"
    const rem = Number((u.maxWeightKg - a.totalWeightKg).toFixed(1))
    if (rem < 0) return `+${Math.abs(rem)}kg`
    if (a.totalWorkHours > u.maxWorkHours) return "Lembur"
    if (a.capacityPct >= 85) return "Mepet"
    return `Sisa ${rem >= 10 ? Math.round(rem) : rem}kg`
  }

  // Flatten all manifest packages for bottom TransGlobal History table
  const manifestRows = useMemo(() => {
    const rows: {
      pkg: ManifestPackage
      fleetId: string
      fleetCode: string
      courierName: string
    }[] = []
    summary.assignments.forEach((a) => {
      const u = fleetMap.get(a.fleetId)
      a.packages.forEach((pkg) => {
        rows.push({
          pkg,
          fleetId: a.fleetId,
          fleetCode: u?.code || "-",
          courierName: u?.courierName || "-",
        })
      })
    })
    summary.unassigned.forEach((pkg) => {
      rows.push({
        pkg,
        fleetId: "",
        fleetCode: "Belum",
        courierName: "-",
      })
    })
    return rows
  }, [summary, fleetMap])

  const filteredManifest = useMemo(() => {
    const q = manifestSearch.trim().toLowerCase()
    return manifestRows.filter(({ pkg, fleetCode, courierName }) => {
      if (manifestTab === "priority" && !pkg.isPriority) return false
      if (manifestTab === "cod" && !pkg.isCod) return false
      if (manifestTab === "large" && !pkg.isLarge) return false
      if (q) {
        const hay =
          `${pkg.trackingNo} ${pkg.recipientName} ${pkg.address} ${pkg.zone} ${fleetCode} ${courierName}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [manifestRows, manifestTab, manifestSearch])

  useEffect(() => {
    setManifestPage(1)
  }, [manifestTab, manifestSearch, scenario])

  const PAGE_SIZE = 6
  const totalPages = Math.max(1, Math.ceil(filteredManifest.length / PAGE_SIZE))
  const safePage = Math.min(manifestPage, totalPages)
  const paginatedManifest = filteredManifest.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )

  const handleCsvChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const content = String(reader.result || "")
      const parsed = parseCsvManifest(content)
      if (parsed.length > 0) onImportPackages(parsed)
    }
    reader.readAsText(file)
    e.target.value = ""
  }

  const handleSubmitManual = (e: React.FormEvent) => {
    e.preventDefault()
    if (!formName.trim() || !formAddress.trim()) return
    const weight = Math.max(0.5, Number.parseFloat(formWeight) || 2)
    const cod = Math.max(0, Number.parseInt(formCod, 10) || 0)
    const coordByZone =
      formZone === "Porsea"
        ? { lat: 2.4442, lng: 99.1595, zone: "Porsea" as const }
        : formZone === "Balige"
          ? { lat: 2.3338, lng: 99.0638, zone: "Balige" as const }
          : { lat: 2.3548, lng: 99.1275, zone: "Laguboti" as const }

    const newPkg: ManifestPackage = {
      id: `manual_${Date.now()}`,
      trackingNo: `PRD-M${String(Math.floor(100 + Math.random() * 899))}`,
      recipientName: formName.trim(),
      phone: "081264018899",
      address: formAddress.trim(),
      landmark: "Input Admin Depot",
      zone: formZone,
      coord: coordByZone,
      weightKg: weight,
      isLarge: weight > 20,
      isCod: cod > 0,
      codAmount: cod,
      isFragile: false,
      isPriority: true,
      serviceHours: weight > 20 ? 0.45 : 0.3,
      distanceFromHubKm:
        formZone === "Laguboti" ? 2.2 : formZone === "Balige" ? 9.5 : 12.1,
    }

    onAddManualPackage(newPkg)
    setFormName("")
    setFormAddress("")
    setFormWeight("3.5")
    setFormCod("0")
    setShowAddModal(false)
  }

  const courierInitials = focusedUnit
    ? focusedUnit.courierName
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase())
        .join("")
    : "KR"

  return (
    <>
      {/* Top Action & Fleet Selector Bar */}
      <section className="bento-topbar">
        <div className="bento-fleet-tabs" role="tablist" aria-label="Pilih armada">
          {fleet.map((u) => {
            const a = summary.assignments.find((x) => x.fleetId === u.id)
            const active = u.id === focusedFleetId
            return (
              <button
                key={u.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`bento-fleet-pill ${active ? "active" : ""}`}
                style={{ opacity: u.status === "rest" ? 0.5 : 1 }}
                onClick={() => onInspectFleet(u.id)}
              >
                <strong>{u.code}</strong>
                <span>{u.courierName.split(" ")[0]}</span>
                <small>{a?.packages.length ?? 0}</small>
              </button>
            )
          })}
        </div>

        <div className="dispatch-toolbar-actions">
          <select
            className="bento-scenario-select"
            aria-label="Pilih skenario manifest"
            value={scenario}
            onChange={(e) =>
              onChangeScenario(e.target.value as PackageScenario)
            }
          >
            <option value="15">15 Paket · Laguboti–Balige</option>
            <option value="30">30 Paket · Koridor Toba</option>
            <option value="50">50 Paket · Hari Sibuk</option>
          </select>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.txt"
            style={{ display: "none" }}
            onChange={handleCsvChange}
          />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => fileInputRef.current?.click()}
          >
            <AdminIcon name="upload" size={15} />
            <span>Impor CSV</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setShowAddModal(true)}
          >
            <AdminIcon name="plus" size={15} />
            <span>Tambah Paket</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={isAllocating}
            onClick={onRunAllocation}
            title="Susun ulang alokasi dan rute"
          >
            <AdminIcon name="refresh" size={15} />
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={summary.totalPackages === 0}
            onClick={onDispatchAll}
          >
            <AdminIcon name="send" size={15} />
            <span>Kirim Semua</span>
          </button>
        </div>
      </section>

      {summary.unassigned.length > 0 && (
        <div className="notice-strip" role="alert">
          <div>
            <strong>
              {summary.unassigned.length} paket belum kebagian armada
            </strong>{" "}
            <span style={{ color: "var(--muted)" }}>
              — Aktifkan armada tambahan di menu Armada & Kurir atau pindahkan paket di tabel bawah.
            </span>
          </div>
          <span className="tag tag-ink">
            {summary.unassigned
              .reduce((s, p) => s + p.weightKg, 0)
              .toFixed(1)}{" "}
            kg tertunda
          </span>
        </div>
      )}

      {/* REFERENCE 2 EDITORIAL BENTO: Left (Vehicle Showcase + Dotted Route Timeline) | Right (Focused Route Map + Courier Card) */}
      {focusedUnit && focusedAssignment && (
        <section className="bento-main-grid">
          {/* LEFT COLUMN */}
          <div className="bento-col">
            {/* 1. TransGlobal-Style Vehicle Showcase Card */}
            <article className="card bento-vehicle-card">
              <div className="bento-vehicle-info">
                <div className="bento-vehicle-head">
                  <div>
                    <span className="bento-eyebrow">Rute Pengantaran Aktif</span>
                    <h2>
                      {focusedUnit.code} · {focusedUnit.vehicleLabel}
                    </h2>
                  </div>
                  <span className="tag tag-ink">
                    {getDynamicHeadroom(focusedAssignment, focusedUnit)}
                  </span>
                </div>

                <div className="bento-spec-grid">
                  <div className="bento-spec-tile">
                    <span>Nomor Polisi</span>
                    <strong>{focusedUnit.plateNo}</strong>
                  </div>
                  <div className="bento-spec-tile">
                    <span>Total Jarak</span>
                    <strong>{focusedAssignment.totalDistanceKm} km</strong>
                  </div>
                  <div className="bento-spec-tile">
                    <span>Muatan</span>
                    <strong>
                      {focusedAssignment.totalWeightKg} /{" "}
                      {focusedUnit.maxWeightKg} kg
                    </strong>
                  </div>
                  <div className="bento-spec-tile">
                    <span>Estimasi BBM</span>
                    <strong>
                      Rp{" "}
                      {focusedAssignment.estimatedFuelCostRp.toLocaleString(
                        "id-ID",
                      )}
                    </strong>
                  </div>
                  <div className="bento-spec-tile">
                    <span>Durasi Shift</span>
                    <strong>
                      {focusedAssignment.totalWorkHours.toFixed(1)} /{" "}
                      {focusedUnit.maxWorkHours} jam
                    </strong>
                  </div>
                  <div className="bento-spec-tile">
                    <span>Jumlah Titik</span>
                    <strong>{focusedAssignment.packages.length} paket</strong>
                  </div>
                </div>
              </div>

              <div className="bento-vehicle-visual">
                <div className="studio-vehicle-stage">
                  <img
                    src={VEHICLE_STUDIO_IMAGE[focusedUnit.vehicleKind]}
                    alt={focusedUnit.vehicleLabel}
                    className="studio-vehicle-img"
                  />
                </div>
              </div>
            </article>

            {/* 2. TransGlobal-Style Dotted Route Timeline Card */}
            <article className="card bento-timeline-card">
              <div className="card-header">
                <div>
                  <h3 className="card-title">Urutan Rute Pengantaran</h3>
                  <p className="card-subtitle">
                    Berangkat dari {HUB_ORIGIN.name} ·{" "}
                    {focusedAssignment.packages.length} pemberhentian
                  </p>
                </div>
                <span className="tag">
                  <span
                    className={`status-dot ${
                      focusedUnit.status === "dispatched"
                        ? "ok"
                        : focusedAssignment.isWithinLimit
                          ? "ok"
                          : "danger"
                    }`}
                  />
                  {focusedUnit.status === "dispatched"
                    ? "Terkirim ke HP"
                    : focusedAssignment.isWithinLimit
                      ? "Siap Jalan"
                      : "Melebihi Batas"}
                </span>
              </div>

              <div className="route-timeline">
                {/* Hub Origin Node */}
                <div className="timeline-stop origin">
                  <span className="timeline-node origin" />
                  <div className="timeline-main">
                    <div className="timeline-label-col">
                      <small>Titik Berangkat</small>
                      <strong>{HUB_ORIGIN.name}</strong>
                    </div>
                    <span className="timeline-dots" />
                    <span className="timeline-time">08:00 WIB</span>
                  </div>
                </div>

                {focusedAssignment.packages.length === 0 ? (
                  <p
                    style={{
                      fontSize: "12.5px",
                      color: "var(--muted)",
                      margin: "10px 0 4px 26px",
                    }}
                  >
                    Belum ada paket yang dialokasikan untuk armada ini.
                  </p>
                ) : (
                  focusedAssignment.packages.map((pkg, idx) => (
                    <div key={pkg.id} className="timeline-stop">
                      <span className="timeline-node">{idx + 1}</span>
                      <div className="timeline-main">
                        <div className="timeline-label-col">
                          <small>
                            {pkg.trackingNo} · {pkg.zone} · {pkg.weightKg} kg
                            {pkg.isCod
                              ? ` · COD Rp ${pkg.codAmount.toLocaleString("id-ID")}`
                              : ""}
                            {pkg.deliveryStatus === "delivered"
                              ? ` · Terkirim${pkg.deliveredAt ? ` (${pkg.deliveredAt})` : ""}`
                              : pkg.deliveryStatus === "in_transit"
                                ? " · Sedang Diantar"
                                : pkg.deliveryStatus === "failed"
                                  ? " · Jadwal Ulang"
                                  : ""}
                          </small>
                          <strong>
                            {pkg.recipientName} — {pkg.address.split(",")[0]}
                          </strong>
                        </div>
                        <span className="timeline-dots" />
                        <div className="timeline-right-group">
                          <span className="timeline-time">
                            {computeEtaString(idx)}
                          </span>
                          <select
                            className="timeline-move-select"
                            aria-label={`Pindahkan ${pkg.trackingNo}`}
                            value={focusedUnit.id}
                            onChange={(e) =>
                              onMovePackage(pkg.id, e.target.value)
                            }
                          >
                            {activeFleetUnits.map((target) => (
                              <option key={target.id} value={target.id}>
                                {target.code}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </article>
          </div>

          {/* RIGHT COLUMN */}
          <div className="bento-col">
            {/* 1. Focused Single-Courier Route Map */}
            <article className="card" style={{ padding: "16px" }}>
              <div className="card-header" style={{ marginBottom: "10px" }}>
                <div>
                  <h3 className="card-title">Peta Rute · {focusedUnit.code}</h3>
                  <p className="card-subtitle">
                    {focusedAssignment.totalDistanceKm} km ·{" "}
                    {focusedAssignment.estimatedFuelLiters} L BBM
                  </p>
                </div>
              </div>

              <TobaMap
                theme={theme}
                fleet={fleet}
                assignments={[focusedAssignment]}
                selectedFleetId={focusedUnit.id}
                height={325}
                showLegend={false}
                showStyleSwitcher={true}
                forceShowNumbers={true}
              />
            </article>

            {/* 2. TransGlobal-Style Courier Contact & Dispatch Card */}
            <article className="card bento-courier-card">
              <div className="bento-courier-top">
                <span className="account-avatar-lg" style={{ width: "44px", height: "44px", fontSize: "14px" }}>
                  {courierInitials}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <span className="bento-eyebrow">Kurir Bertugas</span>
                  <strong className="bento-courier-name">
                    {focusedUnit.courierName}
                  </strong>
                  <span className="bento-courier-phone">
                    {focusedUnit.phone}
                  </span>
                </div>
                <a
                  className="btn btn-secondary btn-sm"
                  href={`https://api.whatsapp.com/send?phone=62${focusedUnit.phone.replace(/^0/, "")}`}
                  target="_blank"
                  rel="noreferrer"
                  title="Hubungi kurir via WhatsApp"
                >
                  <AdminIcon name="send" size={13} />
                </a>
              </div>

              <div className="bento-courier-meters">
                <div className="metric-row">
                  <div className="metric-label">
                    <span>Beban Muatan</span>
                    <strong>{focusedAssignment.capacityPct}%</strong>
                  </div>
                  <div className="meter-track">
                    <div
                      className={`meter-fill ${
                        focusedAssignment.capacityPct > 100
                          ? "danger"
                          : focusedAssignment.capacityPct >= 85
                            ? "warn"
                            : ""
                      }`}
                      style={{
                        width: `${Math.min(100, focusedAssignment.capacityPct)}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary"
                style={{ width: "100%", height: "42px" }}
                disabled={
                  focusedAssignment.packages.length === 0 ||
                  focusedUnit.status === "rest"
                }
                onClick={() => onDispatchFleet(focusedUnit.id)}
              >
                <AdminIcon name="send" size={15} />
                <span>
                  {focusedUnit.status === "dispatched"
                    ? "Kirim Pembaruan ke HP Kurir"
                    : "Kirim Tugas ke HP Kurir"}
                </span>
              </button>
            </article>
          </div>
        </section>
      )}

      {/* BOTTOM FULL-WIDTH MANIFEST WAYBILL CARDS (Non-table Modular Bento Deck) */}
      <section className="card" style={{ padding: "18px 20px 14px" }}>
        <div className="cmd-table-head-bar">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "16px",
              flexWrap: "wrap",
            }}
          >
            <div className="list-title-group">
              <h2 className="card-title">Manifest Paket</h2>
              <span className="list-count-subtle">
                {filteredManifest.length} paket
              </span>
            </div>
            <div className="bento-inline-tabs" role="tablist">
              {(
                [
                  ["all", "Semua"],
                  ["priority", "Prioritas"],
                  ["cod", "COD"],
                  ["large", "Barang Besar"],
                ] as ["all" | "priority" | "cod" | "large", string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={manifestTab === id}
                  className={manifestTab === id ? "active" : ""}
                  onClick={() => setManifestTab(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div
            className="search-input-box"
            style={{ height: "35px", minWidth: "230px" }}
          >
            <AdminIcon name="search" size={14} />
            <input
              type="text"
              value={manifestSearch}
              onChange={(e) => setManifestSearch(e.target.value)}
              placeholder="Cari resi, alamat, atau kurir..."
            />
          </div>
        </div>

        {paginatedManifest.length === 0 ? (
          <div className="cards-empty-state">
            <AdminIcon name="search" size={18} />
            <span>Tidak ada paket di manifest yang cocok dengan pencarian.</span>
          </div>
        ) : (
          <div className="manifest-deck-grid">
            {paginatedManifest.map(({ pkg, fleetId }) => {
              const assignedUnit = fleetId ? fleetMap.get(fleetId) : undefined
              const routeColor = assignedUnit
                ? getFleetRouteColor(assignedUnit, theme)
                : "var(--danger)"
              const isFocused = Boolean(
                assignedUnit && focusedFleetId === assignedUnit.id,
              )
              const statusLabel =
                pkg.deliveryStatus === "delivered"
                  ? `Terkirim${pkg.deliveredAt ? ` · ${pkg.deliveredAt}` : ""}`
                  : pkg.deliveryStatus === "in_transit"
                    ? "Sedang Diantar"
                    : pkg.deliveryStatus === "failed"
                      ? "Jadwal Ulang"
                      : !assignedUnit
                        ? "Tertunda"
                        : assignedUnit.status === "dispatched"
                          ? "Di Jalan"
                          : "Terjadwal"
              const statusTone =
                pkg.deliveryStatus === "delivered"
                  ? "ok"
                  : pkg.deliveryStatus === "in_transit"
                    ? "warn"
                    : pkg.deliveryStatus === "failed"
                      ? "danger"
                      : !assignedUnit
                        ? "danger"
                        : assignedUnit.status === "dispatched"
                          ? "ok"
                          : "muted"

              return (
                <article
                  key={pkg.id}
                  className={`manifest-waybill-card ${isFocused ? "focused" : ""}`}
                >
                  <div className="manifest-card-top">
                    <div className="manifest-card-id">
                      <span className="manifest-resi">{pkg.trackingNo}</span>
                      <span className="shipment-dot-sep">·</span>
                      <span className="manifest-zone">{pkg.zone}</span>
                    </div>
                    <span className="manifest-status-inline">
                      <span className={`status-dot ${statusTone}`} />
                      {statusLabel}
                    </span>
                  </div>

                  <div className="manifest-card-body">
                    <h3 className="manifest-recipient">{pkg.recipientName}</h3>
                    <p className="manifest-address">
                      <AdminIcon name="mapPin" size={12} />
                      <span>{pkg.address}</span>
                    </p>
                  </div>

                  <div className="manifest-card-specs">
                    <span className="manifest-weight-pill">
                      {pkg.weightKg} kg{pkg.isLarge ? " · Besar" : ""}
                    </span>
                    {pkg.isPriority && (
                      <span className="ticket-flag priority">Prioritas</span>
                    )}
                    {pkg.isCod && (
                      <span className="ticket-flag cod">
                        COD Rp {pkg.codAmount.toLocaleString("id-ID")}
                      </span>
                    )}
                  </div>

                  <div className="manifest-card-dock">
                    <div className="manifest-fleet-picker">
                      <span
                        className="map-color-dot"
                        style={{ background: routeColor }}
                      />
                      <select
                        className="manifest-fleet-select"
                        aria-label={`Ubah armada paket ${pkg.trackingNo}`}
                        value={fleetId}
                        onChange={(e) =>
                          e.target.value &&
                          onMovePackage(pkg.id, e.target.value)
                        }
                      >
                        {!fleetId && <option value="">Belum dibagi</option>}
                        {activeFleetUnits.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.code} · {u.courierName}
                          </option>
                        ))}
                      </select>
                    </div>

                    {assignedUnit && (
                      <button
                        type="button"
                        className={`manifest-focus-btn ${isFocused ? "active" : ""}`}
                        onClick={() => onInspectFleet(assignedUnit.id)}
                      >
                        {isFocused ? "Aktif" : "Lihat"}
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
          totalItems={filteredManifest.length}
          pageSize={PAGE_SIZE}
          onPageChange={setManifestPage}
        />
      </section>

      {/* Clean Add Single Package Modal */}
      {showAddModal && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => setShowAddModal(false)}
        >
          <div
            className="modal-box"
            role="dialog"
            aria-modal="true"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="drawer-head">
              <div>
                <h2>Tambah Paket ke Manifest</h2>
                <p>Paket otomatis dialokasikan ulang ke armada yang sesuai.</p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowAddModal(false)}
              >
                <AdminIcon name="close" size={14} />
              </button>
            </div>

            <form className="drawer-body" onSubmit={handleSubmitManual}>
              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="pkg-name">Nama Penerima</label>
                  <input
                    id="pkg-name"
                    required
                    placeholder="Contoh: Ibu Sarah Tobing"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="pkg-addr">Alamat Tujuan</label>
                  <input
                    id="pkg-addr"
                    required
                    placeholder="Contoh: Jl. Sisingamangaraja, Balige"
                    value={formAddress}
                    onChange={(e) => setFormAddress(e.target.value)}
                  />
                </div>
                <div className="form-row-2">
                  <div className="form-field">
                    <label htmlFor="pkg-zone">Wilayah</label>
                    <select
                      id="pkg-zone"
                      value={formZone}
                      onChange={(e) =>
                        setFormZone(
                          e.target.value as "Laguboti" | "Balige" | "Porsea",
                        )
                      }
                    >
                      <option value="Laguboti">Laguboti</option>
                      <option value="Balige">Balige</option>
                      <option value="Porsea">Porsea</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label htmlFor="pkg-weight">Berat (kg)</label>
                    <input
                      id="pkg-weight"
                      type="number"
                      step="0.5"
                      min="0.5"
                      max="180"
                      value={formWeight}
                      onChange={(e) => setFormWeight(e.target.value)}
                    />
                  </div>
                </div>
                <div className="form-field">
                  <label htmlFor="pkg-cod">Nominal COD (0 jika lunas)</label>
                  <input
                    id="pkg-cod"
                    type="number"
                    step="5000"
                    min="0"
                    value={formCod}
                    onChange={(e) => setFormCod(e.target.value)}
                  />
                </div>
              </div>
              <div
                className="drawer-foot"
                style={{ padding: "12px 0 0", borderTop: 0 }}
              >
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowAddModal(false)}
                >
                  Batal
                </button>
                <button type="submit" className="btn btn-primary">
                  Tambahkan & Alokasikan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
