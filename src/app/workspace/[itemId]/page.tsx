import React, { Suspense } from 'react';
import { WorkspaceClient } from './WorkspaceClient';
import { WorkspaceSkeletonFallback } from '@/components/workspace/WorkspaceSkeleton';

export function generateStaticParams() {
  return [
    { itemId: 'doc-1' },
    { itemId: 'doc-2' },
    { itemId: 'doc-3' },
    { itemId: 'sheet-1' },
    { itemId: 'sheet-2' },
    { itemId: 'slide-1' },
    { itemId: 'pdf-1' },
    { itemId: 'pdf-2' },
  ];
}

async function WorkspaceLoader({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  const { itemId } = await params;
  return <WorkspaceClient itemId={itemId} />;
}

export default function WorkspaceItemPage({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  return (
    <Suspense fallback={<WorkspaceSkeletonFallback />}>
      <WorkspaceLoader params={params} />
    </Suspense>
  );
}
