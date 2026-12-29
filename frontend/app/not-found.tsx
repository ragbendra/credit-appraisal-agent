import { Sheet } from "@/components/Sheet";
import { EmptyState } from "@/components/States";

export default function NotFound() {
  return (
    <main className="flex-1 px-gutter-lg py-gutter-lg">
      <Sheet>
        <EmptyState title="Page not found" />
      </Sheet>
    </main>
  );
}
