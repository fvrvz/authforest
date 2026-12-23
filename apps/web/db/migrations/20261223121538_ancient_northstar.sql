CREATE TABLE `organization_group_roles` (
	`organization_id` text NOT NULL,
	`group_id` text NOT NULL,
	`role_id` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	PRIMARY KEY(`organization_id`, `group_id`, `role_id`),
	FOREIGN KEY (`group_id`,`organization_id`) REFERENCES `organization_groups`(`id`,`organization_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`role_id`,`organization_id`) REFERENCES `organization_roles`(`id`,`organization_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `organization_group_roles_role_idx` ON `organization_group_roles` (`organization_id`,`role_id`);