ALTER TABLE "fdm"."animal_arriving" ALTER COLUMN "l_arriving_method" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "fdm"."animal_arriving" ALTER COLUMN "l_arriving_method" SET DEFAULT 'born'::text;--> statement-breakpoint
DROP TYPE "fdm"."l_arriving_method";--> statement-breakpoint
CREATE TYPE "fdm"."l_arriving_method" AS ENUM('born', 'transferred', 'imported');--> statement-breakpoint
ALTER TABLE "fdm"."animal_arriving" ALTER COLUMN "l_arriving_method" SET DEFAULT 'born'::"fdm"."l_arriving_method";--> statement-breakpoint
ALTER TABLE "fdm"."animal_arriving" ALTER COLUMN "l_arriving_method" SET DATA TYPE "fdm"."l_arriving_method" USING "l_arriving_method"::"fdm"."l_arriving_method";--> statement-breakpoint
ALTER TABLE "fdm"."animal_leaving" ALTER COLUMN "l_leaving_method" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "fdm"."l_leaving_method";--> statement-breakpoint
CREATE TYPE "fdm"."l_leaving_method" AS ENUM('transferred', 'slaughtered', 'died', 'exported', 'culled', 'missing');--> statement-breakpoint
ALTER TABLE "fdm"."animal_leaving" ALTER COLUMN "l_leaving_method" SET DATA TYPE "fdm"."l_leaving_method" USING "l_leaving_method"::"fdm"."l_leaving_method";--> statement-breakpoint
ALTER TABLE "fdm"."animals" ADD COLUMN "l_id_eartag_mother" text;