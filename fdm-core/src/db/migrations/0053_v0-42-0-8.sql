CREATE TYPE "fdm"."b_drain_envelope" AS ENUM('coconut', 'synthetic', 'pp450', 'pp700', 'pp1000', 'polystyrene', 'iron_sand', 'textile_other', 'none');--> statement-breakpoint
CREATE TYPE "fdm"."b_drain_layout" AS ENUM('single', 'composite', 'herringbone');--> statement-breakpoint
CREATE TYPE "fdm"."b_drain_type" AS ENUM('none', 'conventional', 'controlled', 'controlled_subirrigation', 'submerged', 'mole', 'other');--> statement-breakpoint
CREATE TABLE "fdm"."drainage_flushing" (
	"b_id_drain_flushing" text PRIMARY KEY NOT NULL,
	"b_id_drain" text NOT NULL,
	"b_drain_flushing_date" timestamp with time zone NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fdm"."drainage_installing" (
	"b_id_drain" text PRIMARY KEY NOT NULL,
	"b_id" text NOT NULL,
	"b_drain_start" timestamp with time zone,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fdm"."drainage_level_setting" (
	"b_id_drain_level" text PRIMARY KEY NOT NULL,
	"b_id_drain" text NOT NULL,
	"b_drain_level_date" timestamp with time zone NOT NULL,
	"b_drain_level" numeric NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fdm"."drainage_removing" (
	"b_id_drain" text PRIMARY KEY NOT NULL,
	"b_drain_end" timestamp with time zone,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fdm"."drainages" (
	"b_id_drain" text PRIMARY KEY NOT NULL,
	"b_drain_type" "fdm"."b_drain_type" NOT NULL,
	"b_drain_depth" numeric,
	"b_drain_spacing" numeric,
	"b_drain_envelope" "fdm"."b_drain_envelope",
	"b_drain_layout" "fdm"."b_drain_layout",
	"b_drain_diameter" numeric,
	"b_drain_slope" numeric,
	"b_drain_komo" boolean,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fdm"."field_subpolder_setting" (
	"b_id_subpolder" text PRIMARY KEY NOT NULL,
	"b_id" text NOT NULL,
	"b_subpolder" boolean NOT NULL,
	"b_subpolder_date" timestamp with time zone NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "fdm"."drainage_flushing" ADD CONSTRAINT "drainage_flushing_b_id_drain_drainages_b_id_drain_fk" FOREIGN KEY ("b_id_drain") REFERENCES "fdm"."drainages"("b_id_drain") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."drainage_installing" ADD CONSTRAINT "drainage_installing_b_id_drain_drainages_b_id_drain_fk" FOREIGN KEY ("b_id_drain") REFERENCES "fdm"."drainages"("b_id_drain") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."drainage_installing" ADD CONSTRAINT "drainage_installing_b_id_fields_b_id_fk" FOREIGN KEY ("b_id") REFERENCES "fdm"."fields"("b_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."drainage_level_setting" ADD CONSTRAINT "drainage_level_setting_b_id_drain_drainages_b_id_drain_fk" FOREIGN KEY ("b_id_drain") REFERENCES "fdm"."drainages"("b_id_drain") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."drainage_removing" ADD CONSTRAINT "drainage_removing_b_id_drain_drainages_b_id_drain_fk" FOREIGN KEY ("b_id_drain") REFERENCES "fdm"."drainages"("b_id_drain") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."field_subpolder_setting" ADD CONSTRAINT "field_subpolder_setting_b_id_fields_b_id_fk" FOREIGN KEY ("b_id") REFERENCES "fdm"."fields"("b_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "b_id_drain_flushing_idx" ON "fdm"."drainage_flushing" USING btree ("b_id_drain_flushing");--> statement-breakpoint
CREATE UNIQUE INDEX "drainage_flushing_date_idx" ON "fdm"."drainage_flushing" USING btree ("b_id_drain","b_drain_flushing_date");--> statement-breakpoint
CREATE INDEX "drainage_installing_b_id_idx" ON "fdm"."drainage_installing" USING btree ("b_id");--> statement-breakpoint
CREATE UNIQUE INDEX "b_id_drain_level_idx" ON "fdm"."drainage_level_setting" USING btree ("b_id_drain_level");--> statement-breakpoint
CREATE UNIQUE INDEX "drainage_level_setting_date_idx" ON "fdm"."drainage_level_setting" USING btree ("b_id_drain","b_drain_level_date");--> statement-breakpoint
CREATE UNIQUE INDEX "b_id_drain_idx" ON "fdm"."drainages" USING btree ("b_id_drain");--> statement-breakpoint
CREATE UNIQUE INDEX "b_id_subpolder_idx" ON "fdm"."field_subpolder_setting" USING btree ("b_id_subpolder");--> statement-breakpoint
CREATE UNIQUE INDEX "field_subpolder_setting_date_idx" ON "fdm"."field_subpolder_setting" USING btree ("b_id","b_subpolder_date");