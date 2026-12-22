export function paginate(T, N, K, starts) {
  if (!Number.isFinite(T) || T <= 0) return [];

  const textLines = Math.floor(T);
  const viewportLines = Math.max(1, Math.floor(N));
  const requestedZoneLines = Math.max(1, Math.floor(K));
  const zoneLines = viewportLines - requestedZoneLines < 8
    ? 5
    : requestedZoneLines;
  const textCapacity = viewportLines - zoneLines;
  const normalizedStarts = [...new Set((starts || [])
    .map((line) => Math.floor(Number(line)))
    .filter((line) => Number.isFinite(line) && line >= 0 && line <= textLines))]
    .sort((a, b) => a - b);

  if (!normalizedStarts.length) {
    const pages = [];
    for (let start = 0; start < textLines;) {
      const end = Math.min(textLines, start + textCapacity);
      pages.push({
        a: start,
        end,
        top: [],
        bottom: [],
        K: zoneLines,
      });
      start = end;
    }
    return pages;
  }

  const pages = [];
  let pageStart = 0;
  const bottomLineSet = new Set();

  while (pageStart < textLines) {
    const pageTextEnd = Math.min(textLines, pageStart + textCapacity);
    const bottomStarts = textLines - pageTextEnd <= zoneLines
      ? normalizedStarts.filter((line) => line === pageTextEnd && line < textLines)
      : [];
    const topStarts = normalizedStarts.filter((line) => (
      ((line >= pageStart && line < pageTextEnd) || line === pageStart)
      && !bottomStarts.includes(line)
      && !bottomLineSet.has(line)
    ));
    bottomStarts.forEach((line) => bottomLineSet.add(line));
    const noRoomAtEnd = pageTextEnd === textLines && pageTextEnd - pageStart < textCapacity;

    pages.push({
      a: pageStart,
      end: noRoomAtEnd ? textLines : pageTextEnd,
      top: topStarts,
      bottom: bottomStarts,
      K: zoneLines,
    });

    if (pageTextEnd >= textLines) break;
    pageStart = pageTextEnd;
  }

  return pages;
}
