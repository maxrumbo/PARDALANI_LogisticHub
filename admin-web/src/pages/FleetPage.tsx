import { useState } from "react"
import { AdminIcon, VehicleIcon } from "../components/Icons"
import TablePagination from "../components/TablePagination"
import type {
  DispatchSummary,
  FleetUnit,
  VehicleKind,
} from "../types/logistics"

interface FleetPageProps {
  fleet: FleetUnit[]
  summary: DispatchSummary
  onToggleRest: (fleetId: string) => void
  onAddFleetUnit: (unit: FleetUnit) => void
  onOpenFleetDetail: (fleetId: string) => void
}

const VEHICLE_DEFAULTS: Record<
  VehicleKind,
  {
    label: string
    maxWeightKg: number
    canCarryLarge: boolean
    fuelRateRpPerKm: number
    fuelLitersPerKm: number
    routeColor: string
  }
> = {
  motor_bebek: {
    label: "Motor Bebek",
    maxWeightKg: 15,
    canCarryLarge: false,
    fuelRateRpPerKm: 1500,
    fuelLitersPerKm: 0.022,
    routeColor: "#25254f",
  },
  motor_matik: {
    label: "Motor Matik",
    maxWeightKg: 20,
    canCarryLarge: false,
    fuelRateRpPerKm: 1650,
    fuelLitersPerKm: 0.025,
    routeColor: "#247c55",
  },
  mobil_box: {
    label: "Mobil Box",
    maxWeightKg: 200,
    canCarryLarge: true,
    fuelRateRpPerKm: 1800,
    fuelLitersPerKm: 0.085,
    routeColor: "#52588c",
  },
}

