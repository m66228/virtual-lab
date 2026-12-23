import SubjectPage from "@/components/subject-page";
export default async function ChemistryPage({ searchParams }: { searchParams: Promise<{ experiment?: string; mode?: string }> }) { const query = await searchParams; return <SubjectPage subject="chemistry" initialExperimentId={query.experiment} initialMode={query.mode}/>; }
