ALTER TABLE `hosted_students` ADD `phone` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `hosted_students` ADD `address` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `hosted_students` ADD `profile_photo_key` text;--> statement-breakpoint
ALTER TABLE `hosted_students` ADD `profile_photo_content_type` text;--> statement-breakpoint
ALTER TABLE `hosted_students` ADD `profile_photo_updated_at` text;