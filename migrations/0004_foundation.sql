CREATE TABLE `admin` (
	`id` integer PRIMARY KEY NOT NULL,
	`salt` text NOT NULL,
	`verifier` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT "singleton_admin" CHECK(id = 1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `admin_salt_unique` ON `admin` (`salt`);--> statement-breakpoint
CREATE TABLE `rate_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`count` integer NOT NULL,
	`reset_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `limits_expiry` ON `rate_limits` (`reset_at`);--> statement-breakpoint
CREATE TABLE `requests` (
	`id` text PRIMARY KEY NOT NULL,
	`song_title` text NOT NULL,
	`artist` text,
	`language` text,
	`message` text,
	`requester_name` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`song_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`song_id`) REFERENCES `songs`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "valid_request" CHECK(status IN ('pending','accepted','refused') AND language IN ('zh','yue','ja','en','ko','other'))
);
--> statement-breakpoint
CREATE INDEX `requests_inbox` ON `requests` (`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `admin`(`salt`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sessions_expiry` ON `sessions` (`expires_at`);--> statement-breakpoint
CREATE TABLE `site_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`title` text DEFAULT '想听哪首？' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`announcement` text DEFAULT '' NOT NULL,
	`link` text DEFAULT '' NOT NULL,
	`link_text` text DEFAULT '前往直播间' NOT NULL,
	`avatar` text,
	`theme` text DEFAULT 'vermilion' NOT NULL,
	`mode` text DEFAULT 'system' NOT NULL,
	`corners` text DEFAULT 'balanced' NOT NULL,
	`font` text DEFAULT 'serif' NOT NULL,
	`template` text DEFAULT '点歌 {歌名}' NOT NULL,
	`wishes` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`avatar`) REFERENCES `media`(`name`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "singleton_site" CHECK(id = 1 AND length(trim(name)) > 0)
);
--> statement-breakpoint
CREATE TABLE `snapshot_parts` (
	`key` text NOT NULL,
	`revision` integer NOT NULL,
	`part` integer NOT NULL,
	`body` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`key`, `revision`, `part`)
);
--> statement-breakpoint
CREATE TABLE `song_tags` (
	`song_id` text NOT NULL,
	`tag_key` text NOT NULL,
	PRIMARY KEY(`song_id`, `tag_key`),
	FOREIGN KEY (`song_id`) REFERENCES `songs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_key`) REFERENCES `tags`(`key`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `songs_by_tag` ON `song_tags` (`tag_key`,`song_id`);--> statement-breakpoint
CREATE TABLE `songs` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`artist` text NOT NULL,
	`version` text DEFAULT '' NOT NULL,
	`language` text NOT NULL,
	`status` text DEFAULT 'ready' NOT NULL,
	`is_public` integer DEFAULT true NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`dedupe_key` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "valid_song" CHECK(language IN ('zh','yue','ja','en','ko','other') AND status IN ('ready','learning','paused') AND is_public IN (0,1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `songs_dedupe_key_unique` ON `songs` (`dedupe_key`);--> statement-breakpoint
CREATE INDEX `songs_title` ON `songs` (`title`,`id`);--> statement-breakpoint
CREATE TABLE `tags` (
	`key` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `media` ADD `mime` text DEFAULT 'image/webp' NOT NULL;--> statement-breakpoint
ALTER TABLE `media` ADD `created_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `snapshots` ADD `format` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `snapshots` ADD `updated_at` integer DEFAULT 0 NOT NULL;