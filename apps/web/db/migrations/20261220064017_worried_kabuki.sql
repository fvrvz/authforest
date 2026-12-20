ALTER TABLE `refresh_tokens` ADD `family_id` text;--> statement-breakpoint
ALTER TABLE `refresh_tokens` ADD `family_expires_at` text;--> statement-breakpoint
ALTER TABLE `refresh_tokens` ADD `auth_time` text;--> statement-breakpoint
ALTER TABLE `refresh_tokens` ADD `consumed_at` text;--> statement-breakpoint
ALTER TABLE `refresh_tokens` ADD `rotation_id` text;--> statement-breakpoint
ALTER TABLE `refresh_tokens` ADD `revoked_at` text;--> statement-breakpoint
CREATE INDEX `refresh_tokens_family_id_idx` ON `refresh_tokens` (`family_id`);--> statement-breakpoint
CREATE INDEX `refresh_tokens_family_expires_at_idx` ON `refresh_tokens` (`family_expires_at`);