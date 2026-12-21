CREATE TABLE `organization_audit_events` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text,
	`actor_id` text,
	`action` text NOT NULL,
	`resource_type` text NOT NULL,
	`resource_id` text,
	`request_id` text,
	`metadata_json` text DEFAULT '{}' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `organization_audit_events_org_created_idx` ON `organization_audit_events` (`organization_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `organization_audit_events_actor_created_idx` ON `organization_audit_events` (`actor_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `organization_auth_policies` (
	`organization_id` text PRIMARY KEY NOT NULL,
	`password_allowed` integer DEFAULT true NOT NULL,
	`passkey_allowed` integer DEFAULT true NOT NULL,
	`require_verified_email` integer DEFAULT false NOT NULL,
	`require_mfa` integer DEFAULT false NOT NULL,
	`session_lifetime_hours` integer DEFAULT 12 NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_by` text DEFAULT 'system' NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `organization_clients` (
	`client_id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`client_id`) REFERENCES `oauth_clients`(`client_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `organization_clients_org_idx` ON `organization_clients` (`organization_id`);--> statement-breakpoint
CREATE TABLE `organization_group_memberships` (
	`organization_id` text NOT NULL,
	`membership_id` text NOT NULL,
	`group_id` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	PRIMARY KEY(`organization_id`, `membership_id`, `group_id`),
	FOREIGN KEY (`membership_id`,`organization_id`) REFERENCES `organization_memberships`(`id`,`organization_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`group_id`,`organization_id`) REFERENCES `organization_groups`(`id`,`organization_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `organization_group_memberships_group_idx` ON `organization_group_memberships` (`organization_id`,`group_id`);--> statement-breakpoint
CREATE TABLE `organization_groups` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `organization_groups_org_name_unique` ON `organization_groups` (`organization_id`,`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `organization_groups_id_org_unique` ON `organization_groups` (`id`,`organization_id`);--> statement-breakpoint
CREATE TABLE `organization_membership_roles` (
	`organization_id` text NOT NULL,
	`membership_id` text NOT NULL,
	`role_id` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	PRIMARY KEY(`organization_id`, `membership_id`, `role_id`),
	FOREIGN KEY (`membership_id`,`organization_id`) REFERENCES `organization_memberships`(`id`,`organization_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`role_id`,`organization_id`) REFERENCES `organization_roles`(`id`,`organization_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `organization_membership_roles_membership_idx` ON `organization_membership_roles` (`organization_id`,`membership_id`);--> statement-breakpoint
CREATE TABLE `organization_memberships` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`user_id` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`created_by` text DEFAULT 'system' NOT NULL,
	`joined_at` text,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `organization_memberships_org_user_unique` ON `organization_memberships` (`organization_id`,`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `organization_memberships_id_org_unique` ON `organization_memberships` (`id`,`organization_id`);--> statement-breakpoint
CREATE INDEX `organization_memberships_user_idx` ON `organization_memberships` (`user_id`);--> statement-breakpoint
CREATE TABLE `organization_roles` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`is_system` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `organization_roles_org_name_unique` ON `organization_roles` (`organization_id`,`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `organization_roles_id_org_unique` ON `organization_roles` (`id`,`organization_id`);--> statement-breakpoint
CREATE TABLE `organizations` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `organizations_slug_unique` ON `organizations` (`slug`);--> statement-breakpoint
CREATE TABLE `platform_admins` (
	`user_id` text PRIMARY KEY NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`created_by` text DEFAULT 'system' NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `organizations` (`id`, `slug`, `name`, `status`)
VALUES ('default-authforest', 'authforest', 'AuthForest', 'active');
--> statement-breakpoint
INSERT INTO `organization_auth_policies` (`organization_id`)
VALUES ('default-authforest');
--> statement-breakpoint
INSERT INTO `organization_memberships` (
	`id`, `organization_id`, `user_id`, `status`, `created_at`, `created_by`, `joined_at`
)
SELECT 'default-' || `id`, 'default-authforest', `id`, 'active', `created_at`, `created_by`, `created_at`
FROM `users`;
--> statement-breakpoint
INSERT INTO `organization_roles` (
	`id`, `organization_id`, `name`, `description`, `is_system`
)
SELECT 'default-' || `id`, 'default-authforest', `name`, `description`,
	CASE WHEN `name` IN ('admin', 'user') THEN 1 ELSE 0 END
FROM `roles`;
--> statement-breakpoint
INSERT INTO `organization_membership_roles` (`organization_id`, `membership_id`, `role_id`)
SELECT 'default-authforest', memberships.`id`, 'default-' || user_roles.`role_id`
FROM `user_roles`
INNER JOIN `organization_memberships` AS memberships
	ON memberships.`user_id` = user_roles.`user_id`
	AND memberships.`organization_id` = 'default-authforest';
--> statement-breakpoint
INSERT INTO `platform_admins` (`user_id`, `created_by`)
SELECT user_roles.`user_id`, 'migration'
FROM `user_roles`
INNER JOIN `roles` ON roles.`id` = user_roles.`role_id`
WHERE roles.`name` = 'admin';
--> statement-breakpoint
INSERT INTO `organization_clients` (`client_id`, `organization_id`)
SELECT `client_id`, 'default-authforest'
FROM `oauth_clients`;
