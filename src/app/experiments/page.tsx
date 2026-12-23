import ExperimentsPage from "@/components/experiments-page";
export default async function Page({ searchParams }: { searchParams: Promise<{ subject?: string; filter?: string }> }) { const query = await searchParams; return <ExperimentsPage initialSubject={query.subject} initialSaved={query.filter === "saved"}/>; }
