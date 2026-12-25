ALTER TABLE `usages` ADD `sure` integer DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE `sources` SET `last_indexed_at` = NULL;
