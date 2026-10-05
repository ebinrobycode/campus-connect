CREATE TABLE `hosted_student_sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`created_at` text NOT NULL,
	`expires_at` text NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `hosted_students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_hosted_student_sessions_student` ON `hosted_student_sessions` (`student_id`);--> statement-breakpoint
CREATE INDEX `idx_hosted_student_sessions_expires` ON `hosted_student_sessions` (`expires_at`);--> statement-breakpoint
CREATE TABLE `hosted_students` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`full_name` text NOT NULL,
	`department` text NOT NULL,
	`semester` integer DEFAULT 1 NOT NULL,
	`password_salt` text NOT NULL,
	`password_hash` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_hosted_students_email` ON `hosted_students` (`email`);