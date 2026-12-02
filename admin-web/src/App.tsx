import { useEffect, useRef, useState } from "react"
import { AdminIcon } from "./components/Icons"
import Sidebar from "./components/Sidebar"
import AccountPage from "./pages/AccountPage"
import DispatchPage from "./pages/DispatchPage"
import FleetPage from "./pages/FleetPage"
import KnowledgePage from "./pages/KnowledgePage"
import LoginPage from "./pages/LoginPage"
import OverviewPage from "./pages/OverviewPage"
import {
  buildAssignmentForFleet,
  runFleetAllocation,
  summarizeAssignments,
} from "./services/adminEngine"
import {
  addFleetUnitToHub,
  addSopToHub,
  checkHubHealth,
  fetchHubState,
  sendDispatchToHub,
  subscribeHubEvents,
  syncFleetToHub,
  syncSopsToHub,
  updateFleetStatusOnHub,
  type HubEvent,
} from "./services/hubApi"
import {
  generateManifestScenario,
  INITIAL_ADMIN_ACCOUNTS,
  INITIAL_FLEET,
  INITIAL_LOGIN_ACTIVITY,
  INITIAL_SOP_DOCUMENTS,
} from "./services/mockData"
import type {
  AccountTab,
  AdminAccount,
  AdminPage,
  DispatchSummary,
  FleetAssignment,
  FleetUnit,
  LoginActivity,
  ManifestPackage,
  PackageScenario,
  SopDocument,
  ThemeMode,
} from "./types/logistics"

