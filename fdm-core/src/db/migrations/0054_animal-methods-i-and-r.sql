-- Custom SQL migration file --
-- Arrival and departure methods follow I&R: purchased and sold become transferred (aanvoer, afvoer).
-- The columns become text here, so the rows can hold the new value before 0055 recreates the enums.
ALTER TABLE "fdm"."animal_arriving" ALTER COLUMN "l_arriving_method" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "fdm"."animal_arriving" ALTER COLUMN "l_arriving_method" SET DATA TYPE text;--> statement-breakpoint
UPDATE "fdm"."animal_arriving" SET "l_arriving_method" = 'transferred' WHERE "l_arriving_method" = 'purchased';--> statement-breakpoint
ALTER TABLE "fdm"."animal_leaving" ALTER COLUMN "l_leaving_method" SET DATA TYPE text;--> statement-breakpoint
UPDATE "fdm"."animal_leaving" SET "l_leaving_method" = 'transferred' WHERE "l_leaving_method" = 'sold';-- Custom SQL migration file, put your code below! --