import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { bookmarks, profiles, runs, type StoredRun } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { calculateExperiment, evaluateSandbox, findExperiment, type LabConnection, type LabItem, type Parameters, type Subject } from "@/lib/labs";
import { randomUUID } from "node:crypto";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function session(request: NextRequest) {
  const existing = request.cookies.get("lab-session")?.value;
  return existing && UUID.test(existing) ? existing : randomUUID();
}
function response(data: unknown, sessionId: string) {
  const result = NextResponse.json(data);
  result.cookies.set("lab-session", sessionId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return result;
}
export async function GET(request: NextRequest) {
  const sessionId = await session(request);
  try {
    await db.insert(profiles).values({ sessionId }).onConflictDoNothing();
    const [history, saved, profile] = await Promise.all([
      db.select().from(runs).where(eq(runs.sessionId, sessionId)).orderBy(desc(runs.createdAt)).limit(200),
      db.select({ experimentId: bookmarks.experimentId }).from(bookmarks).where(eq(bookmarks.sessionId, sessionId)),
      db.select().from(profiles).where(eq(profiles.sessionId, sessionId)).limit(1),
    ]);
    return response({ runs: history, savedIds: saved.map(s => s.experimentId), name: profile[0]?.name || "Ученик", grade: profile[0]?.grade || 8 }, sessionId);
  } catch (error) {
    console.error("Lab history error", error);
    return NextResponse.json({ error: "Не удалось загрузить журнал. Попробуй ещё раз." }, { status: 503 });
  }
}
export async function POST(request: NextRequest) {
  const sessionId = await session(request);
  try {
    const body = await request.json();
    await db.insert(profiles).values({ sessionId }).onConflictDoNothing();
    if (body.action === "run") {
      const experiment = typeof body.experimentId === "string" ? findExperiment(body.experimentId) : undefined;
      if (!experiment) return NextResponse.json({ error: "Эксперимент не найден" }, { status: 400 });
      const parameters: Parameters = {};
      for (const parameter of experiment.parameters) {
        const value = body.parameters?.[parameter.key];
        if (typeof value !== "number" || !Number.isFinite(value) || value < parameter.min || value > parameter.max) return NextResponse.json({ error: "Параметры вне допустимого диапазона" }, { status: 400 });
        parameters[parameter.key] = value;
      }
      const operation = ["and", "or", "not", "xor"].includes(body.operation) ? body.operation : "and";
      const calculated = calculateExperiment(experiment, parameters, operation);
      const saved = await db.insert(runs).values({ sessionId, experimentId: experiment.id, subject: experiment.subject, title: experiment.title, parameters, result: { ...calculated, details: [...calculated.details, ...(experiment.id === "truth-table" ? [{ label: "Операция", value: operation }] : [])] } }).returning();
      return response({ run: saved[0] }, sessionId);
    }
    if (body.action === "bookmark") {
      const experiment = typeof body.experimentId === "string" ? findExperiment(body.experimentId) : undefined;
      if (!experiment) return NextResponse.json({ error: "Эксперимент не найден" }, { status: 400 });
      const condition = and(eq(bookmarks.sessionId, sessionId), eq(bookmarks.experimentId, experiment.id));
      const exists = await db.select().from(bookmarks).where(condition).limit(1);
      if (exists.length) await db.delete(bookmarks).where(condition);
      else await db.insert(bookmarks).values({ sessionId, experimentId: experiment.id }).onConflictDoNothing();
      return response({ saved: !exists.length, experimentId: experiment.id }, sessionId);
    }
    if (body.action === "profile") {
      const name = typeof body.name === "string" ? body.name.trim().slice(0, 40) : "";
      const grade = Number(body.grade);
      if (!name || !Number.isInteger(grade) || grade < 7 || grade > 11) return NextResponse.json({ error: "Укажи имя и класс от 7 до 11" }, { status: 400 });
      await db.insert(profiles).values({ sessionId, name, grade }).onConflictDoUpdate({ target: profiles.sessionId, set: { name, grade, updatedAt: new Date() } });
      return response({ name, grade }, sessionId);
    }
    if (body.action === "sandboxRun") {
      if (!["physics", "chemistry", "informatics"].includes(body.subject) || !Array.isArray(body.items) || !Array.isArray(body.connections) || body.items.length > 40 || body.connections.length > 100) return NextResponse.json({ error: "Некорректное состояние конструктора" }, { status: 400 });
      const subject = body.subject as Subject;
      const items: LabItem[] = body.items.map((item: LabItem) => ({ id: String(item.id).slice(0, 100), type: String(item.type).slice(0, 40), x: Number(item.x) || 0, z: Number(item.z) || 0, closed: item.closed !== false }));
      const validIds = new Set(items.map(i => i.id));
      const connections: LabConnection[] = body.connections.filter((c: LabConnection) => validIds.has(c.from) && validIds.has(c.to) && c.from !== c.to).map((c: LabConnection) => ({ from: String(c.from), to: String(c.to) }));
      const a = Number(body.a) ? 1 : 0, b = Number(body.b) ? 1 : 0;
      const evaluated = evaluateSandbox(subject, items, connections, a, b);
      const stored: StoredRun = { value: evaluated.value ? 1 : 0, displayValue: evaluated.value, unit: "", label: evaluated.title, details: [{ label: "Сообщение", value: evaluated.message }, { label: "Элементов", value: String(items.length) }, { label: "Соединений", value: String(connections.length) }], status: evaluated.message, tone: evaluated.tone };
      const saved = await db.insert(runs).values({ sessionId, experimentId: `sandbox-${subject}`, subject, title: `Конструктор · ${{ physics: "Физика", chemistry: "Химия", informatics: "Информатика" }[subject]}`, parameters: { elements: items.length, connections: connections.length, a, b }, result: stored }).returning();
      return response({ run: saved[0] }, sessionId);
    }
    return NextResponse.json({ error: "Неизвестное действие" }, { status: 400 });
  } catch (error) {
    console.error("Lab action error", error);
    return NextResponse.json({ error: "Не удалось сохранить данные. Попробуй ещё раз." }, { status: 500 });
  }
}
export async function DELETE(request: NextRequest) {
  const sessionId = await session(request);
  try { await db.delete(runs).where(eq(runs.sessionId, sessionId)); return response({ ok: true }, sessionId); }
  catch { return NextResponse.json({ error: "Не удалось очистить журнал" }, { status: 500 }); }
}
