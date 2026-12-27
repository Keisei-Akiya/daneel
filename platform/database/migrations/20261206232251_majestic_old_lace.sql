CREATE TABLE `artifacts` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	`job_id` text NOT NULL,
	`media_type` text NOT NULL,
	`storage_key` text NOT NULL,
	FOREIGN KEY (`job_id`) REFERENCES `jobs`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	`kind` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`error` text,
	CONSTRAINT "jobs_kind_check" CHECK("jobs"."kind" IN ('reply', 'imagine')),
	CONSTRAINT "jobs_status_check" CHECK("jobs"."status" IN ('pending', 'running', 'done', 'failed'))
);
