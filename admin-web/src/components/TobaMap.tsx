import L from "leaflet"
import "leaflet/dist/leaflet.css"
import { useEffect, useRef, useState } from "react"
import { HUB_ORIGIN } from "../services/mockData"
import type {
  FleetAssignment,
  FleetUnit,
  ManifestPackage,
  ThemeMode,
} from "../types/logistics"

export type MapTileStyle = "minimal" | "osm" | "satellite"

interface TobaMapProps {
  theme: ThemeMode
  fleet: FleetUnit[]
  assignments: FleetAssignment[]
  selectedFleetId: string | null
  onSelectFleet?: (fleetId: string | null) => void
  onInspectPackage?: (pkg: ManifestPackage, fleet: FleetUnit | undefined) => void
  tileStyle?: MapTileStyle
  onChangeTileStyle?: (style: MapTileStyle) => void
  height?: number | string
  showLegend?: boolean
  showStyleSwitcher?: boolean
  forceShowNumbers?: boolean
  zoneFilter?: "all" | "Porsea" | "Laguboti" | "Balige"
}

export const LIGHT_ROUTE_COLORS: Record<string, string> = {
  K1: "#25254f",
  K2: "#247c55",
  K3: "#4f5696",
  K4: "#94682b",
  K5: "#2e6d82",
}

export const DARK_ROUTE_COLORS: Record<string, string> = {
  K1: "#c9f43b",
  K2: "#65d29f",
  K3: "#8f98ff",
  K4: "#ffc165",
  K5: "#68c7e0",
}

export function getFleetRouteColor(unit: FleetUnit, theme: ThemeMode): string {
  const palette = theme === "dark" ? DARK_ROUTE_COLORS : LIGHT_ROUTE_COLORS
  return palette[unit.code] || unit.routeColor
}

const osrmRouteCache = new Map<string, [number, number][]>()

