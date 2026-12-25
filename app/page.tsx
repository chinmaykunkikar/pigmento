"use client";

import { PikaMark } from "@/components/brand/PikaMark";
import { ErrorState } from "@/components/primitives/ErrorState";
import { SearchScreen } from "@/components/search/SearchScreen";
import { useSelectedSource } from "@/lib/hooks/useSelectedSource";
import { useRefreshAfterIndex } from "@/lib/queries/sources";
import { useStock } from "@/lib/queries/stock";

export default function Page() {
  const source = useSelectedSource();
  useRefreshAfterIndex(source);
  const stock = useStock(source?.id ?? 0);
  if (!source) return null;
  if (stock.isError) {
    return (
      <div className="m-auto w-full max-w-140 p-8">
        <ErrorState
          error={stock.error}
          title={`Couldn’t load ${source.label}`}
          onRetry={() => stock.refetch()}
        />
      </div>
    );
  }
  if (!stock.data) {
    return (
      <div role="status" className="m-auto flex items-center gap-3 text-lg">
        <PikaMark size={20} blink />
        Loading {source.label}…
      </div>
    );
  }
  return <SearchScreen key={source.id} source={source} stocks={stock.data} />;
}
