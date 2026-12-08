ALTER TABLE pet_state ADD COLUMN hatched INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE pet_state ADD COLUMN companion_name TEXT;
--> statement-breakpoint
ALTER TABLE pet_state ADD COLUMN persona_desc TEXT;
--> statement-breakpoint
ALTER TABLE pet_state ADD COLUMN img_happy_key TEXT;
--> statement-breakpoint
ALTER TABLE pet_state ADD COLUMN img_hungry_key TEXT;
--> statement-breakpoint
ALTER TABLE pet_state ADD COLUMN img_sleepy_key TEXT;
--> statement-breakpoint
ALTER TABLE pet_state ADD COLUMN img_playful_key TEXT;
