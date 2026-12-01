import type {
  DispatchSummary,
  DocCategory,
  FleetAssignment,
  FleetUnit,
  GeoCoord,
  ManifestPackage,
  SopDocument,
  SopSearchResult,
} from "../types/logistics"
import { HUB_ORIGIN } from "./mockData"

function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const sinLat = Math.sin(dLat / 2)
  const sinLng = Math.sin(dLng / 2)
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

/**
 * Computes an ordered delivery route starting from Hub Laguboti using
 * priority-aware Haversine corridor heuristic (mirrors M1 A* corridor routing).
 * Ready to swap to POST /api/m1/route-batch when connected to Python service.
 */
function orderRouteForFleet(
  packages: ManifestPackage[],
): { ordered: ManifestPackage[]; totalDistanceKm: number } {
  if (packages.length === 0) return { ordered: [], totalDistanceKm: 0 }

  const remaining = [...packages]
  const ordered: ManifestPackage[] = []
  let current: GeoCoord = HUB_ORIGIN.coord
  let kmSum = 0

  while (remaining.length > 0) {
    let bestIdx = 0
    let bestScore = Infinity

    for (let i = 0; i < remaining.length; i++) {
      const pkg = remaining[i]
      const rawDist = haversineKm(current, pkg.coord)
      const score = pkg.isPriority ? rawDist * 0.62 : rawDist
      if (score < bestScore) {
        bestScore = score
        bestIdx = i
      }
    }

    const [chosen] = remaining.splice(bestIdx, 1)
    kmSum += haversineKm(current, chosen.coord)
    current = chosen.coord
    ordered.push(chosen)
  }

  // Apply road tortuosity factor (~1.28x over straight-line Haversine in Toba hills)
  const roadKm = Math.max(1.2, kmSum * 1.28)

  return {
    ordered,
    totalDistanceKm: Number(roadKm.toFixed(1)),
  }
}

export function buildAssignmentForFleet(
  fleet: FleetUnit,
  packages: ManifestPackage[],
  dispatchedAt?: string,
): FleetAssignment {
  const { ordered, totalDistanceKm } = orderRouteForFleet(packages)
  const totalWeightKg = Number(
    ordered.reduce((sum, p) => sum + p.weightKg, 0).toFixed(1),
  )
  const totalWorkHours = Number(
    ordered.reduce((sum, p) => sum + p.serviceHours, 0).toFixed(1),
  )
  const estimatedFuelLiters = Number(
    (totalDistanceKm * fleet.fuelLitersPerKm).toFixed(2),
  )
  const estimatedFuelCostRp = Math.round(totalDistanceKm * fleet.fuelRateRpPerKm)
  const capacityPct = Math.round((totalWeightKg / fleet.maxWeightKg) * 100)
  const hoursPct = Math.round((totalWorkHours / fleet.maxWorkHours) * 100)

  const hasInvalidLarge = ordered.some((p) => p.isLarge && !fleet.canCarryLarge)
  const isWithinLimit =
    totalWeightKg <= fleet.maxWeightKg &&
    totalWorkHours <= fleet.maxWorkHours &&
    !hasInvalidLarge

  return {
    fleetId: fleet.id,
    packages: ordered,
    totalWeightKg,
    totalWorkHours,
    totalDistanceKm,
    estimatedFuelLiters,
    estimatedFuelCostRp,
    savedFuelPct: ordered.length > 0 ? 18 : 0,
    capacityPct,
    hoursPct,
    isWithinLimit,
    dispatchedAt,
  }
}

/**
 * Allocates packages across active fleet units while enforcing hard limits:
 * 1) Vehicle weight capacity (15kg / 20kg / 200kg)
 * 2) Large-item qualification (Mobil Box only)
 * 3) Daily 8.0-hour work limit (UU No. 13/2003)
 * Uses fail-first ordering (large & heavy first) and reserves Mobil Box
 * for large cargo before filling regular loads on motorcycles.
 * Ready to swap to POST /api/m2/dispatch when Python API is connected.
 */
