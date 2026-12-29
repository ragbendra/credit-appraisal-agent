import { notFound } from "next/navigation";
import { Findings } from "@/components/findings/Findings";

export default async function FindingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  return <Findings key={id} caseId={Number(id)} />;
}
