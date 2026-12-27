-- void:allow-destructive
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_recipes` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	`name` text NOT NULL,
	`body` text NOT NULL,
	`validation` integer DEFAULT 1 NOT NULL,
	CONSTRAINT "recipes_validation_check" CHECK("validation" IN (0, 1))
);
--> statement-breakpoint
INSERT INTO `__new_recipes`("id", "created_at", "updated_at", "name", "body", "validation") SELECT "id", "created_at", "updated_at", "name", "body", "validation" FROM `recipes`;--> statement-breakpoint
DROP TABLE `recipes`;--> statement-breakpoint
ALTER TABLE `__new_recipes` RENAME TO `recipes`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `recipes_name_unique` ON `recipes` (`name`);