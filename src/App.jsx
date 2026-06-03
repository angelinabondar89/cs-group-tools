import { useState, useEffect } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  "https://ttqkylmtazterfnynmxg.supabase.co",
  "sb_publishable_-UjKxVfVjw4ILLesEHwJuA_I4lh-gzQ"
);

const WORKERS = [
  "Defrim Lami","Michael Debono","Roland Myftaraj","Mustafa Myftaraj",
  "Tarabosh Myftaraj","Hysen Bardho","Florenc Hyseni","Lucky Igbriwi",
  "Oleg Ciumacenco","Lamin Trawally","Biwash Chaudhary","Predrag Durkovic",
  "Aman Burtel","Samir Rai","Ismaila Konteh"
];

const STATUSES = ["in storage","in use","repair","lost"];

const STATUS_META = {
  "in storage": { color:"#10b981", bg:"#10b98118", label:"In Storage" },
  "in use":     { color:"#3b82f6", bg:"#3b82f618", label:"In Use" },
  "repair":     { color:"#f59e0b", bg:"#f59e0b18", label:"Repair" },
  "lost":       { color:"#ef4444", bg:"#ef444418", label:"Lost" },
};

const ACTION_META = {
  "issued":     { color:"#3b82f6", icon:"📤" },
  "returned":   { color:"#10b981", icon:"📥" },
  "repair":     { color:"#f59e0b", icon:"🔨" },
  "lost":       { color:"#ef4444", icon:"❌" },
  "note":       { color:"#8b5cf6", icon:"📝" },
};

function KPICard({ icon, label, value, sub, accent }) {
  return (
    <div style={{
      background:"#0d1117", border:"1px solid #1f2937",
      borderRadius:16, padding:"22px 24px", flex:1, minWidth:150,
      position:"relative", overflow:"hidden"
    }}>
      <div style={{position:"absolute",top:0,left:0,right:0,height:2,background:`linear-gradient(90deg,${accent},${accent}33)`}}/>
      <div style={{width:38,height:38,borderRadius:10,background:`${accent}15`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:17,marginBottom:14}}>{icon}</div>
      <div style={{fontSize:11,color:"#6b7280",marginBottom:5,letterSpacing:"0.05em",textTransform:"uppercase"}}>{label}</div>
      <div style={{fontSize:26,fontWeight:700,color:"#f9fafb",letterSpacing:"-0.02em",fontFamily:"'SF Mono',monospace"}}>{value}</div>
      {sub && <div style={{fontSize:11,color:"#374151",marginTop:3}}>{sub}</div>}
    </div>
  );
}

