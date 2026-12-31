import { notFound } from "next/navigation";
import { Verify } from "@/components/verify/Verify";

export default async function VerifyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  return <Verify key={id} caseId={Number(id)} />;
}
