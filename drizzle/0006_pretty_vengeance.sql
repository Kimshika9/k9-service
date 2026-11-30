CREATE TABLE `add_ons` (
	`id` text PRIMARY KEY NOT NULL,
	`content` text NOT NULL,
	`amount` integer,
	`quantity_limit` integer NOT NULL,
	`state` text NOT NULL,
	`revision` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `catalog_activity` (
	`id` text PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`kind` text NOT NULL,
	`item_id` text NOT NULL,
	`state` text NOT NULL,
	`revision` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `inquiries` (
	`id` text PRIMARY KEY NOT NULL,
	`rate_key` text NOT NULL,
	`service_name` text NOT NULL,
	`name` text NOT NULL,
	`contact` text NOT NULL,
	`method` text NOT NULL,
	`brief` text NOT NULL,
	`deadline` text NOT NULL,
	`reference` text NOT NULL,
	`snapshot` text,
	`state` text DEFAULT 'new' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `inquiries_rate` ON `inquiries` (`rate_key`,`created_at`);--> statement-breakpoint
CREATE TABLE `order_selections` (
	`order_id` text PRIMARY KEY NOT NULL,
	`snapshot` text NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `package_add_ons` (
	`package_id` text NOT NULL,
	`add_on_id` text NOT NULL,
	`position` integer NOT NULL,
	PRIMARY KEY(`package_id`, `add_on_id`),
	FOREIGN KEY (`package_id`) REFERENCES `packages`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`add_on_id`) REFERENCES `add_ons`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `packages` (
	`id` text PRIMARY KEY NOT NULL,
	`service_id` text NOT NULL,
	`slug` text NOT NULL,
	`content` text NOT NULL,
	`amount` integer,
	`state` text NOT NULL,
	`position` integer NOT NULL,
	`revision` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `packages_slug_unique` ON `packages` (`slug`);