import { Sheet } from "./Sheet";
import { EmptyState } from "./States";

/** For screens that wait for their stage. */
export function NotBuilt({ title }: { title: string }) {
  return (
    <Sheet>
      <EmptyState title={title}>This screen is not built yet.</EmptyState>
    </Sheet>
  );
}
