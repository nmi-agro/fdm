CREATE TABLE "fdm"."cropprotection_applying" (
	"g_app_id" text PRIMARY KEY NOT NULL,
	"g_app_pass" text NOT NULL,
	"b_id" text NOT NULL,
	"b_lu" text NOT NULL,
	"g_id_catalogue" text NOT NULL,
	"g_id_use" text,
	"g_app_date" timestamp with time zone NOT NULL,
	"g_app_start" time(0),
	"g_app_dose" numeric,
	"g_app_dose_unit" text,
	"g_app_water" numeric,
	"g_app_area" numeric,
	"g_app_geometry_zone" geometry(MultiPolygon,4326),
	"g_app_bbch" integer,
	"g_app_target" text[],
	"g_app_target_note" text,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone,
	CONSTRAINT "cropprotection_applying_area_or_zone" CHECK ("fdm"."cropprotection_applying"."g_app_area" IS NULL OR "fdm"."cropprotection_applying"."g_app_geometry_zone" IS NULL)
);
--> statement-breakpoint
CREATE TABLE "fdm"."cropprotection_area_rules" (
	"g_id_rule" text PRIMARY KEY NOT NULL,
	"g_rule_source" text NOT NULL,
	"g_area_type" text NOT NULL,
	"g_rule_type" text NOT NULL,
	"g_rule_substances" text[],
	"g_rule_url" text NOT NULL,
	"g_rule_valid_from" date NOT NULL,
	"g_rule_valid_to" date,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fdm"."cropprotection_catalogue" (
	"g_id_catalogue" text PRIMARY KEY NOT NULL,
	"g_source" text NOT NULL,
	"g_name" text NOT NULL,
	"g_auth_number" text,
	"g_auth_type" text NOT NULL,
	"g_outcome_types" text[] NOT NULL,
	"g_auth_start" date,
	"g_auth_expiry" date,
	"g_auth_use_up_end" date,
	"g_organic" boolean,
	"g_label_url" text,
	"g_label_start" date,
	"hash" text,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fdm"."cropprotection_catalogue_substances" (
	"g_id_product_substance" text PRIMARY KEY NOT NULL,
	"g_id_catalogue" text NOT NULL,
	"g_id_substance" text NOT NULL,
	"g_substance_name" text NOT NULL,
	"g_substance_cas" text,
	"g_substance_content" numeric,
	"g_substance_content_text" text,
	"g_substance_content_unit" text,
	"g_substance_priority_hazardous" boolean,
	"g_substance_organic" boolean,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fdm"."cropprotection_catalogue_syncing" (
	"g_source" text PRIMARY KEY NOT NULL,
	"g_source_date" date NOT NULL,
	"g_source_version" integer NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fdm"."cropprotection_catalogue_use_crops" (
	"g_id_use_crops" text PRIMARY KEY NOT NULL,
	"g_id_label_crops" text[] NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fdm"."cropprotection_catalogue_use_restrictions" (
	"g_id_use_restriction" text PRIMARY KEY NOT NULL,
	"g_id_use" text NOT NULL,
	"g_use_restriction_category" text NOT NULL,
	"g_use_restriction_location" text NOT NULL,
	"g_use_restriction_type" text NOT NULL,
	"g_use_restriction_start" text,
	"g_use_restriction_end" text,
	"g_use_restriction_sentence" text NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fdm"."cropprotection_catalogue_use_targets" (
	"g_id_use_targets" text PRIMARY KEY NOT NULL,
	"g_id_label_targets" text[] NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fdm"."cropprotection_catalogue_uses" (
	"g_id_use" text PRIMARY KEY NOT NULL,
	"g_id_catalogue" text NOT NULL,
	"g_use_key" text NOT NULL,
	"g_id_use_crops" text NOT NULL,
	"g_id_use_targets" text NOT NULL,
	"g_use_crop_purpose" text,
	"g_use_bbch_min" integer,
	"g_use_bbch_max" integer,
	"g_use_months" integer[],
	"g_use_dose_max" numeric,
	"g_use_dose_unit" text,
	"g_use_applications_max_cultivation" integer,
	"g_use_applications_max_12_months" integer,
	"g_use_dose_max_season" numeric,
	"g_use_dose_max_season_unit" text,
	"g_use_interval_min" integer,
	"g_use_water_min" numeric,
	"g_use_water_max" numeric,
	"g_use_pre_harvest_interval" integer,
	"g_use_remarks" text,
	"g_use_substance_max" numeric,
	"g_use_valid_from" date NOT NULL,
	"g_use_valid_to" date,
	"hash" text,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fdm"."cropprotection_crops" (
	"g_id_crop_link" text PRIMARY KEY NOT NULL,
	"b_lu_catalogue" text NOT NULL,
	"g_crop_label_term" text,
	"g_crop_label_group" text,
	"g_crop_label_purpose" text,
	"g_crop_eppo" text,
	"g_crop_checked" boolean NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone,
	CONSTRAINT "cropprotection_crops_link_unique" UNIQUE NULLS NOT DISTINCT("b_lu_catalogue","g_crop_label_term","g_crop_label_group","g_crop_label_purpose")
);
--> statement-breakpoint
CREATE TABLE "fdm"."cropprotection_label_crops" (
	"g_id_label_crop" text PRIMARY KEY NOT NULL,
	"g_label_crop_name" text NOT NULL,
	"g_label_crop_groups" text[] NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fdm"."cropprotection_label_targets" (
	"g_id_label_target" text PRIMARY KEY NOT NULL,
	"g_label_target_name" text NOT NULL,
	"g_label_target_eppo" text,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "fdm"."cropprotection_applying" ADD CONSTRAINT "cropprotection_applying_b_id_fields_b_id_fk" FOREIGN KEY ("b_id") REFERENCES "fdm"."fields"("b_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."cropprotection_applying" ADD CONSTRAINT "cropprotection_applying_b_lu_cultivations_b_lu_fk" FOREIGN KEY ("b_lu") REFERENCES "fdm"."cultivations"("b_lu") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."cropprotection_applying" ADD CONSTRAINT "cropprotection_applying_g_id_catalogue_cropprotection_catalogue_g_id_catalogue_fk" FOREIGN KEY ("g_id_catalogue") REFERENCES "fdm"."cropprotection_catalogue"("g_id_catalogue") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."cropprotection_applying" ADD CONSTRAINT "cropprotection_applying_g_id_use_cropprotection_catalogue_uses_g_id_use_fk" FOREIGN KEY ("g_id_use") REFERENCES "fdm"."cropprotection_catalogue_uses"("g_id_use") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."cropprotection_catalogue_substances" ADD CONSTRAINT "cropprotection_catalogue_substances_g_id_catalogue_cropprotection_catalogue_g_id_catalogue_fk" FOREIGN KEY ("g_id_catalogue") REFERENCES "fdm"."cropprotection_catalogue"("g_id_catalogue") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."cropprotection_catalogue_use_restrictions" ADD CONSTRAINT "cropprotection_catalogue_use_restrictions_g_id_use_cropprotection_catalogue_uses_g_id_use_fk" FOREIGN KEY ("g_id_use") REFERENCES "fdm"."cropprotection_catalogue_uses"("g_id_use") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."cropprotection_catalogue_uses" ADD CONSTRAINT "cropprotection_catalogue_uses_g_id_catalogue_cropprotection_catalogue_g_id_catalogue_fk" FOREIGN KEY ("g_id_catalogue") REFERENCES "fdm"."cropprotection_catalogue"("g_id_catalogue") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."cropprotection_catalogue_uses" ADD CONSTRAINT "cropprotection_catalogue_uses_g_id_use_crops_cropprotection_catalogue_use_crops_g_id_use_crops_fk" FOREIGN KEY ("g_id_use_crops") REFERENCES "fdm"."cropprotection_catalogue_use_crops"("g_id_use_crops") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."cropprotection_catalogue_uses" ADD CONSTRAINT "cropprotection_catalogue_uses_g_id_use_targets_cropprotection_catalogue_use_targets_g_id_use_targets_fk" FOREIGN KEY ("g_id_use_targets") REFERENCES "fdm"."cropprotection_catalogue_use_targets"("g_id_use_targets") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."cropprotection_crops" ADD CONSTRAINT "cropprotection_crops_b_lu_catalogue_cultivations_catalogue_b_lu_catalogue_fk" FOREIGN KEY ("b_lu_catalogue") REFERENCES "fdm"."cultivations_catalogue"("b_lu_catalogue") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "g_app_id_idx" ON "fdm"."cropprotection_applying" USING btree ("g_app_id");--> statement-breakpoint
CREATE INDEX "cropprotection_applying_b_id_date_idx" ON "fdm"."cropprotection_applying" USING btree ("b_id","g_app_date");--> statement-breakpoint
CREATE INDEX "cropprotection_applying_b_lu_idx" ON "fdm"."cropprotection_applying" USING btree ("b_lu");--> statement-breakpoint
CREATE INDEX "cropprotection_applying_g_id_catalogue_idx" ON "fdm"."cropprotection_applying" USING btree ("g_id_catalogue");--> statement-breakpoint
CREATE INDEX "cropprotection_applying_g_id_use_idx" ON "fdm"."cropprotection_applying" USING btree ("g_id_use");--> statement-breakpoint
CREATE INDEX "cropprotection_applying_g_app_pass_idx" ON "fdm"."cropprotection_applying" USING btree ("g_app_pass");--> statement-breakpoint
CREATE INDEX "cropprotection_applying_zone_idx" ON "fdm"."cropprotection_applying" USING gist ("g_app_geometry_zone");--> statement-breakpoint
CREATE UNIQUE INDEX "g_id_rule_idx" ON "fdm"."cropprotection_area_rules" USING btree ("g_id_rule");--> statement-breakpoint
CREATE UNIQUE INDEX "g_id_catalogue_idx" ON "fdm"."cropprotection_catalogue" USING btree ("g_id_catalogue");--> statement-breakpoint
CREATE UNIQUE INDEX "g_id_product_substance_idx" ON "fdm"."cropprotection_catalogue_substances" USING btree ("g_id_product_substance");--> statement-breakpoint
CREATE INDEX "cropprotection_catalogue_substances_g_id_catalogue_idx" ON "fdm"."cropprotection_catalogue_substances" USING btree ("g_id_catalogue");--> statement-breakpoint
CREATE UNIQUE INDEX "g_source_idx" ON "fdm"."cropprotection_catalogue_syncing" USING btree ("g_source");--> statement-breakpoint
CREATE UNIQUE INDEX "g_id_use_crops_idx" ON "fdm"."cropprotection_catalogue_use_crops" USING btree ("g_id_use_crops");--> statement-breakpoint
CREATE UNIQUE INDEX "g_id_use_restriction_idx" ON "fdm"."cropprotection_catalogue_use_restrictions" USING btree ("g_id_use_restriction");--> statement-breakpoint
CREATE INDEX "cropprotection_catalogue_use_restrictions_g_id_use_idx" ON "fdm"."cropprotection_catalogue_use_restrictions" USING btree ("g_id_use");--> statement-breakpoint
CREATE UNIQUE INDEX "g_id_use_targets_idx" ON "fdm"."cropprotection_catalogue_use_targets" USING btree ("g_id_use_targets");--> statement-breakpoint
CREATE UNIQUE INDEX "g_id_use_idx" ON "fdm"."cropprotection_catalogue_uses" USING btree ("g_id_use");--> statement-breakpoint
CREATE UNIQUE INDEX "cropprotection_catalogue_uses_current_idx" ON "fdm"."cropprotection_catalogue_uses" USING btree ("g_use_key") WHERE "fdm"."cropprotection_catalogue_uses"."g_use_valid_to" IS NULL;--> statement-breakpoint
CREATE INDEX "cropprotection_catalogue_uses_g_id_catalogue_idx" ON "fdm"."cropprotection_catalogue_uses" USING btree ("g_id_catalogue");--> statement-breakpoint
CREATE INDEX "cropprotection_catalogue_uses_g_id_use_crops_idx" ON "fdm"."cropprotection_catalogue_uses" USING btree ("g_id_use_crops");--> statement-breakpoint
CREATE UNIQUE INDEX "g_id_crop_link_idx" ON "fdm"."cropprotection_crops" USING btree ("g_id_crop_link");--> statement-breakpoint
CREATE UNIQUE INDEX "g_id_label_crop_idx" ON "fdm"."cropprotection_label_crops" USING btree ("g_id_label_crop");--> statement-breakpoint
CREATE UNIQUE INDEX "g_id_label_target_idx" ON "fdm"."cropprotection_label_targets" USING btree ("g_id_label_target");