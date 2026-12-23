"use client";
import Link from "next/link";
import Icon from "./icon";
import SandboxBuilder from "./sandbox-builder";
import { subjectInfo, subjects, type Subject } from "@/lib/labs";
export default function SandboxPage({ initialSubject = "physics" }: { initialSubject?: Subject }) { return <div className="sandbox-page"><Link className="back-link" href="/"><Icon name="back" size={13}/>На главную</Link><div className="page-heading"><div><h1>3D-песочница</h1><p>Твои элементы. Твои правила. Собери эксперимент и проверь, что получилось.</p></div><span className="grade-badge"><Icon name="cube" size={16}/>Твоя мастерская открытий</span></div><nav className="sandbox-subject-selector" aria-label="Предмет конструктора">{subjects.map(s => <Link href={`/sandbox?subject=${s.id}`} key={s.id} className={initialSubject === s.id ? "active" : ""}><Icon name={s.icon} size={16}/>{s.name}</Link>)}</nav><SandboxBuilder key={initialSubject} subject={initialSubject}/><p className="safety-small"><Icon name="shield" size={12}/>Виртуальная модель для обучения. В реальной лаборатории соблюдай правила безопасности.</p></div>; }
