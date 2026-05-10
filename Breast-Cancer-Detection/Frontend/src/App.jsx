import { useState, useEffect } from "react"
import axios from "axios"

const API = "http://localhost:8000"

export default function App() {
  const [image, setImage]     = useState(null)
  const [preview, setPreview] = useState(null)
  const [results, setResults] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState(null)
  const [history, setHistory] = useState([])
  const [selected, setSelected] = useState(null)

  useEffect(() => { fetchHistory() }, [])

  const fetchHistory = async () => {
    const res = await axios.get(`${API}/history`)
    setHistory(res.data)
  }

  const handleFile = (e) => {
    const file = e.target.files[0]
    if (!file) return
    setImage(file)
    setPreview(URL.createObjectURL(file))
    setResults(null)
    setSelected(null)
  }

  const handleDiscard = () => {
    setImage(null)
    setPreview(null)
    setResults(null)
    setError(null)
  }

  const handleAnalyze = async () => {
    if (!image) return
    setLoading(true)
    setError(null)
    try {
      const form = new FormData()
      form.append("file", image)
      const res = await axios.post(`${API}/predict`, form)
      setResults(res.data.predictions)
      fetchHistory()
    } catch {
      setError("Error al conectar con el servidor.")
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteHistory = async (id, e) => {
    e.stopPropagation()
    await axios.delete(`${API}/history/${id}`)
    setHistory(h => h.filter(i => i._id !== id))
    if (selected?._id === id) setSelected(null)
  }

  const handleSelectHistory = (item) => {
    setSelected(item)
    setResults(item.predictions)
    setPreview(`data:image/jpeg;base64,${item.image}`)
    setImage(null)
  }

  const sorted = results
    ? Object.entries(results).sort((a, b) => b[1] - a[1])
    : []

  const topLabel = sorted[0]?.[0] ?? ""

  return (
    <div style={s.page}>
      <div style={s.layout}>

        {/* ── HISTORIAL (izquierda) ── */}
        <aside style={s.sidebar}>
          <h2 style={s.sidebarTitle}>🗂 Historial</h2>
          {history.length === 0
            ? <p style={s.sidebarEmpty}>Sin análisis previos</p>
            : history.map(item => (
              <div
                key={item._id}
                onClick={() => handleSelectHistory(item)}
                style={{...s.histItem, border: selected?._id === item._id ? "2px solid #e91e8c" : "2px solid transparent"}}
              >
                <img
                  src={`data:image/jpeg;base64,${item.image}`}
                  alt="hist"
                  style={s.histThumb}
                />
                <div style={s.histInfo}>
                  <p style={s.histName}>{item.filename}</p>
                  <p style={s.histDate}>{new Date(item.timestamp).toLocaleString()}</p>
                  <p style={{...s.histTop, color: item.predictions[Object.entries(item.predictions).sort((a,b)=>b[1]-a[1])[0][0]] && Object.entries(item.predictions).sort((a,b)=>b[1]-a[1])[0][0].includes("Malignant") ? "#e91e8c" : "#4caf93"}}>
                    {Object.entries(item.predictions).sort((a,b)=>b[1]-a[1])[0][0]}
                  </p>
                </div>
                <button onClick={(e) => handleDeleteHistory(item._id, e)} style={s.histDelete}>🗑</button>
              </div>
            ))
          }
        </aside>

        {/* ── CONTENIDO PRINCIPAL ── */}
        <main style={s.main}>

          {/* Header */}
          <div style={s.header}>
            <span style={s.headerIcon}>🏥</span>
            <div>
              <h1 style={s.title}>Clasificador de Densidad de Cancer de Mama</h1>
              <p style={s.subtitle}>Sube una mamografía para analizar densidad y malignidad</p>
            </div>
          </div>

          <div style={s.body}>
            {/* Upload */}
            <div style={s.left}>
              <div style={s.uploadWrapper}>
                <label style={s.uploadBox}>
                  {preview
                    ? <img src={preview} alt="preview" style={s.previewImg} />
                    : <div style={s.uploadHint}>
                        <span style={{fontSize:32}}>📂</span>
                        <span>Haz clic para subir imagen</span>
                      </div>
                  }
                  <input type="file" accept="image/*" onChange={handleFile} style={s.hidden} />
                </label>

                {/* Botón descartar */}
                {preview && (
                  <button onClick={handleDiscard} style={s.discardBtn} title="Descartar imagen">
                    ✕
                  </button>
                )}
              </div>

              <button
                onClick={handleAnalyze}
                disabled={!image || loading}
                style={{...s.analyzeBtn, opacity: (!image || loading) ? 0.5 : 1}}
              >
                {loading ? "⏳ Analizando..." : "🔬 Analizar imagen"}
              </button>
              {error && <p style={s.error}>{error}</p>}
            </div>

            {/* Resultados */}
            <div style={s.right}>
              <h3 style={s.resultsTitle}>📊 Resultados</h3>
              {sorted.length === 0
                ? <div style={s.placeholder}>
                    <span style={{fontSize:40}}>🩻</span>
                    <p>Los resultados aparecerán aquí</p>
                  </div>
                : <div style={s.resultsGrid}>
                    {sorted.map(([label, pct]) => {
                      const isMalignant = label.includes("Malignant")
                      const isTop = label === topLabel
                      return (
                        <div key={label} style={{
                          ...s.resultCard,
                          borderColor: isTop ? (isMalignant ? "#e91e8c" : "#4caf93") : "#fce4ec",
                          background: isTop ? (isMalignant ? "#fce4ec" : "#e8f5e9") : "#fff",
                        }}>
                          <div style={s.cardTop}>
                            <span style={s.cardIcon}>{isMalignant ? "⚠️" : "✅"}</span>
                            <span style={{...s.cardLabel, color: isMalignant ? "#880e4f" : "#1b5e20"}}>{label}</span>
                            {isTop && <span style={{...s.topBadge, background: isMalignant ? "#e91e8c" : "#4caf93"}}>TOP</span>}
                          </div>
                          <div style={s.barBg}>
                            <div style={{...s.barFill, width:`${pct}%`, background: isMalignant ? "#e91e8c" : "#4caf93"}} />
                          </div>
                          <span style={{...s.cardPct, color: isMalignant ? "#e91e8c" : "#4caf93"}}>{pct}%</span>
                        </div>
                      )
                    })}
                  </div>
              }
            </div>
          </div>

          <p style={s.disclaimer}>⚠️ Solo para uso de investigación. No sustituye diagnóstico médico profesional.</p>
        </main>
      </div>
    </div>
  )
}

const s = {
  page:         { minHeight:"100vh", background:"#fdf6f9", fontFamily:"Inter, sans-serif" },
  layout:       { display:"flex", height:"100vh", overflow:"hidden" },

  // Sidebar
  sidebar:      { width:260, background:"#fff", borderRight:"1px solid #fce4ec", display:"flex", flexDirection:"column", padding:16, gap:8, overflowY:"auto" },
  sidebarTitle: { fontSize:"0.95rem", color:"#880e4f", fontWeight:700, marginBottom:4 },
  sidebarEmpty: { color:"#c2a0b0", fontSize:"0.82rem", textAlign:"center", marginTop:20 },
  histItem:     { display:"flex", alignItems:"center", gap:8, padding:"8px", borderRadius:10, cursor:"pointer", background:"#fdf6f9", transition:"border 0.2s" },
  histThumb:    { width:44, height:44, borderRadius:6, objectFit:"cover", flexShrink:0 },
  histInfo:     { flex:1, overflow:"hidden" },
  histName:     { fontSize:"0.72rem", color:"#5a2a3a", fontWeight:600, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" },
  histDate:     { fontSize:"0.65rem", color:"#b07090" },
  histTop:      { fontSize:"0.65rem", fontWeight:600, marginTop:2 },
  histDelete:   { background:"none", border:"none", cursor:"pointer", fontSize:"0.85rem", color:"#c2607a", padding:4, flexShrink:0 },

  // Main
  main:         { flex:1, display:"flex", flexDirection:"column", padding:20, overflow:"auto" },
  header:       { display:"flex", alignItems:"center", gap:14, background:"linear-gradient(135deg,#fce4ec,#fff)", borderRadius:10, padding:"12px 18px", marginBottom:16, borderLeft:"4px solid #e91e8c" },
  headerIcon:   { fontSize:36 },
  title:        { margin:0, fontSize:"1.2rem", color:"#880e4f", fontWeight:700 },
  subtitle:     { margin:0, fontSize:"0.78rem", color:"#ad5275" },
  body:         { display:"flex", gap:20, flex:1 },

  // Upload
  left:         { width:260, display:"flex", flexDirection:"column", gap:10, flexShrink:0 },
  uploadWrapper:{ position:"relative" },
  uploadBox:    { display:"flex", alignItems:"center", justifyContent:"center", border:"2px dashed #f48fb1", borderRadius:10, height:220, background:"#fff0f5", cursor:"pointer", overflow:"hidden" },
  uploadHint:   { display:"flex", flexDirection:"column", alignItems:"center", gap:6, color:"#c2607a", fontSize:"0.85rem" },
  previewImg:   { width:"100%", height:"100%", objectFit:"cover" },
  hidden:       { display:"none" },
  discardBtn:   { position:"absolute", top:8, right:8, background:"#e91e8c", color:"#fff", border:"none", borderRadius:"50%", width:26, height:26, cursor:"pointer", fontWeight:700, fontSize:"0.85rem", display:"flex", alignItems:"center", justifyContent:"center" },
  analyzeBtn:   { background:"#e91e8c", color:"#fff", border:"none", borderRadius:8, padding:"10px 0", fontWeight:700, fontSize:"0.95rem", cursor:"pointer" },
  error:        { color:"#c62828", fontSize:"0.78rem", textAlign:"center" },

  // Results
  right:        { flex:1 },
  resultsTitle: { margin:"0 0 10px", color:"#880e4f", fontSize:"1rem", fontWeight:700 },
  placeholder:  { display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", height:"70%", color:"#c2a0b0", gap:8, fontSize:"0.88rem" },
  resultsGrid:  { display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 },
  resultCard:   { border:"2px solid #fce4ec", borderRadius:10, padding:"10px 12px", display:"flex", flexDirection:"column", gap:6 },
  cardTop:      { display:"flex", alignItems:"center", gap:6 },
  cardIcon:     { fontSize:"0.9rem" },
  cardLabel:    { fontSize:"0.72rem", fontWeight:600, flex:1 },
  topBadge:     { color:"#fff", fontSize:"0.6rem", fontWeight:700, padding:"2px 6px", borderRadius:20 },
  barBg:        { background:"#fce4ec", borderRadius:20, height:8, overflow:"hidden" },
  barFill:      { height:"100%", borderRadius:20, transition:"width 0.6s ease" },
  cardPct:      { fontSize:"0.78rem", fontWeight:700, textAlign:"right" },

  disclaimer:   { textAlign:"center", fontSize:"0.7rem", color:"#b07090", marginTop:12 },
}