import { Findings } from "@/components/findings/Findings";
import { NotBuilt } from "@/components/NotBuilt";

export default async function FindingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Sample data until the design is approved. Real cases are connected next.
  return id === "sample" ? <Findings /> : <NotBuilt title="Findings" />;
}
