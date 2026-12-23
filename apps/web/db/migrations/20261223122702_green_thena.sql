CREATE TABLE `user_totp_credentials` (
	`user_id` text PRIMARY KEY NOT NULL,
	`secret_encrypted` text NOT NULL,
	`enabled` integer DEFAULT false NOT NULL,
	`recovery_code_hashes_json` text DEFAULT '[]' NOT NULL,
	`last_used_step` integer,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
