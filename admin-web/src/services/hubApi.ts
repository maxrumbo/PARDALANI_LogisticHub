import type {
  FleetAssignment,
  FleetStatus,
  FleetUnit,
  ManifestPackage,
  SopDocument,
} from "../types/logistics"

export interface HubHealthResponse {
  ok: boolean
  mongo?: string
  redis?: string
}

export interface HubDispatchRecord {
  fleetId: string
  fleetCode: string
  courierName: string
  vehicleKind: string
  packages: ManifestPackage[]
  totalWeightKg: number
  totalWorkHours: number
  totalDistanceKm: number
  estimatedFuelLiters: number
  estimatedFuelCostRp: number
  savedFuelPct: number
  capacityPct: number
  hoursPct: number
  isWithinLimit: boolean
  dispatchedAt: string
  updatedAt?: string
}

export interface HubStatePayload {
  fleet: FleetUnit[]
  dispatches: HubDispatchRecord[]
  sopDocuments: SopDocument[]
  updatedAt?: string
}

export interface HubEvent {
  type:
    | "connected"
    | "dispatch_updated"
    | "package_status_updated"
    | "fleet_updated"
    | "sop_updated"
  fleetId?: string
  fleetCode?: string
  packageId?: string
  trackingNo?: string
  status?: "pending" | "in_transit" | "delivered" | "failed" | FleetStatus
  deliveredAt?: string
  count?: number
  message?: string
  timestamp: string
}

export function getHubApiUrl(): string {
  if (typeof window === "undefined") return "http://localhost:8080"
  try {
    const saved = localStorage.getItem("pardalani_hub_api_url")
    if (saved && saved.trim()) return saved.trim().replace(/\/+$/, "")
  } catch {}
  const host = window.location.hostname || "localhost"
  return `http://${host}:8080`
}

async function fetchJson<T>(
  url: string,
  options: RequestInit = {},
  timeoutMs = 3500,
): Promise<T | null> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    })
    if (!res.ok) return null
    return (await res.json()) as T
  } catch {
    return null
  } finally {
    window.clearTimeout(timer)
  }
}

export async function checkHubHealth(
  apiUrl = getHubApiUrl(),
): Promise<HubHealthResponse> {
  const data = await fetchJson<{
    status?: string
    mongo?: string
    redis?: string
  }>(`${apiUrl}/api/health`, { method: "GET" }, 2000)
  if (data && data.status === "ok") {
    return { ok: true, mongo: data.mongo, redis: data.redis }
  }
  return { ok: false }
}

export async function fetchHubState(
  apiUrl = getHubApiUrl(),
): Promise<HubStatePayload | null> {
  const data = await fetchJson<{
    status?: string
    fleet?: FleetUnit[]
    dispatches?: HubDispatchRecord[]
    sopDocuments?: SopDocument[]
    updatedAt?: string
  }>(`${apiUrl}/api/hub/state`, { method: "GET" }, 3500)
  if (!data || data.status !== "ok") return null
  return {
    fleet: Array.isArray(data.fleet) ? data.fleet : [],
    dispatches: Array.isArray(data.dispatches) ? data.dispatches : [],
    sopDocuments: Array.isArray(data.sopDocuments) ? data.sopDocuments : [],
    updatedAt: data.updatedAt,
  }
}

export async function syncFleetToHub(
  fleet: FleetUnit[],
  apiUrl = getHubApiUrl(),
): Promise<boolean> {
  const res = await fetchJson<{ status?: string }>(`${apiUrl}/api/fleet`, {
    method: "PUT",
    body: JSON.stringify({ fleet }),
  })
  return res?.status === "ok"
}

export async function addFleetUnitToHub(
  unit: FleetUnit,
  apiUrl = getHubApiUrl(),
): Promise<boolean> {
  const res = await fetchJson<{ status?: string }>(`${apiUrl}/api/fleet`, {
    method: "POST",
    body: JSON.stringify(unit),
  })
  return res?.status === "ok"
}

