import { useState, useEffect, useRef, useCallback } from "react"
import axios from "axios"

const API = "http://localhost:8000"

/* ─── BI-RADS logic ─────────────────────────────────────────────────────── */
const getBirads = (label, pct) => {
  if (!label) return null
  const l = label.toLowerCase()
  if (l.includes("malignant") || l.includes("maligno")) {
    return pct >= 95
      ? { score: "BI-RADS 5", desc: "Altamente sugestivo de malignidad", hue: "#ff3b5c", glow: "rgba(255,59,92,0.25)" }
      : { score: "BI-RADS 4", desc: "Anormalidad sospechosa – biopsia recomendada", hue: "#ff9f0a", glow: "rgba(255,159,10,0.25)" }
  }
  if (l.includes("benign") || l.includes("benigno")) {
    return pct >= 98
      ? { score: "BI-RADS 2", desc: "Hallazgo benigno", hue: "#30d158", glow: "rgba(48,209,88,0.2)" }
      : { score: "BI-RADS 3", desc: "Probablemente benigno – seguimiento en 6 meses", hue: "#ffd60a", glow: "rgba(255,214,10,0.2)" }
  }
  if (l.includes("normal"))
    return { score: "BI-RADS 1", desc: "Negativo / Normal", hue: "#64d2ff", glow: "rgba(100,210,255,0.2)" }
  return { score: "BI-RADS 0", desc: "Incompleto – evaluación adicional requerida", hue: "#98989e", glow: "rgba(152,152,158,0.15)" }
}

/* ─── Image Viewer (zoom + pan) ─────────────────────────────────────────── */
function ImageViewer({ src, onClose }) {
  const [scale, setScale] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const dragging = useRef(false)
  const last = useRef({ x: 0, y: 0 })
  const containerRef = useRef(null)

  const onWheel = useCallback((e) => {
    e.preventDefault()
    setScale(s => Math.min(8, Math.max(0.5, s - e.deltaY * 0.001)))
  }, [])

  useEffect(() => {
    const el = containerRef.current
    if (el) el.addEventListener("wheel", onWheel, { passive: false })
    return () => { if (el) el.removeEventListener("wheel", onWheel) }
  }, [onWheel])

  const onMouseDown = (e) => {
    dragging.current = true
    last.current = { x: e.clientX, y: e.clientY }
  }
  const onMouseMove = (e) => {
    if (!dragging.current) return
    const dx = e.clientX - last.current.x
    const dy = e.clientY - last.current.y
    last.current = { x: e.clientX, y: e.clientY }
    setOffset(o => ({ x: o.x + dx, y: o.y + dy }))
  }
  const onMouseUp = () => { dragging.current = false }

  const reset = () => { setScale(1); setOffset({ x: 0, y: 0 }) }

  return (
    <div style={vw.overlay} onClick={onClose}>
      <div style={vw.panel} onClick={e => e.stopPropagation()}>
        {/* toolbar */}
        <div style={vw.toolbar}>
          <span style={vw.toolbarTitle}>Visor de imagen</span>
          <div style={vw.toolbarActions}>
            <button style={vw.toolBtn} onClick={() => setScale(s => Math.min(8, s + 0.25))}>＋ Zoom</button>
            <button style={vw.toolBtn} onClick={() => setScale(s => Math.max(0.5, s - 0.25))}>－ Zoom</button>
            <button style={vw.toolBtn} onClick={reset}>⟳ Restablecer</button>
            <span style={vw.zoomLabel}>{Math.round(scale * 100)}%</span>
            <button style={vw.closeBtn} onClick={onClose}>✕</button>
          </div>
        </div>
        {/* canvas */}
        <div
          ref={containerRef}
          style={{ ...vw.canvas, cursor: scale > 1 ? "grab" : "default" }}
          onMouseDown={onMouseDown}
          onMouseMove={onMouseMove}
          onMouseUp={onMouseUp}
          onMouseLeave={onMouseUp}
        >
          <img
            src={src}
            alt="mammogram"
            draggable={false}
            style={{
              ...vw.img,
              transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
              cursor: dragging.current ? "grabbing" : scale > 1 ? "grab" : "zoom-in",
            }}
          />
        </div>
        <p style={vw.hint}>Rueda para hacer zoom · Arrastra para navegar</p>
      </div>
    </div>
  )
}

