"use client";

import type { Source } from "@/lib/db/schema";
import { useReindex } from "@/lib/queries/reindex";
import { ProjectMenu } from "../search/ProjectMenu";

export function FirstIndex({ source }: { source: Source }) {
  const reindex = useReindex(source.id);
  return (
    <>
      <header className="flex h-16 border-b border-border">
        <ProjectMenu source={source} summary="Not read yet" sets={undefined} onTidy={() => {}} />
      </header>
      <div className="m-auto max-w-120 p-8">
        <h1 className="text-3xl font-bold text-balance">
          Pigmento needs to read the images in {source.label}
        </h1>
        <p className="mt-4 text-lg text-pretty">
          It looks at every picture once, so it can compare them with yours. Nothing leaves your
          machine, and no files are changed.
        </p>
        <button
          type="button"
          disabled={reindex.isPending}
          onClick={() => reindex.mutate()}
          className="mt-5 cursor-pointer bg-accent px-5 pt-3 pb-3.5 text-lg font-bold text-on-accent hover:bg-accent-hover disabled:cursor-default"
        >
          {reindex.isPending ? "Starting…" : "Read the images"}
        </button>
        {reindex.isError ? (
          <p role="alert" className="mt-4 text-base text-danger-text">
            {reindex.error.message}
          </p>
        ) : null}
      </div>
    </>
  );
}
