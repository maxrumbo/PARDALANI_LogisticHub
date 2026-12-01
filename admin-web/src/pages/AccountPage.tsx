import { useEffect, useRef, useState } from "react"
import { AdminIcon } from "../components/Icons"
import TablePagination from "../components/TablePagination"
import type {
  AccountTab,
  AdminAccount,
  AdminRole,
  LoginActivity,
  ThemeMode,
} from "../types/logistics"

function getInitials(fullName: string): string {
  return fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("")
}

function cropImageToSquareDataUrl(file: File, size = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error("Format gambar tidak dapat dibaca."))
      img.onload = () => {
        const canvas = document.createElement("canvas")
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext("2d")
        if (!ctx) {
          resolve(String(reader.result || ""))
          return
        }
        const side = Math.min(img.width, img.height)
        const sx = (img.width - side) / 2
        const sy = (img.height - side) / 2
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size)
        resolve(canvas.toDataURL("image/jpeg", 0.88))
      }
      img.src = String(reader.result || "")
    }
    reader.readAsDataURL(file)
  })
}

interface AccountPageProps {
  activeTab: AccountTab
  onChangeTab: (tab: AccountTab) => void
  currentUser: AdminAccount
  accounts: AdminAccount[]
  loginHistory: LoginActivity[]
  theme: ThemeMode
  onToggleTheme: () => void
  onUpdateProfile: (updated: Partial<AdminAccount>) => void
  onChangePassword: (currentPwd: string, nextPwd: string) => boolean
  onAddAdminAccount: (account: AdminAccount) => void
  onToggleAdminActive: (accountId: string) => void
  onResetAdminPassword: (accountId: string) => void
  onRevokeOtherSessions: () => void
  onLogout: () => void
}