async function fetchRoadGeometry(
  waypoints: [number, number][],
): Promise<[number, number][] | null> {
  if (waypoints.length < 2) return null
  const key = waypoints
    .map(([lat, lng]) => `${lat.toFixed(4)},${lng.toFixed(4)}`)
    .join(";")
  if (osrmRouteCache.has(key)) return osrmRouteCache.get(key) ?? null

  try {
    const coordStr = waypoints
      .map(([lat, lng]) => `${lng.toFixed(5)},${lat.toFixed(5)}`)
      .join(";")
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 3500)
    const res = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`,
      { signal: controller.signal },
    )
    window.clearTimeout(timer)
    if (!res.ok) return null
    const data = await res.json()
    const coords = data?.routes?.[0]?.geometry?.coordinates
    if (!Array.isArray(coords) || coords.length < 2) return null
    const latLngs: [number, number][] = coords.map(
      ([lng, lat]: [number, number]) => [lat, lng],
    )
    osrmRouteCache.set(key, latLngs)
    return latLngs
  } catch {
    return null
  }
}

export default function TobaMap({
  theme,
  fleet,
  assignments,
  selectedFleetId,
  onSelectFleet,
  onInspectPackage,
  tileStyle: controlledTileStyle,
  onChangeTileStyle,
  height = 430,
  showLegend = true,
  showStyleSwitcher = true,
  forceShowNumbers = false,
  zoneFilter = "all",
}: TobaMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const tileLayerRef = useRef<L.TileLayer | null>(null)
  const overlayLayerRef = useRef<L.LayerGroup | null>(null)
  const [internalStyle, setInternalStyle] = useState<MapTileStyle>("minimal")

  const tileStyle = controlledTileStyle ?? internalStyle
  const setTileStyle = (next: MapTileStyle) => {
    setInternalStyle(next)
    onChangeTileStyle?.(next)
  }

  const fleetMap = new Map(fleet.map((f) => [f.id, f]))
  const activeAssignments = assignments.filter((a) => a.packages.length > 0)

  // 1. Initialize Leaflet map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = L.map(containerRef.current, {
      center: [HUB_ORIGIN.coord.lat, HUB_ORIGIN.coord.lng],
      zoom: 12,
      zoomControl: false,
      attributionControl: true,
    })

    L.control.zoom({ position: "bottomright" }).addTo(map)
    overlayLayerRef.current = L.layerGroup().addTo(map)
    mapRef.current = map

    const resizeTimer = window.setTimeout(() => map.invalidateSize(), 150)

    return () => {
      window.clearTimeout(resizeTimer)
      map.remove()
      mapRef.current = null
      tileLayerRef.current = null
      overlayLayerRef.current = null
    }
  }, [])

  // 2. Swap real map tiles (100% API-key-free OpenStreetMap & Esri Satellite)
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current)
    }

    let tileUrl = "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
    let attribution = "&copy; OpenStreetMap"

    if (tileStyle === "satellite") {
      tileUrl =
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
      attribution = "&copy; Esri &copy; OSM"
    }

    const layer = L.tileLayer(tileUrl, {
      maxZoom: 18,
      attribution,
    }).addTo(map)

    tileLayerRef.current = layer
  }, [tileStyle])

  // 3. Draw Hub Laguboti, markers & real OSRM driving routes
  useEffect(() => {
    const map = mapRef.current
    const group = overlayLayerRef.current
    if (!map || !group) return

    let cancelled = false
    group.clearLayers()

    const boundsCoords: [number, number][] = [
      [HUB_ORIGIN.coord.lat, HUB_ORIGIN.coord.lng],
    ]

    activeAssignments.forEach((assignment) => {
      const unit = fleetMap.get(assignment.fleetId)
      if (!unit) return

      const visiblePkgs =
        zoneFilter === "all"
          ? assignment.packages
          : assignment.packages.filter((p) => p.zone === zoneFilter)
      if (visiblePkgs.length === 0) return

      const isFocused = !selectedFleetId || selectedFleetId === assignment.fleetId
      const color = getFleetRouteColor(unit, theme)
      const waypoints: [number, number][] = [
        [HUB_ORIGIN.coord.lat, HUB_ORIGIN.coord.lng],
        ...visiblePkgs.map((p): [number, number] => [p.coord.lat, p.coord.lng]),
      ]

      if (isFocused) {
        visiblePkgs.forEach((p) => boundsCoords.push([p.coord.lat, p.coord.lng]))
      }

      const line = L.polyline(waypoints, {
        color,
        weight: selectedFleetId === assignment.fleetId || forceShowNumbers ? 3.8 : 2.5,
        opacity: isFocused ? 0.9 : 0.14,
        dashArray: unit.canCarryLarge ? "7 6" : undefined,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(group)

      if (waypoints.length <= 20) {
        fetchRoadGeometry(waypoints).then((roadLatLngs) => {
          if (!cancelled && roadLatLngs && group.hasLayer(line)) {
            line.setLatLngs(roadLatLngs)
          }
        })
      }

      visiblePkgs.forEach((pkg, idx) => {
        const showNum =
          forceShowNumbers || selectedFleetId === assignment.fleetId
        const size = showNum ? 22 : pkg.isLarge ? 18 : 13
        const markerIcon = L.divIcon({
          className: "pardalani-map-pin-wrap",
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
          html: `<div class="pardalani-stop-pin ${isFocused ? "" : "dimmed"}" style="--pin-color:${color};width:${size}px;height:${size}px;">${
            showNum ? `<span>${idx + 1}</span>` : ""
          }</div>`,
        })

        const codText = pkg.isCod
          ? `COD Rp ${pkg.codAmount.toLocaleString("id-ID")}`
          : "Non-COD"

        const marker = L.marker([pkg.coord.lat, pkg.coord.lng], {
          icon: markerIcon,
        }).addTo(group)

        marker.bindTooltip(
          `<div class="pardalani-map-tip">
            <strong>${unit.code} · #${idx + 1} ${pkg.recipientName}</strong>
            <span>${pkg.address}</span>
            <small>${pkg.weightKg} kg · ${codText}</small>
          </div>`,
          {
            direction: "top",
            offset: [0, -8],
            className: "pardalani-leaflet-tooltip",
          },
        )

        marker.on("click", () => {
          onInspectPackage?.(pkg, unit)
        })
      })
    })

    // Hub Laguboti Origin Marker
    const hubIcon = L.divIcon({
      className: "pardalani-map-pin-wrap",
      iconSize: [28, 28],
      iconAnchor: [14, 14],
      html: `<div class="pardalani-hub-pin"><span></span></div>`,
    })

    L.marker([HUB_ORIGIN.coord.lat, HUB_ORIGIN.coord.lng], {
      icon: hubIcon,
      zIndexOffset: 500,
    })
      .addTo(group)
      .bindTooltip(
        `<div class="pardalani-map-tip">
          <strong>${HUB_ORIGIN.name}</strong>
          <span>${HUB_ORIGIN.address}</span>
        </div>`,
        {
          direction: "top",
          offset: [0, -12],
          className: "pardalani-leaflet-tooltip",
        },
      )

    if (boundsCoords.length > 1) {
      map.fitBounds(L.latLngBounds(boundsCoords), {
        padding: [42, 42],
        maxZoom: 14,
      })
    }

    return () => {
      cancelled = true
    }
  }, [fleet, assignments, selectedFleetId, theme, zoneFilter, forceShowNumbers])

  return (
    <div style={{ width: "100%" }}>
      <div
        className={`toba-map-wrap leaflet-real-map-wrap map-mode-${tileStyle}`}
        style={{ height: typeof height === "number" ? `${height}px` : height }}
      >
        <div
          ref={containerRef}
          className="toba-leaflet-canvas"
          role="region"
          aria-label="Peta Asli Koridor Porsea Laguboti Balige"
        />

        {showStyleSwitcher && (
          <div className="map-style-switcher" role="group" aria-label="Gaya peta">
            <button
              type="button"
              className={tileStyle === "minimal" ? "active" : ""}
              onClick={() => setTileStyle("minimal")}
            >
              Minimalis
            </button>
            <button
              type="button"
              className={tileStyle === "osm" ? "active" : ""}
              onClick={() => setTileStyle("osm")}
            >
              Standar
            </button>
            <button
              type="button"
              className={tileStyle === "satellite" ? "active" : ""}
              onClick={() => setTileStyle("satellite")}
            >
              Satelit
            </button>
          </div>
        )}
      </div>

      {showLegend && onSelectFleet && (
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
                  style={{ background: getFleetRouteColor(unit, theme) }}
                />
                <span>
                  {unit.code} · {unit.courierName.split(" ")[0]} ({a.packages.length})
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
