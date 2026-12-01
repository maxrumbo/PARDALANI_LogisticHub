import { useState } from "react"
import { HUB_ORIGIN } from "../services/mockData"
import type {
  FleetAssignment,
  FleetUnit,
  ManifestPackage,
} from "../types/logistics"

interface TobaMapProps {
  fleet: FleetUnit[]
  assignments: FleetAssignment[]
  selectedFleetId: string | null
  onSelectFleet: (fleetId: string | null) => void
  onInspectPackage?: (pkg: ManifestPackage, fleet: FleetUnit | undefined) => void
}

export default function TobaMap({
  fleet,
  assignments,
  selectedFleetId,
  onSelectFleet,
  onInspectPackage,
}: TobaMapProps) {
  const [hoveredPkg, setHoveredPkg] = useState<{
    pkg: ManifestPackage
    fleetCode: string
  } | null>(null)

  const fleetMap = new Map(fleet.map((f) => [f.id, f]))
  const activeAssignments = assignments.filter((a) => a.packages.length > 0)

  const getRouteStroke = (unit: FleetUnit) => {
    if (unit.code === "K1") return "var(--route-k1)"
    if (unit.code === "K2") return "var(--route-k2)"
    if (unit.code === "K3") return "var(--route-k3)"
    if (unit.code === "K4") return "var(--route-k4)"
    if (unit.code === "K5") return "var(--route-k5)"
    return unit.routeColor
  }

  return (
    <div>
      <div className="toba-map-wrap">
        <svg
          className="toba-map-svg"
          viewBox="0 0 1000 540"
          role="img"
          aria-label="Peta Rute Koridor Porsea Laguboti Balige"
        >
          {/* Danau Toba shoreline (north-west water silhouette) */}
          <path
            d="M 0 0 L 900 0 C 780 65, 670 112, 540 165 C 405 215, 290 218, 175 268 C 110 295, 50 322, 0 345 Z"
            fill="var(--map-water)"
          />
          <text
            x="230"
            y="108"
            fill="var(--subtle)"
            fontSize="13"
            fontWeight="700"
            letterSpacing="0.22em"
            opacity="0.7"
          >
            DANAU TOBA
          </text>

          {/* Subtle arterial corridor roads: Balige -> Laguboti -> Sitoluama -> Porsea */}
          <path
            d="M 115 445 Q 205 395, 258 368 T 470 275 T 615 218 T 845 122"
            fill="none"
            stroke="var(--map-road-main)"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d="M 228 348 L 170 302 M 255 378 L 274 268 M 470 275 L 565 240 L 590 215 M 455 298 L 420 318"
            fill="none"
            stroke="var(--map-road)"
            strokeWidth="3.5"
            strokeLinecap="round"
          />

          {/* Zone labels */}
          <text x="155" y="472" fill="var(--subtle)" fontSize="11" fontWeight="700" letterSpacing="0.1em">
            BALIGE
          </text>
          <text x="448" y="346" fill="var(--subtle)" fontSize="11" fontWeight="700" letterSpacing="0.1em">
            LAGUBOTI
          </text>
          <text x="772" y="102" fill="var(--subtle)" fontSize="11" fontWeight="700" letterSpacing="0.1em">
            PORSEA
          </text>

          {/* Route polylines per assigned courier */}
          {activeAssignments.map((assignment) => {
            const unit = fleetMap.get(assignment.fleetId)
            if (!unit) return null
            const isHighlighted =
              !selectedFleetId || selectedFleetId === assignment.fleetId

            const points = [
              `${HUB_ORIGIN.coord.x},${HUB_ORIGIN.coord.y}`,
              ...assignment.packages.map((p) => `${p.coord.x},${p.coord.y}`),
            ].join(" ")

            const strokeColor = getRouteStroke(unit)
            return (
              <g key={assignment.fleetId} opacity={isHighlighted ? 1 : 0.16}>
                <polyline
                  points={points}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={selectedFleetId === assignment.fleetId ? 3.2 : 2.1}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={unit.canCarryLarge ? "7 5" : undefined}
                />
                {assignment.packages.map((pkg, idx) => (
                  <g
                    key={pkg.id}
                    style={{ cursor: "pointer" }}
                    onMouseEnter={() =>
                      setHoveredPkg({ pkg, fleetCode: unit.code })
                    }
                    onMouseLeave={() => setHoveredPkg(null)}
                    onClick={() => onInspectPackage?.(pkg, unit)}
                  >
                    <circle
                      cx={pkg.coord.x}
                      cy={pkg.coord.y}
                      r={pkg.isLarge ? 8.5 : 6.5}
                      fill="var(--surface)"
                      stroke={strokeColor}
                      strokeWidth="2.5"
                    />
                    {selectedFleetId === assignment.fleetId && (
                      <text
                        x={pkg.coord.x}
                        y={pkg.coord.y + 3.5}
                        textAnchor="middle"
                        fontSize="8.5"
                        fontWeight="800"
                        fill="var(--ink)"
                      >
                        {idx + 1}
                      </text>
                    )}
                  </g>
                ))}
              </g>
            )
          })}

          {/* Hub Origin Marker */}
          <g>
            <circle
              cx={HUB_ORIGIN.coord.x}
              cy={HUB_ORIGIN.coord.y}
              r="11"
              fill="var(--primary)"
              stroke="var(--surface)"
              strokeWidth="3"
            />
            <circle
              cx={HUB_ORIGIN.coord.x}
              cy={HUB_ORIGIN.coord.y}
              r="4"
              fill="var(--brand-mark-ink)"
            />
            <rect
              x={HUB_ORIGIN.coord.x - 58}
              y={HUB_ORIGIN.coord.y - 34}
              width="116"
              height="20"
              rx="10"
              fill="var(--surface)"
              stroke="var(--border)"
            />
            <text
              x={HUB_ORIGIN.coord.x}
              y={HUB_ORIGIN.coord.y - 20.5}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="var(--ink)"
            >
              Hub Laguboti
            </text>
          </g>

          {/* Clean floating hover tooltip */}
          {hoveredPkg && (
            <g
              transform={`translate(${Math.min(720, Math.max(20, hoveredPkg.pkg.coord.x + 14))}, ${Math.max(20, hoveredPkg.pkg.coord.y - 54)})`}
              pointerEvents="none"
            >
              <rect
                width="245"
                height="48"
                rx="11"
                fill="var(--surface)"
                stroke="var(--border)"
              />
              <text x="12" y="20" fontSize="11" fontWeight="700" fill="var(--ink)">
                {hoveredPkg.fleetCode} · {hoveredPkg.pkg.recipientName}
              </text>
              <text x="12" y="36" fontSize="10" fill="var(--muted)">
                {hoveredPkg.pkg.weightKg} kg · {hoveredPkg.pkg.zone} ·{" "}
                {hoveredPkg.pkg.isCod
                  ? `COD Rp ${hoveredPkg.pkg.codAmount.toLocaleString("id-ID")}`
                  : "Non-COD"}
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* Interactive Fleet Route Filter Bar */}
      <div className="toba-map-legend">
        <button
          type="button"
          className={`map-filter-chip ${selectedFleetId === null ? "active" : ""}`}
          onClick={() => onSelectFleet(null)}
        >
          <span>Semua Rute</span>
        </button>
        {activeAssignments.map((a) => {
          const unit = fleetMap.get(a.fleetId)
          if (!unit) return null
          return (
            <button
              key={unit.id}
              type="button"
              className={`map-filter-chip ${selectedFleetId === unit.id ? "active" : ""}`}
              onClick={() =>
                onSelectFleet(selectedFleetId === unit.id ? null : unit.id)
              }
            >
              <span
                className="map-color-dot"
                style={{ background: getRouteStroke(unit) }}
              />
              <span>
                {unit.code} · {unit.courierName.split(" ")[0]} ({a.packages.length})
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
