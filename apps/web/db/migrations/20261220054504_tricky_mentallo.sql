CREATE TABLE `auth_login_rate_limits` (
	`key_hash` text PRIMARY KEY NOT NULL,
	`window_started_at` integer NOT NULL,
	`attempt_count` integer NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `auth_login_rate_limits_expires_at_idx` ON `auth_login_rate_limits` (`expires_at`);