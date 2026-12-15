ALTER TABLE `songs` ADD `loose_key` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `songs` ADD `search_key` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `songs` ADD `public_json` text DEFAULT '' NOT NULL;