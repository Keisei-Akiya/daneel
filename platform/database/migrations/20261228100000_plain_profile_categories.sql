CREATE TABLE `categories` (
  `id` text PRIMARY KEY NOT NULL,
  `created_at` text DEFAULT (datetime('now')) NOT NULL,
  `updated_at` text DEFAULT (datetime('now')) NOT NULL,
  `name` text NOT NULL,
  `description` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_name_unique` ON `categories` (`name`);
--> statement-breakpoint
CREATE TABLE `profile_categories` (
  `profile_id` text NOT NULL REFERENCES `profiles`(`id`) ON DELETE CASCADE,
  `category_id` text NOT NULL REFERENCES `categories`(`id`) ON DELETE CASCADE,
  PRIMARY KEY (`profile_id`, `category_id`)
);
