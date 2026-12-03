CREATE TABLE `product_purchases` (
	`order_id` text PRIMARY KEY NOT NULL,
	`product_id` text NOT NULL,
	`delivery_type` text NOT NULL,
	`delivery_value` text NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`price` integer NOT NULL,
	`state` text NOT NULL,
	`revision` text NOT NULL,
	`delivery_type` text NOT NULL,
	`delivery_value` text NOT NULL,
	`updated_at` text NOT NULL
);

--> statement-breakpoint
INSERT INTO products (id,title,description,price,state,revision,delivery_type,delivery_value,updated_at)
VALUES ('71b7c58e-8d3c-4be0-9ab3-2d5346c97a71','ChatGPT Master Prompt','Ready-made ChatGPT prompt',10000,'draft','71b7c58e-8d3c-4be0-9ab3-2d5346c97a71','text','',CURRENT_TIMESTAMP);