export async function updateFleetStatusOnHub(
  fleetId: string,
  status: FleetStatus,
  apiUrl = getHubApiUrl(),
): Promise<boolean> {
  const res = await fetchJson<{ status?: string }>(
    `${apiUrl}/api/fleet/${encodeURIComponent(fleetId)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ status }),
    },
  )
  return res?.status === "ok"
}

function formatNowTime(): string {
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date())
}

function buildSequentialEta(index: number): string {
  const baseMins = 8 * 60 + 25 + index * 18
  const hh = String(Math.floor(baseMins / 60) % 24).padStart(2, "0")
  const mm = String(baseMins % 60).padStart(2, "0")
  return `${hh}.${mm}`
}

export async function sendDispatchToHub(
  assignments: FleetAssignment[],
  fleet: FleetUnit[],
  apiUrl = getHubApiUrl(),
): Promise<boolean> {
  const fleetMap = new Map(fleet.map((u) => [u.id, u]))
  const nowLabel = formatNowTime()

  const payload: HubDispatchRecord[] = assignments
    .filter((a) => a.packages.length > 0)
    .map((a) => {
      const unit = fleetMap.get(a.fleetId)
      return {
        fleetId: a.fleetId,
        fleetCode: unit?.code || a.fleetId,
        courierName: unit?.courierName || "Kurir Pardalani",
        vehicleKind: unit?.vehicleKind || "motor_matik",
        packages: a.packages.map((pkg, idx) => ({
          ...pkg,
          eta: pkg.eta || buildSequentialEta(idx),
          deliveryStatus: pkg.deliveryStatus || "pending",
        })),
        totalWeightKg: a.totalWeightKg,
        totalWorkHours: a.totalWorkHours,
        totalDistanceKm: a.totalDistanceKm,
        estimatedFuelLiters: a.estimatedFuelLiters,
        estimatedFuelCostRp: a.estimatedFuelCostRp,
        savedFuelPct: a.savedFuelPct,
        capacityPct: a.capacityPct,
        hoursPct: a.hoursPct,
        isWithinLimit: a.isWithinLimit,
        dispatchedAt: a.dispatchedAt || nowLabel,
      }
    })

  if (payload.length === 0) return false

  const res = await fetchJson<{ status?: string }>(`${apiUrl}/api/dispatch`, {
    method: "POST",
    body: JSON.stringify({ assignments: payload }),
  })
  return res?.status === "ok"
}

export async function syncSopsToHub(
  documents: SopDocument[],
  apiUrl = getHubApiUrl(),
): Promise<boolean> {
  const res = await fetchJson<{ status?: string }>(`${apiUrl}/api/sop`, {
    method: "PUT",
    body: JSON.stringify({ documents }),
  })
  return res?.status === "ok"
}

export async function addSopToHub(
  doc: SopDocument,
  apiUrl = getHubApiUrl(),
): Promise<boolean> {
  const res = await fetchJson<{ status?: string }>(`${apiUrl}/api/sop`, {
    method: "POST",
    body: JSON.stringify(doc),
  })
  return res?.status === "ok"
}

export function subscribeHubEvents(
  onEvent: (event: HubEvent) => void,
  onConnectionChange?: (connected: boolean) => void,
  apiUrl = getHubApiUrl(),
): () => void {
  if (typeof window === "undefined" || typeof EventSource === "undefined") {
    return () => {}
  }

  let closed = false
  let source: EventSource | null = null
  let reconnectTimer: number | null = null

  const connect = () => {
    if (closed) return
    try {
      source = new EventSource(`${apiUrl}/api/hub/events`)
      source.onopen = () => {
        onConnectionChange?.(true)
      }
      source.onmessage = (msg) => {
        try {
          const parsed = JSON.parse(msg.data) as HubEvent
          onEvent(parsed)
        } catch {}
      }
      source.onerror = () => {
        onConnectionChange?.(false)
        source?.close()
        source = null
        if (!closed) {
          reconnectTimer = window.setTimeout(connect, 4000)
        }
      }
    } catch {
      onConnectionChange?.(false)
    }
  }

  connect()

  return () => {
    closed = true
    if (reconnectTimer !== null) window.clearTimeout(reconnectTimer)
    source?.close()
  }
}
