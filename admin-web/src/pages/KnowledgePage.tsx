import { useEffect, useRef, useState } from "react"
import DetailPanel from "../components/DetailPanel"
import { AdminIcon } from "../components/Icons"
import TablePagination from "../components/TablePagination"
import { searchSopCatalog } from "../services/adminEngine"
import type {
  DocCategory,
  SopDocument,
  SopSearchResult,
} from "../types/logistics"

interface KnowledgePageProps {
  documents: SopDocument[]
  onToggleDocument: (docId: string) => void
  onUploadDocument: (doc: SopDocument) => void
}

const DOC_CATEGORIES: { id: DocCategory; label: string }[] = [
  { id: "all", label: "Semua" },
  { id: "regulasi", label: "Regulasi & UU" },
  { id: "cod_retur", label: "COD & Retur" },
  { id: "berbahaya", label: "Barang Berbahaya" },
  { id: "klaim", label: "Klaim & Asuransi" },
  { id: "kemasan_gudang", label: "Kemasan & Gudang" },
]

export default function KnowledgePage({
  documents,
  onToggleDocument,
  onUploadDocument,
}: KnowledgePageProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState("")
  const [category, setCategory] = useState<DocCategory>("all")
  const [page, setPage] = useState(1)
  const [searchResult, setSearchResult] = useState<SopSearchResult | null>(null)
  const [inspectedDoc, setInspectedDoc] = useState<SopDocument | null>(null)
  const [showUploadModal, setShowUploadModal] = useState(false)
  const [newTitle, setNewTitle] = useState("")
  const [newIssuer, setNewIssuer] = useState("Internal SOP Depot")
  const [newCategory, setNewCategory] =
    useState<Exclude<DocCategory, "all">>("cod_retur")
  const [newSummary, setNewSummary] = useState("")
  const [newFileName, setNewFileName] = useState("")

  useEffect(() => {
    let mounted = true
    searchSopCatalog(query, documents, category).then((res) => {
      if (mounted) setSearchResult(res)
    })
    return () => {
      mounted = false
    }
  }, [query, documents, category])

  useEffect(() => {
    setPage(1)
  }, [query, category])

  const PAGE_SIZE = 10
  const activeCount = documents.filter((d) => d.active).length
  const visibleDocs = query.trim()
    ? (searchResult?.hits.map((h) => h.doc) ?? [])
    : documents.filter(
        (d) => category === "all" || d.category === category,
      )
  const totalPages = Math.max(1, Math.ceil(visibleDocs.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginatedDocs = visibleDocs.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setNewFileName(file.name)
    if (!newTitle) {
      setNewTitle(file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "))
    }
    e.target.value = ""
  }

  const handleCreateDoc = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTitle.trim()) return
    const ext = (newFileName.split(".").pop() || "PDF").toUpperCase()
    const format: SopDocument["format"] =
      ext === "DOCX" || ext === "TXT" || ext === "HTML" ? ext : "PDF"
    const catLabel =
      DOC_CATEGORIES.find((c) => c.id === newCategory)?.label || "Panduan"

    const created: SopDocument = {
      id: `doc_custom_${Date.now()}`,
      fileName:
        newFileName ||
        `${newTitle.trim().replace(/\s+/g, "_")}.${format.toLowerCase()}`,
      title: newTitle.trim(),
      format,
      category: newCategory,
      categoryLabel: catLabel,
      issuer: newIssuer.trim() || "Internal SOP Depot",
      summary:
        newSummary.trim() ||
        "Panduan operasional baru yang diunggah oleh Koordinator Hub untuk referensi kurir lapangan.",
      keyRule:
        newSummary.trim() ||
        "Ikuti prosedur resmi depot ini saat menangani kendala pengiriman di lapangan.",
      steps: [
        "Pastikan prosedur diperiksa sebelum keberangkatan dari depot.",
        "Hubungi koordinator hub bila terjadi kondisi khusus di lapangan.",
      ],
      keywords: newTitle
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length > 2),
      updatedAt: "Baru saja",
      active: true,
    }

    onUploadDocument(created)
    setNewTitle("")
    setNewSummary("")
    setNewFileName("")
    setShowUploadModal(false)
  }

  return (
    <>
      {/* Top Search & Simulation Bar */}
      <section className="card">
        <div className="dispatch-toolbar" style={{ marginBottom: "14px" }}>
          <div>
            <h2 className="card-title">Pustaka Panduan & Regulasi Kurir</h2>
            <p className="card-subtitle">
              {activeCount} dari {documents.length} dokumen aktif disinkronkan ke asisten suara di HP kurir.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowUploadModal(true)}
          >
            <AdminIcon name="upload" size={15} />
            <span>Unggah Dokumen</span>
          </button>
        </div>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "10px",
            alignItems: "center",
          }}
        >
          <div className="search-input-box" style={{ flex: "1 1 280px" }}>
            <AdminIcon name="search" size={16} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Uji tanya seperti kurir: tolak COD, aki basah, batas 8 jam, klaim rusak..."
              aria-label="Cari panduan dan regulasi"
            />
            {query && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ height: "26px", padding: "0 6px" }}
                onClick={() => setQuery("")}
              >
                <AdminIcon name="close" size={14} />
              </button>
            )}
          </div>

          <div className="pill-group" role="tablist" aria-label="Filter kategori dokumen">
            {DOC_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={category === cat.id}
                className={`pill-tab ${category === cat.id ? "active" : ""}`}
                onClick={() => setCategory(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Out-of-Scope Test Feedback */}
      {query.trim() && searchResult?.isOutOfScope && (
        <div className="notice-strip" style={{ borderLeftColor: "var(--muted)" }}>
          <div>
            <strong>Di luar topik operasional pengantaran</strong>{" "}
            <span style={{ color: "var(--muted)" }}>
              — Pertanyaan ini akan ditolak otomatis oleh asisten kurir agar tidak memberi jawaban melenceng.
            </span>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setQuery("tolak bayar COD")}
          >
            Coba: Tolak COD
          </button>
        </div>
      )}

      {/* Clean Document Catalog Table */}
      <section className="card" style={{ padding: "8px 12px" }}>
        <div className="clean-table-wrap">
          <table className="clean-table">
            <thead>
              <tr>
                <th>Dokumen & Ringkasan</th>
                <th>Kategori</th>
                <th>Penerbit</th>
                <th>Format</th>
                <th>Status</th>
                <th style={{ textAlign: "right" }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {paginatedDocs.map((doc) => {
                const hit = searchResult?.hits.find((h) => h.doc.id === doc.id)
                return (
                  <tr
                    key={doc.id}
                    style={{
                      opacity: doc.active ? 1 : 0.5,
                      cursor: "pointer",
                    }}
                    onClick={() => setInspectedDoc(doc)}
                  >
                    <td style={{ maxWidth: "420px" }}>
                      <strong style={{ display: "block", marginBottom: "2px" }}>
                        {doc.title}
                      </strong>
                      <span
                        style={{
                          fontSize: "11.5px",
                          color: "var(--muted)",
                          display: "block",
                        }}
                      >
                        {doc.summary}
                      </span>
                    </td>
                    <td>
                      <span className="tag">{doc.categoryLabel}</span>
                    </td>
                    <td style={{ color: "var(--muted)", fontSize: "12px" }}>
                      {doc.issuer}
                    </td>
                    <td>
                      <span className="tag tag-ink">{doc.format}</span>
                    </td>
                    <td>
                      {query.trim() && hit ? (
                        <span className="tag tag-ink">
                          {hit.relevancePct}% cocok
                        </span>
                      ) : (
                        <span className="tag">
                          <span
                            className={`status-dot ${
                              doc.active ? "ok" : "muted"
                            }`}
                          />
                          {doc.active ? "Aktif" : "Nonaktif"}
                        </span>
                      )}
                    </td>
                    <td
                      style={{ textAlign: "right" }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => onToggleDocument(doc.id)}
                      >
                        {doc.active ? "Nonaktifkan" : "Aktifkan"}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <TablePagination
          currentPage={safePage}
          totalItems={visibleDocs.length}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </section>

      {/* Document Inspector Drawer */}
      {inspectedDoc && (
        <DetailPanel
          title={inspectedDoc.title}
          subtitle={`${inspectedDoc.issuer} · ${inspectedDoc.format} · Diperbarui ${inspectedDoc.updatedAt}`}
          onClose={() => setInspectedDoc(null)}
          footer={
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  onToggleDocument(inspectedDoc.id)
                  setInspectedDoc((prev) =>
                    prev ? { ...prev, active: !prev.active } : null,
                  )
                }}
              >
                {inspectedDoc.active ? "Nonaktifkan" : "Aktifkan Kembali"}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setInspectedDoc(null)}
              >
                Selesai
              </button>
            </>
          }
        >
          <div
            className="card"
            style={{
              padding: "13px 14px",
              boxShadow: "none",
              borderLeft: "3px solid var(--primary)",
            }}
          >
            <strong style={{ fontSize: "12px", display: "block", marginBottom: "4px" }}>
              Aturan Inti
            </strong>
            <p style={{ margin: 0, fontSize: "12.5px", lineHeight: 1.5, color: "var(--ink)" }}>
              {inspectedDoc.keyRule}
            </p>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <span className="sidebar-section-label" style={{ padding: 0 }}>
              Langkah Lapangan
            </span>
            {inspectedDoc.steps.map((step, idx) => (
              <div key={idx} className="stop-row">
                <span className="stop-num">{idx + 1}</span>
                <p style={{ margin: 0, fontSize: "12.5px", lineHeight: 1.45 }}>
                  {step}
                </p>
              </div>
            ))}
          </div>

          <div
            style={{
              padding: "10px 12px",
              borderRadius: "12px",
              background: "var(--surface-2)",
              fontSize: "11.5px",
              color: "var(--muted)",
            }}
          >
            Nama berkas: <strong style={{ color: "var(--ink)" }}>{inspectedDoc.fileName}</strong>
          </div>
        </DetailPanel>
      )}

      {/* Clean Upload Document Modal */}
      {showUploadModal && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => setShowUploadModal(false)}
        >
          <div
            className="modal-box"
            role="dialog"
            aria-modal="true"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="drawer-head">
              <div>
                <h2>Unggah Dokumen Panduan Baru</h2>
                <p>Format didukung: PDF, DOCX, TXT, HTML.</p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowUploadModal(false)}
              >
                <AdminIcon name="close" size={14} />
              </button>
            </div>

            <form className="drawer-body" onSubmit={handleCreateDoc}>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt,.html"
                style={{ display: "none" }}
                onChange={handleFilePick}
              />
              <button
                type="button"
                className="btn btn-secondary"
                style={{
                  height: "54px",
                  borderStyle: "dashed",
                  justifyContent: "center",
                }}
                onClick={() => fileInputRef.current?.click()}
              >
                <AdminIcon name="upload" size={16} />
                <span>
                  {newFileName
                    ? `Berkas dipilih: ${newFileName}`
                    : "Pilih berkas PDF / DOCX / TXT"}
                </span>
              </button>

              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="doc-title">Judul Panduan</label>
                  <input
                    id="doc-title"
                    required
                    placeholder="Contoh: SOP Pengiriman Musim Hujan Koridor Toba"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                  />
                </div>
                <div className="form-row-2">
                  <div className="form-field">
                    <label htmlFor="doc-cat">Kategori</label>
                    <select
                      id="doc-cat"
                      value={newCategory}
                      onChange={(e) =>
                        setNewCategory(
                          e.target.value as Exclude<DocCategory, "all">,
                        )
                      }
                    >
                      <option value="regulasi">Regulasi & UU</option>
                      <option value="cod_retur">COD & Retur</option>
                      <option value="berbahaya">Barang Berbahaya</option>
                      <option value="klaim">Klaim & Asuransi</option>
                      <option value="kemasan_gudang">Kemasan & Gudang</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label htmlFor="doc-issuer">Penerbit</label>
                    <input
                      id="doc-issuer"
                      value={newIssuer}
                      onChange={(e) => setNewIssuer(e.target.value)}
                    />
                  </div>
                </div>
                <div className="form-field">
                  <label htmlFor="doc-sum">Ringkasan Aturan Utama</label>
                  <textarea
                    id="doc-sum"
                    rows={3}
                    placeholder="Tuliskan inti aturan yang perlu cepat diketahui kurir..."
                    value={newSummary}
                    onChange={(e) => setNewSummary(e.target.value)}
                  />
                </div>
              </div>

              <div
                className="drawer-foot"
                style={{ padding: "12px 0 0", borderTop: 0 }}
              >
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowUploadModal(false)}
                >
                  Batal
                </button>
                <button type="submit" className="btn btn-primary">
                  Simpan & Aktifkan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
