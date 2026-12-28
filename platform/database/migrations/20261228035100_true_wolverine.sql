CREATE TABLE `profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`media_type` text NOT NULL,
	`storage_key` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `profiles_storage_key_unique` ON `profiles` (`storage_key`);