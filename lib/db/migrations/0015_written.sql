ALTER TABLE `usages` ADD `written` text;--> statement-breakpoint
UPDATE `sources` SET `last_indexed_at` = NULL;
