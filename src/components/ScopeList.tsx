import { formatScopeLines } from "@/lib/scope";

export function ScopeList({ scope }: { scope: string | null | undefined }) {
  const lines = formatScopeLines(scope);
  if (!lines.length) return <p className="muted">No scope of work yet.</p>;
  return (
    <div className="scope-lines">
      {lines.map((line, index) => (
        <div key={`${index}-${line}`}>{line}</div>
      ))}
    </div>
  );
}
