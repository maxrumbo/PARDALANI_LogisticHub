export type ThemeMode = "light" | "dark"
export type AdminPage = "overview" | "dispatch" | "fleet" | "knowledge" | "account"
export type AccountTab = "profile" | "access"
export type AdminRole = "Koordinator Hub" | "Admin Gudang" | "Supervisor Rute"
export type VehicleKind = "motor_bebek" | "motor_matik" | "mobil_box"

export interface AdminAccount {
  id: string
  name: string
  email: string
  phone: string
  role: AdminRole
  hubName: string
  password: string
  active: boolean
  twoFactorEnabled: boolean
  notifyNewLogin: boolean
  lastLoginAt: string
  avatarUrl?: string
}

export interface LoginActivity {
  id: string
  accountEmail: string
  accountName: string
  device: string
  location: string
  time: string
  status: "active" | "success" | "blocked"
}
export type FleetStatus = "ready" | "dispatched" | "rest"
export type PackageScenario = "15" | "30" | "50"

export interface GeoCoord {
  lat: number
  lng: number
  zone: "Porsea" | "Laguboti" | "Balige"
}

export interface FleetUnit {
  id: string
  code: string
  courierName: string
  phone: string
  vehicleKind: VehicleKind
  vehicleLabel: string
  plateNo: string
  maxWeightKg: number
  maxWorkHours: number
  canCarryLarge: boolean
  fuelRateRpPerKm: number
  fuelLitersPerKm: number
  status: FleetStatus
  routeColor: string
}

export interface ManifestPackage {
  id: string
  trackingNo: string
  recipientName: string
  phone: string
  address: string
  landmark: string
  zone: "Porsea" | "Laguboti" | "Balige"
  coord: GeoCoord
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

export interface FleetAssignment {
  fleetId: string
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
  dispatchedAt?: string
}

export interface DispatchSummary {
  assignments: FleetAssignment[]
  unassigned: ManifestPackage[]
  totalPackages: number
  totalWeightKg: number
  totalDistanceKm: number
  totalFuelCostRp: number
  totalFuelLiters: number
  compliancePct: number
  allCompliant: boolean
  generatedAt: string
}

export type DocCategory =
  | "all"
  | "regulasi"
  | "cod_retur"
  | "berbahaya"
  | "klaim"
  | "kemasan_gudang"

export interface SopDocument {
  id: string
  fileName: string
  title: string
  format: "PDF" | "DOCX" | "TXT" | "HTML"
  category: Exclude<DocCategory, "all">
  categoryLabel: string
  issuer: string
  summary: string
  keyRule: string
  steps: string[]
  keywords: string[]
  updatedAt: string
  active: boolean
}

export interface SopSearchHit {
  doc: SopDocument
  relevancePct: number
}

export interface SopSearchResult {
  query: string
  isOutOfScope: boolean
  hits: SopSearchHit[]
}