export default function FleetPage({
  fleet,
  summary,
  onToggleRest,
  onAddFleetUnit,
  onOpenFleetDetail,
}: FleetPageProps) {
  const [showAdd, setShowAdd] = useState(false)
  const [page, setPage] = useState(1)
  const [courierName, setCourierName] = useState("")
  const [plateNo, setPlateNo] = useState("")
  const [phone, setPhone] = useState("")
  const [vehicleKind, setVehicleKind] = useState<VehicleKind>("motor_matik")

  const PAGE_SIZE = 10
  const totalPages = Math.max(1, Math.ceil(fleet.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginatedFleet = fleet.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )

  const assignmentMap = new Map(summary.assignments.map((a) => [a.fleetId, a]))
  const activeCount = fleet.filter((f) => f.status !== "rest").length
  const totalCapacityKg = fleet
    .filter((f) => f.status !== "rest")
    .reduce((sum, f) => sum + f.maxWeightKg, 0)

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault()
    if (!courierName.trim()) return
    const preset = VEHICLE_DEFAULTS[vehicleKind]
    const nextNum = fleet.length + 1
    const unit: FleetUnit = {
      id: `fleet_k${nextNum}_${Date.now()}`,
      code: `K${nextNum}`,
      courierName: courierName.trim(),
      phone: phone.trim() || "081264010000",
      vehicleKind,
      vehicleLabel: preset.label,
      plateNo: plateNo.trim().toUpperCase() || `BB ${4100 + nextNum} EF`,
      maxWeightKg: preset.maxWeightKg,
      maxWorkHours: 8,
      canCarryLarge: preset.canCarryLarge,
      fuelRateRpPerKm: preset.fuelRateRpPerKm,
      fuelLitersPerKm: preset.fuelLitersPerKm,
      status: "ready",
      routeColor: preset.routeColor,
    }
    onAddFleetUnit(unit)
    setCourierName("")
    setPlateNo("")
    setPhone("")
    setShowAdd(false)
  }

  return (
    <>
      <section className="card">
        <div className="card-header" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="card-title">Daftar Armada & Batas Kerja</h2>
            <p className="card-subtitle">
              {activeCount} armada aktif · Kapasitas gabungan {totalCapacityKg} kg · Batas kerja 8 jam/hari (UU No. 13/2003)
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowAdd(true)}
          >
            <AdminIcon name="plus" size={15} />
            <span>Tambah Armada</span>
          </button>
        </div>
      </section>

      <section className="card" style={{ padding: "8px 12px" }}>
        <div className="clean-table-wrap">
          <table className="clean-table">
            <thead>
              <tr>
                <th>Armada & Kurir</th>
                <th>Kendaraan</th>
                <th>Kapasitas Muatan</th>
                <th>Durasi Shift</th>
                <th>Status</th>
                <th style={{ textAlign: "right" }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {paginatedFleet.map((unit) => {
                const a = assignmentMap.get(unit.id)
                const isRest = unit.status === "rest"
                const loadPct = a?.capacityPct ?? 0
                const hours = a?.totalWorkHours ?? 0

                return (
                  <tr key={unit.id} style={{ opacity: isRest ? 0.55 : 1 }}>
                    <td>
                      <div className="assignment-courier">
                        <span className="fleet-icon-box">
                          <VehicleIcon kind={unit.vehicleKind} size={17} />
                        </span>
                        <div>
                          <strong>
                            {unit.code} · {unit.courierName}
                          </strong>
                          <span>
                            {unit.plateNo} · {unit.phone}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <strong>{unit.vehicleLabel}</strong>
                      <div style={{ fontSize: "11px", color: "var(--muted)" }}>
                        {unit.canCarryLarge
                          ? "Bisa bawa barang besar"
                          : "Paket reguler"}
                      </div>
                    </td>
                    <td style={{ minWidth: "160px" }}>
                      <div className="metric-row">
                        <div className="metric-label">
                          <span>
                            {a?.totalWeightKg ?? 0} / {unit.maxWeightKg} kg
                          </span>
                          <strong>{loadPct}%</strong>
                        </div>
                        <div className="meter-track">
                          <div
                            className={`meter-fill ${
                              loadPct > 100
                                ? "danger"
                                : loadPct >= 85
                                  ? "warn"
                                  : ""
                            }`}
                            style={{ width: `${Math.min(100, loadPct)}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td>
                      <strong>
                        {hours.toFixed(1)} / {unit.maxWorkHours} jam
                      </strong>
                      <div style={{ fontSize: "11px", color: "var(--muted)" }}>
                        {a?.packages.length ?? 0} titik antar
                      </div>
                    </td>
                    <td>
                      <span className="tag">
                        <span
                          className={`status-dot ${
                            isRest ? "muted" : "ok"
                          }`}
                        />
                        {isRest
                          ? "Istirahat"
                          : unit.status === "dispatched"
                            ? "Di Lapangan"
                            : "Siap Tugas"}
                      </span>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <div
                        style={{
                          display: "inline-flex",
                          gap: "6px",
                          justifyContent: "flex-end",
                        }}
                      >
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onOpenFleetDetail(unit.id)}
                        >
                          Rincian
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => onToggleRest(unit.id)}
                        >
                          {isRest ? "Aktifkan" : "Istirahatkan"}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <TablePagination
          currentPage={safePage}
          totalItems={fleet.length}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </section>

      {showAdd && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => setShowAdd(false)}
        >
          <div
            className="modal-box"
            role="dialog"
            aria-modal="true"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="drawer-head">
              <div>
                <h2>Tambah Armada Baru</h2>
                <p>Batas muatan dan jam kerja diterapkan otomatis.</p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowAdd(false)}
              >
                <AdminIcon name="close" size={14} />
              </button>
            </div>
            <form className="drawer-body" onSubmit={handleAdd}>
              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="fl-name">Nama Kurir</label>
                  <input
                    id="fl-name"
                    required
                    placeholder="Contoh: Samuel Lumbantoruan"
                    value={courierName}
                    onChange={(e) => setCourierName(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="fl-kind">Jenis Kendaraan</label>
                  <select
                    id="fl-kind"
                    value={vehicleKind}
                    onChange={(e) =>
                      setVehicleKind(e.target.value as VehicleKind)
                    }
                  >
                    <option value="motor_bebek">Motor Bebek (maks 15 kg)</option>
                    <option value="motor_matik">Motor Matik (maks 20 kg)</option>
                    <option value="mobil_box">Mobil Box (maks 200 kg)</option>
                  </select>
                </div>
                <div className="form-row-2">
                  <div className="form-field">
                    <label htmlFor="fl-plate">Nomor Polisi</label>
                    <input
                      id="fl-plate"
                      placeholder="BB 4512 EG"
                      value={plateNo}
                      onChange={(e) => setPlateNo(e.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label htmlFor="fl-phone">No. HP Kurir</label>
                    <input
                      id="fl-phone"
                      placeholder="0812xxxxxxxx"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </div>
                </div>
              </div>
              <div
                className="drawer-foot"
                style={{ padding: "12px 0 0", borderTop: 0 }}
              >
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowAdd(false)}
                >
                  Batal
                </button>
                <button type="submit" className="btn btn-primary">
                  Simpan Armada
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
