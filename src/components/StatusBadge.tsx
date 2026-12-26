export function StatusBadge({ name, color }: { name: string; color: string }) {
  return (
    <span className="badge" style={{ background: color }}>
      {name}
    </span>
  );
}
