ALTER TABLE pet_state ADD COLUMN missions_date TEXT;
--> statement-breakpoint
ALTER TABLE pet_state ADD COLUMN mission_progress TEXT;
--> statement-breakpoint
ALTER TABLE pet_state ADD COLUMN gift_claimed INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE pet_state ADD COLUMN total_gifts INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE pet_state ADD COLUMN visit_streak INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE pet_state ADD COLUMN best_streak INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE pet_state ADD COLUMN last_visit_date TEXT;
