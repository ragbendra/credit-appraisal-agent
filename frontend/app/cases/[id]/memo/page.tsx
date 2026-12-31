import { notFound } from "next/navigation";
import { Memo } from "@/components/memo/Memo";

export default async function MemoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  return <Memo key={id} caseId={Number(id)} />;
}
