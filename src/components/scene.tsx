"use client";
import { useEffect, useRef, useState } from "react";
import Icon from "./icon";
import type { ExperimentResult, LabConnection, LabItem, Parameters, SandboxResult, Subject } from "@/lib/labs";

interface SceneApi { setExperiment: (data: unknown) => void; setSandbox: (items: LabItem[], connections: LabConnection[], visual: unknown, selectedIds: string[]) => void; setRunning: (running: boolean) => void; setCamera: (view: string) => void; zoom: (factor: number) => void; dispose: () => void }
declare global { interface Window { THREE?: unknown; VirtualLabScene?: new (container: HTMLElement, options: unknown) => SceneApi } }
let threePromise: Promise<void> | null = null;
function script(src: string) { return new Promise<void>((resolve, reject) => { const existing = document.querySelector(`script[src="${src}"]`); if (existing) { resolve(); return; } const element = document.createElement("script"); element.src = src; element.async = true; element.onload = () => resolve(); element.onerror = () => { element.remove(); reject(new Error("Не удалось загрузить 3D")); }; document.head.appendChild(element); }); }
async function loadThree() { if (window.THREE) return; if (!threePromise) threePromise = script("https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js").catch(() => script("/js/three.min.js")).then(() => { if (!window.THREE) throw new Error("Three.js недоступен"); }); return threePromise; }
export interface SceneProps { subject: Subject; mode?: "experiment" | "sandbox"; experimentId?: string; kind?: string; parameters?: Parameters; result?: ExperimentResult; running?: boolean; items?: LabItem[]; connections?: LabConnection[]; visual?: SandboxResult; selectedIds?: string[]; catalog?: unknown[]; onSelect?: (id: string) => void; onMove?: (id: string, x: number, z: number) => void }
export default function Scene(props: SceneProps) {
  const container = useRef<HTMLDivElement>(null), api = useRef<SceneApi | null>(null);
  const onSelect = useRef(props.onSelect), onMove = useRef(props.onMove);
  onSelect.current = props.onSelect; onMove.current = props.onMove;
  const [ready, setReady] = useState(false), [error, setError] = useState("");
  useEffect(() => {
    let canceled = false; setReady(false); setError("");
    async function start() {
      try {
        await loadThree(); if (!window.VirtualLabScene) await script("/js/scene.js");
        if (canceled || !container.current || !window.VirtualLabScene) return;
        api.current = new window.VirtualLabScene(container.current, { mode: props.mode || "experiment", subject: props.subject, catalog: props.catalog || [], onSelect: (id: string) => onSelect.current?.(id), onMove: (id: string, x: number, z: number) => onMove.current?.(id, x, z) });
        setReady(true);
      } catch { if (!canceled) setError("3D-сцена недоступна в этом браузере. Проверь поддержку WebGL. Расчёты и объяснения продолжают работать."); }
    }
    void start(); return () => { canceled = true; api.current?.dispose(); api.current = null; };
  }, [props.subject, props.mode]);
  useEffect(() => {
    if (!ready || !api.current) return;
    if (props.mode === "sandbox") api.current.setSandbox(props.items || [], props.connections || [], { ...props.visual, a: props.parameters?.a, b: props.parameters?.b }, props.selectedIds || []);
    else api.current.setExperiment({ subject: props.subject, id: props.experimentId, kind: props.kind, parameters: props.parameters, result: props.result, running: props.running });
  }, [ready, props.subject, props.mode, props.experimentId, props.kind, props.parameters, props.result, props.running, props.items, props.connections, props.visual, props.selectedIds]);
  function fullscreen() { if (container.current?.requestFullscreen) void container.current.requestFullscreen().catch(() => {}); }
  return <div ref={container} className="scene-container"><span className="scene-label">{props.mode === "sandbox" ? "ТВОЯ 3D-ПЕСОЧНИЦА" : "ИНТЕРАКТИВНАЯ 3D-МОДЕЛЬ"}</span>{!ready && !error && <div className="scene-loading"><span className="loader"/>Готовим лабораторию…</div>}{error && <div className="scene-fallback"><Icon name="cube" size={35}/><p>{error}</p><button className="button secondary" onClick={() => { setError(""); setReady(false); threePromise = null; window.location.reload(); }}>Повторить загрузку</button></div>}{ready && <><div className="scene-caption"><Icon name="rotate" size={11}/>{props.mode === "sandbox" ? "Фон — вращение · элемент — перемещение · колесо — масштаб" : "Перетаскивай фон для вращения · колесо — масштаб"}</div><div className="scene-controls"><button title="Приблизить" aria-label="Приблизить сцену" onClick={() => api.current?.zoom(0.88)}><Icon name="plus" size={15}/></button><button title="Отдалить" aria-label="Отдалить сцену" onClick={() => api.current?.zoom(1.12)}><Icon name="minus" size={15}/></button><span className="control-divider"/><button title="Вид сверху" aria-label="Вид сверху" onClick={() => api.current?.setCamera("top")}><Icon name="grid" size={14}/></button><button title="Сбросить камеру" aria-label="Сбросить камеру" onClick={() => api.current?.setCamera("iso")}><Icon name="rotate" size={14}/></button><button title="На весь экран" aria-label="Развернуть 3D-сцену" onClick={fullscreen}><Icon name="expand" size={14}/></button></div></>}</div>;
}
