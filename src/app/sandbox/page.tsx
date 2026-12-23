import SandboxPage from "@/components/sandbox-page";
import type { Subject } from "@/lib/labs";
export default async function Page({ searchParams }: { searchParams: Promise<{ subject?: string }> }) { const query = await searchParams; const subject: Subject = query.subject === "chemistry" || query.subject === "informatics" ? query.subject : "physics"; return <SandboxPage initialSubject={subject}/>; }
