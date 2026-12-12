import { Suspense } from "react";
import { SlideDeckStudioClient } from "@/components/slides/SlideDeckStudioClient";

interface SlidesPageProps {
  params: Promise<{ id: string }>;
}

async function SlidesLoader({ params }: SlidesPageProps) {
  const { id } = await params;
  return <SlideDeckStudioClient deckOrFolderId={id} />;
}

export default function SlidesPage({ params }: SlidesPageProps) {
  return (
    <Suspense fallback={null}>
      <SlidesLoader params={params} />
    </Suspense>
  );
}
