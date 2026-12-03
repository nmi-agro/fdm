CREATE TYPE "fdm"."b_unsharing_reason" AS ENUM('withdrawn', 'replaced');--> statement-breakpoint
CREATE TABLE "fdm"."report_sharing" (
	"b_id_sharing" text PRIMARY KEY NOT NULL,
	"b_id_report" text,
	"b_id_farm" text NOT NULL,
	"b_id_organization" text NOT NULL,
	"b_report_type" text NOT NULL,
	"b_report_year" integer NOT NULL,
	"b_report_date" timestamp with time zone NOT NULL,
	"b_shared_by" text NOT NULL,
	"b_sharing_date" timestamp with time zone DEFAULT now() NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fdm"."report_unsharing" (
	"b_id_sharing" text PRIMARY KEY NOT NULL,
	"b_unsharing_reason" "fdm"."b_unsharing_reason" NOT NULL,
	"b_unshared_by" text NOT NULL,
	"b_unsharing_date" timestamp with time zone DEFAULT now() NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "fdm"."report_sharing" ADD CONSTRAINT "report_sharing_b_id_report_reports_b_id_report_fk" FOREIGN KEY ("b_id_report") REFERENCES "fdm"."reports"("b_id_report") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."report_sharing" ADD CONSTRAINT "report_sharing_b_id_farm_farms_b_id_farm_fk" FOREIGN KEY ("b_id_farm") REFERENCES "fdm"."farms"("b_id_farm") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."report_unsharing" ADD CONSTRAINT "report_unsharing_b_id_sharing_report_sharing_b_id_sharing_fk" FOREIGN KEY ("b_id_sharing") REFERENCES "fdm"."report_sharing"("b_id_sharing") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "b_id_sharing_idx" ON "fdm"."report_sharing" USING btree ("b_id_sharing");--> statement-breakpoint
CREATE INDEX "report_sharing_organization_idx" ON "fdm"."report_sharing" USING btree ("b_id_organization");--> statement-breakpoint
CREATE INDEX "report_sharing_report_idx" ON "fdm"."report_sharing" USING btree ("b_id_report");--> statement-breakpoint
CREATE INDEX "report_sharing_farm_idx" ON "fdm"."report_sharing" USING btree ("b_id_farm");