export function Spinner(): JSX.Element {
  return (
    <div
      className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-cyan-600"
      aria-label="Loading"
      role="status"
    />
  );
}
