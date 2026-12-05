CREATE TABLE `activities` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`action` text NOT NULL,
	`detail` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `arrivals` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`department_id` integer NOT NULL,
	`date` text NOT NULL,
	`shift` text NOT NULL,
	`count` integer NOT NULL,
	FOREIGN KEY (`department_id`) REFERENCES `departments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `departments` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`short_name` text NOT NULL,
	`color` text NOT NULL,
	`beds` integer NOT NULL,
	`occupied` integer NOT NULL,
	`doctors` integer NOT NULL,
	`nurses` integer NOT NULL,
	`avg_stay_days` integer NOT NULL,
	`admission_rate` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `equipment` (
	`id` integer PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`department_id` integer NOT NULL,
	`utilization` integer NOT NULL,
	`status` text NOT NULL,
	`maintenance_due` text NOT NULL,
	FOREIGN KEY (`department_id`) REFERENCES `departments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `purchase_orders` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`supply_id` integer NOT NULL,
	`quantity` integer NOT NULL,
	`estimated_cost` integer NOT NULL,
	`status` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`supply_id`) REFERENCES `supplies`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `shifts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`department_id` integer NOT NULL,
	`date` text NOT NULL,
	`shift` text NOT NULL,
	`doctors` integer NOT NULL,
	`nurses` integer NOT NULL,
	FOREIGN KEY (`department_id`) REFERENCES `departments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `supplies` (
	`id` integer PRIMARY KEY NOT NULL,
	`sku` text NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`unit` text NOT NULL,
	`stock` integer NOT NULL,
	`min_stock` integer NOT NULL,
	`daily_use` real NOT NULL,
	`lead_days` integer NOT NULL,
	`unit_price` integer NOT NULL,
	`supplier` text NOT NULL,
	`updated_at` text NOT NULL
);
