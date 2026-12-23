import Link from "next/link";
export default function NotFound() { return <section className="empty-state" style={{ marginTop: 30 }}><span style={{ fontSize: 25 }}>404</span><h2>Эта страница ещё не открыта</h2><p>Вернись в лабораторию — там много работающих экспериментов.</p><Link className="button primary" href="/">На главную</Link></section>; }
