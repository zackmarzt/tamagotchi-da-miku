ALTER TABLE `pet_state` ADD COLUMN `coins` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `pet_state` ADD COLUMN `inventory` text;
--> statement-breakpoint
ALTER TABLE `pet_state` ADD COLUMN `equipped_accessory` text;
