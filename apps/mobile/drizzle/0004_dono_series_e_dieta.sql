CREATE TABLE `nutrition_plan_cache` (
	`user_id` text PRIMARY KEY NOT NULL,
	`plan_id` text NOT NULL,
	`payload` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `set_logs` ADD `user_id` text;--> statement-breakpoint
ALTER TABLE `set_logs` ADD `sync_error` text;