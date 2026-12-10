import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PAGE_SIZES, type PageSize } from "@/lib/pagination";

interface Props {
  page: number; pageCount: number; from: number; to: number; total: number; size: PageSize;
  onPageChange: (page: number) => void; onSizeChange: (size: PageSize) => void;
  position: "top" | "bottom";
}
export default function ProspectPagination({ page, pageCount, from, to, total, size, onPageChange, onSizeChange, position }: Props) {
  return (
    <nav aria-label={`Prospect pages ${position}`} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
      <span aria-live="polite">Showing {from.toLocaleString()}–{to.toLocaleString()} of {total.toLocaleString()}</span>
      <div className="flex flex-wrap items-center gap-2">
        <span>Rows per page</span>
        <Select value={String(size)} onValueChange={v => onSizeChange(v === "all" ? "all" : Number(v) as PageSize)}>
          <SelectTrigger aria-label="Rows per page" className="h-8 w-20"><SelectValue /></SelectTrigger>
          <SelectContent>{PAGE_SIZES.map(s => <SelectItem key={s} value={String(s)}>{s === "all" ? "All" : s}</SelectItem>)}</SelectContent>
        </Select>
        <Button variant="outline" size="sm" disabled={page === 1} onClick={() => onPageChange(1)} aria-label="First page">First</Button>
        <Button variant="outline" size="sm" disabled={page === 1} onClick={() => onPageChange(page - 1)}>Previous</Button>
        <Select value={String(page)} onValueChange={v => onPageChange(Number(v))}>
          <SelectTrigger aria-label="Page number" className="h-8 w-24"><SelectValue /></SelectTrigger>
          <SelectContent>{Array.from({ length: pageCount }, (_, i) => <SelectItem key={i} value={String(i + 1)}>Page {i + 1}</SelectItem>)}</SelectContent>
        </Select>
        <span>of {pageCount}</span>
        <Button variant="outline" size="sm" disabled={page === pageCount} onClick={() => onPageChange(page + 1)}>Next</Button>
        <Button variant="outline" size="sm" disabled={page === pageCount} onClick={() => onPageChange(pageCount)} aria-label="Last page">Last</Button>
      </div>
    </nav>
  );
}
