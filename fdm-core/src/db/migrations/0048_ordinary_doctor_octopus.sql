ALTER TABLE "fdm"."fertilizer_plan_establishing" RENAME TO "report_establishing";--> statement-breakpoint
ALTER TABLE "fdm"."fertilizer_plans" RENAME TO "reports";--> statement-breakpoint
ALTER TABLE "fdm"."report_establishing" RENAME COLUMN "p_id_plan" TO "b_id_report";--> statement-breakpoint
ALTER TABLE "fdm"."report_establishing" RENAME COLUMN "p_plan_date" TO "b_report_date";--> statement-breakpoint
ALTER TABLE "fdm"."reports" RENAME COLUMN "p_id_plan" TO "b_id_report";--> statement-breakpoint
ALTER TABLE "fdm"."reports" RENAME COLUMN "p_plan_year" TO "b_report_year";--> statement-breakpoint
ALTER TABLE "fdm"."reports" RENAME COLUMN "p_plan_hash" TO "b_report_hash";--> statement-breakpoint
ALTER TABLE "fdm"."reports" RENAME COLUMN "p_plan_file_path" TO "b_report_file_path";--> statement-breakpoint
ALTER TABLE "fdm"."report_establishing" DROP CONSTRAINT "fertilizer_plan_establishing_b_id_farm_farms_b_id_farm_fk";
--> statement-breakpoint
ALTER TABLE "fdm"."report_establishing" DROP CONSTRAINT "fertilizer_plan_establishing_p_id_plan_fertilizer_plans_p_id_plan_fk";
--> statement-breakpoint
DROP INDEX "fdm"."fertilizer_plan_establishing_farm_date_idx";--> statement-breakpoint
DROP INDEX "fdm"."p_id_plan_idx";--> statement-breakpoint
ALTER TABLE "fdm"."report_establishing" DROP CONSTRAINT "fertilizer_plan_establishing_b_id_farm_p_id_plan_pk";--> statement-breakpoint
ALTER TABLE "fdm"."report_establishing" ADD CONSTRAINT "report_establishing_b_id_farm_b_id_report_pk" PRIMARY KEY("b_id_farm","b_id_report");--> statement-breakpoint
ALTER TABLE "fdm"."reports" ADD COLUMN "b_report_type" text DEFAULT 'fertilizer_plan' NOT NULL;--> statement-breakpoint
ALTER TABLE "fdm"."reports" ADD COLUMN "b_report_parameters" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "fdm"."reports" ADD COLUMN "b_report_input" jsonb;--> statement-breakpoint
ALTER TABLE "fdm"."reports" ADD COLUMN "b_report_output" jsonb;--> statement-breakpoint
ALTER TABLE "fdm"."reports" ADD COLUMN "b_report_schema_version" text;--> statement-breakpoint
ALTER TABLE "fdm"."report_establishing" ADD CONSTRAINT "report_establishing_b_id_farm_farms_b_id_farm_fk" FOREIGN KEY ("b_id_farm") REFERENCES "fdm"."farms"("b_id_farm") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."report_establishing" ADD CONSTRAINT "report_establishing_b_id_report_reports_b_id_report_fk" FOREIGN KEY ("b_id_report") REFERENCES "fdm"."reports"("b_id_report") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "report_establishing_farm_date_idx" ON "fdm"."report_establishing" USING btree ("b_id_farm","b_report_date");--> statement-breakpoint
CREATE UNIQUE INDEX "b_id_report_idx" ON "fdm"."reports" USING btree ("b_id_report");