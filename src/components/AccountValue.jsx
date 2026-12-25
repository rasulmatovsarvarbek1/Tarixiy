export default function AccountValue({
  value,
  loading,
  className = '',
  skeletonClassName = 'h-4 w-10',
  loadingLabel = 'Ma’lumot yuklanmoqda',
}) {
  if (loading) {
    return (
      <span
        role="status"
        aria-label={loadingLabel}
        className={`inline-block animate-pulse rounded bg-[#E2E8F0] ${skeletonClassName}`}
      />
    );
  }

  return <span className={className}>{value ?? '—'}</span>;
}
