CREATE TABLE `organization_webhooks` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`name` text NOT NULL,
	`url` text NOT NULL,
	`events_json` text DEFAULT '[]' NOT NULL,
	`secret_encrypted` text NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`last_delivered_at` text,
	`last_status` integer,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `organization_webhooks_org_idx` ON `organization_webhooks` (`organization_id`);