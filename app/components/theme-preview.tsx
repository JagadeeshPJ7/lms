"use client";
import {useEffect,useState} from "react";

const palettes=[
  {
    "id": "navy",
    "name": "Navy & champagne",
    "detail": "Navy · lavender · champagne",
    "colors": [
      "#17253D",
      "#4B477F",
      "#E1C18A"
    ],
    "bg": "#F7F6F3"
  },
  {
    "id": "royal",
    "name": "Royal blue & teal",
    "detail": "Royal blue · teal · white",
    "colors": [
      "#122E51",
      "#2357AB",
      "#90DDCC"
    ],
    "bg": "#F4F7FB"
  },
  {
    "id": "emerald",
    "name": "Charcoal & emerald",
    "detail": "Charcoal · emerald · cream",
    "colors": [
      "#26322F",
      "#19634D",
      "#E9D8AE"
    ],
    "bg": "#F6F5EE"
  },
  {
    "id": "skillarc",
    "name": "Violet & amber",
    "detail": "Soft violet · amber · white",
    "colors": [
      "#FFFFFF",
      "#6247C7",
      "#F4BB59"
    ],
    "bg": "#F5F5FA"
  }
] as const;
type Palette=typeof palettes[number]["id"];
const isPalette=(value:string|null):value is Palette => palettes.some(p=>p.id===value);

export function ThemePreview(){
  const [selected,setSelected]=useState<Palette>("royal");
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    let saved:string|null=null;
    try{saved=localStorage.getItem("inavap-preview-palette");}catch{}
    const query=new URLSearchParams(window.location.search).get("theme");
    if(isPalette(query))setSelected(query);
    else if(isPalette(saved))setSelected(saved);
  },[]);
  useEffect(()=>{
    const palette=palettes.find(p=>p.id===selected)!;
    document.documentElement.dataset.previewTheme=selected;
    const meta=document.querySelector('meta[name="theme-color"]');
    if(meta)meta.setAttribute("content",palette.bg);
    try{localStorage.setItem("inavap-preview-palette",selected);}catch{}
  },[selected]);
  return <aside className="theme-preview" aria-label="Preview color palettes" onKeyDown={e=>{if(e.key==="Escape")setOpen(false);}}>
    {open&&<section className="theme-preview-panel" id="theme-preview-options">
      <h2>Compare color palettes</h2>
      <p>Preview-only. Switch themes without changing any live records.</p>
      <div className="theme-preview-options">
        {palettes.map(p=><button type="button" className="theme-preview-option" key={p.id} aria-pressed={selected===p.id} onClick={()=>setSelected(p.id)}>
          <span className="theme-preview-swatches" aria-hidden="true">{p.colors.map(c=><i key={c} style={{backgroundColor:c}}/>)}</span>
          <span>{p.name}<small style={{display:"block",fontWeight:400,color:"var(--muted)",marginTop:3}}>{p.detail}</small></span>
          {selected===p.id&&<span className="selected-mark" aria-hidden="true">✓</span>}
        </button>)}
      </div>
    </section>}
    <button type="button" className="theme-preview-toggle" aria-expanded={open} aria-controls={open?"theme-preview-options":undefined} onClick={()=>setOpen(v=>!v)}><span aria-hidden="true">◈</span>{palettes.find(p=>p.id===selected)?.name} · {open?"Close":"Compare"}</button>
  </aside>;
}