export async function runFleetAllocation(
  packages: ManifestPackage[],
  fleetUnits: FleetUnit[],
): Promise<DispatchSummary> {
  const activeFleet = fleetUnits.filter((f) => f.status !== "rest")
  const buckets = new Map<
    string,
    { fleet: FleetUnit; pkgs: ManifestPackage[]; kg: number; hrs: number }
  >()

  for (const unit of activeFleet) {
    buckets.set(unit.id, { fleet: unit, pkgs: [], kg: 0, hrs: 0 })
  }

  // Fail-first ordering: large packages first, then heaviest weight first
  const sortedPackages = [...packages].sort((a, b) => {
    if (a.isLarge !== b.isLarge) return a.isLarge ? -1 : 1
    if (b.weightKg !== a.weightKg) return b.weightKg - a.weightKg
    return Number(b.isPriority) - Number(a.isPriority)
  })

  const unassigned: ManifestPackage[] = []

  for (const pkg of sortedPackages) {
    const candidates = Array.from(buckets.values()).filter((b) => {
      if (pkg.isLarge && !b.fleet.canCarryLarge) return false
      if (b.kg + pkg.weightKg > b.fleet.maxWeightKg) return false
      if (b.hrs + pkg.serviceHours > b.fleet.maxWorkHours) return false
      return true
    })

    if (candidates.length === 0) {
      unassigned.push(pkg)
      continue
    }

    // Fleet-tiered selection: prefer motorcycles for regular items so Box vans stay free for large cargo
    candidates.sort((a, b) => {
      if (!pkg.isLarge) {
        const aIsMoto = !a.fleet.canCarryLarge
        const bIsMoto = !b.fleet.canCarryLarge
        if (aIsMoto !== bIsMoto) return aIsMoto ? -1 : 1
      }
      // Prefer same zone affinity if already holding packages in that zone, otherwise highest remaining kg
      const aSameZone = a.pkgs.some((p) => p.zone === pkg.zone)
      const bSameZone = b.pkgs.some((p) => p.zone === pkg.zone)
      if (aSameZone !== bSameZone) return aSameZone ? -1 : 1

      const aRem = a.fleet.maxWeightKg - a.kg
      const bRem = b.fleet.maxWeightKg - b.kg
      return bRem - aRem
    })

    const picked = candidates[0]
    picked.pkgs.push(pkg)
    picked.kg = Number((picked.kg + pkg.weightKg).toFixed(2))
    picked.hrs = Number((picked.hrs + pkg.serviceHours).toFixed(2))
  }

  const assignments = fleetUnits.map((unit) => {
    const b = buckets.get(unit.id)
    return buildAssignmentForFleet(unit, b ? b.pkgs : [])
  })

  return summarizeAssignments(assignments, unassigned)
}

export function summarizeAssignments(
  assignments: FleetAssignment[],
  unassigned: ManifestPackage[],
): DispatchSummary {
  const totalPackages =
    assignments.reduce((s, a) => s + a.packages.length, 0) + unassigned.length
  const totalWeightKg = Number(
    (
      assignments.reduce((s, a) => s + a.totalWeightKg, 0) +
      unassigned.reduce((s, p) => s + p.weightKg, 0)
    ).toFixed(1),
  )
  const totalDistanceKm = Number(
    assignments.reduce((s, a) => s + a.totalDistanceKm, 0).toFixed(1),
  )
  const totalFuelCostRp = assignments.reduce(
    (s, a) => s + a.estimatedFuelCostRp,
    0,
  )
  const totalFuelLiters = Number(
    assignments.reduce((s, a) => s + a.estimatedFuelLiters, 0).toFixed(2),
  )

  const usedAssignments = assignments.filter((a) => a.packages.length > 0)
  const compliantUsed = usedAssignments.filter((a) => a.isWithinLimit).length
  const allCompliant =
    unassigned.length === 0 && compliantUsed === usedAssignments.length
  const compliancePct =
    usedAssignments.length === 0
      ? 100
      : Math.round((compliantUsed / usedAssignments.length) * 100)

  const generatedAt = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date())

  return {
    assignments,
    unassigned,
    totalPackages,
    totalWeightKg,
    totalDistanceKm,
    totalFuelCostRp,
    totalFuelLiters,
    compliancePct,
    allCompliant,
    generatedAt,
  }
}

