import { Suspense } from "react";
import { ExamResultsClient } from "@/components/exam/ExamResultsClient";

interface ExamResultsPageProps {
  params: Promise<{ id: string; attemptId: string }>;
}

async function ExamResultsLoader({ params }: ExamResultsPageProps) {
  const { id, attemptId } = await params;
  return <ExamResultsClient examId={id} attemptId={attemptId} />;
}

export default function ExamResultsPage({ params }: ExamResultsPageProps) {
  return (
    <Suspense fallback={null}>
      <ExamResultsLoader params={params} />
    </Suspense>
  );
}
