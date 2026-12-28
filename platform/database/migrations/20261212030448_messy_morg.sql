ALTER TABLE `jobs` ADD `recipe_snapshot` text NOT NULL;--> statement-breakpoint
ALTER TABLE `jobs` ADD `input` text NOT NULL;--> statement-breakpoint
ALTER TABLE `jobs` ADD `attempts` integer DEFAULT 0 NOT NULL;