export default function AccountPage({
  activeTab,
  onChangeTab,
  currentUser,
  accounts,
  loginHistory,
  theme,
  onToggleTheme,
  onUpdateProfile,
  onChangePassword,
  onAddAdminAccount,
  onToggleAdminActive,
  onResetAdminPassword,
  onRevokeOtherSessions,
  onLogout,
}: AccountPageProps) {
  // Profile edit state
  const photoInputRef = useRef<HTMLInputElement>(null)
  const [photoError, setPhotoError] = useState("")
  const [name, setName] = useState(currentUser.name)
  const [email, setEmail] = useState(currentUser.email)
  const [phone, setPhone] = useState(currentUser.phone)
  const [hubName, setHubName] = useState(currentUser.hubName)

  // Password change state
  const [currentPwd, setCurrentPwd] = useState("")
  const [nextPwd, setNextPwd] = useState("")
  const [confirmPwd, setConfirmPwd] = useState("")
  const [pwdError, setPwdError] = useState("")

  // Add admin modal state
  const [showAddAdmin, setShowAddAdmin] = useState(false)
  const [newName, setNewName] = useState("")
  const [newEmail, setNewEmail] = useState("")
  const [newPhone, setNewPhone] = useState("")
  const [newRole, setNewRole] = useState<AdminRole>("Admin Gudang")
  const [newPassword, setNewPassword] = useState("")

  // Pagination (max 10 rows per table)
  const PAGE_SIZE = 10
  const [accountsPage, setAccountsPage] = useState(1)
  const [logsPage, setLogsPage] = useState(1)

  useEffect(() => {
    setName(currentUser.name)
    setEmail(currentUser.email)
    setPhone(currentUser.phone)
    setHubName(currentUser.hubName)
  }, [currentUser])

  const initials = getInitials(currentUser.name)

  const handlePhotoFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    setPhotoError("")

    if (!file.type.startsWith("image/")) {
      setPhotoError("Pilih file gambar berformat JPG, PNG, atau WebP.")
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError("Ukuran foto maksimal 5 MB.")
      return
    }
    try {
      const dataUrl = await cropImageToSquareDataUrl(file, 256)
      onUpdateProfile({ avatarUrl: dataUrl })
    } catch {
      setPhotoError("Foto tidak dapat diproses. Coba file gambar lainnya.")
    }
  }

  const handleRemovePhoto = () => {
    setPhotoError("")
    onUpdateProfile({ avatarUrl: undefined })
  }

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !email.trim()) return
    onUpdateProfile({
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      hubName: hubName.trim() || "Hub Laguboti",
    })
  }

  const handleSavePassword = (e: React.FormEvent) => {
    e.preventDefault()
    setPwdError("")
    if (nextPwd.length < 6) {
      setPwdError("Kata sandi baru minimal 6 karakter.")
      return
    }
    if (nextPwd !== confirmPwd) {
      setPwdError("Konfirmasi kata sandi belum cocok.")
      return
    }
    const ok = onChangePassword(currentPwd, nextPwd)
    if (!ok) {
      setPwdError("Kata sandi saat ini tidak sesuai.")
      return
    }
    setCurrentPwd("")
    setNextPwd("")
    setConfirmPwd("")
  }

  const handleCreateAdmin = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newName.trim() || !newEmail.trim() || !newPassword.trim()) return
    const created: AdminAccount = {
      id: `adm_${Date.now()}`,
      name: newName.trim(),
      email: newEmail.trim().toLowerCase(),
      phone: newPhone.trim() || "081264019999",
      role: newRole,
      hubName: currentUser.hubName,
      password: newPassword.trim(),
      active: true,
      twoFactorEnabled: false,
      notifyNewLogin: true,
      lastLoginAt: "Belum pernah masuk",
    }
    onAddAdminAccount(created)
    setNewName("")
    setNewEmail("")
    setNewPhone("")
    setNewPassword("")
    setShowAddAdmin(false)
  }

  const accountsTotalPages = Math.max(1, Math.ceil(accounts.length / PAGE_SIZE))
  const safeAccountsPage = Math.min(accountsPage, accountsTotalPages)
  const paginatedAccounts = accounts.slice(
    (safeAccountsPage - 1) * PAGE_SIZE,
    safeAccountsPage * PAGE_SIZE,
  )

  const logsTotalPages = Math.max(1, Math.ceil(loginHistory.length / PAGE_SIZE))
  const safeLogsPage = Math.min(logsPage, logsTotalPages)
  const paginatedLogs = loginHistory.slice(
    (safeLogsPage - 1) * PAGE_SIZE,
    safeLogsPage * PAGE_SIZE,
  )

  return (
    <>
      {/* Top Modular Tab Switcher */}
      <section className="card">
        <div className="dispatch-toolbar">
          <div className="pill-group" role="tablist" aria-label="Menu Akun dan Akses">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "profile"}
              className={`pill-tab ${activeTab === "profile" ? "active" : ""}`}
              onClick={() => onChangeTab("profile")}
            >
              Pengaturan Akun
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "access"}
              className={`pill-tab ${activeTab === "access" ? "active" : ""}`}
              onClick={() => onChangeTab("access")}
            >
              Manajemen Login ({accounts.length})
            </button>
          </div>

          <div className="dispatch-toolbar-actions">
            {activeTab === "access" && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setShowAddAdmin(true)}
              >
                <AdminIcon name="plus" size={15} />
                <span>Tambah Akun Admin</span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onLogout}
            >
              <AdminIcon name="logout" size={15} />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </section>

      {activeTab === "profile" ? (
        <section className="account-grid">
          {/* Left: Profile Information */}
          <form className="card" onSubmit={handleSaveProfile}>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              hidden
              onChange={handlePhotoFileChange}
            />

            <div className="account-profile-hero">
              <button
                type="button"
                className="account-avatar-upload-btn"
                title="Klik untuk ganti foto profil"
                aria-label="Ganti foto profil"
                onClick={() => photoInputRef.current?.click()}
              >
                <span className="account-avatar-lg">
                  {currentUser.avatarUrl ? (
                    <img
                      src={currentUser.avatarUrl}
                      alt={currentUser.name}
                      className="avatar-photo-img"
                    />
                  ) : (
                    initials
                  )}
                </span>
                <span className="account-avatar-overlay" aria-hidden="true">
                  <AdminIcon name="camera" size={16} />
                </span>
                <span className="account-avatar-badge" aria-hidden="true">
                  <AdminIcon name="camera" size={11} />
                </span>
              </button>

              <div className="account-hero-info">
                <h2 className="card-title">{currentUser.name}</h2>
                <p className="card-subtitle">
                  {currentUser.role} · {currentUser.hubName}
                </p>
                <div className="account-photo-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => photoInputRef.current?.click()}
                  >
                    <AdminIcon name="camera" size={13} />
                    <span>
                      {currentUser.avatarUrl ? "Ganti Foto" : "Unggah Foto"}
                    </span>
                  </button>
                  {currentUser.avatarUrl && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={handleRemovePhoto}
                    >
                      <AdminIcon name="trash" size={13} />
                      <span>Hapus</span>
                    </button>
                  )}
                  <span className="account-photo-hint">
                    JPG, PNG, WebP · maks. 5 MB
                  </span>
                </div>
              </div>
            </div>

            {photoError && (
              <div className="login-error-box" style={{ marginTop: "12px" }}>
                <AdminIcon name="warning" size={14} />
                <span>{photoError}</span>
              </div>
            )}

            <div className="form-grid" style={{ marginTop: "16px" }}>
              <div className="form-field">
                <label htmlFor="acc-name">Nama Lengkap</label>
                <input
                  id="acc-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="form-row-2">
                <div className="form-field">
                  <label htmlFor="acc-email">Email</label>
                  <input
                    id="acc-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="acc-phone">No. Telepon</label>
                  <input
                    id="acc-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-row-2">
                <div className="form-field">
                  <label htmlFor="acc-role">Peran</label>
                  <input id="acc-role" value={currentUser.role} disabled />
                </div>
                <div className="form-field">
                  <label htmlFor="acc-hub">Lokasi Depot</label>
                  <input
                    id="acc-hub"
                    value={hubName}
                    onChange={(e) => setHubName(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "6px" }}>
                <button type="submit" className="btn btn-primary">
                  Simpan Profil
                </button>
              </div>
            </div>
          </form>

          {/* Right: Security & Preferences */}
          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            <form className="card" onSubmit={handleSavePassword}>
              <div className="card-header">
                <div>
                  <h2 className="card-title">Ubah Kata Sandi</h2>
                  <p className="card-subtitle">
                    Gunakan minimal 6 karakter agar akun depot tetap aman.
                  </p>
                </div>
              </div>

              {pwdError && (
                <div className="login-error-box" style={{ marginBottom: "12px" }}>
                  <span className="status-dot danger" />
                  <span>{pwdError}</span>
                </div>
              )}

              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="pwd-current">Kata Sandi Saat Ini</label>
                  <input
                    id="pwd-current"
                    type="password"
                    required
                    value={currentPwd}
                    onChange={(e) => setCurrentPwd(e.target.value)}
                    placeholder="Masukkan sandi saat ini"
                  />
                </div>
                <div className="form-row-2">
                  <div className="form-field">
                    <label htmlFor="pwd-new">Sandi Baru</label>
                    <input
                      id="pwd-new"
                      type="password"
                      required
                      value={nextPwd}
                      onChange={(e) => setNextPwd(e.target.value)}
                      placeholder="Minimal 6 karakter"
                    />
                  </div>
                  <div className="form-field">
                    <label htmlFor="pwd-confirm">Konfirmasi Sandi</label>
                    <input
                      id="pwd-confirm"
                      type="password"
                      required
                      value={confirmPwd}
                      onChange={(e) => setConfirmPwd(e.target.value)}
                      placeholder="Ulangi sandi baru"
                    />
                  </div>
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "4px" }}>
                  <button type="submit" className="btn btn-secondary">
                    <AdminIcon name="key" size={14} />
                    <span>Perbarui Sandi</span>
                  </button>
                </div>
              </div>
            </form>

            <div className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">Preferensi Keamanan & Tampilan</h2>
                </div>
              </div>

              <div className="pref-switch-list">
                <div className="pref-switch-row">
                  <div>
                    <strong>Verifikasi 2 Langkah</strong>
                    <span>Minta konfirmasi tambahan saat masuk dari perangkat baru</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={currentUser.twoFactorEnabled}
                    className={`switch-pill ${currentUser.twoFactorEnabled ? "on" : ""}`}
                    onClick={() =>
                      onUpdateProfile({
                        twoFactorEnabled: !currentUser.twoFactorEnabled,
                      })
                    }
                  >
                    <span className="switch-knob" />
                  </button>
                </div>

                <div className="pref-switch-row">
                  <div>
                    <strong>Notifikasi Login Baru</strong>
                    <span>Catat dan peringatkan percobaan masuk mencurigakan</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={currentUser.notifyNewLogin}
                    className={`switch-pill ${currentUser.notifyNewLogin ? "on" : ""}`}
                    onClick={() =>
                      onUpdateProfile({
                        notifyNewLogin: !currentUser.notifyNewLogin,
                      })
                    }
                  >
                    <span className="switch-knob" />
                  </button>
                </div>

                <div className="pref-switch-row">
                  <div>
                    <strong>Tema Tampilan</strong>
                    <span>
                      Saat ini: {theme === "dark" ? "Mode Gelap" : "Mode Terang"}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={onToggleTheme}
                  >
                    <AdminIcon name={theme === "dark" ? "sun" : "moon"} size={14} />
                    <span>{theme === "dark" ? "Terang" : "Gelap"}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <>
          {/* Table 1: Admin Accounts Management (Paginated max 10) */}
          <section className="card" style={{ padding: "14px 16px 10px" }}>
            <div className="card-header" style={{ padding: "2px 4px" }}>
              <div>
                <h2 className="card-title">Daftar Akun Pengelola Depot</h2>
                <p className="card-subtitle">
                  Atur hak akses masuk, nonaktifkan akun, atau reset sandi operator.
                </p>
              </div>
            </div>

            <div className="clean-table-wrap">
              <table className="clean-table">
                <thead>
                  <tr>
                    <th>Nama & Email</th>
                    <th>Peran</th>
                    <th>Login Terakhir</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedAccounts.map((acc) => {
                    const isSelf = acc.id === currentUser.id
                    return (
                      <tr key={acc.id} style={{ opacity: acc.active ? 1 : 0.52 }}>
                        <td>
                          <div className="account-row-user">
                            <span className="account-avatar-xs">
                              {acc.avatarUrl ? (
                                <img
                                  src={acc.avatarUrl}
                                  alt={acc.name}
                                  className="avatar-photo-img"
                                />
                              ) : (
                                getInitials(acc.name)
                              )}
                            </span>
                            <div>
                              <strong style={{ display: "block" }}>
                                {acc.name}{" "}
                                {isSelf && (
                                  <span
                                    className="tag"
                                    style={{
                                      marginLeft: "6px",
                                      fontSize: "10px",
                                    }}
                                  >
                                    Anda
                                  </span>
                                )}
                              </strong>
                              <span
                                style={{
                                  fontSize: "11.5px",
                                  color: "var(--muted)",
                                }}
                              >
                                {acc.email} · {acc.phone}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="tag tag-ink">{acc.role}</span>
                        </td>
                        <td style={{ color: "var(--muted)", fontSize: "12px" }}>
                          {acc.lastLoginAt}
                        </td>
                        <td>
                          <span className="tag">
                            <span
                              className={`status-dot ${
                                acc.active ? "ok" : "muted"
                              }`}
                            />
                            {acc.active ? "Aktif" : "Nonaktif"}
                          </span>
                        </td>
                        <td style={{ textAlign: "right" }}>
                          <div style={{ display: "inline-flex", gap: "6px" }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => onResetAdminPassword(acc.id)}
                            >
                              Reset Sandi
                            </button>
                            {!isSelf && (
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => onToggleAdminActive(acc.id)}
                              >
                                {acc.active ? "Nonaktifkan" : "Aktifkan"}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <TablePagination
              currentPage={safeAccountsPage}
              totalItems={accounts.length}
              pageSize={PAGE_SIZE}
              onPageChange={setAccountsPage}
            />
          </section>

          {/* Table 2: Login Sessions & Audit Log (Paginated max 10) */}
          <section className="card" style={{ padding: "14px 16px 10px" }}>
            <div className="card-header" style={{ padding: "2px 4px" }}>
              <div>
                <h2 className="card-title">Riwayat Login & Sesi Perangkat</h2>
                <p className="card-subtitle">
                  Pantau aktivitas masuk ke dashboard pusat kontrol depot.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onRevokeOtherSessions}
              >
                Putus Sesi Lain
              </button>
            </div>

            <div className="clean-table-wrap">
              <table className="clean-table">
                <thead>
                  <tr>
                    <th>Akun</th>
                    <th>Perangkat</th>
                    <th>Lokasi</th>
                    <th>Waktu</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedLogs.map((log) => (
                    <tr key={log.id}>
                      <td>
                        <strong style={{ display: "block" }}>{log.accountName}</strong>
                        <span style={{ fontSize: "11.5px", color: "var(--muted)" }}>
                          {log.accountEmail}
                        </span>
                      </td>
                      <td>{log.device}</td>
                      <td style={{ color: "var(--muted)" }}>{log.location}</td>
                      <td style={{ color: "var(--muted)" }}>{log.time}</td>
                      <td>
                        <span className="tag">
                          <span
                            className={`status-dot ${
                              log.status === "blocked"
                                ? "danger"
                                : log.status === "active"
                                  ? "ok"
                                  : "muted"
                            }`}
                          />
                          {log.status === "active"
                            ? "Sesi Aktif"
                            : log.status === "blocked"
                              ? "Ditolak"
                              : "Berhasil"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <TablePagination
              currentPage={safeLogsPage}
              totalItems={loginHistory.length}
              pageSize={PAGE_SIZE}
              onPageChange={setLogsPage}
            />
          </section>
        </>
      )}

      {/* Modal: Add Admin Account */}
      {showAddAdmin && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => setShowAddAdmin(false)}
        >
          <div
            className="modal-box"
            role="dialog"
            aria-modal="true"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="drawer-head">
              <div>
                <h2>Tambah Akun Admin</h2>
                <p>Akun baru dapat langsung dipakai masuk ke dashboard.</p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowAddAdmin(false)}
              >
                <AdminIcon name="close" size={14} />
              </button>
            </div>

            <form className="drawer-body" onSubmit={handleCreateAdmin}>
              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="new-adm-name">Nama Lengkap</label>
                  <input
                    id="new-adm-name"
                    required
                    placeholder="Contoh: Daniel Panjaitan"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                </div>
                <div className="form-row-2">
                  <div className="form-field">
                    <label htmlFor="new-adm-email">Email Login</label>
                    <input
                      id="new-adm-email"
                      type="email"
                      required
                      placeholder="daniel@pardalani.id"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label htmlFor="new-adm-role">Peran</label>
                    <select
                      id="new-adm-role"
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as AdminRole)}
                    >
                      <option value="Koordinator Hub">Koordinator Hub</option>
                      <option value="Supervisor Rute">Supervisor Rute</option>
                      <option value="Admin Gudang">Admin Gudang</option>
                    </select>
                  </div>
                </div>
                <div className="form-row-2">
                  <div className="form-field">
                    <label htmlFor="new-adm-phone">No. HP</label>
                    <input
                      id="new-adm-phone"
                      placeholder="0812xxxxxxxx"
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label htmlFor="new-adm-pass">Sandi Awal</label>
                    <input
                      id="new-adm-pass"
                      type="password"
                      required
                      minLength={6}
                      placeholder="Minimal 6 karakter"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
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
                  onClick={() => setShowAddAdmin(false)}
                >
                  Batal
                </button>
                <button type="submit" className="btn btn-primary">
                  Buat Akun
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
