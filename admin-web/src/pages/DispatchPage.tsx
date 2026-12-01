import { useRef, useState } from "react"
import DetailPanel from "../components/DetailPanel"
import { AdminIcon, VehicleIcon } from "../components/Icons"
import { parseCsvManifest } from "../services/adminEngine"
import type {
  DispatchSummary,
  FleetAssignment,
  FleetUnit,
  ManifestPackage,
  PackageScenario,
} from "../types/logistics"

interface DispatchPageProps {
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

export default function DispatchPage({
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

  const fleetMap = new Map(fleet.map((f) => [f.id, f]))
  const activeFleetUnits = fleet.filter((f) => f.status !== "rest")
  const inspectedAssignment: FleetAssignment | undefined = inspectedFleetId
    ? summary.assignments.find((a) => a.fleetId === inspectedFleetId)
    : undefined
  const inspectedUnit: FleetUnit | undefined = inspectedFleetId
    ? fleetMap.get(inspectedFleetId)
    : undefined

  const handleCsvChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const content = String(reader.result || "")
      const parsed = parseCsvManifest(content)
      if (parsed.length > 0) {
        onImportPackages(parsed)
      }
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
        ? { x: 775, y: 155, zone: "Porsea" as const }
        : formZone === "Balige"
          ? { x: 235, y: 365, zone: "Balige" as const }
          : { x: 515, y: 260, zone: "Laguboti" as const }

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

  const getDynamicLoadTag = (assignment: FleetAssignment, unit: FleetUnit) => {
    if (assignment.packages.length === 0) return "Kosong"
    const rem = Number((unit.maxWeightKg - assignment.totalWeightKg).toFixed(1))
    if (rem < 0) return `+${Math.abs(rem)}kg`
    if (assignment.totalWorkHours > unit.maxWorkHours) return "Lembur"
    if (assignment.capacityPct >= 85) return "Mepet"
    return `Sisa ${rem >= 10 ? Math.round(rem) : rem}kg`
  }

  return (
    <>
      {/* Clean Pre-Dispatch Control Bar */}
      <section className="card">
        <div className="dispatch-toolbar">
          <div className="pill-group" role="tablist" aria-label="Pilih muatan manifest">
            {(
              [
                ["15", "15 Paket · Laguboti–Balige"],
                ["30", "30 Paket · Koridor Toba"],
                ["50", "50 Paket · Hari Sibuk"],
              ] as [PackageScenario, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={scenario === id}
                className={`pill-tab ${scenario === id ? "active" : ""}`}
                onClick={() => onChangeScenario(id)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="dispatch-toolbar-actions">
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
            >
              <AdminIcon name="refresh" size={15} />
              <span>{isAllocating ? "Menyusun..." : "Susun Ulang"}</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={summary.totalPackages === 0}
              onClick={onDispatchAll}
            >
              <AdminIcon name="send" size={15} />
              <span>Kirim Semua ke Kurir</span>
            </button>
          </div>
        </div>
      </section>

      {/* Unassigned Packages Warning Strip (only if capacity insufficient) */}
      {summary.unassigned.length > 0 && (
        <div className="notice-strip" role="alert">
          <div>
            <strong>
              {summary.unassigned.length} paket belum kebagian armada
            </strong>{" "}
            <span style={{ color: "var(--muted)" }}>
              — Aktifkan armada tambahan di menu Armada & Kurir atau pindahkan paket.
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

      {/* Fleet Assignment Cards */}
      <section className="assignment-grid" aria-label="Pembagian Muatan per Armada">
        {summary.assignments.map((assignment) => {
          const unit = fleetMap.get(assignment.fleetId)
          if (!unit) return null
          const isRest = unit.status === "rest"
          const isDispatched = unit.status === "dispatched"
          const loadTag = isRest
            ? "Istirahat"
            : getDynamicLoadTag(assignment, unit)

          return (
            <article
              key={unit.id}
              className={`assignment-card ${
                !assignment.isWithinLimit ? "warning-edge" : ""
              }`}
              style={{ opacity: isRest ? 0.55 : 1 }}
              onClick={() => onInspectFleet(unit.id)}
            >
              <div className="assignment-head">
                <div className="assignment-courier">
                  <span className="fleet-icon-box">
                    <VehicleIcon kind={unit.vehicleKind} size={18} />
                  </span>
                  <div>
                    <strong>
                      {unit.code} · {unit.courierName}
                    </strong>
                    <span>
                      {unit.vehicleLabel} · {unit.plateNo}
                    </span>
                  </div>
                </div>
                <span className="tag tag-ink">{loadTag}</span>
              </div>

              <div className="assignment-metrics">
                <div className="metric-row">
                  <div className="metric-label">
                    <span>Muatan</span>
                    <strong>
                      {assignment.totalWeightKg} / {unit.maxWeightKg} kg (
                      {assignment.capacityPct}%)
                    </strong>
                  </div>
                  <div className="meter-track">
                    <div
                      className={`meter-fill ${
                        assignment.capacityPct > 100
                          ? "danger"
                          : assignment.capacityPct >= 85
                            ? "warn"
                            : ""
                      }`}
                      style={{
                        width: `${Math.min(100, assignment.capacityPct)}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="metric-row">
                  <div className="metric-label">
                    <span>Durasi Shift</span>
                    <strong>
                      {assignment.totalWorkHours.toFixed(1)} / {unit.maxWorkHours}{" "}
                      jam
                    </strong>
                  </div>
                  <div className="meter-track">
                    <div
                      className={`meter-fill ${
                        assignment.hoursPct > 100
                          ? "danger"
                          : assignment.hoursPct >= 90
                            ? "warn"
                            : ""
                      }`}
                      style={{
                        width: `${Math.min(100, assignment.hoursPct)}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="assignment-foot">
                <span>
                  <strong>{assignment.packages.length}</strong> paket ·{" "}
                  {assignment.totalDistanceKm} km
                </span>
                <span>
                  {isDispatched ? (
                    <span className="tag">
                      <span className="status-dot ok" />
                      Terkirim
                    </span>
                  ) : (
                    <strong>
                      Rp {assignment.estimatedFuelCostRp.toLocaleString("id-ID")}
                    </strong>
                  )}
                </span>
              </div>
            </article>
          )
        })}
      </section>

      {/* Slide-over Fleet Stop Sequence & Manual Reassign Drawer */}
      {inspectedAssignment && inspectedUnit && (
        <DetailPanel
          title={`${inspectedUnit.code} · ${inspectedUnit.courierName}`}
          subtitle={`${inspectedUnit.vehicleLabel} (maks ${inspectedUnit.maxWeightKg} kg) · ${inspectedAssignment.packages.length} titik · ${inspectedAssignment.totalDistanceKm} km`}
          onClose={() => onInspectFleet(null)}
          footer={
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => onInspectFleet(null)}
              >
                Tutup
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={
                  inspectedAssignment.packages.length === 0 ||
                  inspectedUnit.status === "rest"
                }
                onClick={() => onDispatchFleet(inspectedUnit.id)}
              >
                <AdminIcon name="send" size={14} />
                <span>
                  {inspectedUnit.status === "dispatched"
                    ? "Kirim Pembaruan ke HP"
                    : "Kirim Tugas ke HP Kurir"}
                </span>
              </button>
            </>
          }
        >
          <div className="card" style={{ padding: "13px 14px", boxShadow: "none" }}>
            <div className="metric-label">
              <span>Estimasi BBM & Jarak</span>
              <strong>
                {inspectedAssignment.estimatedFuelLiters} L · Rp{" "}
                {inspectedAssignment.estimatedFuelCostRp.toLocaleString("id-ID")}
              </strong>
            </div>
            <div className="metric-label" style={{ marginTop: "6px" }}>
              <span>Total Muatan & Shift</span>
              <strong>
                {inspectedAssignment.totalWeightKg} kg ·{" "}
                {inspectedAssignment.totalWorkHours.toFixed(1)} jam
              </strong>
            </div>
          </div>

          {inspectedAssignment.packages.length === 0 ? (
            <p style={{ fontSize: "13px", color: "var(--muted)", margin: 0 }}>
              Belum ada paket yang dialokasikan ke armada ini.
            </p>
          ) : (
            inspectedAssignment.packages.map((pkg, idx) => (
              <div key={pkg.id} className="stop-row">
                <span className="stop-num">{idx + 1}</span>
                <div className="stop-info">
                  <strong>
                    {pkg.recipientName} · {pkg.trackingNo}
                  </strong>
                  <p>{pkg.address}</p>
                  <div className="stop-meta">
                    <span className="tag tag-ink">{pkg.weightKg} kg</span>
                    <span className="tag">{pkg.zone}</span>
                    {pkg.isLarge && <span className="tag">Barang besar</span>}
                    {pkg.isCod && (
                      <span className="tag">
                        COD Rp {pkg.codAmount.toLocaleString("id-ID")}
                      </span>
                    )}
                  </div>
                </div>
                <select
                  aria-label={`Pindahkan paket ${pkg.trackingNo}`}
                  value={inspectedUnit.id}
                  onChange={(e) => onMovePackage(pkg.id, e.target.value)}
                  style={{
                    fontSize: "11px",
                    padding: "5px 7px",
                    borderRadius: "9px",
                    border: "1px solid var(--border)",
                    background: "var(--surface)",
                  }}
                >
                  {activeFleetUnits.map((target) => (
                    <option key={target.id} value={target.id}>
                      {target.code}
                    </option>
                  ))}
                </select>
              </div>
            ))
          )}
        </DetailPanel>
      )}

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
              <div className="drawer-foot" style={{ padding: "12px 0 0", borderTop: 0 }}>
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
