import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

interface PaginationProps {
  page: number;
  lastPage: number;
  total?: number;
  perPage?: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}

export function Pagination({
  page,
  lastPage,
  total,
  perPage,
  onPageChange,
  disabled = false,
}: PaginationProps) {
  if (lastPage <= 1) return null;

  const rangeStart = total && perPage ? (page - 1) * perPage + 1 : null;
  const rangeEnd =
    total && perPage ? Math.min(page * perPage, total) : null;

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      {total !== undefined && rangeStart !== null && rangeEnd !== null ? (
        <p className="text-sm text-muted-foreground">
          Menampilkan {rangeStart}-{rangeEnd} dari {total}
        </p>
      ) : (
        <span />
      )}
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={disabled || page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="h-4 w-4 mr-1" />
          Sebelumnya
        </Button>
        <span className="text-sm text-muted-foreground px-2">
          Halaman {page} dari {lastPage}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled || page >= lastPage}
          onClick={() => onPageChange(page + 1)}
        >
          Selanjutnya
          <ChevronRight className="h-4 w-4 ml-1" />
        </Button>
      </div>
    </div>
  );
}
