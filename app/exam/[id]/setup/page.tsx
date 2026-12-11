import { Suspense } from "react";
import { ExamSetupClient } from "@/components/exam/ExamSetupClient";

interface ExamSetupPageProps {
  params: Promise<{ id: string }>;
}

async function ExamSetupLoader({ params }: ExamSetupPageProps) {
  const { id } = await params;
  return <ExamSetupClient examOrFolderId={id} />;
}

export default function ExamSetupPage({ params }: ExamSetupPageProps) {
  return (
    <Suspense fallback={null}>
      <ExamSetupLoader params={params} />
    </Suspense>
  );
}
