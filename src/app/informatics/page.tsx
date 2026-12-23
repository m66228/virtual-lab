import SubjectPage from "@/components/subject-page";
export default async function InformaticsPage({ searchParams }: { searchParams: Promise<{ experiment?: string; mode?: string }> }) { const query = await searchParams; return <SubjectPage subject="informatics" initialExperimentId={query.experiment} initialMode={query.mode}/>; }
