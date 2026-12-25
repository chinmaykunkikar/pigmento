DROP TABLE `cluster_members`;--> statement-breakpoint
DROP TABLE `clusters`;--> statement-breakpoint
DROP INDEX `assets_phash_idx`;--> statement-breakpoint
ALTER TABLE `assets` DROP COLUMN `phash`;--> statement-breakpoint
ALTER TABLE `assets` DROP COLUMN `view_box`;--> statement-breakpoint
ALTER TABLE `assets` DROP COLUMN `paths_count`;--> statement-breakpoint
ALTER TABLE `assets` DROP COLUMN `commands_count`;--> statement-breakpoint
ALTER TABLE `assets` DROP COLUMN `has_fill`;--> statement-breakpoint
ALTER TABLE `assets` DROP COLUMN `stroke_widths`;--> statement-breakpoint
ALTER TABLE `assets` DROP COLUMN `literal_colors`;--> statement-breakpoint
ALTER TABLE `assets` DROP COLUMN `dominant_color`;--> statement-breakpoint
ALTER TABLE `assets` DROP COLUMN `author`;--> statement-breakpoint
ALTER TABLE `assets` DROP COLUMN `phash_popcount`;
--> statement-breakpoint
DROP TABLE IF EXISTS `assets_fts`;--> statement-breakpoint
DROP VIEW IF EXISTS `v_asset_usage`;