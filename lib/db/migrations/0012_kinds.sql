ALTER TABLE `pictures` ADD `kind` text;--> statement-breakpoint
ALTER TABLE `pictures` ADD `scene` blob;
--> statement-breakpoint
DELETE FROM `pictures`;--> statement-breakpoint
UPDATE `sources` SET `last_indexed_at` = NULL;