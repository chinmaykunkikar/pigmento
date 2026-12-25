CREATE TABLE `decisions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source_id` integer NOT NULL,
	`hash` text NOT NULL,
	`keep` text,
	`copies` text NOT NULL,
	`leftover` text DEFAULT '[]' NOT NULL,
	`done` integer DEFAULT false NOT NULL,
	`decided_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`source_id`) REFERENCES `sources`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `decisions_source_hash_uq` ON `decisions` (`source_id`,`hash`);