/* ─── Result Panel (collapsible) ────────────────────────────────────────── */
function ResultPanel({ results }) {
  const [open, setOpen] = useState(false)
  if (!results) return null

  const sorted = Object.entries(results).sort((a, b) => b[1] - a[1])
  const top = sorted[0]
  const birads = getBirads(top[0], top[1])
  const isMal = top[0].toLowerCase().includes("malignant") || top[0].toLowerCase().includes("maligno")

  return (
    <div style={rp.wrapper}>
      {/* Summary row – always visible */}
      <button style={{ ...rp.summaryRow, borderColor: birads?.hue ?? "#444" }} onClick={() => setOpen(o => !o)}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ ...rp.dot, background: birads?.hue ?? "#888", boxShadow: `0 0 8px ${birads?.glow}` }} />
          <div style={rp.summaryText}>
            <span style={{ ...rp.biradsScore, color: birads?.hue }}>{birads?.score}</span>
            <span style={rp.biradsDesc}>{birads?.desc}</span>
          </div>
        </div>
        <div style={rp.chevronWrap}>
          <span style={{ ...rp.topPct, color: isMal ? "#ff3b5c" : "#30d158" }}>{top[1].toFixed(1)}%</span>
          <span style={{ ...rp.chevron, transform: open ? "rotate(180deg)" : "rotate(0deg)" }}>▾</span>
        </div>
      </button>

      {/* Expanded detail */}
      {open && (
        <div style={rp.detail}>
          {sorted.map(([label, pct], idx) => {
            const mal = label.toLowerCase().includes("malignant") || label.toLowerCase().includes("maligno")
            const isTop = idx === 0
            return (
              <div key={label} style={rp.barRow}>
                <div style={rp.barMeta}>
                  <span style={{ ...rp.barLabel, opacity: isTop ? 1 : 0.5 }}>
                    {isTop && <span style={rp.topPill}>TOP</span>}
                    {label}
                  </span>
                  <span style={{ ...rp.barPct, color: mal ? "#ff3b5c" : "#30d158" }}>{pct.toFixed(2)}%</span>
                </div>
                <div style={rp.track}>
                  <div style={{
                    ...rp.fill,
                    width: `${pct}%`,
                    background: mal
                      ? "linear-gradient(90deg,#ff3b5c,#ff6b8a)"
                      : "linear-gradient(90deg,#30d158,#5ef08a)",
                    boxShadow: isTop ? `0 0 10px ${mal ? "rgba(255,59,92,0.5)" : "rgba(48,209,88,0.4)"}` : "none",
                  }} />
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/* ─── Single Mammography Slot ────────────────────────────────────────────── */
let slotIdCounter = 1

function MammoSlot({ id, slotNum, data, onChange, onRemove, canRemove }) {
  const inputRef = useRef(null)
  const [viewerOpen, setViewerOpen] = useState(false)

  const handleFile = (file) => {
    if (!file || !file.type.startsWith("image/")) return
    onChange(id, { ...data, file, preview: URL.createObjectURL(file), results: null })
  }

  const handleDrop = (e) => {
    e.preventDefault()
    handleFile(e.dataTransfer.files[0])
  }

  const handleDiscard = () => {
    onChange(id, { file: null, preview: null, results: null, loading: false })
  }

  return (
    <>
      {viewerOpen && data.preview && (
        <ImageViewer src={data.preview} onClose={() => setViewerOpen(false)} />
      )}
      <div style={sl.card}>
        {/* Card header */}
        <div style={sl.cardHeader}>
          <div style={sl.cardNum}>
            <span style={sl.numBadge}>{slotNum}</span>
            <span style={sl.cardTitle}>Mamografía</span>
            {data.loading && <span style={sl.loadingChip}><span style={sl.miniSpinner} />Analizando…</span>}
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            {data.preview && (
              <button style={sl.iconBtn} title="Ver imagen" onClick={() => setViewerOpen(true)}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M1 1l22 22M17.5 17.5A9.77 9.77 0 0 1 12 19c-4 0-7.4-2.1-9.5-5.3-.3-.5-.3-1 0-1.4A17 17 0 0 1 5 9.5M9.9 4.2A9.3 9.3 0 0 1 12 4c4 0 7.4 2.1 9.5 5.3.3.5.3 1 0 1.4a17 17 0 0 1-2.1 2.7"/>
                  <circle cx="12" cy="12" r="3"/>
                </svg>
                Ver
              </button>
            )}
            {data.preview && (
              <button style={sl.iconBtnDanger} title="Quitar imagen" onClick={handleDiscard}>✕</button>
            )}
            {canRemove && (
              <button style={sl.iconBtnDanger} title="Eliminar slot" onClick={() => onRemove(id)}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6M9 6V4h6v2"/>
                </svg>
              </button>
            )}
          </div>
        </div>

        {/* Drop zone */}
        <div
          onDragOver={e => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => !data.preview && inputRef.current?.click()}
          style={{
            ...sl.dropzone,
            cursor: data.preview ? "default" : "pointer",
          }}
        >
          {data.preview ? (
            <img src={data.preview} alt="mammo" style={sl.previewImg} />
          ) : (
            <div style={sl.dropHint}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="1.3">
                <rect x="3" y="3" width="18" height="18" rx="3"/>
                <circle cx="8.5" cy="8.5" r="1.5"/>
                <polyline points="21 15 16 10 5 21"/>
              </svg>
              <span style={sl.dropText}>Arrastra una imagen o haz clic</span>
              <span style={sl.dropSub}>JPG, PNG, DICOM</span>
            </div>
          )}
          <input ref={inputRef} type="file" accept="image/*" style={{ display: "none" }}
            onChange={e => handleFile(e.target.files[0])} />
        </div>

        {/* Results */}
        <ResultPanel results={data.results} />
      </div>
    </>
  )
}

/* ─── History sidebar ────────────────────────────────────────────────────── */
function HistorySidebar({ history, selectedId, onSelect, onDelete }) {
  return (
    <aside style={hs.sidebar}>
      <p style={hs.title}>HISTORIAL</p>
      {history.length === 0
        ? <p style={hs.empty}>Sin análisis previos</p>
        : history.map(item => {
          const top = Object.entries(item.predictions).sort((a, b) => b[1] - a[1])[0]
          const birads = getBirads(top?.[0], top?.[1])
          return (
            <div key={item._id}
              onClick={() => onSelect(item)}
              style={{ ...hs.item, borderColor: selectedId === item._id ? "rgba(255,255,255,0.15)" : "transparent" }}>
              <img src={`data:image/jpeg;base64,${item.image}`} alt="" style={hs.thumb} />
              <div style={hs.info}>
                <p style={hs.name}>{item.filename}</p>
                <p style={hs.date}>{new Date(item.timestamp).toLocaleString("es-MX", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</p>
                {birads && <p style={{ ...hs.biradsTag, color: birads.hue }}>{birads.score}</p>}
              </div>
              <button style={hs.del} onClick={e => { e.stopPropagation(); onDelete(item._id) }}>✕</button>
            </div>
          )
        })
      }
    </aside>
  )
}

/* ─── App ────────────────────────────────────────────────────────────────── */
const makeSlot = () => ({ id: slotIdCounter++, file: null, preview: null, results: null, loading: false })

export default function App() {
  const [slots, setSlots] = useState([makeSlot()])
  const [history, setHistory] = useState([])
  const [selectedHist, setSelectedHist] = useState(null)
  const [globalLoading, setGlobalLoading] = useState(false)
  const [error, setError] = useState(null)
  const [sidebarOpen, setSidebarOpen] = useState(true)

  useEffect(() => { fetchHistory() }, [])

  const fetchHistory = async () => {
    try { const r = await axios.get(`${API}/history`); setHistory(r.data) } catch {}
  }

  const updateSlot = (id, data) => setSlots(prev => prev.map(s => s.id === id ? { ...s, ...data } : s))

  const addSlot = () => {
    if (slots.length >= 4) return
    setSlots(prev => [...prev, makeSlot()])
  }

  const removeSlot = (id) => {
    setSlots(prev => prev.filter(s => s.id !== id))
  }

  const handleAnalyze = async () => {
    const active = slots.filter(s => s.file)
    if (!active.length) return
    setGlobalLoading(true)
    setError(null)
    await Promise.all(active.map(async s => {
      updateSlot(s.id, { loading: true })
      try {
        const form = new FormData()
        form.append("file", s.file)
        const res = await axios.post(`${API}/predict`, form)
        updateSlot(s.id, { results: res.data.predictions, loading: false })
      } catch {
        updateSlot(s.id, { loading: false })
        setError(`Error al analizar imagen en slot ${s.id}.`)
      }
    }))
    setGlobalLoading(false)
    fetchHistory()
  }

  const handleSelectHistory = (item) => {
    setSelectedHist(item._id)
    const first = slots[0]
    updateSlot(first.id, { file: null, preview: `data:image/jpeg;base64,${item.image}`, results: item.predictions, loading: false })
  }

  const handleDeleteHistory = async (id) => {
    try { await axios.delete(`${API}/history/${id}`) } catch {}
    setHistory(h => h.filter(i => i._id !== id))
    if (selectedHist === id) setSelectedHist(null)
  }

  const anyReady = slots.some(s => s.file)
  const readyCount = slots.filter(s => s.file).length

  // Global worst birads
  const worstBirads = (() => {
    let worst = null
    slots.forEach(s => {
      if (!s.results) return
      const top = Object.entries(s.results).sort((a, b) => b[1] - a[1])[0]
      if (!top) return
      const b = getBirads(top[0], top[1])
      if (!b) return
      const n = parseInt(b.score.split(" ")[1])
      if (!worst || n > worst.n) worst = { n, b }
    })
    return worst?.b
  })()

  return (
    <div style={g.page}>
      <div style={g.bgGlow} />
      <div style={g.layout}>
        {/* Sidebar */}
        {sidebarOpen && (
          <HistorySidebar
            history={history}
            selectedId={selectedHist}
            onSelect={handleSelectHistory}
            onDelete={handleDeleteHistory}
          />
        )}

        {/* Main */}
        <div style={g.main}>
          {/* Header */}
          <header style={g.header}>
            <div style={g.headerLeft}>
              <button style={g.sidebarToggle} onClick={() => setSidebarOpen(o => !o)} title="Toggle historial">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>
                </svg>
              </button>
              <div style={g.logo}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2">
                  <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>
                </svg>
              </div>
              <div>
                <h1 style={g.title}>MammoAI</h1>
                <p style={g.sub}>Clasificador de densidad y malignidad mamaria</p>
              </div>
            </div>

            <div style={g.headerRight}>
              {worstBirads && (
                <div style={{ ...g.globalChip, borderColor: worstBirads.hue }}>
                  <span style={{ width: 7, height: 7, borderRadius: "50%", background: worstBirads.hue, boxShadow: `0 0 6px ${worstBirads.glow}` }} />
                  <span style={{ color: worstBirads.hue, fontSize: "0.72rem", fontWeight: 700, fontFamily: "'DM Mono',monospace" }}>
                    {worstBirads.score} — Peor caso global
                  </span>
                </div>
              )}
              <button
                style={{ ...g.analyzeBtn, opacity: anyReady && !globalLoading ? 1 : 0.35, pointerEvents: anyReady && !globalLoading ? "auto" : "none" }}
                onClick={handleAnalyze}
              >
                {globalLoading
                  ? <><span style={g.spin} />Analizando…</>
                  : <>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ marginRight: 6 }}>
                      <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
                    </svg>
                    Analizar{readyCount > 0 ? ` ${readyCount} imagen${readyCount > 1 ? "es" : ""}` : ""}
                  </>
                }
              </button>
            </div>
          </header>

          {error && <div style={g.error}>{error}</div>}

          {/* Slots */}
          <div style={g.slotsArea}>
            <div style={{
              ...g.slotsGrid,
              gridTemplateColumns: slots.length === 1 ? "1fr" : slots.length === 2 ? "1fr 1fr" : "1fr 1fr",
            }}>
              {slots.map((slot, idx) => (
                <MammoSlot
                  key={slot.id}
                  id={slot.id}
                  slotNum={idx + 1}
                  data={slot}
                  onChange={(id, d) => updateSlot(id, d)}
                  onRemove={removeSlot}
                  canRemove={slots.length > 1}
                />
              ))}
            </div>

            {/* Add button */}
            {slots.length < 4 && (
              <button style={g.addBtn} onClick={addSlot}>
                <span style={g.addIcon}>＋</span>
                <div>
                  <span style={g.addLabel}>Añadir mamografía</span>
                  <span style={g.addSub}>{4 - slots.length} espacio{4 - slots.length !== 1 ? "s" : ""} disponible{4 - slots.length !== 1 ? "s" : ""}</span>
                </div>
              </button>
            )}
          </div>

          <p style={g.disclaimer}>⚠️ Solo para uso de investigación — No sustituye diagnóstico médico profesional</p>
        </div>
      </div>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Mono:ital,wght@0,400;0,500;1,400&family=Syne:wght@600;700;800&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { background: #07070e; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 2px; }
        @keyframes spin { to { transform: rotate(360deg) } }
        @keyframes fadeUp { from { opacity:0; transform:translateY(10px) } to { opacity:1; transform:translateY(0) } }
        @keyframes fillIn { from { width: 0 } }
        @keyframes collapseIn {
          from { opacity:0; max-height:0; transform:translateY(-6px) }
          to   { opacity:1; max-height:600px; transform:translateY(0) }
        }
      `}</style>
    </div>
  )
}

/* ─── Styles ─────────────────────────────────────────────────────────────── */

const g = {
  page: { minHeight: "100vh", background: "#07070e", fontFamily: "'Syne', sans-serif", color: "#fff", position: "relative", overflow: "hidden" },
  bgGlow: { position: "fixed", inset: 0, pointerEvents: "none", zIndex: 0, background: "radial-gradient(ellipse 70% 50% at 15% 0%, rgba(255,59,92,0.06) 0%, transparent 65%), radial-gradient(ellipse 60% 70% at 85% 100%, rgba(100,210,255,0.04) 0%, transparent 65%)" },
  layout: { display: "flex", height: "100vh", position: "relative", zIndex: 1 },
  main: { flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" },

  header: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 22px", borderBottom: "1px solid rgba(255,255,255,0.06)", flexShrink: 0, gap: 14 },
  headerLeft: { display: "flex", alignItems: "center", gap: 12 },
  headerRight: { display: "flex", alignItems: "center", gap: 10 },
  sidebarToggle: { background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.5)", borderRadius: 7, padding: "7px 9px", cursor: "pointer" },
  logo: { width: 36, height: 36, borderRadius: 10, background: "linear-gradient(135deg,#ff3b5c,#c2185b)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 },
  title: { fontSize: "1.05rem", fontWeight: 800, letterSpacing: "-0.02em" },
  sub: { fontSize: "0.6rem", color: "rgba(255,255,255,0.28)", fontFamily: "'DM Mono',monospace", marginTop: 1 },
  globalChip: { display: "flex", alignItems: "center", gap: 7, padding: "5px 11px", borderRadius: 20, border: "1px solid", background: "rgba(0,0,0,0.4)", animation: "fadeUp 0.35s ease" },
  analyzeBtn: { background: "linear-gradient(135deg,#ff3b5c,#e91e8c)", color: "#fff", border: "none", borderRadius: 9, padding: "9px 18px", fontSize: "0.8rem", fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", fontFamily: "'Syne',sans-serif", boxShadow: "0 4px 18px rgba(255,59,92,0.3)", transition: "opacity 0.2s" },
  spin: { width: 13, height: 13, border: "2px solid rgba(255,255,255,0.3)", borderTopColor: "#fff", borderRadius: "50%", display: "inline-block", animation: "spin 0.7s linear infinite", marginRight: 8 },

  error: { background: "rgba(255,59,92,0.1)", borderBottom: "1px solid rgba(255,59,92,0.2)", color: "#ff3b5c", padding: "8px 22px", fontSize: "0.73rem", fontFamily: "'DM Mono',monospace" },

  slotsArea: { flex: 1, overflow: "auto", padding: "20px 22px", display: "flex", flexDirection: "column", gap: 14 },
  slotsGrid: { display: "grid", gap: 14, alignItems: "start" },

  addBtn: {
    display: "flex", alignItems: "center", gap: 14,
    background: "rgba(255,255,255,0.02)",
    border: "1.5px dashed rgba(255,255,255,0.1)",
    borderRadius: 12, padding: "14px 20px",
    cursor: "pointer", color: "#fff", width: "100%",
    transition: "border-color 0.2s, background 0.2s",
    fontFamily: "'Syne',sans-serif",
  },
  addIcon: { width: 36, height: 36, borderRadius: 9, background: "rgba(255,59,92,0.12)", border: "1px solid rgba(255,59,92,0.2)", display: "flex", alignItems: "center", justifyContent: "center", color: "#ff3b5c", fontSize: "1.2rem", flexShrink: 0 },
  addLabel: { display: "block", fontSize: "0.85rem", fontWeight: 700, color: "rgba(255,255,255,0.75)" },
  addSub: { display: "block", fontSize: "0.62rem", color: "rgba(255,255,255,0.25)", fontFamily: "'DM Mono',monospace", marginTop: 1 },

  disclaimer: { padding: "7px 22px", fontSize: "0.6rem", color: "rgba(255,255,255,0.15)", fontFamily: "'DM Mono',monospace", borderTop: "1px solid rgba(255,255,255,0.05)", textAlign: "center", flexShrink: 0 },
}

const sl = {
  card: { background: "rgba(255,255,255,0.026)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 14, overflow: "hidden", animation: "fadeUp 0.4s ease" },
  cardHeader: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "11px 14px", borderBottom: "1px solid rgba(255,255,255,0.05)" },
  cardNum: { display: "flex", alignItems: "center", gap: 8 },
  numBadge: { width: 22, height: 22, borderRadius: 6, background: "rgba(255,59,92,0.15)", border: "1px solid rgba(255,59,92,0.2)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.65rem", fontWeight: 700, color: "#ff3b5c", fontFamily: "'DM Mono',monospace" },
  cardTitle: { fontSize: "0.78rem", fontWeight: 700, color: "rgba(255,255,255,0.6)" },
  loadingChip: { display: "flex", alignItems: "center", gap: 5, fontSize: "0.62rem", color: "rgba(255,255,255,0.35)", fontFamily: "'DM Mono',monospace", background: "rgba(255,255,255,0.05)", borderRadius: 20, padding: "2px 8px" },
  miniSpinner: { width: 10, height: 10, border: "1.5px solid rgba(255,255,255,0.2)", borderTopColor: "#ff3b5c", borderRadius: "50%", display: "inline-block", animation: "spin 0.7s linear infinite" },
  iconBtn: { display: "flex", alignItems: "center", gap: 4, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.55)", borderRadius: 7, padding: "5px 9px", cursor: "pointer", fontSize: "0.68rem", fontFamily: "'Syne',sans-serif", fontWeight: 600 },
  iconBtnDanger: { display: "flex", alignItems: "center", gap: 4, background: "rgba(255,59,92,0.08)", border: "1px solid rgba(255,59,92,0.15)", color: "#ff3b5c", borderRadius: 7, padding: "5px 8px", cursor: "pointer", fontSize: "0.68rem", fontFamily: "'Syne',sans-serif", fontWeight: 600 },

  dropzone: { margin: 12, borderRadius: 10, border: "1.5px dashed rgba(255,255,255,0.08)", height: 180, overflow: "hidden", background: "rgba(0,0,0,0.2)", display: "flex", alignItems: "center", justifyContent: "center", transition: "border-color 0.2s" },
  previewImg: { width: "100%", height: "100%", objectFit: "cover" },
  dropHint: { display: "flex", flexDirection: "column", alignItems: "center", gap: 8 },
  dropText: { fontSize: "0.74rem", color: "rgba(255,255,255,0.25)", fontFamily: "'DM Mono',monospace" },
  dropSub: { fontSize: "0.6rem", color: "rgba(255,255,255,0.12)", fontFamily: "'DM Mono',monospace" },
}

const rp = {
  wrapper: { margin: "0 12px 12px", display: "flex", flexDirection: "column", gap: 0 },
  summaryRow: { display: "flex", alignItems: "center", justifyContent: "space-between", background: "rgba(255,255,255,0.03)", border: "1px solid", borderRadius: 9, padding: "10px 12px", cursor: "pointer", width: "100%", textAlign: "left", gap: 10, transition: "background 0.2s" },
  dot: { width: 10, height: 10, borderRadius: "50%", flexShrink: 0 },
  summaryText: { display: "flex", flexDirection: "column", gap: 2 },
  biradsScore: { fontSize: "0.9rem", fontWeight: 800, letterSpacing: "-0.01em" },
  biradsDesc: { fontSize: "0.62rem", color: "rgba(255,255,255,0.4)", fontFamily: "'DM Mono',monospace" },
  chevronWrap: { display: "flex", alignItems: "center", gap: 8, flexShrink: 0 },
  topPct: { fontSize: "0.82rem", fontWeight: 700, fontFamily: "'DM Mono',monospace" },
  chevron: { fontSize: "0.85rem", color: "rgba(255,255,255,0.3)", transition: "transform 0.25s ease", display: "inline-block" },
  detail: { background: "rgba(0,0,0,0.25)", borderRadius: "0 0 9px 9px", padding: "12px 12px 10px", display: "flex", flexDirection: "column", gap: 10, border: "1px solid rgba(255,255,255,0.06)", borderTop: "none", animation: "collapseIn 0.3s ease" },
  barRow: { display: "flex", flexDirection: "column", gap: 5 },
  barMeta: { display: "flex", alignItems: "center", justifyContent: "space-between" },
  barLabel: { fontSize: "0.64rem", color: "rgba(255,255,255,0.55)", fontFamily: "'DM Mono',monospace", display: "flex", alignItems: "center", gap: 6 },
  topPill: { background: "rgba(255,59,92,0.15)", color: "#ff3b5c", fontSize: "0.55rem", fontWeight: 700, padding: "1px 6px", borderRadius: 20, border: "1px solid rgba(255,59,92,0.2)" },
  barPct: { fontSize: "0.68rem", fontWeight: 700, fontFamily: "'DM Mono',monospace" },
  track: { height: 5, background: "rgba(255,255,255,0.06)", borderRadius: 20, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 20, animation: "fillIn 0.7s ease" },
}

const hs = {
  sidebar: { width: 230, flexShrink: 0, background: "rgba(255,255,255,0.022)", borderRight: "1px solid rgba(255,255,255,0.06)", display: "flex", flexDirection: "column", padding: "16px 12px", gap: 6, overflowY: "auto" },
  title: { fontSize: "0.58rem", letterSpacing: "0.18em", textTransform: "uppercase", color: "rgba(255,255,255,0.2)", fontFamily: "'DM Mono',monospace", marginBottom: 6, paddingLeft: 2 },
  empty: { fontSize: "0.68rem", color: "rgba(255,255,255,0.15)", textAlign: "center", fontFamily: "'DM Mono',monospace", marginTop: 20 },
  item: { display: "flex", alignItems: "center", gap: 8, padding: "8px 6px", borderRadius: 9, cursor: "pointer", border: "1px solid transparent", transition: "border-color 0.2s", background: "rgba(255,255,255,0.02)" },
  thumb: { width: 36, height: 36, borderRadius: 6, objectFit: "cover", flexShrink: 0, filter: "brightness(0.75)" },
  info: { flex: 1, overflow: "hidden" },
  name: { fontSize: "0.65rem", color: "rgba(255,255,255,0.65)", fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontFamily: "'DM Mono',monospace" },
  date: { fontSize: "0.58rem", color: "rgba(255,255,255,0.22)", fontFamily: "'DM Mono',monospace", marginTop: 2 },
  biradsTag: { fontSize: "0.58rem", fontWeight: 700, marginTop: 2, fontFamily: "'DM Mono',monospace" },
  del: { background: "none", border: "none", color: "rgba(255,255,255,0.18)", cursor: "pointer", fontSize: "0.65rem", padding: 3, flexShrink: 0 },
}

const vw = {
  overlay: { position: "fixed", inset: 0, background: "rgba(0,0,0,0.88)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", backdropFilter: "blur(6px)", animation: "fadeUp 0.2s ease" },
  panel: { width: "min(90vw,860px)", height: "min(90vh,680px)", background: "#0d0d18", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 16, display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "0 30px 80px rgba(0,0,0,0.7)" },
  toolbar: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 16px", borderBottom: "1px solid rgba(255,255,255,0.07)", flexShrink: 0 },
  toolbarTitle: { fontSize: "0.72rem", color: "rgba(255,255,255,0.35)", fontFamily: "'DM Mono',monospace", letterSpacing: "0.08em" },
  toolbarActions: { display: "flex", alignItems: "center", gap: 8 },
  toolBtn: { background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.55)", borderRadius: 7, padding: "5px 10px", cursor: "pointer", fontSize: "0.68rem", fontFamily: "'Syne',sans-serif", fontWeight: 600 },
  zoomLabel: { fontSize: "0.65rem", color: "rgba(255,255,255,0.3)", fontFamily: "'DM Mono',monospace", minWidth: 36, textAlign: "right" },
  closeBtn: { background: "rgba(255,59,92,0.1)", border: "1px solid rgba(255,59,92,0.2)", color: "#ff3b5c", borderRadius: 7, padding: "5px 9px", cursor: "pointer", fontSize: "0.75rem", fontWeight: 700 },
  canvas: { flex: 1, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", background: "#050509", position: "relative" },
  img: { maxWidth: "none", transformOrigin: "center center", transition: "transform 0.05s", userSelect: "none" },
  hint: { padding: "7px 16px", fontSize: "0.6rem", color: "rgba(255,255,255,0.18)", fontFamily: "'DM Mono',monospace", textAlign: "center", borderTop: "1px solid rgba(255,255,255,0.05)", flexShrink: 0 },
}