CREATE TABLE `organization_scim_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`name` text NOT NULL,
	`token_hash` text NOT NULL,
	`prefix` text NOT NULL,
	`last_used_at` text,
	`revoked_at` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `organization_scim_tokens_token_hash_unique` ON `organization_scim_tokens` (`token_hash`);--> statement-breakpoint
CREATE INDEX `organization_scim_tokens_org_idx` ON `organization_scim_tokens` (`organization_id`);