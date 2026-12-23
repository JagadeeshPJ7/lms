import { apiPageSize } from "../lib/use-api-list";

export function ListPagination({ offset, hasMore, previous, next, label }: {
  offset: number; hasMore: boolean; previous: () => void; next: () => void; label: string;
}) {
  if (!offset && !hasMore) return null;
  return <div aria-label={label + " pages"} style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginTop: 20 }}>
    <button className="btn" disabled={offset === 0} onClick={previous}>Previous</button>
    <span>Page {offset / apiPageSize + 1}</span>
    <button className="btn" disabled={!hasMore} onClick={next}>Next</button>
  </div>;
}
