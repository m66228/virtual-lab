"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import Icon from "./icon";
import { useLab } from "./lab-provider";
import { subjects } from "@/lib/labs";

function Logo() { return <span className="brand-symbol"><svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><path d="m20 3 16 9-16 9L4 12l16-9Z" fill="#A28AF2"/><path d="M4 12v17l16 9V21L4 12Z" fill="#7C55DB"/><path d="m20 21 16-9v17l-16 9V21Z" fill="#5733B1"/><path d="m12 7 16 9M12 16v17" stroke="#C7B6F7" strokeWidth="1.4"/><path d="m8 15 8 4v8l-8-4v-8Z" fill="#A891ED"/></svg></span>; }
export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname(), lab = useLab();
  const [mobile, setMobile] = useState(false), [help, setHelp] = useState(false), [local, setLocal] = useState(false), [profile, setProfile] = useState(false), [notifications, setNotifications] = useState(false), [profileName, setProfileName] = useState(lab.name), [profileGrade, setProfileGrade] = useState(lab.grade);
  const pageNames: Record<string, string> = { "/": "Обзор", "/physics": "Физика", "/chemistry": "Химия", "/informatics": "Информатика", "/sandbox": "3D-песочница", "/experiments": "Мои эксперименты", "/journal": "Журнал опытов" };
  useEffect(() => { setMobile(false); setProfile(false); setNotifications(false); }, [pathname]);
  useEffect(() => { setProfileName(lab.name); setProfileGrade(lab.grade); }, [lab.name, lab.grade]);
  useEffect(() => { function onKey(event: KeyboardEvent) { if (event.key === "Escape") { setHelp(false); setLocal(false); setProfile(false); setNotifications(false); setMobile(false); } } window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, []);
  const active = (path: string) => pathname === path ? "nav-item active" : "nav-item";
  return <div className="app-shell">
    <a className="skip-link" href="#main-content">Перейти к содержимому</a>
    {mobile && <button className="sidebar-backdrop" onClick={() => setMobile(false)} aria-label="Закрыть меню"/>}
    <aside className={`sidebar ${mobile ? "mobile-open" : ""}`}>
      <Link href="/" className="brand"><Logo/><span>виртуальный<br/><b>кабинет</b></span></Link>
      <div className="sidebar-nav-label">ТВОЁ ПРОСТРАНСТВО</div>
      <nav aria-label="Основная навигация">
        <Link href="/" className={active("/")}><Icon name="grid"/><span>Главная</span></Link>
        <Link href="/experiments" className={active("/experiments")}><Icon name="book"/><span>Мои эксперименты</span></Link>
        <Link href="/sandbox" className={active("/sandbox")}><Icon name="cube"/><span>3D-песочница</span><span className="tiny-badge">3D</span></Link>
        <Link href="/journal" className={active("/journal")}><Icon name="journal"/><span>Журнал опытов</span>{lab.runs.length > 0 && <span className="nav-count">{lab.runs.length}</span>}</Link>
      </nav>
      <div className="sidebar-nav-label subject-label">ПРЕДМЕТЫ</div>
      <nav aria-label="Предметы">{subjects.map(subject => <Link key={subject.id} href={`/${subject.id}`} className={active(`/${subject.id}`)}><span className={`subject-nav-dot ${subject.color}`}/><span>{subject.name}</span><Icon name="chevron" size={14} className="nav-chevron"/></Link>)}</nav>
      <div className="sidebar-bottom">
        <div className="curiosity-card"><span className="curiosity-icon"><Icon name="sparkles" size={23}/></span><h3>Большие открытия<br/>начинаются с тебя</h3><p>Ошибка — тоже часть эксперимента.</p><button onClick={() => setHelp(true)}>Как это работает <Icon name="arrow" size={16}/></button></div>
        <button className="local-version" onClick={() => setLocal(true)}><Icon name="download" size={17}/><span>Локальная версия</span><Icon name="arrowUp" size={14}/></button>
        <div className="sidebar-footer"><span className="online-dot"/>Учиться можно где угодно</div>
      </div>
    </aside>
    <div className="main-area">
      <header className="topbar">
        <div className="breadcrumb"><button className="icon-button mobile-menu" onClick={() => setMobile(!mobile)} aria-label="Открыть меню"><Icon name="menu"/></button><Icon name="cube" size={17}/><span>Лаборатория</span><Icon name="chevron" size={13}/><b>{pageNames[pathname] || "Виртуальный кабинет"}</b></div>
        <div className="header-actions"><span className="grade-badge"><Icon name="cap" size={17}/>7–11 классы</span><div className="popover-wrap"><button className={`icon-button notification-button ${notifications ? "selected" : ""}`} aria-label="Уведомления" onClick={() => { setNotifications(!notifications); setProfile(false); }}><Icon name="bell" size={20}/><i/></button>{notifications && <div className="header-popover notifications-popover"><h3>Твоя лаборатория готова</h3><p>Выбери предмет, проведи опыт и сохрани своё первое открытие.</p><Link href="/physics" onClick={() => setNotifications(false)}>Начать с закона Ома <Icon name="arrow" size={15}/></Link></div>}</div><div className="header-divider"/><div className="popover-wrap"><button className="profile-button" onClick={() => { setProfile(!profile); setNotifications(false); }} aria-expanded={profile}><span className="avatar">{(lab.name[0] || "У").toUpperCase()}</span><span className="profile-name">{lab.name}</span><Icon name="down" size={14}/></button>{profile && <form className="header-popover profile-popover" onSubmit={async event => { event.preventDefault(); if (await lab.updateProfile(profileName, profileGrade)) setProfile(false); }}><h3>Профиль исследователя</h3><label>Как тебя зовут?<input value={profileName} onChange={event => setProfileName(event.target.value)} required maxLength={40}/></label><label>Твой класс<select value={profileGrade} onChange={event => setProfileGrade(Number(event.target.value))}>{[7, 8, 9, 10, 11].map(g => <option key={g} value={g}>{g} класс</option>)}</select></label><button className="button primary" type="submit">Сохранить</button></form>}</div></div>
      </header>
      <main className="workspace" id="main-content">{children}</main>
      <footer className="workspace-footer"><span>Виртуальный кабинет <i>·</i> Учимся, исследуя</span><button onClick={() => setHelp(true)}>Помощь и инструкция <Icon name="arrowUp" size={13}/></button></footer>
    </div>
    {lab.toast && <div className="toast" role="status"><span><Icon name="check" size={17}/></span>{lab.toast}</div>}
    {help && <div className="modal-backdrop" onClick={() => setHelp(false)}><section className="modal help-modal" role="dialog" aria-modal="true" aria-labelledby="help-title" onClick={event => event.stopPropagation()}><button className="modal-close icon-button" onClick={() => setHelp(false)} aria-label="Закрыть"><Icon name="close"/></button><span className="modal-symbol"><Icon name="sparkles" size={28}/></span><p className="eyebrow">ПРОСТО. НАГЛЯДНО. ИНТЕРЕСНО.</p><h2 id="help-title">Твоя научная лаборатория</h2><p className="modal-intro">Здесь можно провести эксперимент, не выходя из дома.</p><div className="help-step"><span>1</span><div><h3>Выбери предмет и опыт</h3><p>Каталог разделён по классам. Каждый опыт содержит модель, параметры и объяснение.</p></div></div><div className="help-step"><span>2</span><div><h3>Меняй параметры и наблюдай</h3><p>Запускай анимацию, сравнивай результаты и записывай открытия в журнал.</p></div></div><div className="help-step"><span>3</span><div><h3>Собери что-то своё</h3><p>В 3D-песочнице добавляй элементы и соединяй их. Вращай сцену мышью, меняй масштаб колесом.</p></div></div><div className="safety-note"><Icon name="shield" size={20}/><p>Все реакции виртуальные. Настоящие химические опыты проводи только вместе с учителем.</p></div><button className="button primary full-width" onClick={() => setHelp(false)}>Всё понятно, начинаем! <Icon name="arrow" size={17}/></button></section></div>}
    {local && <div className="modal-backdrop" onClick={() => setLocal(false)}><section className="modal local-modal" role="dialog" aria-modal="true" aria-labelledby="local-title" onClick={event => event.stopPropagation()}><button className="modal-close icon-button" onClick={() => setLocal(false)} aria-label="Закрыть"><Icon name="close"/></button><span className="modal-symbol"><Icon name="download" size={28}/></span><p className="eyebrow">ТВОЯ ЛАБОРАТОРИЯ — В ТВОЁМ КОМПЬЮТЕРЕ</p><h2 id="local-title">Локальная Flask-версия</h2><p className="modal-intro">Архив содержит app.py, все HTML-шаблоны, стили и общий Three.js-конструктор. Результаты хранятся локально.</p><div className="local-files"><code>virtual_lab/</code><span>app.py</span><span>templates/ · 5 файлов</span><span>static/ · CSS и JavaScript</span></div><h3>Три шага до запуска</h3><ol className="launch-steps"><li>Распакуй архив и открой папку <b>virtual_lab</b> в терминале.</li><li>Установи Flask: <code>pip install Flask</code></li><li>Запусти <code>python app.py</code> и открой <b>http://127.0.0.1:5000</b>.</li></ol><p className="local-note">Three.js загружается через CDN. Для первой загрузки нужен интернет. Python 3.9 или новее.</p><a className="button primary full-width" href="/downloads/virtual-lab.zip" download><Icon name="download" size={18}/>Скачать проект ZIP</a></section></div>}
  </div>;
}
