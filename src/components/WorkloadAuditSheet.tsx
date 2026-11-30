import { useEffect, useMemo, useState } from "react"
import {
  auditWorkload,
  VEHICLE_SPECS,
  type VehicleType,
} from "../services/certanApi"

interface WorkloadAuditSheetProps {
  language: "id" | "en"
  vehicle: VehicleType
  onChangeVehicle: (v: VehicleType) => void
  aiEngineUrl: string
  aiEngineStatus: "checking" | "live" | "offline"
  activeRouteWeightKg: number
  activeRouteHours: number
  activeRouteHasBulky: boolean
  activePackageCount: number
  onClose: () => void
  onSendToChat: (summaryText: string) => void
  onSpeakText: (text: string) => void
  isSpeakingText: string | null
  triggerHaptic: (ms?: number) => void
}

function VehicleGlyph({ type }: { type: VehicleType }) {
  if (type === "mobil_box") {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="6" width="12" height="10" rx="1.5" />
        <path d="M14 9h4.2a1.5 1.5 0 0 1 1.3.75L21 12.5V16h-7V9Z" />
        <circle cx="6.5" cy="17.5" r="1.8" />
        <circle cx="17.5" cy="17.5" r="1.8" />
      </svg>
    )
  }
  if (type === "motor_matik") {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="6" cy="17" r="2.5" />
        <circle cx="18" cy="17" r="2.5" />
        <path d="M8.5 17h4.2l2.3-7h2.2" />
        <path d="M5.5 13h5.5l1.5 4" />
        <path d="M14.5 7h2.5l1 3" />
      </svg>
    )
  }
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="6" cy="17" r="2.5" />
      <circle cx="18" cy="17" r="2.5" />
      <path d="M8.5 17h5l2-6.5h2" />
      <path d="M6 12.5h5.5l2 2" />
      <path d="M14.5 7.5h2.5" />
    </svg>
  )
}

type ClassificationTier = "optimal" | "compatible" | "reserve" | "incompatible"

interface VehicleClassification {
  id: VehicleType
  tier: ClassificationTier
  loadPct: number
  feasibleLoad: boolean
  tagId: string
  tagEn: string
}

