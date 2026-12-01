import { AdminIcon, VehicleIcon } from "../components/Icons"
import TobaMap from "../components/TobaMap"
import type {
  AdminPage,
  DispatchSummary,
  FleetUnit,
  ManifestPackage,
} from "../types/logistics"

interface OverviewPageProps {
  fleet: FleetUnit[]
  summary: DispatchSummary
  selectedFleetId: string | null
  onSelectFleet: (fleetId: string | null) => void
  onOpenFleetDetail: (fleetId: string) => void
  onNavigate: (page: AdminPage) => void
}

export default function OverviewPage({
  fleet,
  summary,
  selectedFleetId,
  onSelectFleet,
  onOpenFleetDetail,
  onNavigate,
}: OverviewPageProps) {
  const activeUnits = fleet.filter((f) => f.status !== "rest")
  const dispatchedUnits = fleet.filter((f) => f.status === "dispatched")
  const assignmentMap = new Map(summary.assignments.map((a) => [a.fleetId, a]))

  const handleInspectPackage = (
    _pkg: ManifestPackage,
    unit: FleetUnit | undefined,
  ) => {
    if (unit) onOpenFleetDetail(unit.id)
  }

  return (
    <>
      {/* 4 Clean KPI Cards */}
      <section className="kpi-grid" aria-label="Ringkasan Metrik Depot">
        <div className="kpi-card">
          <div className="kpi-top">
            <span>Paket Hari Ini</span>
            <AdminIcon name="file" size={16} />
          </div>
          <div className="kpi-value">{summary.totalPackages}</div>
          <div className="kpi-meta">
            <span>Total muatan {summary.totalWeightKg} kg</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Armada Aktif</span>
            <AdminIcon name="truck" size={16} />
          </div>
          <div className="kpi-value">
            {activeUnits.length} / {fleet.length}
          </div>
          <div className="kpi-meta">
            <span className="status-dot ok" />
            <span>{dispatchedUnits.length} unit sudah berangkat</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Kepatuhan Batas</span>
            <AdminIcon name="clock" size={16} />
          </div>
          <div className="kpi-value">{summary.compliancePct}%</div>
          <div className="kpi-meta">
            <span
              className={`status-dot ${summary.allCompliant ? "ok" : "danger"}`}
            />
            <span>
              {summary.allCompliant
                ? "Muatan & batas 8 jam aman"
                : `${summary.unassigned.length} paket perlu armada`}
            </span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Estimasi BBM</span>
            <AdminIcon name="route" size={16} />
          </div>
          <div className="kpi-value">
            Rp {summary.totalFuelCostRp.toLocaleString("id-ID")}
          </div>
          <div className="kpi-meta">
            <span>
              {summary.totalDistanceKm} km · {summary.totalFuelLiters} L
            </span>
          </div>
        </div>
      </section>

      {/* Main 2-Column Workspace: Map + Live Fleet Status */}
      <section className="overview-grid">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Peta Koridor Porsea – Laguboti – Balige</h2>
              <p className="card-subtitle">
                Klik kode armada di bawah peta untuk menyorot jalur dan urutan pemberhentian.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onNavigate("dispatch")}
            >
              <span>Kelola Alokasi</span>
              <AdminIcon name="chevron" size={14} />
            </button>
          </div>

          <TobaMap
            fleet={fleet}
            assignments={summary.assignments}
            selectedFleetId={selectedFleetId}
            onSelectFleet={onSelectFleet}
            onInspectPackage={handleInspectPackage}
          />
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Status Armada Depot</h2>
              <p className="card-subtitle">
                Beban muatan & durasi kerja per kurir hari ini
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate("fleet")}
            >
              Atur
            </button>
          </div>

          <div className="fleet-compact-list">
            {fleet.map((unit) => {
              const assignment = assignmentMap.get(unit.id)
              const pkgCount = assignment?.packages.length ?? 0
              const loadPct = assignment?.capacityPct ?? 0
              const hours = assignment?.totalWorkHours ?? 0
              const statusLabel =
                unit.status === "rest"
                  ? "Istirahat"
                  : unit.status === "dispatched"
                    ? "Di Lapangan"
                    : pkgCount > 0
                      ? "Siap Jalan"
                      : "Menunggu"
              const dotClass =
                unit.status === "rest"
                  ? "muted"
                  : assignment && !assignment.isWithinLimit
                    ? "danger"
                    : unit.status === "dispatched"
                      ? "ok"
                      : "ok"

              return (
                <div
                  key={unit.id}
                  className="fleet-compact-row"
                  onClick={() => onOpenFleetDetail(unit.id)}
                >
                  <div className="fleet-compact-top">
                    <div className="assignment-courier">
                      <span className="fleet-icon-box">
                        <VehicleIcon kind={unit.vehicleKind} size={17} />
                      </span>
                      <div>
                        <strong>
                          {unit.code} · {unit.courierName}
                        </strong>
                        <span>
                          {unit.vehicleLabel} · {pkgCount} paket
                        </span>
                      </div>
                    </div>
                    <span className="tag">
                      <span className={`status-dot ${dotClass}`} />
                      {statusLabel}
                    </span>
                  </div>

                  <div className="metric-row">
                    <div className="metric-label">
                      <span>
                        {assignment?.totalWeightKg ?? 0} / {unit.maxWeightKg} kg
                      </span>
                      <strong>
                        {hours.toFixed(1)} / {unit.maxWorkHours} jam
                      </strong>
                    </div>
                    <div className="meter-track">
                      <div
                        className={`meter-fill ${
                          loadPct > 100 ? "danger" : loadPct >= 85 ? "warn" : ""
                        }`}
                        style={{ width: `${Math.min(100, loadPct)}%` }}
                      />
                    </div>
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
