import type { SopCategory, SopDocumentEntry, VehicleType } from "./certanApi"

export interface HubFleetUnit {
  id: string
  code: string
  courierName: string
  phone: string
  vehicleKind: VehicleType
  vehicleLabel: string
  plateNo: string
  maxWeightKg: number
  maxWorkHours: number
  status: "ready" | "dispatched" | "rest"
}

export interface HubManifestPackage {
  id: string
  trackingNo: string
  recipientName: string
  phone: string
  address: string
  landmark?: string
  zone?: string
  weightKg: number
  isLarge: boolean
  isCod: boolean
  codAmount: number
  isFragile: boolean
  isPriority: boolean
  serviceHours: number
  distanceFromHubKm: number
  eta?: string
  deliveryStatus?: "pending" | "in_transit" | "delivered" | "failed"
  deliveredAt?: string
  notes?: string
}

export interface HubDispatchPayload {
  fleetId: string
  fleetCode: string
  courierName: string
  vehicleKind: VehicleType
  packages: HubManifestPackage[]
  totalWeightKg: number
  totalWorkHours: number
  totalDistanceKm: number
  estimatedFuelLiters: number
  estimatedFuelCostRp: number
  dispatchedAt: string
  updatedAt?: string
}

export interface HubSopDocument {
  id: string
  fileName: string
  title: string
  format: string
  category: string
  categoryLabel: string
  issuer: string
  summary: string
  keyRule: string
  steps: string[]
  keywords: string[]
  updatedAt: string
  active: boolean
}

export interface HubSyncEvent {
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
  status?: "pending" | "in_transit" | "delivered" | "failed"
  deliveredAt?: string
  count?: number
  message?: string
  timestamp: string
}

export interface MappedDeliveryPackage {
  id: string
  trackingNo: string
  recipientName: string
  phone: string
  address: string
  landmark?: string
  codAmount: number
  isCod: boolean
  isFragile: boolean
  isPriority: boolean
  status: "pending" | "in_transit" | "delivered" | "failed"
  eta: string
  distanceKm: number
  weightKg?: number
  isBulky?: boolean
  serviceHours?: number
  deliveredAt?: string
  notes?: string
}

function cleanBaseUrl(url: string): string {
  return url.replace(/\/+$/, "")
}

