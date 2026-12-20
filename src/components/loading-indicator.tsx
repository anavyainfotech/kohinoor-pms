export function LoadingIndicator({ label = "Loading…", inline = false }: { label?: string; inline?: boolean }) {
  return (
    <span className={inline ? "pms-loading pms-loading-inline" : "pms-loading"} role="status">
      <span className="pms-spinner" aria-hidden="true" />
      {label}
    </span>
  );
}