export default function WorkloadAuditSheet({
  language,
  vehicle,
  onChangeVehicle,
  aiEngineUrl,
  aiEngineStatus,
  activeRouteWeightKg,
  activeRouteHours,
  activeRouteHasBulky,
  activePackageCount,
  onClose,
  onSendToChat,
  onSpeakText,
  isSpeakingText,
  triggerHaptic,
}: WorkloadAuditSheetProps) {
  const [weightKg, setWeightKg] = useState<number>(() =>
    activeRouteWeightKg > 0 ? Number(activeRouteWeightKg.toFixed(1)) : 12.0,
  )
  const [workHours, setWorkHours] = useState<number>(() =>
    activeRouteHours > 0 ? Number(activeRouteHours.toFixed(1)) : 5.5,
  )

  const isOvertime = workHours > 8.0

  // Classify all 3 vehicles dynamically based on live load %, headroom, and shift hours
  const classifications = useMemo<VehicleClassification[]>(() => {
    const ids: VehicleType[] = ["motor_bebek", "motor_matik", "mobil_box"]

    // Pick best-fit vehicle with safe headroom:
    // <= 12.5 kg -> Bebek ideal; 12.6 - 18 kg -> Matik ideal (Bebek near ceiling);
    // 18.1 - 20 kg -> Matik tight fit; > 20 kg up to 200 kg -> Mobil Box required
    let optimalId: VehicleType | null = null
    if (weightKg <= 12.5) {
      optimalId = "motor_bebek"
    } else if (weightKg <= 20) {
      optimalId = "motor_matik"
    } else if (weightKg <= 200) {
      optimalId = "mobil_box"
    }

    const fmtKg = (val: number) =>
      val >= 10 || Number.isInteger(val) ? String(Math.round(val)) : val.toFixed(1)

    return ids.map((id) => {
      const spec = VEHICLE_SPECS[id]
      const loadPct = Math.round((weightKg / spec.maxWeightKg) * 100)
      const diffKg = Number((spec.maxWeightKg - weightKg).toFixed(1))
      const feasibleLoad = weightKg <= spec.maxWeightKg

      if (!feasibleLoad) {
        const excess = fmtKg(Math.abs(diffKg))
        return {
          id,
          tier: "incompatible",
          loadPct,
          feasibleLoad: false,
          tagId: `+${excess}kg`,
          tagEn: `+${excess}kg`,
        }
      }

      if (isOvertime) {
        return {
          id,
          tier: id === optimalId ? "optimal" : "compatible",
          loadPct,
          feasibleLoad: true,
          tagId: "Lembur",
          tagEn: "Overtime",
        }
      }

      if (loadPct >= 85) {
        return {
          id,
          tier: id === optimalId ? "optimal" : "compatible",
          loadPct,
          feasibleLoad: true,
          tagId: "Mepet",
          tagEn: "Tight",
        }
      }

      if (id === optimalId) {
        const isBoxRequired = id === "mobil_box" && weightKg > 20
        return {
          id,
          tier: "optimal",
          loadPct,
          feasibleLoad: true,
          tagId: isBoxRequired ? "Wajib" : "Ideal",
          tagEn: isBoxRequired ? "Required" : "Ideal",
        }
      }

      return {
        id,
        tier: id === "mobil_box" && weightKg <= 20 ? "reserve" : "compatible",
        loadPct,
        feasibleLoad: true,
        tagId: `Sisa ${fmtKg(diffKg)}kg`,
        tagEn: `${fmtKg(diffKg)}kg left`,
      }
    })
  }, [weightKg, isOvertime])

  // Auto-select the recommended vehicle when user adjusts load into a new tier
  const recommendedId = useMemo<VehicleType | null>(
    () => classifications.find((c) => c.tier === "optimal")?.id ?? null,
    [classifications],
  )

  const selectedClass = classifications.find((c) => c.id === vehicle)
  const effectiveVehicle: VehicleType =
    selectedClass?.feasibleLoad ? vehicle : recommendedId ?? vehicle

  // Sync live engine silently in background when connected
  useEffect(() => {
    if (aiEngineStatus !== "live") return
    auditWorkload(
      {
        vehicle: effectiveVehicle,
        weightKg,
        workHours,
        hasBulkyItem: weightKg > 20 || activeRouteHasBulky,
      },
      aiEngineUrl,
    ).catch(() => {})
  }, [effectiveVehicle, weightKg, workHours, activeRouteHasBulky, aiEngineStatus, aiEngineUrl])

  const sliderMaxKg = weightKg > 50 ? 220 : 50
  const activeSpec = VEHICLE_SPECS[effectiveVehicle]

  const handleSyncActiveRoute = () => {
    triggerHaptic(18)
    setWeightKg(Number(Math.max(1, activeRouteWeightKg).toFixed(1)))
    setWorkHours(Number(Math.max(0.5, activeRouteHours).toFixed(1)))
  }

  const buildChatSummary = () => {
    const isAllFeasible = Boolean(recommendedId) && !isOvertime
    const statusLabel = isAllFeasible
      ? language === "id"
        ? "Aman & Layak"
        : "Safe & Ready"
      : language === "id"
        ? "Perlu Penyesuaian"
        : "Adjustment Needed"

    const clsLine = classifications
      .map((c) => {
        const s = VEHICLE_SPECS[c.id]
        return `• ${language === "id" ? s.nameId : s.nameEn} (maks ${s.maxWeightKg} kg): ${language === "id" ? c.tagId : c.tagEn} (${c.loadPct}%)`
      })
      .join("\n")

    if (language === "id") {
      return `[Cek Beban & Armada]\nStatus: ${statusLabel}\nMuatan: ${weightKg.toFixed(1)} kg · Shift: ${workHours.toFixed(1)} / 8.0 jam\n\nPilihan Armada:\n${clsLine}\n\nArmada dipilih: ${activeSpec.nameId}${isOvertime ? "\nCatatan: Durasi kerja melebihi batas 8 jam (UU No. 13/2003 Pasal 77)." : ""}`
    }
    return `[Load & Fleet Check]\nStatus: ${statusLabel}\nLoad: ${weightKg.toFixed(1)} kg · Shift: ${workHours.toFixed(1)} / 8.0 hrs\n\nVehicle Options:\n${clsLine}\n\nSelected: ${activeSpec.nameEn}${isOvertime ? "\nNote: Shift exceeds 8.0h limit (Law No. 13/2003 Art. 77)." : ""}`
  }

  const spokenSummary =
    language === "id"
      ? !recommendedId
        ? `Muatan ${weightKg.toFixed(1)} kilogram melebihi kapasitas satu mobil box. Perlu dibagi ke dua armada.`
        : `Untuk muatan ${weightKg.toFixed(1)} kilogram, armada terbaik adalah ${VEHICLE_SPECS[recommendedId].nameId}.${isOvertime ? ` Perhatian, durasi ${workHours.toFixed(1)} jam melebihi batas delapan jam kerja.` : ` Durasi ${workHours.toFixed(1)} jam aman.`}`
      : !recommendedId
        ? `Load of ${weightKg.toFixed(1)} kilograms exceeds a single cargo van. Split across two vehicles.`
        : `For ${weightKg.toFixed(1)} kilograms, the optimal vehicle is ${VEHICLE_SPECS[recommendedId].nameEn}.${isOvertime ? ` Warning, ${workHours.toFixed(1)} hours exceeds the 8-hour limit.` : ` ${workHours.toFixed(1)} hours is within limit.`}`

  return (
    <div
      className="overlay sheet-overlay"
      role="presentation"
      onMouseDown={onClose}
    >
      <section
        className="certan-sheet audit-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="audit-sheet-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <span className="sheet-handle" />

        <div className="certan-sheet-header">
          <div className="certan-sheet-title-wrap">
            <span className="certan-sheet-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3 5 6v6c0 4.6 3 7.8 7 9 4-1.2 7-4.4 7-9V6l-7-3Z" />
                <path d="m9.5 12 1.8 1.8 3.7-3.8" />
              </svg>
            </span>
            <div>
              <div className="certan-title-row">
                <h3 id="audit-sheet-title">
                  {language === "id" ? "Cek Beban & Armada" : "Load & Fleet Check"}
                </h3>
              </div>
            </div>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label={language === "id" ? "Tutup" : "Close"}
            onClick={onClose}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div className="certan-sheet-body audit-body-airy">
          {/* 1. Load & Shift Input (Drives Vehicle Classification) */}
          <div className="audit-controls-card">
            <div className="audit-slider-row">
              <div className="audit-slider-top">
                <div className="audit-label-inline">
                  <label htmlFor="audit-weight-range">
                    {language === "id" ? "Muatan" : "Load"}
                  </label>
                  {activePackageCount > 0 && (
                    <button
                      type="button"
                      className="audit-sync-pill"
                      onClick={handleSyncActiveRoute}
                    >
                      {language === "id"
                        ? `Sinkron ${activePackageCount} paket`
                        : `Sync ${activePackageCount} pkgs`}
                    </button>
                  )}
                </div>
                <div className="audit-stepper">
                  <button
                    type="button"
                    aria-label="Kurangi beban"
                    onClick={() => setWeightKg((w) => Math.max(0.5, Number((w - 1).toFixed(1))))}
                  >
                    -
                  </button>
                  <strong>{weightKg.toFixed(1)} kg</strong>
                  <button
                    type="button"
                    aria-label="Tambah beban"
                    onClick={() => setWeightKg((w) => Math.min(250, Number((w + 2).toFixed(1))))}
                  >
                    +
                  </button>
                </div>
              </div>
              <input
                id="audit-weight-range"
                type="range"
                className="audit-range"
                min={1}
                max={sliderMaxKg}
                step={0.5}
                value={Math.min(sliderMaxKg, weightKg)}
                onChange={(e) => setWeightKg(Number(e.target.value))}
              />
            </div>

            <div className="audit-divider" />

            <div className="audit-slider-row">
              <div className="audit-slider-top">
                <label htmlFor="audit-hours-range">
                  {language === "id" ? "Shift" : "Shift"}
                </label>
                <div className="audit-stepper">
                  <button
                    type="button"
                    aria-label="Kurangi jam"
                    onClick={() => setWorkHours((h) => Math.max(1, Number((h - 0.5).toFixed(1))))}
                  >
                    -
                  </button>
                  <strong>
                    {workHours.toFixed(1)} {language === "id" ? "jam" : "h"}
                  </strong>
                  <button
                    type="button"
                    aria-label="Tambah jam"
                    onClick={() => setWorkHours((h) => Math.min(12, Number((h + 0.5).toFixed(1))))}
                  >
                    +
                  </button>
                </div>
              </div>
              <input
                id="audit-hours-range"
                type="range"
                className="audit-range"
                min={1}
                max={12}
                step={0.5}
                value={Math.min(12, workHours)}
                onChange={(e) => setWorkHours(Number(e.target.value))}
              />
            </div>
          </div>

          {/* 2. Automatic Vehicle Classification Output */}
          <div className="audit-section">
            <div className="audit-section-head">
              <span className="audit-label">
                {language === "id" ? "Pilihan Armada" : "Vehicle Options"}
              </span>
              <div className="audit-shift-status">
                <span className={`audit-status-dot ${isOvertime ? "over" : "ok"}`} />
                <span>
                  {isOvertime
                    ? language === "id"
                      ? `Shift > 8j`
                      : `Over 8h`
                    : language === "id"
                      ? `Shift ${workHours.toFixed(1)}/8j`
                      : `Shift ${workHours.toFixed(1)}/8h`}
                </span>
              </div>
            </div>

            <div className="fleet-class-grid">
              {classifications.map((cls) => {
                const spec = VEHICLE_SPECS[cls.id]
                const isSelected = effectiveVehicle === cls.id && cls.feasibleLoad
                const isOptimal = cls.tier === "optimal"
                return (
                  <button
                    key={cls.id}
                    type="button"
                    disabled={!cls.feasibleLoad}
                    className={`fleet-class-card ${cls.tier} ${isSelected ? "selected" : ""}`}
                    onClick={() => {
                      if (!cls.feasibleLoad) return
                      triggerHaptic(15)
                      onChangeVehicle(cls.id)
                    }}
                  >
                    <div className="fleet-class-top">
                      <span className="fleet-glyph">
                        <VehicleGlyph type={cls.id} />
                      </span>
                      <span className={`fleet-tier-tag ${isOptimal ? "optimal" : ""}`}>
                        {language === "id" ? cls.tagId : cls.tagEn}
                      </span>
                    </div>

                    <div className="fleet-class-name">
                      <strong>
                        {cls.id === "motor_bebek"
                          ? language === "id"
                            ? "Bebek"
                            : "Moto"
                          : cls.id === "motor_matik"
                            ? language === "id"
                              ? "Matik"
                              : "Scooter"
                            : language === "id"
                              ? "Mobil Box"
                              : "Van"}
                      </strong>
                      <span>≤ {spec.maxWeightKg} kg</span>
                    </div>

                    <div className="fleet-mini-bar">
                      <div
                        className={`fleet-mini-fill ${cls.loadPct > 100 ? "over" : ""}`}
                        style={{ width: `${Math.min(100, cls.loadPct)}%` }}
                      />
                    </div>
                    <small className="fleet-pct-label">{cls.loadPct}%</small>
                  </button>
                )
              })}
            </div>

            {/* Minimal 1-line alert ONLY when a hard legal/capacity constraint is breached */}
            {(isOvertime || !recommendedId) && (
              <div className="audit-compact-alert">
                <span className="audit-status-dot over" />
                <span>
                  {!recommendedId
                    ? language === "id"
                      ? `Muatan ${weightKg.toFixed(1)} kg melebihi 1 Mobil Box — pecah ke ≥ 2 armada.`
                      : `${weightKg.toFixed(1)} kg exceeds 1 Cargo Van — split across ≥ 2 vans.`
                    : language === "id"
                      ? `Durasi ${workHours.toFixed(1)} jam melampaui batas 8 jam · UU No. 13/2003 Ps. 77`
                      : `${workHours.toFixed(1)}h exceeds 8h daily legal cap · Law No. 13/2003`}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="certan-sheet-footer">
          <button
            type="button"
            className={`certan-btn-secondary ${isSpeakingText === spokenSummary ? "active" : ""}`}
            aria-label={language === "id" ? "Bacakan hasil" : "Listen"}
            onClick={() => {
              triggerHaptic(15)
              onSpeakText(spokenSummary)
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5 6 9H3v6h3l5 4V5Z" />
              <path d="M15.5 8.5a5 5 0 0 1 0 7" />
            </svg>
          </button>
          <button
            type="button"
            className="certan-btn-primary"
            onClick={() => {
              triggerHaptic(20)
              if (recommendedId && effectiveVehicle !== vehicle) {
                onChangeVehicle(effectiveVehicle)
              }
              onSendToChat(buildChatSummary())
              onClose()
            }}
          >
            <span>
              {recommendedId
                ? language === "id"
                  ? `Pakai ${activeSpec.nameId} & Catat`
                  : `Use ${activeSpec.nameEn} & Log`
                : language === "id"
                  ? "Catat ke Chat"
                  : "Log to Chat"}
            </span>
          </button>
        </div>
      </section>
    </div>
  )
}

