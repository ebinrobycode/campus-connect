CREATE TABLE `admission_links` (
	`id` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`created_at` text NOT NULL,
	`expires_at` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_admission_links_token_hash` ON `admission_links` (`token_hash`);--> statement-breakpoint
CREATE INDEX `idx_admission_links_created_at` ON `admission_links` (`created_at`);--> statement-breakpoint
CREATE TABLE `admission_submissions` (
	`id` text PRIMARY KEY NOT NULL,
	`full_name` text NOT NULL,
	`email` text NOT NULL,
	`phone` text NOT NULL,
	`date_of_birth` text NOT NULL,
	`department` text NOT NULL,
	`course_code` text NOT NULL,
	`course_name` text NOT NULL,
	`guardian_name` text NOT NULL,
	`guardian_phone` text NOT NULL,
	`address` text NOT NULL,
	`previous_qualification` text NOT NULL,
	`aggregate_percentage` real NOT NULL,
	`status` text DEFAULT 'submitted' NOT NULL,
	`documents_json` text DEFAULT '[]' NOT NULL,
	`reviewer_notes` text,
	`submitted_at` text NOT NULL,
	`approved_user_id` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_admission_submissions_email` ON `admission_submissions` (`email`);--> statement-breakpoint
CREATE INDEX `idx_admission_submissions_submitted_at` ON `admission_submissions` (`submitted_at`);--> statement-breakpoint
CREATE INDEX `idx_admission_submissions_status` ON `admission_submissions` (`status`);--> statement-breakpoint
PRAGMA optimize;
