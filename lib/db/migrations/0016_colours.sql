CREATE TABLE `palettes` (
	`source_id` integer PRIMARY KEY NOT NULL,
	`palette` text NOT NULL,
	FOREIGN KEY (`source_id`) REFERENCES `sources`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
UPDATE `sources` SET `last_indexed_at` = NULL;
