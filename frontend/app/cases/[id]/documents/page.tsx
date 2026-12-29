import { notFound } from "next/navigation";
import { Documents } from "@/components/documents/Documents";

export default async function DocumentsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  return <Documents key={id} caseId={Number(id)} />;
}
