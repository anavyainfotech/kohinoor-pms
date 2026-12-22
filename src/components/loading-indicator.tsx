export function LoadingIndicator({ label = "Loading…", inline = false, page = false }: {
  label?: string;
  inline?: boolean;
  page?: boolean;
}) {
  return (
    <span className={`pms-loading${inline ? " pms-loading-inline" : page ? " pms-loading-page" : ""}`} data-pms-pending={page || undefined} role="status">
      <span className="pms-spinner" aria-hidden="true" />
      {label}
    </span>
  );
}
