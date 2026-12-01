import { useState } from "react"
import { AdminIcon, BrandMark } from "../components/Icons"
import type { AdminAccount, ThemeMode } from "../types/logistics"

interface LoginPageProps {
  theme: ThemeMode
  onToggleTheme: () => void
  accounts: AdminAccount[]
  onLoginSuccess: (account: AdminAccount, remember: boolean) => void
  onRecordFailedAttempt: (email: string) => void
}

export default function LoginPage({
  theme,
  onToggleTheme,
  accounts,
  onLoginSuccess,
  onRecordFailedAttempt,
}: LoginPageProps) {
  const [email, setEmail] = useState("admin@pardalani.id")
  const [password, setPassword] = useState("admin123")
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [errorMsg, setErrorMsg] = useState("")
  const [isResetMode, setIsResetMode] = useState(false)
  const [resetSent, setResetSent] = useState(false)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg("")

    const normalizedEmail = email.trim().toLowerCase()
    const match = accounts.find(
      (a) => a.email.toLowerCase() === normalizedEmail,
    )

    if (!match || match.password !== password) {
      onRecordFailedAttempt(email.trim() || "tidak-dikenal")
      setErrorMsg("Email atau kata sandi tidak sesuai.")
      return
    }

    if (!match.active) {
      onRecordFailedAttempt(match.email)
      setErrorMsg("Akun ini sedang dinonaktifkan oleh Koordinator Hub.")
      return
    }

    onLoginSuccess(match, rememberMe)
  }

  const handleResetSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim()) return
    setResetSent(true)
  }

  return (
    <div className="login-shell" data-theme={theme}>
      <button
        type="button"
        className="login-theme-btn"
        aria-label={theme === "dark" ? "Mode Terang" : "Mode Gelap"}
        onClick={onToggleTheme}
      >
        <AdminIcon name={theme === "dark" ? "sun" : "moon"} size={16} />
        <span>{theme === "dark" ? "Terang" : "Gelap"}</span>
      </button>

      <section className="login-card" aria-label="Masuk ke Pardalani Hub">
        <div className="login-brand">
          <BrandMark size={44} />
          <div>
            <strong>PARDALANI</strong>
            <span>Pusat Kontrol Depot</span>
          </div>
        </div>

        {isResetMode ? (
          <form className="form-grid" onSubmit={handleResetSubmit}>
            <div className="login-heading">
              <h1>Atur Ulang Kata Sandi</h1>
              <p>Masukkan email akun admin untuk meminta tautan pemulihan.</p>
            </div>

            {resetSent ? (
              <div className="login-info-box">
                <span className="status-dot ok" />
                <span>
                  Permintaan pemulihan telah dikirim ke{" "}
                  <strong>{email}</strong>.
                </span>
              </div>
            ) : (
              <div className="form-field">
                <label htmlFor="reset-email">Email Admin</label>
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@pardalani.id"
                />
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "4px" }}>
              {!resetSent && (
                <button type="submit" className="btn btn-primary" style={{ height: "42px" }}>
                  Kirim Permintaan
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary"
                style={{ height: "40px" }}
                onClick={() => {
                  setIsResetMode(false)
                  setResetSent(false)
                }}
              >
                Kembali ke Halaman Masuk
              </button>
            </div>
          </form>
        ) : (
          <form className="form-grid" onSubmit={handleSubmit}>
            <div className="login-heading">
              <h1>Masuk ke Dashboard</h1>
              <p>Kelola alokasi armada, rute koridor, dan panduan kurir.</p>
            </div>

            {errorMsg && (
              <div className="login-error-box" role="alert">
                <span className="status-dot danger" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="form-field">
              <label htmlFor="login-email">Email</label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  if (errorMsg) setErrorMsg("")
                }}
                placeholder="admin@pardalani.id"
              />
            </div>

            <div className="form-field">
              <label htmlFor="login-password">Kata Sandi</label>
              <div className="password-input-wrap">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    if (errorMsg) setErrorMsg("")
                  }}
                  placeholder="Masukkan kata sandi"
                />
                <button
                  type="button"
                  className="password-eye-btn"
                  aria-label={showPassword ? "Sembunyikan sandi" : "Lihat sandi"}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  <AdminIcon name={showPassword ? "eyeOff" : "eye"} size={16} />
                </button>
              </div>
            </div>

            <div className="login-row-meta">
              <label className="remember-check">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span>Ingat sesi ini</span>
              </label>
              <button
                type="button"
                className="login-text-link"
                onClick={() => {
                  setIsResetMode(true)
                  setResetSent(false)
                }}
              >
                Lupa sandi?
              </button>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ height: "44px", marginTop: "4px" }}
            >
              <span>Masuk ke Dashboard</span>
            </button>

            <div className="login-demo-strip">
              <span>Akses cepat:</span>
              <button
                type="button"
                className="login-demo-chip"
                onClick={() => {
                  const primary = accounts.find((a) => a.active)
                  if (primary) onLoginSuccess(primary, true)
                }}
              >
                Koordinator Hub (Demo)
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  )
}
