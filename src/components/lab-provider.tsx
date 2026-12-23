"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { ExperimentResult, LabConnection, LabItem, Parameters, Subject } from "@/lib/labs";
export interface LabRun { id: string; experimentId: string; subject: Subject; title: string; parameters: Parameters; result: ExperimentResult; createdAt: string }
interface LabContextValue { runs: LabRun[]; savedIds: string[]; name: string; grade: number; loading: boolean; error: string; toast: string; notify: (message: string) => void; saveRun: (id: string, params: Parameters, operation?: string) => Promise<boolean>; saveSandbox: (subject: Subject, items: LabItem[], connections: LabConnection[], a: number, b: number) => Promise<boolean>; toggleSave: (id: string) => Promise<void>; updateProfile: (name: string, grade: number) => Promise<boolean>; clearRuns: () => Promise<void>; refresh: () => Promise<void> }
const LabContext = createContext<LabContextValue | null>(null);
export function LabProvider({ children }: { children: ReactNode }) {
  const [runs, setRuns] = useState<LabRun[]>([]), [savedIds, setSavedIds] = useState<string[]>([]), [name, setName] = useState("Ученик"), [grade, setGrade] = useState(8), [loading, setLoading] = useState(true), [error, setError] = useState(""), [toast, setToast] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function notify(message: string) { setToast(message); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setToast(""), 4000); }
  async function refresh() {
    setLoading(true);
    try { const response = await fetch("/api/labs"); const data = await response.json(); if (!response.ok) throw new Error(data.error); setRuns(data.runs); setSavedIds(data.savedIds); setName(data.name); setGrade(data.grade); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Журнал временно недоступен"); }
    finally { setLoading(false); }
  }
  useEffect(() => { void refresh(); return () => { if (timer.current) clearTimeout(timer.current); }; }, []);
  async function action(data: unknown) { const response = await fetch("/api/labs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }); const payload = await response.json(); if (!response.ok) throw new Error(payload.error || "Не удалось выполнить действие"); return payload; }
  async function saveRun(id: string, params: Parameters, operation = "and") { try { const data = await action({ action: "run", experimentId: id, parameters: params, operation }); setRuns(prev => [data.run, ...prev].slice(0, 200)); notify("Результат сохранён в журнал"); setError(""); return true; } catch (err) { notify(err instanceof Error ? err.message : "Ошибка сохранения"); return false; } }
  async function saveSandbox(subject: Subject, items: LabItem[], connections: LabConnection[], a: number, b: number) { try { const data = await action({ action: "sandboxRun", subject, items, connections, a, b }); setRuns(prev => [data.run, ...prev].slice(0, 200)); notify("Эксперимент сохранён в журнал"); return true; } catch (err) { notify(err instanceof Error ? err.message : "Ошибка сохранения"); return false; } }
  async function toggleSave(id: string) { try { const data = await action({ action: "bookmark", experimentId: id }); setSavedIds(prev => data.saved ? [...prev.filter(x => x !== id), id] : prev.filter(x => x !== id)); notify(data.saved ? "Опыт добавлен в избранное" : "Опыт удалён из избранного"); } catch (err) { notify(err instanceof Error ? err.message : "Ошибка сохранения"); } }
  async function updateProfile(newName: string, newGrade: number) { try { await action({ action: "profile", name: newName, grade: newGrade }); setName(newName); setGrade(newGrade); notify("Профиль обновлён"); return true; } catch (err) { notify(err instanceof Error ? err.message : "Ошибка сохранения"); return false; } }
  async function clearRuns() { try { const response = await fetch("/api/labs", { method: "DELETE" }); if (!response.ok) throw new Error("Не удалось очистить журнал"); setRuns([]); notify("Журнал очищен"); } catch (err) { notify(err instanceof Error ? err.message : "Ошибка очистки"); } }
  return <LabContext.Provider value={{ runs, savedIds, name, grade, loading, error, toast, notify, saveRun, saveSandbox, toggleSave, updateProfile, clearRuns, refresh }}>{children}</LabContext.Provider>;
}
export function useLab() { const context = useContext(LabContext); if (!context) throw new Error("LabProvider missing"); return context; }
