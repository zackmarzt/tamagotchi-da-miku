ALTER TABLE `pet_state` ADD COLUMN `minigame_date` text;
--> statement-breakpoint
ALTER TABLE `pet_state` ADD COLUMN `minigame_count` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `pet_state` ADD COLUMN `discoveries` text;
--> statement-breakpoint
CREATE TABLE `diary_entries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`text` text NOT NULL,
	`created_at` integer NOT NULL
);
