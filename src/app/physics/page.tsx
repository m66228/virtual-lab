import SubjectPage from "@/components/subject-page";
export default async function PhysicsPage({ searchParams }: { searchParams: Promise<{ experiment?: string; mode?: string }> }) { const query = await searchParams; return <SubjectPage subject="physics" initialExperimentId={query.experiment} initialMode={query.mode}/>; }
