CREATE TABLE `import_batches` (
	`job` text NOT NULL,
	`part` integer NOT NULL,
	`revision` integer NOT NULL,
	`body` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`job`, `part`)
);