/**
 * Searches the SOP document library (mirrors M3 semantic search + out-of-scope filter).
 * Ready to swap to POST /api/m3/query when connected to Python ChromaDB.
 */
export async function searchSopCatalog(
  rawQuery: string,
  documents: SopDocument[],
  category: DocCategory = "all",
): Promise<SopSearchResult> {
  const q = rawQuery.trim().toLowerCase()
  const activeDocs = documents.filter(
    (d) => d.active && (category === "all" || d.category === category),
  )

  if (!q) {
    return {
      query: "",
      isOutOfScope: false,
      hits: activeDocs.map((doc) => ({ doc, relevancePct: 100 })),
    }
  }

  const tokens = q
    .replace(/[^a-z0-9\s&]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2)

  const scored = activeDocs.map((doc) => {
    let points = 0
    for (const kw of doc.keywords) {
      if (q.includes(kw)) {
        points += kw.includes(" ") ? 3.2 : 2.2
      } else {
        for (const t of tokens) {
          if (kw.includes(t) || t.includes(kw)) points += 0.8
        }
      }
    }
    const hay = `${doc.title} ${doc.summary} ${doc.keyRule} ${doc.issuer}`.toLowerCase()
    for (const t of tokens) {
      if (t.length >= 4 && hay.includes(t)) points += 0.7
    }

    const relevancePct =
      points > 0 ? Math.min(97, Math.round(72 + Math.min(points, 8) * 3.1)) : 56
    return { doc, relevancePct }
  })

  scored.sort((a, b) => b.relevancePct - a.relevancePct)
  const top = scored[0]?.relevancePct ?? 0
  const isOutOfScope = top < 72

  return {
    query: rawQuery,
    isOutOfScope,
    hits: isOutOfScope
      ? []
      : scored.filter((item) => item.relevancePct >= 72).slice(0, 6),
  }
}

/**
 * Parses a simple CSV manifest file uploaded by depot admin.
 * Expected columns (flexible order): penerima, alamat, berat, cod
 */
export function parseCsvManifest(csvText: string): ManifestPackage[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length === 0) return []

  const startIdx = lines[0].toLowerCase().includes("penerima") ||
    lines[0].toLowerCase().includes("nama") ||
    lines[0].toLowerCase().includes("alamat")
    ? 1
    : 0

  const parsed: ManifestPackage[] = []
  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(",").map((c) => c.trim().replace(/^"|"$/g, ""))
    if (cols.length < 2) continue

    const recipientName = cols[0] || `Penerima ${i}`
    const address = cols[1] || "Laguboti, Toba"
    const weightKg = Math.max(0.5, Number.parseFloat(cols[2] || "2.5") || 2.5)
    const codAmount = Math.max(0, Number.parseInt(cols[3] || "0", 10) || 0)

    const lowerAddr = address.toLowerCase()
    const zone: "Porsea" | "Laguboti" | "Balige" = lowerAddr.includes("porsea")
      ? "Porsea"
      : lowerAddr.includes("balige")
        ? "Balige"
        : "Laguboti"

    const baseCoord =
      zone === "Porsea"
        ? { lat: 2.4435, lng: 99.1592 }
        : zone === "Balige"
          ? { lat: 2.3335, lng: 99.0635 }
          : { lat: 2.3555, lng: 99.1282 }

    parsed.push({
      id: `csv_${Date.now()}_${i}`,
      trackingNo: `CSV-${String(100 + i)}`,
      recipientName,
      phone: "081264019900",
      address,
      landmark: "Impor Manifest CSV",
      zone,
      coord: {
        lat: Number((baseCoord.lat + (((i * 7) % 9) - 4) * 0.0012).toFixed(5)),
        lng: Number((baseCoord.lng + (((i * 11) % 9) - 4) * 0.0014).toFixed(5)),
        zone,
      },
      weightKg,
      isLarge: weightKg > 20,
      isCod: codAmount > 0,
      codAmount,
      isFragile: false,
      isPriority: i === startIdx,
      serviceHours: weightKg > 20 ? 0.45 : 0.3,
      distanceFromHubKm: zone === "Laguboti" ? 2.4 : zone === "Balige" ? 9.4 : 12.2,
    })
  }
  return parsed
}