const PAGE_META: Record<AdminPage, { title: string; subtitle: string }> = {
  overview: {
    title: "Ringkasan Depot",
    subtitle: "Pantau sebaran pengiriman, armada aktif, dan estimasi BBM harian.",
  },
  dispatch: {
    title: "Alokasi & Rute",
    subtitle: "Bagikan paket harian sesuai kapasitas kendaraan dan batas 8 jam kerja.",
  },
  fleet: {
    title: "Armada & Kurir",
    subtitle: "Kelola unit motor dan mobil box yang bertugas di Hub Laguboti.",
  },
  knowledge: {
    title: "Pustaka SOP",
    subtitle: "Kelola 28 dokumen resmi yang menjadi rujukan cepat kurir di lapangan.",
  },
  account: {
    title: "Akun & Manajemen Login",
    subtitle: "Atur profil pengelola, keamanan kata sandi, dan akses masuk dashboard.",
  },
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return (localStorage.getItem("pardalani_admin_theme") as ThemeMode) || "light"
    } catch {
      return "light"
    }
  })

  // Admin accounts & auth session state
  const [accounts, setAccounts] = useState<AdminAccount[]>(() => {
    try {
      const saved = localStorage.getItem("pardalani_admin_accounts")
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) return parsed
      }
    } catch {}
    return INITIAL_ADMIN_ACCOUNTS
  })

  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    try {
      return localStorage.getItem("pardalani_admin_session_id")
    } catch {
      return null
    }
  })

  const [loginHistory, setLoginHistory] = useState<LoginActivity[]>(() => {
    try {
      const saved = localStorage.getItem("pardalani_admin_login_logs")
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) return parsed
      }
    } catch {}
    return INITIAL_LOGIN_ACTIVITY
  })

  const [activePage, setActivePage] = useState<AdminPage>("overview")
  const [accountTab, setAccountTab] = useState<AccountTab>("profile")
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [statusMenuOpen, setStatusMenuOpen] = useState(false)
  const profileMenuRef = useRef<HTMLDivElement>(null)
  const statusMenuRef = useRef<HTMLDivElement>(null)

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("pardalani_admin_sidebar") === "collapsed"
    } catch {
      return false
    }
  })
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [scenario, setScenario] = useState<PackageScenario>("15")
  const [fleet, setFleet] = useState<FleetUnit[]>(INITIAL_FLEET)
  const [packages, setPackages] = useState<ManifestPackage[]>(() =>
    generateManifestScenario("15"),
  )
  const [documents, setDocuments] = useState<SopDocument[]>(
    INITIAL_SOP_DOCUMENTS,
  )
  const [selectedFleetOnMap, setSelectedFleetOnMap] = useState<string | null>(
    null,
  )
  const [inspectedFleetId, setInspectedFleetId] = useState<string | null>(null)
  const [isAllocating, setIsAllocating] = useState(false)
  const [hubSyncStatus, setHubSyncStatus] = useState<
    "checking" | "connected" | "offline"
  >("checking")
  const [hubStorageInfo, setHubStorageInfo] = useState<{
    mongo?: string
    redis?: string
  }>({})
  const [toast, setToast] = useState("")

  const [summary, setSummary] = useState<DispatchSummary>(() =>
    summarizeAssignments(
      INITIAL_FLEET.map((f) => buildAssignmentForFleet(f, [])),
      [],
    ),
  )

  const summaryRef = useRef(summary)
  summaryRef.current = summary
  const fleetRef = useRef(fleet)
  fleetRef.current = fleet
  const packagesRef = useRef(packages)
  packagesRef.current = packages
  const skipNextAutoAllocRef = useRef(false)

  const currentUser = accounts.find((a) => a.id === currentUserId) || null

  const showToast = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast(""), 2600)
  }

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme)
    try {
      localStorage.setItem("pardalani_admin_theme", theme)
    } catch {}
  }, [theme])

  useEffect(() => {
    try {
      localStorage.setItem("pardalani_admin_accounts", JSON.stringify(accounts))
    } catch {}
  }, [accounts])

  useEffect(() => {
    try {
      localStorage.setItem(
        "pardalani_admin_login_logs",
        JSON.stringify(loginHistory),
      )
    } catch {}
  }, [loginHistory])

  // Close topbar popovers when clicking outside
  useEffect(() => {
    if (!profileMenuOpen && !statusMenuOpen) return
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        profileMenuOpen &&
        profileMenuRef.current &&
        !profileMenuRef.current.contains(target)
      ) {
        setProfileMenuOpen(false)
      }
      if (
        statusMenuOpen &&
        statusMenuRef.current &&
        !statusMenuRef.current.contains(target)
      ) {
        setStatusMenuOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [profileMenuOpen, statusMenuOpen])

  const allocationTriggerKey = `${packages
    .map((p) => `${p.id}:${p.weightKg}:${p.zone}`)
    .join("|")}__${fleet
    .map((f) => `${f.id}:${f.status === "rest" ? "rest" : "active"}:${f.maxWeightKg}`)
    .join("|")}`

  // Re-run clean automatic allocation whenever manifest list or fleet active/rest availability changes
  useEffect(() => {
    if (skipNextAutoAllocRef.current) {
      skipNextAutoAllocRef.current = false
      return
    }
    let active = true
    runFleetAllocation(packagesRef.current, fleetRef.current).then((res) => {
      if (!active) return
      const statusLookup = new Map<
        string,
        {
          deliveryStatus?: ManifestPackage["deliveryStatus"]
          deliveredAt?: string
          notes?: string
        }
      >()
      summaryRef.current.assignments.forEach((a) => {
        a.packages.forEach((p) => {
          if (p.deliveryStatus) {
            statusLookup.set(p.id, {
              deliveryStatus: p.deliveryStatus,
              deliveredAt: p.deliveredAt,
              notes: p.notes,
            })
          }
        })
      })
      const dispatchedLookup = new Map<string, string | undefined>(
        summaryRef.current.assignments.map((a) => [a.fleetId, a.dispatchedAt]),
      )

      const mergedAssignments = res.assignments.map((a) => ({
        ...a,
        dispatchedAt: dispatchedLookup.get(a.fleetId) || a.dispatchedAt,
        packages: a.packages.map((p) => {
          const prevStatus = statusLookup.get(p.id)
          return prevStatus ? { ...p, ...prevStatus } : p
        }),
      }))
      setSummary(summarizeAssignments(mergedAssignments, res.unassigned))
    })
    return () => {
      active = false
    }
  }, [allocationTriggerKey])

  // Bootstrap & real-time SSE sync with Go Fiber Backend (Admin Web <-> Mobile)
  useEffect(() => {
    let mounted = true

    const bootstrapHub = async () => {
      const health = await checkHubHealth()
      if (!mounted) return
      if (!health.ok) {
        setHubSyncStatus("offline")
        return
      }
      setHubSyncStatus("connected")
      setHubStorageInfo({ mongo: health.mongo, redis: health.redis })

      const state = await fetchHubState()
      if (!mounted || !state) return

      const effectiveFleet = state.fleet.length > 0 ? state.fleet : INITIAL_FLEET
      if (state.fleet.length > 0) {
        setFleet(state.fleet)
      } else {
        void syncFleetToHub(INITIAL_FLEET)
      }

      if (state.sopDocuments.length > 0) {
        setDocuments(state.sopDocuments)
      } else {
        void syncSopsToHub(INITIAL_SOP_DOCUMENTS)
      }

      if (state.dispatches.length > 0) {
        const dispatchByFleet = new Map(
          state.dispatches.map((d) => [d.fleetId, d]),
        )
        const dispatchedPkgs: ManifestPackage[] = []
        const seenPkgIds = new Set<string>()
        const restoredAssignments = effectiveFleet.map((unit) => {
          const rec = dispatchByFleet.get(unit.id)
          const unitPkgs = rec?.packages ?? []
          unitPkgs.forEach((p) => {
            if (!seenPkgIds.has(p.id)) {
              seenPkgIds.add(p.id)
              dispatchedPkgs.push(p)
            }
          })
          return buildAssignmentForFleet(unit, unitPkgs, rec?.dispatchedAt)
        })

        if (dispatchedPkgs.length > 0) {
          skipNextAutoAllocRef.current = true
          setPackages(dispatchedPkgs)
          setSummary(summarizeAssignments(restoredAssignments, []))
        }
      }
    }

    void bootstrapHub()

    const unsubscribe = subscribeHubEvents(
      (evt: HubEvent) => {
        if (!mounted) return
        if (evt.type === "connected") {
          setHubSyncStatus("connected")
          return
        }
        if (evt.type === "package_status_updated" && evt.packageId && evt.status) {
          const nextPkgStatus = evt.status as ManifestPackage["deliveryStatus"]
          const nextDeliveredAt = evt.deliveredAt

          setPackages((prev) =>
            prev.map((p) =>
              p.id === evt.packageId || p.trackingNo === evt.trackingNo
                ? {
                    ...p,
                    deliveryStatus: nextPkgStatus,
                    deliveredAt:
                      nextPkgStatus === "delivered"
                        ? nextDeliveredAt || p.deliveredAt
                        : undefined,
                  }
                : p,
            ),
          )

          setSummary((prev) => {
            const nextAssignments = prev.assignments.map((a) => ({
              ...a,
              packages: a.packages.map((p) =>
                p.id === evt.packageId || p.trackingNo === evt.trackingNo
                  ? {
                      ...p,
                      deliveryStatus: nextPkgStatus,
                      deliveredAt:
                        nextPkgStatus === "delivered"
                          ? nextDeliveredAt || p.deliveredAt
                          : undefined,
                    }
                  : p,
              ),
            }))
            return summarizeAssignments(nextAssignments, prev.unassigned)
          })

          const statusText =
            nextPkgStatus === "delivered"
              ? "Terkirim"
              : nextPkgStatus === "in_transit"
                ? "Sedang Diantar"
                : nextPkgStatus === "failed"
                  ? "Jadwal Ulang"
                  : "Menunggu"
          showToast(
            `Update Mobile (${evt.fleetCode || "Kurir"}): ${evt.trackingNo || evt.packageId} · ${statusText}`,
          )
        }
      },
      (connected) => {
        if (mounted) {
          setHubSyncStatus(connected ? "connected" : "offline")
        }
      },
    )

    return () => {
      mounted = false
      unsubscribe()
    }
  }, [])

  const formatNowLabel = () => {
    const time = new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date())
    return `Hari ini, ${time}`
  }

  const handleLoginSuccess = (account: AdminAccount, remember: boolean) => {
    const nowLabel = formatNowLabel()
    setCurrentUserId(account.id)
    setActivePage("overview")
    try {
      if (remember) {
        localStorage.setItem("pardalani_admin_session_id", account.id)
      } else {
        localStorage.removeItem("pardalani_admin_session_id")
      }
    } catch {}

    setAccounts((prev) =>
      prev.map((a) =>
        a.id === account.id ? { ...a, lastLoginAt: nowLabel } : a,
      ),
    )
    setLoginHistory((prev) => [
      {
        id: `log_${Date.now()}`,
        accountEmail: account.email,
        accountName: account.name,
        device: "Browser Web · Desktop",
        location: `${account.hubName}, Toba`,
        time: nowLabel,
        status: "active",
      },
      ...prev.map((item) =>
        item.status === "active"
          ? { ...item, status: "success" as const }
          : item,
      ),
    ])
    showToast(`Selamat datang, ${account.name}`)
  }

  const handleRecordFailedAttempt = (email: string) => {
    setLoginHistory((prev) => [
      {
        id: `log_fail_${Date.now()}`,
        accountEmail: email,
        accountName: "Percobaan Gagal",
        device: "Browser Web · Desktop",
        location: "Toba, Sumatera Utara",
        time: formatNowLabel(),
        status: "blocked",
      },
      ...prev,
    ])
  }

  const handleLogout = () => {
    setProfileMenuOpen(false)
    setCurrentUserId(null)
    try {
      localStorage.removeItem("pardalani_admin_session_id")
    } catch {}
    showToast("Anda telah keluar dari dashboard")
  }

  const handleUpdateProfile = (updated: Partial<AdminAccount>) => {
    if (!currentUser) return
    setAccounts((prev) =>
      prev.map((a) => (a.id === currentUser.id ? { ...a, ...updated } : a)),
    )
    if ("avatarUrl" in updated && Object.keys(updated).length === 1) {
      showToast(
        updated.avatarUrl
          ? "Foto profil berhasil diperbarui"
          : "Foto profil dihapus",
      )
    } else {
      showToast("Pengaturan akun berhasil disimpan")
    }
  }

  const handleChangePassword = (currentPwd: string, nextPwd: string) => {
    if (!currentUser || currentUser.password !== currentPwd) return false
    setAccounts((prev) =>
      prev.map((a) =>
        a.id === currentUser.id ? { ...a, password: nextPwd } : a,
      ),
    )
    showToast("Kata sandi berhasil diperbarui")
    return true
  }

  const handleAddAdminAccount = (newAcc: AdminAccount) => {
    setAccounts((prev) => [newAcc, ...prev])
    showToast(`Akun admin "${newAcc.name}" berhasil dibuat`)
  }

  const handleToggleAdminActive = (accountId: string) => {
    setAccounts((prev) =>
      prev.map((a) => (a.id === accountId ? { ...a, active: !a.active } : a)),
    )
    showToast("Status akses akun admin diperbarui")
  }

  const handleResetAdminPassword = (accountId: string) => {
    const target = accounts.find((a) => a.id === accountId)
    if (!target) return
    setAccounts((prev) =>
      prev.map((a) =>
        a.id === accountId ? { ...a, password: "pardalani123" } : a,
      ),
    )
    showToast(`Sandi ${target.name} direset ke "pardalani123"`)
  }

  const handleRevokeOtherSessions = () => {
    setLoginHistory((prev) =>
      prev.map((entry, idx) =>
        idx === 0 && entry.status === "active"
          ? entry
          : entry.status === "active"
            ? { ...entry, status: "success" as const }
            : entry,
      ),
    )
    showToast("Seluruh sesi perangkat lain berhasil diputus")
  }

  const handleChangeScenario = (next: PackageScenario) => {
    setScenario(next)
    setFleet((prev) =>
      prev.map((u) => (u.status === "dispatched" ? { ...u, status: "ready" } : u)),
    )
    setPackages(generateManifestScenario(next))
    setSelectedFleetOnMap(null)
    showToast(`Manifest ${next} paket dimuat dan dialokasikan otomatis`)
  }

  const handleManualReallocate = async () => {
    setIsAllocating(true)
    const nextSummary = await runFleetAllocation(packages, fleet)
    window.setTimeout(() => {
      setSummary(nextSummary)
      setIsAllocating(false)
      showToast("Alokasi armada dan urutan rute diperbarui")
    }, 240)
  }

  const handleImportPackages = (imported: ManifestPackage[]) => {
    setPackages(imported)
    showToast(`${imported.length} paket dari CSV berhasil dimuat`)
  }

  const handleAddManualPackage = (pkg: ManifestPackage) => {
    setPackages((prev) => [pkg, ...prev])
    showToast(`Paket ${pkg.trackingNo} ditambahkan ke manifest`)
  }

  const handleMovePackage = (pkgId: string, targetFleetId: string) => {
    let affectedDispatched: FleetAssignment[] = []
    setSummary((prev) => {
      let movedPkg: ManifestPackage | undefined
      let sourceFleetId = ""
      const cleaned = prev.assignments.map((a) => {
        const found = a.packages.find((p) => p.id === pkgId)
        if (found) {
          movedPkg = found
          sourceFleetId = a.fleetId
        }
        return {
          ...a,
          packages: a.packages.filter((p) => p.id !== pkgId),
        }
      })
      if (!movedPkg) return prev
      const targetUnit = fleet.find((f) => f.id === targetFleetId)
      if (!targetUnit) return prev

      const updatedAssignments = cleaned.map((a) => {
        const unit = fleet.find((f) => f.id === a.fleetId)!
        const nextPkgs =
          a.fleetId === targetFleetId ? [...a.packages, movedPkg!] : a.packages
        return buildAssignmentForFleet(unit, nextPkgs, a.dispatchedAt)
      })

      affectedDispatched = updatedAssignments.filter((a) => {
        const unit = fleet.find((f) => f.id === a.fleetId)
        return (
          unit?.status === "dispatched" &&
          (a.fleetId === sourceFleetId || a.fleetId === targetFleetId)
        )
      })

      return summarizeAssignments(updatedAssignments, prev.unassigned)
    })

    if (affectedDispatched.length > 0) {
      void sendDispatchToHub(affectedDispatched, fleet)
    }
    showToast("Paket dipindahkan dan rute armada dihitung ulang")
  }

  const handleDispatchFleet = (fleetId: string) => {
    const unit = fleet.find((f) => f.id === fleetId)
    if (!unit) return
    const nowTime = new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date())

    const nextFleet = fleet.map((f) =>
      f.id === fleetId ? { ...f, status: "dispatched" as const } : f,
    )
    setFleet(nextFleet)

    const targetAssignment = summary.assignments.find(
      (a) => a.fleetId === fleetId,
    )
    const updatedTarget = targetAssignment
      ? { ...targetAssignment, dispatchedAt: nowTime }
      : undefined

    if (updatedTarget) {
      setSummary((prev) =>
        summarizeAssignments(
          prev.assignments.map((a) =>
            a.fleetId === fleetId ? updatedTarget : a,
          ),
          prev.unassigned,
        ),
      )
      void sendDispatchToHub([updatedTarget], nextFleet).then((synced) => {
        if (synced) {
          setHubSyncStatus("connected")
          showToast(
            `Rute & ${updatedTarget.packages.length} paket terkirim ke HP ${unit.courierName} (${unit.code})`,
          )
        } else {
          showToast(
            `Tugas ${unit.courierName} disimpan lokal (server backend belum aktif)`,
          )
        }
      })
    } else {
      showToast(`Rute & tugas berhasil dikirim ke HP ${unit.courierName}`)
    }
  }

  const handleDispatchAll = () => {
    const nowTime = new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date())

    const usedAssignments = summary.assignments
      .filter((a) => a.packages.length > 0)
      .map((a) => ({ ...a, dispatchedAt: nowTime }))
    const usedIds = new Set(usedAssignments.map((a) => a.fleetId))

    const nextFleet = fleet.map((f) =>
      usedIds.has(f.id) && f.status !== "rest"
        ? { ...f, status: "dispatched" as const }
        : f,
    )
    setFleet(nextFleet)
    setSummary((prev) =>
      summarizeAssignments(
        prev.assignments.map((a) =>
          usedIds.has(a.fleetId) ? { ...a, dispatchedAt: nowTime } : a,
        ),
        prev.unassigned,
      ),
    )

    void sendDispatchToHub(usedAssignments, nextFleet).then((synced) => {
      if (synced) {
        setHubSyncStatus("connected")
        showToast(
          `Tugas dikirim & disinkronkan ke ${usedIds.size} HP kurir aktif`,
        )
      } else {
        showToast(
          `Tugas ${usedIds.size} kurir disimpan lokal (server backend belum aktif)`,
        )
      }
    })
  }

  const handleToggleRest = (fleetId: string) => {
    const target = fleet.find((f) => f.id === fleetId)
    const nextStatus = target?.status === "rest" ? "ready" : "rest"
    setFleet((prev) =>
      prev.map((f) =>
        f.id === fleetId ? { ...f, status: nextStatus } : f,
      ),
    )
    void updateFleetStatusOnHub(fleetId, nextStatus)
    showToast("Status armada diperbarui · alokasi disesuaikan otomatis")
  }

  const handleAddFleetUnit = (unit: FleetUnit) => {
    setFleet((prev) => [...prev, unit])
    void addFleetUnitToHub(unit)
    showToast(`Armada ${unit.code} (${unit.courierName}) ditambahkan`)
  }

  const handleToggleDocument = (docId: string) => {
    const nextDocs = documents.map((d) =>
      d.id === docId ? { ...d, active: !d.active } : d,
    )
    setDocuments(nextDocs)
    void syncSopsToHub(nextDocs)
    showToast("Status dokumen panduan diperbarui & disinkron ke Mobile")
  }

  const handleUploadDocument = (doc: SopDocument) => {
    setDocuments((prev) => [doc, ...prev])
    void addSopToHub(doc)
    showToast(`Dokumen "${doc.title}" ditambahkan & diterbitkan ke Mobile`)
  }

  const openFleetFromAnywhere = (fleetId: string) => {
    setInspectedFleetId(fleetId)
    setActivePage("dispatch")
  }

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem(
          "pardalani_admin_sidebar",
          next ? "collapsed" : "expanded",
        )
      } catch {}
      return next
    })
  }

  const openAccountSection = (tab: AccountTab) => {
    setAccountTab(tab)
    setActivePage("account")
    setProfileMenuOpen(false)
  }

  // Render Login Page when not authenticated
  if (!currentUser) {
    return (
      <>
        <LoginPage
          theme={theme}
          onToggleTheme={() =>
            setTheme((prev) => (prev === "dark" ? "light" : "dark"))
          }
          accounts={accounts}
          onLoginSuccess={handleLoginSuccess}
          onRecordFailedAttempt={handleRecordFailedAttempt}
        />
        {toast && (
          <div className="admin-toast" role="status" aria-live="polite">
            <AdminIcon name="check" size={15} />
            <span>{toast}</span>
          </div>
        )}
      </>
    )
  }

  const currentMeta = PAGE_META[activePage]
  const activeFleetUnits = fleet.filter((f) => f.status !== "rest")
  const activeFleetCount = activeFleetUnits.length
  const dispatchedFleetCount = activeFleetUnits.filter(
    (f) => f.status === "dispatched",
  ).length
  const activeDocCount = documents.filter((d) => d.active).length

  const assignmentMap = new Map(summary.assignments.map((a) => [a.fleetId, a]))
  const activeAssignments = activeFleetUnits
    .map((f) => assignmentMap.get(f.id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a))

  const overloadedCount = activeAssignments.filter(
    (a) => !a.isWithinLimit || a.capacityPct > 100 || a.hoursPct > 100,
  ).length
  const tightCount = activeAssignments.filter(
    (a) =>
      a.isWithinLimit &&
      a.capacityPct <= 100 &&
      a.hoursPct <= 100 &&
      (a.capacityPct >= 80 || a.hoursPct >= 80),
  ).length
  const unassignedCount = summary.unassigned.length

  const liveFleetStatus: { tone: "ok" | "warn" | "danger"; label: string } =
    activeFleetCount === 0
      ? { tone: "danger", label: "Tidak Ada Armada Aktif" }
      : overloadedCount > 0 && unassignedCount > 0
        ? {
            tone: "danger",
            label: `${overloadedCount} Melebihi · ${unassignedCount} Tertunda`,
          }
        : overloadedCount > 0
          ? {
              tone: "danger",
              label: `${overloadedCount} Armada Melebihi Batas`,
            }
          : unassignedCount > 0
            ? {
                tone: "danger",
                label: `${unassignedCount} Paket Belum Terbagi`,
              }
            : tightCount > 0
              ? {
                  tone: "warn",
                  label: `${tightCount} Armada Mepet · ${activeFleetCount} Aktif`,
                }
              : dispatchedFleetCount === activeFleetCount
                ? {
                    tone: "ok",
                    label: `${dispatchedFleetCount} Armada di Jalan`,
                  }
                : dispatchedFleetCount > 0
                  ? {
                      tone: "ok",
                      label: `${dispatchedFleetCount}/${activeFleetCount} Armada di Jalan`,
                    }
                  : {
                      tone: "ok",
                      label: `${activeFleetCount} Armada Siap · Muatan Aman`,
                    }

  const userInitials = currentUser.name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("")

  return (
    <div className="admin-shell" data-theme={theme}>
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        theme={theme}
        onToggleTheme={() =>
          setTheme((prev) => (prev === "dark" ? "light" : "dark"))
        }
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        packageCount={summary.totalPackages}
        activeFleetCount={activeFleetCount}
        docCount={activeDocCount}
      />

      <div className="admin-main">
        <header className="admin-topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="topbar-sidebar-btn mobile-only"
              aria-label="Buka menu navigasi"
              onClick={() => setMobileMenuOpen(true)}
            >
              <AdminIcon name="panelLeft" size={17} />
            </button>
            <div className="topbar-title-group">
              <h1>{currentMeta.title}</h1>
              <p>{currentMeta.subtitle}</p>
            </div>
          </div>

          <div className="topbar-right">
            <div className="status-menu-wrap" ref={statusMenuRef}>
              <button
                type="button"
                className={`status-pill-inline interactive ${statusMenuOpen ? "open" : ""}`}
                aria-expanded={statusMenuOpen}
                aria-label="Lihat ringkasan status armada secara langsung"
                onClick={() => {
                  setProfileMenuOpen(false)
                  setStatusMenuOpen((prev) => !prev)
                }}
              >
                <span className={`status-dot live-pulse ${liveFleetStatus.tone}`} />
                <span>{liveFleetStatus.label}</span>
                <span className={`status-pill-chevron ${statusMenuOpen ? "open" : ""}`}>
                  <AdminIcon name="chevron" size={13} />
                </span>
              </button>

              {statusMenuOpen && (
                <div className="status-popover" role="dialog" aria-label="Status armada langsung">
                  <div className="status-popover-head">
                    <div>
                      <strong>Kondisi Armada Saat Ini</strong>
                      <span>
                        {summary.totalPackages} paket · {summary.totalWeightKg} kg ·{" "}
                        {summary.totalDistanceKm} km
                      </span>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          marginTop: "6px",
                          fontSize: "11px",
                          fontWeight: 600,
                          color:
                            hubSyncStatus === "connected"
                              ? "var(--ok, #16a34a)"
                              : "var(--muted)",
                        }}
                      >
                        <span
                          className={`status-dot ${
                            hubSyncStatus === "connected" ? "ok" : "warn"
                          }`}
                        />
                        {hubSyncStatus === "connected"
                          ? `Mobile Sync Aktif${
                              hubStorageInfo.mongo === "connected"
                                ? " · MongoDB"
                                : ""
                            }${
                              hubStorageInfo.redis === "connected"
                                ? " + Redis"
                                : ""
                            }`
                          : "Mode Lokal · Backend :8080 Offline"}
                      </span>
                    </div>
                  </div>

                  {unassignedCount > 0 && (
                    <div className="status-popover-alert">
                      {unassignedCount} paket belum mendapat armada dan perlu penyesuaian.
                    </div>
                  )}

                  <div className="status-popover-list">
                    {fleet.map((unit) => {
                      const asg = assignmentMap.get(unit.id)
                      const isRest = unit.status === "rest"
                      const isOver = Boolean(
                        !isRest &&
                          asg &&
                          (!asg.isWithinLimit ||
                            asg.capacityPct > 100 ||
                            asg.hoursPct > 100),
                      )
                      const isTight = Boolean(
                        !isRest &&
                          !isOver &&
                          asg &&
                          (asg.capacityPct >= 80 || asg.hoursPct >= 80),
                      )
                      const rowTone = isRest
                        ? "muted"
                        : isOver
                          ? "danger"
                          : isTight
                            ? "warn"
                            : "ok"
                      const rowLabel = isRest
                        ? "Istirahat"
                        : isOver
                          ? "Melebihi"
                          : isTight
                            ? "Mepet"
                            : unit.status === "dispatched"
                              ? "Di Jalan"
                              : "Aman"

                      return (
                        <button
                          key={unit.id}
                          type="button"
                          className="status-popover-row"
                          onClick={() => {
                            setStatusMenuOpen(false)
                            setInspectedFleetId(unit.id)
                            setActivePage("dispatch")
                          }}
                        >
                          <div className="status-popover-row-main">
                            <strong>
                              {unit.code} · {unit.courierName}
                            </strong>
                            <span>
                              {isRest
                                ? `${unit.vehicleLabel} · tidak aktif`
                                : `${asg?.packages.length || 0} pkt · ${asg?.totalWeightKg || 0}/${unit.maxWeightKg} kg · ${asg?.totalWorkHours || 0}/${unit.maxWorkHours} jam`}
                            </span>
                          </div>
                          <span className={`status-row-text ${rowTone}`}>
                            {rowLabel}
                          </span>
                        </button>
                      )
                    })}
                  </div>

                  <div className="status-popover-foot">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setStatusMenuOpen(false)
                        setActivePage("dispatch")
                      }}
                    >
                      Pembagian Tugas
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setStatusMenuOpen(false)
                        setActivePage("fleet")
                      }}
                    >
                      Atur Armada
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Top-Right Profile Icon & Glass Popover Menu */}
            <div className="profile-menu-wrap" ref={profileMenuRef}>
              <button
                type="button"
                className={`topbar-profile-btn ${profileMenuOpen ? "open" : ""}`}
                aria-label="Menu profil dan pengaturan akun"
                aria-expanded={profileMenuOpen}
                onClick={() => {
                  setStatusMenuOpen(false)
                  setProfileMenuOpen((prev) => !prev)
                }}
              >
                <span className="profile-avatar-circle">
                  {currentUser.avatarUrl ? (
                    <img
                      src={currentUser.avatarUrl}
                      alt={currentUser.name}
                      className="avatar-photo-img"
                    />
                  ) : (
                    userInitials
                  )}
                </span>
              </button>

              {profileMenuOpen && (
                <div className="profile-dropdown" role="menu">
                  <div className="profile-dropdown-head">
                    <span className="profile-avatar-circle sm">
                      {currentUser.avatarUrl ? (
                        <img
                          src={currentUser.avatarUrl}
                          alt={currentUser.name}
                          className="avatar-photo-img"
                        />
                      ) : (
                        userInitials
                      )}
                    </span>
                    <div className="profile-dropdown-meta">
                      <strong>{currentUser.name}</strong>
                      <span>
                        {currentUser.role} · {currentUser.email}
                      </span>
                    </div>
                  </div>

                  <div className="profile-dropdown-divider" />

                  <button
                    type="button"
                    role="menuitem"
                    className="profile-dropdown-item"
                    onClick={() => openAccountSection("profile")}
                  >
                    <AdminIcon name="user" size={15} />
                    <span>Pengaturan Akun</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="profile-dropdown-item"
                    onClick={() => openAccountSection("access")}
                  >
                    <AdminIcon name="shield" size={15} />
                    <span>Manajemen Login</span>
                  </button>

                  <div className="profile-dropdown-divider" />

                  <button
                    type="button"
                    role="menuitem"
                    className="profile-dropdown-item danger"
                    onClick={handleLogout}
                  >
                    <AdminIcon name="logout" size={15} />
                    <span>Keluar</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="admin-content">
          {activePage === "overview" && (
            <OverviewPage
              theme={theme}
              scenario={scenario}
              onChangeScenario={handleChangeScenario}
              fleet={fleet}
              summary={summary}
              selectedFleetId={selectedFleetOnMap}
              onSelectFleet={setSelectedFleetOnMap}
              onOpenFleetDetail={openFleetFromAnywhere}
              onDispatchFleet={handleDispatchFleet}
              onNavigate={setActivePage}
            />
          )}

          {activePage === "dispatch" && (
            <DispatchPage
              theme={theme}
              scenario={scenario}
              onChangeScenario={handleChangeScenario}
              fleet={fleet}
              summary={summary}
              isAllocating={isAllocating}
              onRunAllocation={handleManualReallocate}
              onImportPackages={handleImportPackages}
              onAddManualPackage={handleAddManualPackage}
              onMovePackage={handleMovePackage}
              onDispatchFleet={handleDispatchFleet}
              onDispatchAll={handleDispatchAll}
              inspectedFleetId={inspectedFleetId}
              onInspectFleet={setInspectedFleetId}
            />
          )}

          {activePage === "fleet" && (
            <FleetPage
              fleet={fleet}
              summary={summary}
              onToggleRest={handleToggleRest}
              onAddFleetUnit={handleAddFleetUnit}
              onOpenFleetDetail={openFleetFromAnywhere}
            />
          )}

          {activePage === "knowledge" && (
            <KnowledgePage
              documents={documents}
              onToggleDocument={handleToggleDocument}
              onUploadDocument={handleUploadDocument}
            />
          )}

          {activePage === "account" && (
            <AccountPage
              activeTab={accountTab}
              onChangeTab={setAccountTab}
              currentUser={currentUser}
              accounts={accounts}
              loginHistory={loginHistory}
              theme={theme}
              onToggleTheme={() =>
                setTheme((prev) => (prev === "dark" ? "light" : "dark"))
              }
              onUpdateProfile={handleUpdateProfile}
              onChangePassword={handleChangePassword}
              onAddAdminAccount={handleAddAdminAccount}
              onToggleAdminActive={handleToggleAdminActive}
              onResetAdminPassword={handleResetAdminPassword}
              onRevokeOtherSessions={handleRevokeOtherSessions}
              onLogout={handleLogout}
            />
          )}
        </main>
      </div>

      {toast && (
        <div className="admin-toast" role="status" aria-live="polite">
          <AdminIcon name="check" size={15} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  )
}
