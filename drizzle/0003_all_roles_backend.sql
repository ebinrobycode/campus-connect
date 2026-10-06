ALTER TABLE `hosted_students` ADD `role` text DEFAULT 'student' NOT NULL;--> statement-breakpoint
ALTER TABLE `hosted_students` ADD `admission_number` text;--> statement-breakpoint
ALTER TABLE `hosted_students` ADD `cgpa` real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `hosted_students` ADD `active_backlogs` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `hosted_students` ADD `skills_json` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `hosted_students` ADD `verified_skills_json` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `hosted_students` ADD `is_active` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `hosted_students` ADD `session_version` integer DEFAULT 1 NOT NULL;--> statement-breakpoint

CREATE TABLE `placement_drives` (
  `id` text PRIMARY KEY NOT NULL,
  `company` text NOT NULL,
  `role_title` text NOT NULL,
  `description` text NOT NULL,
  `location` text NOT NULL,
  `employment_type` text DEFAULT 'Full-time' NOT NULL,
  `package_lpa` real NOT NULL,
  `minimum_cgpa` real NOT NULL,
  `maximum_backlogs` integer DEFAULT 0 NOT NULL,
  `eligible_departments_json` text DEFAULT '[]' NOT NULL,
  `required_skills_json` text DEFAULT '[]' NOT NULL,
  `minimum_skill_matches` integer DEFAULT 0 NOT NULL,
  `allow_skill_exception` integer DEFAULT 0 NOT NULL,
  `skill_exception_cgpa_delta` real DEFAULT 0 NOT NULL,
  `application_deadline` text NOT NULL,
  `drive_date` text NOT NULL,
  `created_by` text,
  `created_at` text NOT NULL
);--> statement-breakpoint

CREATE TABLE `placement_applications` (
  `drive_id` text NOT NULL,
  `student_id` text NOT NULL,
  `created_at` text NOT NULL,
  PRIMARY KEY (`drive_id`, `student_id`)
);--> statement-breakpoint

CREATE TABLE `placement_notification_sends` (
  `drive_id` text NOT NULL,
  `student_id` text NOT NULL,
  `created_at` text NOT NULL,
  PRIMARY KEY (`drive_id`, `student_id`)
);--> statement-breakpoint

CREATE TABLE `products` (
  `id` text PRIMARY KEY NOT NULL,
  `sku` text NOT NULL,
  `name` text NOT NULL,
  `category` text NOT NULL,
  `description` text NOT NULL,
  `price` real NOT NULL,
  `stock` integer NOT NULL,
  `low_stock_threshold` integer DEFAULT 5 NOT NULL,
  `icon` text DEFAULT 'Package' NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX `idx_products_sku` ON `products` (`sku`);--> statement-breakpoint

CREATE TABLE `store_orders` (
  `id` text PRIMARY KEY NOT NULL,
  `student_id` text NOT NULL,
  `order_number` text NOT NULL,
  `status` text DEFAULT 'pending_payment' NOT NULL,
  `payment_method` text DEFAULT 'counter' NOT NULL,
  `total_amount` real NOT NULL,
  `pickup_token` text NOT NULL,
  `items_json` text DEFAULT '[]' NOT NULL,
  `created_at` text NOT NULL
);--> statement-breakpoint

CREATE TABLE `print_jobs` (
  `id` text PRIMARY KEY NOT NULL,
  `job_number` text NOT NULL,
  `student_id` text NOT NULL,
  `original_filename` text NOT NULL,
  `storage_key` text NOT NULL,
  `page_count` integer NOT NULL,
  `copies` integer NOT NULL,
  `color` integer DEFAULT 0 NOT NULL,
  `duplex` integer DEFAULT 0 NOT NULL,
  `paper_size` text DEFAULT 'A4' NOT NULL,
  `amount` real NOT NULL,
  `status` text DEFAULT 'queued' NOT NULL,
  `pickup_token` text NOT NULL,
  `created_at` text NOT NULL
);--> statement-breakpoint

CREATE TABLE `notifications` (
  `id` text PRIMARY KEY NOT NULL,
  `user_id` text,
  `audience_role` text,
  `title` text NOT NULL,
  `message` text NOT NULL,
  `kind` text DEFAULT 'info' NOT NULL,
  `created_at` text NOT NULL
);--> statement-breakpoint

CREATE TABLE `notification_reads` (
  `notification_id` text NOT NULL,
  `user_id` text NOT NULL,
  `read_at` text NOT NULL,
  PRIMARY KEY (`notification_id`, `user_id`)
);--> statement-breakpoint

CREATE INDEX `idx_notifications_user` ON `notifications` (`user_id`, `created_at`);--> statement-breakpoint
CREATE INDEX `idx_notifications_role` ON `notifications` (`audience_role`, `created_at`);--> statement-breakpoint
PRAGMA optimize;
