ALTER TABLE `hosted_students` ADD `temporary_login_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `idx_hosted_students_temporary_login_id`
  ON `hosted_students` (`temporary_login_id`);--> statement-breakpoint
PRAGMA optimize;
