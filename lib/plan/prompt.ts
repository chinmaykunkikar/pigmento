import type { AssetRef, Plan, PlanAction } from "./schema";

const GUARDRAILS = [
  "Before editing, read any of `AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`, `README.md` at the repo root if they exist, and follow the conventions they specify (commit style, formatting, branch naming, review process, etc.).",
  "Do not touch any asset file not listed in the actions above. You may edit referrer files (source code, templates, styles) only as needed to rewrite references.",
  "Rewrite every reference to dropped files to point at the kept file.",
  "Run tests before committing.",
];

export function generatePrompt(plan: Plan): string {
  if (plan.actions.length === 0) {
    return `# ${plan.name}\n\nNo actions queued yet.\n`;
  }

  const lines: string[] = [];
  lines.push(`# ${plan.name}`);
  lines.push("");
  lines.push(
    `Cleanup plan for \`${plan.sourceLabel}\`. Please apply the actions below, open a pull request titled "${plan.name}", and summarise reclaimed bytes in the description.`,
  );
  lines.push("");

  for (let i = 0; i < plan.actions.length; i++) {
    const a = plan.actions[i];
    if (!a) continue;
    lines.push(`${i + 1}. ${actionSentence(a)}`);
    if (a.kind === "review-group") {
      if (a.note) lines.push(`   - Note: ${a.note}`);
      for (const r of a.assetRefs) lines.push(`   - Review: \`${r.relPath}\`${refNote(r)}`);
      lines.push("");
      continue;
    }
    if (a.kind !== "delete-unused") {
      lines.push(`   - Keep: \`${a.keep.relPath}\``);
    }
    for (const d of a.drop) lines.push(`   - Drop: \`${d.relPath}\`${refNote(d, " to rewrite")}`);
    lines.push("");
  }

  lines.push("## Guardrails");
  for (const g of GUARDRAILS) lines.push(`- ${g}`);
  lines.push("");

  return lines.join("\n");
}

function refNote({ usageCount, maybeCount }: AssetRef, todo = ""): string {
  const notes: string[] = [];
  if (usageCount > 0) notes.push(`${usageCount} reference${usageCount === 1 ? "" : "s"}${todo}`);
  if (maybeCount > 0) {
    notes.push(`check ${maybeCount} more that name this file but could mean another one`);
  }
  return notes.length > 0 ? ` (${notes.join("; ")})` : "";
}

function actionSentence(a: PlanAction): string {
  if (a.kind === "merge-exact") {
    return `Merge ${a.drop.length} byte-identical duplicate${a.drop.length === 1 ? "" : "s"} of \`${a.keep.name}\` into the kept copy.`;
  }
  if (a.kind === "review-group") {
    return `Review ${a.assetRefs.length} flagged asset${a.assetRefs.length === 1 ? "" : "s"} and decide whether to merge, delete, or keep.`;
  }
  return `Delete ${a.drop.length} unused asset${a.drop.length === 1 ? "" : "s"}.`;
}
