CREATE TABLE `pictures` (
	`asset_id` integer PRIMARY KEY NOT NULL,
	`thumb` blob NOT NULL,
	`shapes` blob NOT NULL,
	`pale` integer NOT NULL,
	`across` real DEFAULT 0 NOT NULL,
	`down` real DEFAULT 0 NOT NULL,
	FOREIGN KEY (`asset_id`) REFERENCES `assets`(`id`) ON UPDATE no action ON DELETE cascade
);

--> statement-breakpoint
UPDATE `sources` SET `last_indexed_at` = NULL;