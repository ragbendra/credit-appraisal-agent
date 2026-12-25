import { Sheet } from "@/components/Sheet";
import { EmptyState } from "@/components/States";

export default function NotFound() {
  return (
    <main className="wrap" style={{ paddingTop: 24 }}>
      <Sheet>
        <EmptyState title="Page not found" />
      </Sheet>
    </main>
  );
}
