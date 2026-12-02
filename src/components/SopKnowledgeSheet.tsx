import { useEffect, useState } from "react"
import {
  M3_SOP_CORPUS,
  querySop,
  querySopLocally,
  type SopCategory,
  type SopDocumentEntry,
  type SopQueryResponse,
} from "../services/certanApi"

interface SopKnowledgeSheetProps {
  language: "id" | "en"
  aiEngineUrl: string
  aiEngineStatus: "checking" | "live" | "offline"
  syncedSops?: SopDocumentEntry[]
  initialTopicId?: string
  onClose: () => void
  onAskAi: (prompt: string) => void
  onSpeakText: (text: string) => void
  isSpeakingText: string | null
  triggerHaptic: (ms?: number) => void
}

const CATEGORIES: { id: SopCategory; labelId: string; labelEn: string }[] = [
  { id: "all", labelId: "Semua", labelEn: "All" },
  { id: "cod_retur", labelId: "COD & Retur", labelEn: "COD & RTS" },
  { id: "hazmat", labelId: "Barang Berbahaya", labelEn: "Hazardous" },
  { id: "klaim_rusak", labelId: "Klaim & Rusak", labelEn: "Claims" },
  { id: "jam_kerja_k3", labelId: "Jam Kerja & K3", labelEn: "Hours & Safety" },
]