async function fetchJsonWithTimeout<T>(
  url: string,
  options: RequestInit = {},
  timeoutMs = 3000,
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

export async function fetchHubFleet(
  backendUrl: string,
): Promise<HubFleetUnit[]> {
  const data = await fetchJsonWithTimeout<{
    status?: string
    fleet?: HubFleetUnit[]
  }>(`${cleanBaseUrl(backendUrl)}/api/fleet`, { method: "GET" })
  return data?.status === "ok" && Array.isArray(data.fleet) ? data.fleet : []
}

export async function fetchCourierDispatch(
  backendUrl: string,
  fleetId: string,
): Promise<HubDispatchPayload | null> {
  if (!fleetId) return null
  const data = await fetchJsonWithTimeout<{
    status?: string
    dispatch?: HubDispatchPayload | null
  }>(
    `${cleanBaseUrl(backendUrl)}/api/dispatch/${encodeURIComponent(fleetId)}`,
    { method: "GET" },
  )
  if (data?.status === "ok" && data.dispatch) {
    return data.dispatch
  }
  return null
}

export function mapHubDispatchToDeliveries(
  dispatch: HubDispatchPayload,
): MappedDeliveryPackage[] {
  return dispatch.packages.map((pkg, idx) => {
    const baseMins = 8 * 60 + 25 + idx * 18
    const fallbackEta = `${String(Math.floor(baseMins / 60) % 24).padStart(2, "0")}.${String(baseMins % 60).padStart(2, "0")}`
    const status =
      pkg.deliveryStatus === "delivered" ||
      pkg.deliveryStatus === "in_transit" ||
      pkg.deliveryStatus === "failed"
        ? pkg.deliveryStatus
        : "pending"

    return {
      id: pkg.id,
      trackingNo: pkg.trackingNo,
      recipientName: pkg.recipientName,
      phone: pkg.phone,
      address: pkg.address,
      landmark: pkg.landmark || (pkg.zone ? `Zona ${pkg.zone}` : undefined),
      codAmount: pkg.codAmount || 0,
      isCod: Boolean(pkg.isCod),
      isFragile: Boolean(pkg.isFragile),
      isPriority: Boolean(pkg.isPriority),
      status,
      eta: pkg.eta || fallbackEta,
      distanceKm: pkg.distanceFromHubKm || 2.5,
      weightKg: pkg.weightKg,
      isBulky: Boolean(pkg.isLarge),
      serviceHours: pkg.serviceHours || 0.35,
      deliveredAt: pkg.deliveredAt,
      notes: pkg.notes,
    }
  })
}

export async function pushPackageStatusToHub(
  backendUrl: string,
  fleetId: string,
  packageId: string,
  status: "pending" | "in_transit" | "delivered" | "failed",
  deliveredAt?: string,
  notes?: string,
): Promise<boolean> {
  if (!fleetId || !packageId) return false
  const data = await fetchJsonWithTimeout<{ status?: string }>(
    `${cleanBaseUrl(backendUrl)}/api/dispatch/${encodeURIComponent(fleetId)}/packages/${encodeURIComponent(packageId)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ status, deliveredAt, notes }),
    },
  )
  return data?.status === "ok"
}

function mapAdminSopCategory(cat: string): Exclude<SopCategory, "all"> {
  if (cat === "cod_retur") return "cod_retur"
  if (cat === "berbahaya" || cat === "hazmat") return "hazmat"
  if (cat === "regulasi" || cat === "jam_kerja_k3") return "jam_kerja_k3"
  return "klaim_rusak"
}

export async function fetchHubActiveSops(
  backendUrl: string,
): Promise<SopDocumentEntry[]> {
  const data = await fetchJsonWithTimeout<{
    status?: string
    documents?: HubSopDocument[]
  }>(`${cleanBaseUrl(backendUrl)}/api/sop?active=true`, { method: "GET" })
  if (data?.status !== "ok" || !Array.isArray(data.documents)) return []

  return data.documents
    .filter((d) => d.active)
    .map((d) => ({
      id: d.id,
      category: mapAdminSopCategory(d.category),
      titleId: d.title,
      titleEn: d.title,
      summaryId: d.summary,
      summaryEn: d.summary,
      sourceFile: d.fileName,
      clauseRef: `${d.categoryLabel || "SOP Hub"} · ${d.format || "PDF"}`,
      authority: d.issuer || "Hub Admin Pardalani",
      alertId: d.keyRule || d.summary,
      alertEn: d.keyRule || d.summary,
      stepsId:
        Array.isArray(d.steps) && d.steps.length > 0
          ? d.steps
          : [d.summary || "Ikuti panduan operasional Hub Pardalani."],
      stepsEn:
        Array.isArray(d.steps) && d.steps.length > 0
          ? d.steps
          : [d.summary || "Follow Pardalani Hub operational guidelines."],
      keywords: Array.isArray(d.keywords) ? d.keywords : [],
      aiPromptId: `Jelaskan langkah SOP lapangan untuk "${d.title}" secara ringkas.`,
      aiPromptEn: `Explain the field SOP steps for "${d.title}" concisely.`,
    }))
}

export function subscribeMobileHubEvents(
  backendUrl: string,
  onEvent: (event: HubSyncEvent) => void,
  onConnectionChange?: (connected: boolean) => void,
): () => void {
  if (typeof window === "undefined" || typeof EventSource === "undefined") {
    return () => {}
  }

  let closed = false
  let source: EventSource | null = null
  let reconnectTimer: number | null = null
  const url = `${cleanBaseUrl(backendUrl)}/api/hub/events`

  const connect = () => {
    if (closed) return
    try {
      source = new EventSource(url)
      source.onopen = () => {
        onConnectionChange?.(true)
      }
      source.onmessage = (msg) => {
        try {
          const parsed = JSON.parse(msg.data) as HubSyncEvent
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
