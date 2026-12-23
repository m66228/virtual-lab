"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import Icon from "./icon";
import ExperimentWorkspace from "./experiment-workspace";
import SandboxBuilder from "./sandbox-builder";
import { useLab } from "./lab-provider";
import { experiments, findExperiment, subjectInfo, type Subject } from "@/lib/labs";
export default function SubjectPage({ subject, initialExperimentId, initialMode }: { subject: Subject; initialExperimentId?: string; initialMode?: string }) {
  const info = subjectInfo[subject];
  const subjectExperiments = useMemo(() => experiments.filter(e => e.subject === subject), [subject]);
  const preferredId = subject === "physics" ? "ohm" : subject === "chemistry" ? "neutralization" : "logic-and";
  const [activeId, setActiveId] = useState(initialExperimentId && findExperiment(initialExperimentId)?.subject === subject ? initialExperimentId : preferredId);
  const [tab, setTab] = useState(initialMode === "sandbox" ? "sandbox" : "experiment"), [grade, setGrade] = useState(0), [search, setSearch] = useState("");
  const { runs } = useLab();
  useEffect(() => { if (initialExperimentId && findExperiment(initialExperimentId)?.subject === subject) { setActiveId(initialExperimentId); setTab("experiment"); } }, [initialExperimentId, subject]);
  const selectedExperiment = findExperiment(activeId) || subjectExperiments[0];
  const filtered = subjectExperiments.filter(e => (!grade || e.grade === grade) && `${e.title} ${e.category}`.toLowerCase().includes(search.toLowerCase()));
  const grades = [...new Set(subjectExperiments.map(e => e.grade))];
  const completed = new Set(runs.map(r => r.experimentId));
  return <div className="subject-page"><Link href="/" className="back-link"><Icon name="back" size={13}/>На главную</Link><div className="page-heading subject-heading"><div className="subject-heading-title"><span className={`subject-icon ${info.color}`}><Icon name={info.icon} size={29}/></span><div><h1>{info.name}</h1><p>{info.tagline} · 7–11 классы</p></div></div><Link className="button secondary" href={`/experiments?subject=${subject}`}><Icon name="book" size={15}/>Все опыты по предмету</Link></div>
    <div className="lab-tabs" role="tablist" aria-label="Режим лаборатории"><button role="tab" aria-selected={tab === "experiment"} className={`lab-tab ${tab === "experiment" ? "active" : ""}`} onClick={() => setTab("experiment")}><Icon name="book" size={17}/>Учебный эксперимент</button><button role="tab" aria-selected={tab === "sandbox"} className={`lab-tab ${tab === "sandbox" ? "active" : ""}`} onClick={() => setTab("sandbox")}><Icon name="cube" size={18}/>Песочница-конструктор<span className="tiny-badge">3D</span></button></div>
    {tab === "experiment" ? <div className="experiment-layout"><aside className="experiment-catalog" aria-label="Каталог учебных экспериментов"><div className="catalog-heading"><div className="catalog-heading-top"><h2>Учебные опыты</h2><span className="section-meta">{subjectExperiments.length}</span></div><div className="catalog-search"><Icon name="search" size={13}/><input aria-label="Найти эксперимент" placeholder="Найти эксперимент" value={search} onChange={event => setSearch(event.target.value)}/></div></div><div className="grade-select-row"><button className={grade === 0 ? "selected" : ""} onClick={() => setGrade(0)}>Все</button>{grades.map(g => <button className={grade === g ? "selected" : ""} key={g} onClick={() => { setGrade(g); const first = subjectExperiments.find(e => e.grade === g); if (first) setActiveId(first.id); }}>{g} кл.</button>)}</div><div className="experiment-list">{grades.filter(g => !grade || grade === g).map(g => <div className="experiment-group" key={g}><div className="experiment-group-label">{g} КЛАСС</div>{filtered.filter(e => e.grade === g).map(exp => <button key={exp.id} className={`experiment-list-item ${activeId === exp.id ? "active" : ""}`} onClick={() => setActiveId(exp.id)} aria-current={activeId === exp.id ? "true" : undefined}><span><Icon name={subject === "physics" ? "resistor" : subject === "chemistry" ? "flask" : "logic"} size={13}/></span>{exp.title}{completed.has(exp.id) && <Icon name="check" className="completed-check" size={12}/>}</button>)}</div>)}{!filtered.length && <p className="experiment-list-empty">Таких опытов не найдено.<br/>Попробуй другой запрос или класс.</p>}</div></aside><ExperimentWorkspace key={selectedExperiment.id} experiment={selectedExperiment}/></div> : <SandboxBuilder key={subject} subject={subject} initialPreset={false}/>}
  </div>;
}