export default function SopKnowledgeSheet({
  language,
  aiEngineUrl,
  aiEngineStatus,
  syncedSops = [],
  initialTopicId,
  onClose,
  onAskAi,
  onSpeakText,
  isSpeakingText,
  triggerHaptic,
}: SopKnowledgeSheetProps) {
  const effectiveCorpus: SopDocumentEntry[] =
    syncedSops.length > 0
      ? [
          ...syncedSops,
          ...M3_SOP_CORPUS.filter(
            (base) => !syncedSops.some((s) => s.id === base.id),
          ),
        ]
      : M3_SOP_CORPUS

  const [query, setQuery] = useState("")
  const [category, setCategory] = useState<SopCategory>("all")
  const [selectedDoc, setSelectedDoc] = useState<SopDocumentEntry | null>(() =>
    initialTopicId ? effectiveCorpus.find((d) => d.id === initialTopicId) || null : null,
  )
  const [searchResult, setSearchResult] = useState<SopQueryResponse | null>(null)
  const [isSearching, setIsSearching] = useState(false)

  useEffect(() => {
    const trimmed = query.trim()
    if (!trimmed) {
      setSearchResult(null)
      setIsSearching(false)
      return
    }

    // Immediate local retrieval (includes SOPs synced from Admin Web)
    const baseLocal = querySopLocally(trimmed, category)
    if (syncedSops.length > 0) {
      const qLower = trimmed.toLowerCase()
      const syncedHits = syncedSops
        .filter((d) => category === "all" || d.category === category)
        .filter((d) => {
          const hay =
            `${d.titleId} ${d.summaryId} ${d.alertId} ${d.keywords.join(" ")}`.toLowerCase()
          return qLower.split(/\s+/).some((tok) => tok.length >= 2 && hay.includes(tok))
        })
        .map((doc) => ({
          doc,
          similarity: 0.91,
          snippetId: doc.stepsId[0] || doc.summaryId,
          snippetEn: doc.stepsEn[0] || doc.summaryEn,
        }))

      if (syncedHits.length > 0) {
        const merged = [
          ...syncedHits,
          ...baseLocal.results.filter(
            (r) => !syncedHits.some((h) => h.doc.id === r.doc.id),
          ),
        ].slice(0, 5)
        setSearchResult({
          ...baseLocal,
          isOutOfDomain: false,
          topSimilarity: Math.max(baseLocal.topSimilarity, 0.91),
          results: merged,
        })
      } else {
        setSearchResult(baseLocal)
      }
    } else {
      setSearchResult(baseLocal)
    }

    if (aiEngineStatus === "live") {
      let active = true
      setIsSearching(true)
      const timer = window.setTimeout(() => {
        querySop(trimmed, category, aiEngineUrl).then((res) => {
          if (active) {
            setSearchResult(res)
            setIsSearching(false)
          }
        })
      }, 220)
      return () => {
        active = false
        window.clearTimeout(timer)
      }
    }
  }, [query, category, aiEngineStatus, aiEngineUrl, syncedSops])

  const visibleTopics =
    category === "all"
      ? effectiveCorpus
      : effectiveCorpus.filter((d) => d.category === category)

  const handleQuickPrompt = (sample: string) => {
    triggerHaptic(15)
    setSelectedDoc(null)
    setQuery(sample)
  }

  return (
    <div
      className="overlay sheet-overlay"
      role="presentation"
      onMouseDown={onClose}
    >
      <section
        className="certan-sheet sop-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sop-sheet-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <span className="sheet-handle" />

        <div className="certan-sheet-header">
          {selectedDoc ? (
            <button
              type="button"
              className="sop-back-btn"
              onClick={() => {
                triggerHaptic(15)
                setSelectedDoc(null)
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m15 18-6-6 6-6" />
              </svg>
              <span>{language === "id" ? "Daftar SOP" : "SOP Index"}</span>
            </button>
          ) : (
            <div className="certan-sheet-title-wrap">
              <span className="certan-sheet-icon">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
                  <path d="M8 7h8M8 11h6" />
                </svg>
              </span>
              <div>
                <div className="certan-title-row">
                  <h3 id="sop-sheet-title">
                    {language === "id" ? "Panduan & Aturan Kerja" : "Delivery Guidelines"}
                  </h3>
                </div>
                <p>
                  {language === "id"
                    ? "Cari aturan COD, barang berbahaya, klaim & jam kerja"
                    : "Search COD rules, hazardous items, claims & shift limits"}
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            className="icon-button"
            aria-label={language === "id" ? "Tutup" : "Close"}
            onClick={onClose}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        {selectedDoc ? (
          <div className="certan-sheet-body sop-detail-view">
            <div className="sop-detail-meta">
              <span className="sop-source-tag">{selectedDoc.clauseRef}</span>
              <span className="sop-authority">{selectedDoc.authority}</span>
            </div>

            <h4 className="sop-detail-title">
              {language === "id" ? selectedDoc.titleId : selectedDoc.titleEn}
            </h4>

            <div className="sop-detail-alert">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3 2.5 20h19Z" />
                <path d="M12 9v5M12 17h.01" />
              </svg>
              <span>{language === "id" ? selectedDoc.alertId : selectedDoc.alertEn}</span>
            </div>

            <ol className="sop-step-list">
              {(language === "id" ? selectedDoc.stepsId : selectedDoc.stepsEn).map(
                (step, idx) => (
                  <li key={idx}>
                    <span className="sop-step-num">{idx + 1}</span>
                    <span>{step}</span>
                  </li>
                ),
              )}
            </ol>

            <div className="sop-file-cite">
              <span>{language === "id" ? "Rujukan Dokumen:" : "Reference:"}</span>
              <code>{selectedDoc.sourceFile}</code>
            </div>

            <div className="sop-detail-actions">
              <button
                type="button"
                className={`certan-btn-secondary ${
                  isSpeakingText ===
                  (language === "id"
                    ? `${selectedDoc.alertId} ${selectedDoc.stepsId.join(" ")}`
                    : `${selectedDoc.alertEn} ${selectedDoc.stepsEn.join(" ")}`)
                    ? "active"
                    : ""
                }`}
                onClick={() => {
                  triggerHaptic(15)
                  const speech =
                    language === "id"
                      ? `${selectedDoc.alertId} ${selectedDoc.stepsId.join(" ")}`
                      : `${selectedDoc.alertEn} ${selectedDoc.stepsEn.join(" ")}`
                  onSpeakText(speech)
                }}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 5 6 9H3v6h3l5 4V5Z" />
                  <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                </svg>
                <span>{language === "id" ? "Dengarkan" : "Listen"}</span>
              </button>
              <button
                type="button"
                className="certan-btn-primary"
                onClick={() => {
                  triggerHaptic(20)
                  onClose()
                  onAskAi(language === "id" ? selectedDoc.aiPromptId : selectedDoc.aiPromptEn)
                }}
              >
                <span>{language === "id" ? "Tanya Solusi ke AI" : "Ask AI Assistant"}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="certan-sheet-body">
            {/* Semantic Search Bar */}
            <div className="sop-search-wrap">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="6.5" />
                <path d="m16 16 4 4" />
              </svg>
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  language === "id"
                    ? "Cari SOP: tolak COD, aki basah, klaim, lembur..."
                    : "Search SOP: COD refusal, wet battery, claims, overtime..."
                }
                aria-label={language === "id" ? "Cari SOP & Regulasi" : "Search SOP & Regulations"}
              />
              {query && (
                <button
                  type="button"
                  className="sop-clear-btn"
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m6 6 12 12M18 6 6 18" />
                  </svg>
                </button>
              )}
            </div>

            {/* Category Filter Pills */}
            <div className="sop-cat-row">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`sop-cat-pill ${category === cat.id ? "active" : ""}`}
                  onClick={() => {
                    triggerHaptic(12)
                    setCategory(cat.id)
                  }}
                >
                  {language === "id" ? cat.labelId : cat.labelEn}
                </button>
              ))}
            </div>

            {/* Search Result Mode vs Curated Topic List */}
            {searchResult ? (
              <div className="sop-results-wrap">
                <div className="sop-metrics-bar">
                  <span>
                    {isSearching
                      ? language === "id"
                        ? "Mencari panduan..."
                        : "Searching guides..."
                      : `${searchResult.results.length} ${language === "id" ? "panduan cocok" : "matching guides"}`}
                  </span>
                </div>

                {searchResult.isOutOfDomain ? (
                  <div className="sop-ood-card">
                    <div className="sop-ood-head">
                      <strong>
                        {language === "id"
                          ? "Di Luar Topik Pengantaran"
                          : "Outside Delivery Topics"}
                      </strong>
                    </div>
                    <p>
                      {language === "id"
                        ? "Pertanyaan ini di luar panduan operasional kurir. Coba cari seputar COD, retur, barang berbahaya, klaim, atau jam kerja."
                        : "This question is outside courier guidelines. Try searching COD, returns, hazardous goods, claims, or work hours."}
                    </p>
                    <div className="sop-sample-chips">
                      <button
                        type="button"
                        onClick={() => handleQuickPrompt("Pelanggan buka paket COD sebelum bayar")}
                      >
                        COD Buka Segel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickPrompt("Boleh bawa aki basah di motor?")}
                      >
                        Aki & Cairan
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickPrompt("Batas jam kerja kurir UU Naker")}
                      >
                        Batas 8 Jam
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="sop-cards-list">
                    {searchResult.results.map(({ doc, similarity }) => (
                      <button
                        key={doc.id}
                        type="button"
                        className="sop-card-item"
                        onClick={() => {
                          triggerHaptic(15)
                          setSelectedDoc(doc)
                        }}
                      >
                        <div className="sop-card-top">
                          <span className="sop-card-ref">{doc.clauseRef}</span>
                          <span className="sop-sim-badge">
                            {Math.round(similarity * 100)}% {language === "id" ? "relevan" : "match"}
                          </span>
                        </div>
                        <strong>{language === "id" ? doc.titleId : doc.titleEn}</strong>
                        <p>{language === "id" ? doc.summaryId : doc.summaryEn}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="sop-cards-list">
                {visibleTopics.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    className="sop-card-item"
                    onClick={() => {
                      triggerHaptic(15)
                      setSelectedDoc(doc)
                    }}
                  >
                    <div className="sop-card-top">
                      <span className="sop-card-ref">{doc.clauseRef}</span>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="sop-chevron">
                        <path d="m9 6 6 6-6 6" />
                      </svg>
                    </div>
                    <strong>{language === "id" ? doc.titleId : doc.titleEn}</strong>
                    <p>{language === "id" ? doc.summaryId : doc.summaryEn}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