function exportToExcel(data, filename) {
  const headers = Object.keys(data[0]);
  const rows = data.map(r => headers.map(h => r[h] ?? ""));
  const csv = [headers, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g,'""')}"`).join(",")).join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = filename + ".csv"; a.click();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [tools, setTools] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("list");
  const [search, setSearch] = useState("");
  const [filterWorker, setFilterWorker] = useState("All");
  const [filterStatus, setFilterStatus] = useState("All");
  const [showForm, setShowForm] = useState(false);
  const [editTool, setEditTool] = useState(null);
  const [selectedTool, setSelectedTool] = useState(null);
  const [toolHistory, setToolHistory] = useState([]);
  const [form, setForm] = useState({ name:"", tag:"", value:"", assignee:"", status:"in storage", notes:"" });
  const [histSearch, setHistSearch] = useState("");

  useEffect(() => { fetchAll(); }, []);

  async function fetchAll() {
    setLoading(true);
    const [{ data: t }, { data: h }] = await Promise.all([
      supabase.from("tools").select("*").order("tag"),
      supabase.from("tool_history").select("*").order("created_at", { ascending: false })
    ]);
    setTools(t || []);
    setHistory(h || []);
    setLoading(false);
  }

  async function logHistory(tool, action, notes = "") {
    await supabase.from("tool_history").insert({
      tool_id: tool.id,
      tool_tag: tool.tag,
      tool_name: tool.name,
      action,
      assignee: tool.assignee || null,
      status: tool.status,
      notes,
    });
  }

  async function saveTool() {
    if (!form.name || !form.tag) return alert("Name and tag are required");
    const payload = {
      name: form.name, tag: form.tag,
      value: parseFloat(form.value)||0,
      assignee: form.assignee || null,
      status: form.status,
      notes: form.notes,
      date_of_issue: new Date().toISOString().split("T")[0]
    };
    if (editTool) {
      const changed = [];
      if (editTool.assignee !== payload.assignee) changed.push(payload.assignee ? `issued to ${payload.assignee}` : "returned to storage");
      if (editTool.status !== payload.status) changed.push(`status → ${payload.status}`);
      await supabase.from("tools").update(payload).eq("id", editTool.id);
      const action = payload.status === "repair" ? "repair"
        : payload.status === "lost" ? "lost"
        : payload.assignee && editTool.assignee !== payload.assignee ? "issued"
        : !payload.assignee && editTool.assignee ? "returned" : "note";
      if (changed.length > 0) await logHistory({...editTool,...payload}, action, changed.join("; ") + (form.notes ? ` — ${form.notes}` : ""));
    } else {
      const { data } = await supabase.from("tools").insert(payload).select().single();
      if (data) await logHistory(data, "issued", "Tool added to registry");
    }
    setShowForm(false); setEditTool(null);
    setForm({ name:"", tag:"", value:"", assignee:"", status:"in storage", notes:"" });
    fetchAll();
  }

  async function deleteTool(id) {
    if (!confirm("Delete this tool? History will also be deleted.")) return;
    await supabase.from("tools").delete().eq("id", id);
    fetchAll();
  }

  async function openToolHistory(tool) {
    const { data } = await supabase.from("tool_history")
      .select("*").eq("tool_id", tool.id).order("created_at", { ascending: false });
    setToolHistory(data || []);
    setSelectedTool(tool);
  }

  function openEdit(t) {
    setEditTool(t);
    setForm({ name:t.name, tag:t.tag, value:t.value||"", assignee:t.assignee||"", status:t.status||"in storage", notes:t.notes||"" });
    setShowForm(true);
  }

  const filtered = tools.filter(t => {
    if (filterWorker !== "All" && t.assignee !== filterWorker) return false;
    if (filterStatus !== "All" && t.status !== filterStatus) return false;
    if (search) {
      const q = search.toLowerCase();
      return t.name.toLowerCase().includes(q) || t.tag.toLowerCase().includes(q) || (t.assignee||"").toLowerCase().includes(q);
    }
    return true;
  });

  const filteredHistory = history.filter(h => {
    if (!histSearch) return true;
    const q = histSearch.toLowerCase();
    return (h.tool_name||"").toLowerCase().includes(q) || (h.tool_tag||"").toLowerCase().includes(q) || (h.assignee||"").toLowerCase().includes(q) || (h.action||"").toLowerCase().includes(q);
  });

  const totalValue = tools.reduce((s,t) => s+(t.value||0), 0);
  const inUse = tools.filter(t => t.status==="in use").length;
  const inStorage = tools.filter(t => t.status==="in storage").length;
  const inRepair = tools.filter(t => t.status==="repair").length;

  const byWorker = WORKERS.map(w => ({
    name: w, tools: tools.filter(t => t.assignee === w)
  })).filter(w => w.tools.length > 0);

  const inp = {
    background:"#161b22", border:"1px solid #30363d", borderRadius:8,
    color:"#f0f6fc", padding:"10px 14px", fontSize:14, outline:"none",
    width:"100%", boxSizing:"border-box"
  };

  const tabBtn = (k, label, count) => (
    <button key={k} onClick={()=>setTab(k)} style={{
      padding:"8px 18px", borderRadius:8, border:"none", cursor:"pointer",
      fontSize:13, fontWeight:600, transition:"all 0.15s",
      background: tab===k ? "#6366f1" : "transparent",
      color: tab===k ? "white" : "#6b7280", display:"flex", gap:6, alignItems:"center"
    }}>
      {label}
      {count != null && <span style={{background: tab===k ? "#ffffff30":"#1f2937", borderRadius:10, padding:"1px 7px", fontSize:11}}>{count}</span>}
    </button>
  );

  const formatDate = (d) => d ? new Date(d).toLocaleDateString("en-GB", {day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}) : "—";

  return (
    <div style={{minHeight:"100vh", background:"#010409", color:"#f0f6fc", fontFamily:"-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif"}}>
      <style>{`
        select option{background:#161b22} tr:hover td{background:#0d1117!important}
        input:focus,select:focus{border-color:#6366f1!important;outline:none}
        ::-webkit-scrollbar{width:5px;height:5px} ::-webkit-scrollbar-track{background:#0d1117} ::-webkit-scrollbar-thumb{background:#30363d;border-radius:3px}
      `}</style>

      {/* NAV */}
      <div style={{borderBottom:"1px solid #21262d",padding:"0 32px",display:"flex",alignItems:"center",gap:16,height:58,background:"#010409",position:"sticky",top:0,zIndex:50}}>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <div style={{width:32,height:32,background:"linear-gradient(135deg,#6366f1,#8b5cf6)",borderRadius:8,display:"flex",alignItems:"center",justifyContent:"center",fontSize:15}}>🔧</div>
          <div>
            <div style={{fontWeight:700,fontSize:14,letterSpacing:"-0.02em"}}>CS Group</div>
            <div style={{fontSize:10,color:"#484f58",marginTop:-2}}>Tool Tracker</div>
          </div>
        </div>
        <div style={{display:"flex",gap:2,marginLeft:20,background:"#0d1117",borderRadius:10,padding:3}}>
          {tabBtn("list","All Tools", tools.length)}
          {tabBtn("byworker","By Worker", byWorker.length)}
          {tabBtn("history","History", history.length)}
        </div>
        <div style={{marginLeft:"auto",display:"flex",gap:10}}>
          {tab==="list" && (
            <button onClick={()=>exportToExcel(tools.map(t=>({Tag:t.tag,Name:t.name,"Value (€)":t.value||0,"Assigned To":t.assignee||"","Status":t.status,"Date of Issue":t.date_of_issue||"",Notes:t.notes||""})),"tools-registry")} style={{
              background:"#1f2937",border:"1px solid #30363d",borderRadius:8,color:"#9ca3af",padding:"8px 14px",cursor:"pointer",fontSize:12,fontWeight:600
            }}>⬇ Export CSV</button>
          )}
          {tab==="history" && (
            <button onClick={()=>exportToExcel(history.map(h=>({Date:formatDate(h.created_at),Tag:h.tool_tag,Tool:h.tool_name,Action:h.action,"Assigned To":h.assignee||"",Status:h.status,Notes:h.notes||""})),"tools-history")} style={{
              background:"#1f2937",border:"1px solid #30363d",borderRadius:8,color:"#9ca3af",padding:"8px 14px",cursor:"pointer",fontSize:12,fontWeight:600
            }}>⬇ Export CSV</button>
          )}
          <button onClick={()=>{setEditTool(null);setForm({name:"",tag:"",value:"",assignee:"",status:"in storage",notes:""});setShowForm(true);}} style={{
            background:"linear-gradient(135deg,#6366f1,#8b5cf6)",border:"none",borderRadius:9,color:"white",
            padding:"9px 20px",cursor:"pointer",fontWeight:700,fontSize:13,boxShadow:"0 0 20px #6366f130"
          }}>+ Add Tool</button>
        </div>
      </div>

      <div style={{padding:"26px 32px"}}>

        {/* KPI */}
        <div style={{display:"flex",gap:12,marginBottom:26,flexWrap:"wrap"}}>
          <KPICard icon="🔧" label="Total Tools" value={tools.length} sub={`${filtered.length} matching filter`} accent="#6366f1"/>
          <KPICard icon="⚡" label="In Use" value={inUse} sub="Assigned to workers" accent="#3b82f6"/>
          <KPICard icon="📦" label="In Storage" value={inStorage} sub="Available" accent="#10b981"/>
          <KPICard icon="🔨" label="In Repair" value={inRepair} sub="Under maintenance" accent="#f59e0b"/>
          <KPICard icon="💶" label="Total Value" value={`€${totalValue.toLocaleString("en",{minimumFractionDigits:2,maximumFractionDigits:2})}`} sub="Asset portfolio" accent="#ec4899"/>
        </div>

        {/* ALL TOOLS */}
        {tab==="list" && (
          <div>
            <div style={{display:"flex",gap:10,marginBottom:16,flexWrap:"wrap",alignItems:"center"}}>
              <div style={{position:"relative",flex:1,minWidth:220}}>
                <span style={{position:"absolute",left:12,top:"50%",transform:"translateY(-50%)",color:"#484f58",fontSize:14}}>🔍</span>
                <input placeholder="Search name, tag, worker..." value={search} onChange={e=>setSearch(e.target.value)} style={{...inp,paddingLeft:36}}/>
              </div>
              <select value={filterWorker} onChange={e=>setFilterWorker(e.target.value)} style={{...inp,width:200}}>
                <option>All</option>{WORKERS.map(w=><option key={w}>{w}</option>)}
              </select>
              <select value={filterStatus} onChange={e=>setFilterStatus(e.target.value)} style={{...inp,width:150}}>
                <option>All</option>{STATUSES.map(s=><option key={s}>{s}</option>)}
              </select>
              <span style={{fontSize:12,color:"#484f58"}}>{filtered.length} tools</span>
            </div>
            {loading ? <div style={{textAlign:"center",padding:60,color:"#484f58"}}>Loading...</div> : (
              <div style={{background:"#0d1117",borderRadius:14,overflow:"hidden",border:"1px solid #21262d"}}>
                <table style={{width:"100%",borderCollapse:"collapse"}}>
                  <thead>
                    <tr>{["Tag","Tool Name","Value","Assigned To","Status","Date of Issue","Notes",""].map(h=>(
                      <th key={h} style={{padding:"11px 16px",fontSize:11,color:"#484f58",textTransform:"uppercase",letterSpacing:"0.07em",textAlign:"left",borderBottom:"1px solid #21262d",background:"#080c12",fontWeight:600}}>{h}</th>
                    ))}</tr>
                  </thead>
                  <tbody>
                    {filtered.map(t => {
                      const sm = STATUS_META[t.status]||STATUS_META["in storage"];
                      return (
                        <tr key={t.id}>
                          <td style={{padding:"11px 16px",borderBottom:"1px solid #161b22"}}>
                            <span style={{fontFamily:"monospace",fontSize:12,color:"#818cf8",fontWeight:700}}>{t.tag}</span>
                          </td>
                          <td style={{padding:"11px 16px",borderBottom:"1px solid #161b22",fontSize:13,fontWeight:500,color:"#e6edf3"}}>
                            <span style={{cursor:"pointer",borderBottom:"1px dashed #30363d"}} onClick={()=>openToolHistory(t)}>{t.name}</span>
                          </td>
                          <td style={{padding:"11px 16px",borderBottom:"1px solid #161b22",fontSize:13,fontFamily:"monospace",color:"#c9d1d9"}}>€{(t.value||0).toLocaleString("en",{minimumFractionDigits:2,maximumFractionDigits:2})}</td>
                          <td style={{padding:"11px 16px",borderBottom:"1px solid #161b22",fontSize:13,color:t.assignee?"#e6edf3":"#30363d"}}>{t.assignee||"—"}</td>
                          <td style={{padding:"11px 16px",borderBottom:"1px solid #161b22"}}>
                            <span style={{fontSize:11,padding:"3px 10px",borderRadius:20,background:sm.bg,color:sm.color,fontWeight:600}}>{sm.label}</span>
                          </td>
                          <td style={{padding:"11px 16px",borderBottom:"1px solid #161b22",fontSize:12,color:"#484f58"}}>{t.date_of_issue||"—"}</td>
                          <td style={{padding:"11px 16px",borderBottom:"1px solid #161b22",fontSize:12,color:"#484f58",maxWidth:140,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{t.notes||"—"}</td>
                          <td style={{padding:"11px 16px",borderBottom:"1px solid #161b22"}}>
                            <div style={{display:"flex",gap:6}}>
                              <button onClick={()=>openToolHistory(t)} style={{background:"#161b22",border:"1px solid #30363d",borderRadius:6,color:"#8b5cf6",padding:"4px 10px",cursor:"pointer",fontSize:11,fontWeight:600}}>History</button>
                              <button onClick={()=>openEdit(t)} style={{background:"#161b22",border:"1px solid #30363d",borderRadius:6,color:"#c9d1d9",padding:"4px 10px",cursor:"pointer",fontSize:11}}>Edit</button>
                              <button onClick={()=>deleteTool(t.id)} style={{background:"#160a0a",border:"1px solid #3d1515",borderRadius:6,color:"#ef4444",padding:"4px 10px",cursor:"pointer",fontSize:11}}>Del</button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* BY WORKER */}
        {tab==="byworker" && (
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(280px,1fr))",gap:14}}>
            {byWorker.length===0 ? <div style={{color:"#484f58",gridColumn:"1/-1",textAlign:"center",padding:60}}>No tools assigned yet.</div>
            : byWorker.map(w => {
              const wVal = w.tools.reduce((s,t)=>s+(t.value||0),0);
              return (
                <div key={w.name} style={{background:"#0d1117",borderRadius:14,padding:20,border:"1px solid #21262d"}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:14}}>
                    <div>
                      <div style={{fontWeight:700,fontSize:14,color:"#f0f6fc"}}>{w.name}</div>
                      <div style={{fontSize:11,color:"#484f58",marginTop:2}}>{w.tools.length} tool{w.tools.length>1?"s":""}</div>
                    </div>
                    <div style={{fontSize:13,fontFamily:"monospace",color:"#818cf8",fontWeight:700}}>€{wVal.toLocaleString("en",{minimumFractionDigits:2})}</div>
                  </div>
                  {w.tools.map(t => {
                    const sm = STATUS_META[t.status]||STATUS_META["in storage"];
                    return (
                      <div key={t.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 10px",borderRadius:8,background:"#080c12",border:"1px solid #21262d",marginBottom:6}}>
                        <div>
                          <div style={{fontSize:12,color:"#e6edf3",fontWeight:500}}>{t.name}</div>
                          <div style={{fontSize:10,color:"#818cf8",fontFamily:"monospace",marginTop:1}}>{t.tag}</div>
                        </div>
                        <span style={{fontSize:10,padding:"3px 8px",borderRadius:12,background:sm.bg,color:sm.color,fontWeight:600}}>{sm.label}</span>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}

        {/* HISTORY */}
        {tab==="history" && (
          <div>
            <div style={{display:"flex",gap:10,marginBottom:16,alignItems:"center"}}>
              <div style={{position:"relative",flex:1,maxWidth:360}}>
                <span style={{position:"absolute",left:12,top:"50%",transform:"translateY(-50%)",color:"#484f58",fontSize:14}}>🔍</span>
                <input placeholder="Search history..." value={histSearch} onChange={e=>setHistSearch(e.target.value)} style={{...inp,paddingLeft:36}}/>
              </div>
              <span style={{fontSize:12,color:"#484f58"}}>{filteredHistory.length} records</span>
            </div>
            <div style={{background:"#0d1117",borderRadius:14,overflow:"hidden",border:"1px solid #21262d"}}>
              <table style={{width:"100%",borderCollapse:"collapse"}}>
                <thead>
                  <tr>{["Date & Time","Tag","Tool Name","Action","Assigned To","Status","Notes"].map(h=>(
                    <th key={h} style={{padding:"11px 16px",fontSize:11,color:"#484f58",textTransform:"uppercase",letterSpacing:"0.07em",textAlign:"left",borderBottom:"1px solid #21262d",background:"#080c12",fontWeight:600}}>{h}</th>
                  ))}</tr>
                </thead>
                <tbody>
                  {filteredHistory.map(h => {
                    const am = ACTION_META[h.action]||ACTION_META["note"];
                    const sm = STATUS_META[h.status]||STATUS_META["in storage"];
                    return (
                      <tr key={h.id}>
                        <td style={{padding:"10px 16px",borderBottom:"1px solid #161b22",fontSize:12,color:"#484f58",whiteSpace:"nowrap",fontFamily:"monospace"}}>{formatDate(h.created_at)}</td>
                        <td style={{padding:"10px 16px",borderBottom:"1px solid #161b22"}}>
                          <span style={{fontFamily:"monospace",fontSize:12,color:"#818cf8",fontWeight:700}}>{h.tool_tag}</span>
                        </td>
                        <td style={{padding:"10px 16px",borderBottom:"1px solid #161b22",fontSize:13,color:"#e6edf3",fontWeight:500}}>{h.tool_name}</td>
                        <td style={{padding:"10px 16px",borderBottom:"1px solid #161b22"}}>
                          <span style={{fontSize:12,color:am.color,fontWeight:600}}>{am.icon} {h.action}</span>
                        </td>
                        <td style={{padding:"10px 16px",borderBottom:"1px solid #161b22",fontSize:13,color:h.assignee?"#e6edf3":"#30363d"}}>{h.assignee||"—"}</td>
                        <td style={{padding:"10px 16px",borderBottom:"1px solid #161b22"}}>
                          <span style={{fontSize:11,padding:"3px 10px",borderRadius:20,background:sm.bg,color:sm.color,fontWeight:600}}>{sm.label}</span>
                        </td>
                        <td style={{padding:"10px 16px",borderBottom:"1px solid #161b22",fontSize:12,color:"#484f58",maxWidth:200,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{h.notes||"—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* TOOL HISTORY MODAL */}
      {selectedTool && (
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.85)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000,backdropFilter:"blur(4px)"}} onClick={()=>setSelectedTool(null)}>
          <div style={{background:"#0d1117",borderRadius:18,padding:0,width:580,maxHeight:"80vh",border:"1px solid #30363d",boxShadow:"0 25px 60px rgba(0,0,0,0.7)",display:"flex",flexDirection:"column",overflow:"hidden"}} onClick={e=>e.stopPropagation()}>
            <div style={{padding:"20px 24px",borderBottom:"1px solid #21262d",display:"flex",justifyContent:"space-between",alignItems:"center",background:"#080c12"}}>
              <div>
                <div style={{fontSize:11,color:"#818cf8",fontFamily:"monospace",fontWeight:700,marginBottom:3}}>{selectedTool.tag}</div>
                <div style={{fontSize:16,fontWeight:700,color:"#f0f6fc"}}>{selectedTool.name}</div>
                <div style={{fontSize:12,color:"#484f58",marginTop:2}}>€{(selectedTool.value||0).toLocaleString("en",{minimumFractionDigits:2})} · {selectedTool.assignee||"In Storage"}</div>
              </div>
              <div style={{display:"flex",gap:8,alignItems:"center"}}>
                <button onClick={()=>exportToExcel(toolHistory.map(h=>({Date:formatDate(h.created_at),Action:h.action,"Assigned To":h.assignee||"",Status:h.status,Notes:h.notes||""})), `history-${selectedTool.tag}`)} style={{background:"#1f2937",border:"1px solid #30363d",borderRadius:7,color:"#9ca3af",padding:"6px 12px",cursor:"pointer",fontSize:11,fontWeight:600}}>⬇ Export</button>
                <button onClick={()=>setSelectedTool(null)} style={{background:"none",border:"none",color:"#484f58",cursor:"pointer",fontSize:20}}>✕</button>
              </div>
            </div>
            <div style={{overflowY:"auto",flex:1,padding:"16px 24px"}}>
              {toolHistory.length===0 ? <div style={{textAlign:"center",color:"#484f58",padding:40}}>No history recorded yet.</div>
              : toolHistory.map((h,i) => {
                const am = ACTION_META[h.action]||ACTION_META["note"];
                return (
                  <div key={h.id} style={{display:"flex",gap:14,marginBottom:16,position:"relative"}}>
                    <div style={{display:"flex",flexDirection:"column",alignItems:"center"}}>
                      <div style={{width:32,height:32,borderRadius:50,background:`${am.color}18`,border:`1px solid ${am.color}40`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:14,flexShrink:0}}>{am.icon}</div>
                      {i < toolHistory.length-1 && <div style={{width:1,flex:1,background:"#21262d",marginTop:4}}/>}
                    </div>
                    <div style={{flex:1,paddingBottom:8}}>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                        <span style={{fontSize:13,fontWeight:600,color:am.color}}>{h.action}</span>
                        <span style={{fontSize:11,color:"#484f58",fontFamily:"monospace"}}>{formatDate(h.created_at)}</span>
                      </div>
                      {h.assignee && <div style={{fontSize:12,color:"#c9d1d9",marginTop:2}}>👤 {h.assignee}</div>}
                      {h.notes && <div style={{fontSize:12,color:"#484f58",marginTop:3,fontStyle:"italic"}}>{h.notes}</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ADD/EDIT MODAL */}
      {showForm && (
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.85)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000,backdropFilter:"blur(4px)"}}>
          <div style={{background:"#0d1117",borderRadius:18,padding:32,width:460,border:"1px solid #30363d",boxShadow:"0 25px 60px rgba(0,0,0,0.7)"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:24}}>
              <h3 style={{margin:0,fontSize:16,fontWeight:700,color:"#f0f6fc"}}>{editTool?"Edit Tool":"Add New Tool"}</h3>
              <button onClick={()=>{setShowForm(false);setEditTool(null);}} style={{background:"none",border:"none",color:"#484f58",cursor:"pointer",fontSize:20}}>✕</button>
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:14}}>
              {[["Tool Name *","name","text","e.g. Angle Grinder Makita 230mm"],["Inventory Tag *","tag","text","e.g. INV-024"],["Value (€)","value","number","0.00"]].map(([label,key,type,ph])=>(
                <div key={key}>
                  <div style={{fontSize:12,color:"#6b7280",marginBottom:5,fontWeight:500}}>{label}</div>
                  <input value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})} type={type} placeholder={ph} style={inp}/>
                </div>
              ))}
              <div>
                <div style={{fontSize:12,color:"#6b7280",marginBottom:5,fontWeight:500}}>Assigned To</div>
                <select value={form.assignee} onChange={e=>setForm({...form,assignee:e.target.value})} style={inp}>
                  <option value="">— In Storage —</option>
                  {WORKERS.map(w=><option key={w}>{w}</option>)}
                </select>
              </div>
              <div>
                <div style={{fontSize:12,color:"#6b7280",marginBottom:5,fontWeight:500}}>Status</div>
                <select value={form.status} onChange={e=>setForm({...form,status:e.target.value})} style={inp}>
                  {STATUSES.map(s=><option key={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <div style={{fontSize:12,color:"#6b7280",marginBottom:5,fontWeight:500}}>Notes / Comment</div>
                <input value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} placeholder="Optional notes (saved to history)" style={inp}/>
              </div>
            </div>
            <div style={{display:"flex",gap:10,marginTop:24}}>
              <button onClick={saveTool} style={{flex:1,background:"linear-gradient(135deg,#6366f1,#8b5cf6)",border:"none",borderRadius:10,color:"white",padding:"12px",cursor:"pointer",fontWeight:700,fontSize:14,boxShadow:"0 4px 15px #6366f130"}}>
                {editTool?"Save Changes":"Add Tool"}
              </button>
              <button onClick={()=>{setShowForm(false);setEditTool(null);}} style={{flex:1,background:"#161b22",border:"1px solid #30363d",borderRadius:10,color:"#8b949e",padding:"12px",cursor:"pointer",fontSize:14}}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
