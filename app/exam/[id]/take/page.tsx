import { Suspense } from "react";
import { ExamTakeClient } from "@/components/exam/ExamTakeClient";

interface ExamTakePageProps {
  params: Promise<{ id: string }>;
}

async function ExamTakeLoader({ params }: ExamTakePageProps) {
  const { id } = await params;
  return <ExamTakeClient examId={id} />;
}

export default function ExamTakePage({ params }: ExamTakePageProps) {
  return (
    <Suspense fallback={null}>
      <ExamTakeLoader params={params} />
    </Suspense>
  );
}
