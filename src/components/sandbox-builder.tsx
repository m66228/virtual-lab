"use client";
import { useMemo, useState } from "react";
import Icon from "./icon";
import Scene from "./scene";
import { BinaryToggle } from "./experiment-workspace";
import { useLab } from "./lab-provider";
import { emptySandboxResult, evaluateSandbox, sandboxCatalog, subjectInfo, type LabConnection, type LabItem, type Subject } from "@/lib/labs";

function exampleFor(subject: Subject): { items: LabItem[]; connections: LabConnection[] } {
  const items: LabItem[] = subject === "physics" ? [{ id: "example-battery", type: "battery", x: -2.0, z: 0.65 }, { id: "example-resistor", type: "resistor", x: -0.1, z: -1.25 }, { id: "example-lamp", type: "lamp", x: 1.85, z: 0.65 }] : subject === "chemistry" ? [{ id: "example-acid", type: "acid", x: -1.4, z: 0.3 }, { id: "example-base", type: "base", x: 1.35, z: 0.3 }] : [{ id: "example-a", type: "inputA", x: -1.8, z: 0.75 }, { id: "example-b", type: "inputB", x: -1.8, z: -1.05 }, { id: "example-and", type: "and", x: 0.3, z: -0.4 }, { id: "example-led", type: "led", x: 1.95, z: 0.4 }];
  return { items, connections: items.slice(1).map((item, i) => ({ from: items[i].id, to: item.id })) };
}
export default function SandboxBuilder({ subject, initialPreset = true }: { subject: Subject; initialPreset?: boolean }) {
  const initial = useMemo(() => initialPreset ? exampleFor(subject) : { items: [] as LabItem[], connections: [] as LabConnection[] }, [subject, initialPreset]);
  const [items, setItems] = useState<LabItem[]>(initial.items), [connections, setConnections] = useState<LabConnection[]>(initial.connections), [selectedIds, setSelectedIds] = useState<string[]>([]), [a, setA] = useState(1), [b, setB] = useState(1), [saving, setSaving] = useState(false);
  const lab = useLab(), info = subjectInfo[subject], catalog = sandboxCatalog[subject];
  const result = useMemo(() => items.length ? evaluateSandbox(subject, items, connections, a, b) : emptySandboxResult(subject), [subject, items, connections, a, b]);
  const categories = [...new Set(catalog.map(item => item.category))];
  const selected = items.find(item => item.id === selectedIds[0]);
  function nameOf(item: LabItem) { return catalog.find(definition => definition.type === item.type)?.name || item.type; }
  function add(type: string) {
    if (items.length >= 40) { lab.notify("На поле уже 40 элементов. Удали несколько или очисти поле."); return; }
    const index = items.length;
    const item: LabItem = { id: `${type}-${Date.now()}-${index}`, type, x: (index % 3 - 1) * 1.9, z: (Math.floor(index / 3) % 3 - 1) * 1.7, closed: true };
    setItems(prev => [...prev, item]); setSelectedIds([item.id]);
  }
  function select(id: string) {
    if (!selectedIds.length || selectedIds.length >= 2) { setSelectedIds([id]); return; }
    const first = selectedIds[0]; if (first === id) { setSelectedIds([]); return; }
    const exists = connections.some(c => (c.from === first && c.to === id) || (c.to === first && c.from === id));
    if (!exists) setConnections(prev => [...prev, { from: first, to: id }]);
    setSelectedIds([]);
  }
  function removeSelected() { if (!selected) return; setItems(prev => prev.filter(i => i.id !== selected.id)); setConnections(prev => prev.filter(c => c.from !== selected.id && c.to !== selected.id)); setSelectedIds([]); }
  function clear() { setItems([]); setConnections([]); setSelectedIds([]); lab.notify("Поле очищено. Время для нового эксперимента!"); }
  function preset() { const example = exampleFor(subject); setItems(example.items); setConnections(example.connections); setSelectedIds([]); setA(1); setB(1); lab.notify("Готовый пример собран. Теперь можно менять элементы."); }
  async function save() { setSaving(true); await lab.saveSandbox(subject, items, connections, a, b); setSaving(false); }
  const instruction = subject === "physics" ? "Добавляй элементы слева. Нажми на два элемента, чтобы соединить их. Замкнутая цепь зажжёт лампу." : subject === "chemistry" ? "Добавь два реагента. Нажми на первый, затем на второй — они соединятся и прореагируют в 3D-модели." : "Нажми на два элемента, чтобы соединить их. Соедини входы A и B с элементом И и наблюдай сигнал.";
  return <div className="sandbox-layout"><aside className="element-catalog" aria-label="Элементы конструктора"><h2>Экспериментальный набор</h2><p>Нажми на элемент, чтобы добавить его на рабочее поле.</p>{categories.map(category => <div key={category}><div className="element-category-label">{category.toUpperCase()}</div><div className="element-grid">{catalog.filter(d => d.category === category).map(definition => <button className="element-button" onClick={() => add(definition.type)} key={definition.type} aria-label={`Добавить: ${definition.name}`}><span className="element-button-icon" style={{ color: definition.color }}><Icon name={definition.icon} size={27}/></span><span>{definition.name}</span><Icon className="element-plus" name="plus" size={10}/></button>)}</div></div>)}{subject === "chemistry" && <div className="safety-small" style={{ textAlign: "left", justifyContent: "flex-start" }}><Icon name="shield" size={12}/>Все реакции виртуальные</div>}</aside>
    <div className="sandbox-workspace"><div className="sandbox-toolbar"><h2>Собери свой эксперимент</h2><div className="sandbox-toolbar-actions"><button className="button secondary" onClick={preset}><Icon name="sparkles" size={14}/>Собрать пример</button><button className="button secondary" onClick={clear}><Icon name="trash" size={13}/>Очистить поле</button><button className="button primary" onClick={() => void save()} disabled={!items.length || saving}><Icon name="journal" size={13}/>{saving ? "Сохраняем…" : "Сохранить"}</button></div></div>
      <div className="sandbox-visual"><Scene subject={subject} mode="sandbox" items={items} connections={connections} visual={result} selectedIds={selectedIds} parameters={{ a, b }} catalog={catalog} onSelect={select} onMove={(id, x, z) => setItems(prev => prev.map(item => item.id === id ? { ...item, x, z } : item))}/><div className="sandbox-instruction"><Icon name="info" size={14}/><span>{initialPreset && items.length && !selected ? "Пример уже собран! Добавляй свои элементы, меняй соединения или нажми «Очистить поле». " : instruction}</span></div>{!items.length && <div className="sandbox-empty-label"><span><Icon name="cube" size={33}/></span><b>Здесь начинается твоя идея</b><p>Добавь первый элемент из набора слева</p></div>}{selected && <div className="sandbox-selection"><span>Выбран: <b>{nameOf(selected)}</b>. Нажми на второй элемент.</span>{selected.type === "switch" && <button onClick={() => setItems(prev => prev.map(item => item.id === selected.id ? { ...item, closed: item.closed === false } : item))}>{selected.closed === false ? "Замкнуть ключ" : "Разомкнуть ключ"}</button>}<button className="sandbox-delete-selected" onClick={removeSelected} aria-label="Удалить выбранный элемент"><Icon name="trash" size={12}/></button></div>}</div>
      {items.length > 0 && <div className="field-items"><span>На поле:</span>{items.map(item => <button className={selectedIds.includes(item.id) ? "selected" : ""} onClick={() => select(item.id)} key={item.id} aria-pressed={selectedIds.includes(item.id)}>{nameOf(item)}</button>)}</div>}
      <section className={`sandbox-status ${result.tone}`} aria-live="polite"><span className="sandbox-status-icon"><Icon name={result.tone === "success" ? "check" : subject === "physics" ? "bulb" : subject === "chemistry" ? "flask" : "logic"} size={21}/></span><div><h3>{result.title}</h3><p>{result.message}</p></div>{result.value && <span className="sandbox-status-value">{result.value}</span>}</section>
      {subject === "informatics" && <section className="sandbox-settings"><div><h3>Логические сигналы</h3><p>Переключай входы A и B — результат обновится сразу</p></div><div className="binary-switches"><BinaryToggle label="Вход A" value={a} onChange={() => setA(1 - a)}/><BinaryToggle label="Вход B" value={b} onChange={() => setB(1 - b)}/></div></section>}
      <div className="sandbox-help-row"><span><Icon name="rotate" size={12}/>Вращай фон мышью · перемещай элементы · колесо — масштаб</span><span>{items.length} элементов · {connections.length} соединений</span></div><div className="sandbox-check-actions"><button onClick={() => lab.notify(result.title + (result.value ? ` · ${result.value}` : ""))}><Icon name="check" size={13}/>{subject === "physics" ? "Проверить цепь" : subject === "chemistry" ? "Проверить реакцию" : "Проверить схему"}</button>{connections.length > 0 && <button onClick={() => { setConnections([]); setSelectedIds([]); }}><Icon name="wire" size={13}/>Удалить соединения</button>}</div>
    </div>
  </div>;
}
