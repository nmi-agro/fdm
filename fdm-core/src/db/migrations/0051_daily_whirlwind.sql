ALTER TYPE "fdm"."b_unsharing_reason" ADD VALUE 'expired';--> statement-breakpoint
ALTER TYPE "fdm"."b_unsharing_reason" ADD VALUE 'request_removed';--> statement-breakpoint
CREATE TABLE "fdm"."data_request_approving" (
	"b_id_request" text PRIMARY KEY NOT NULL,
	"b_request_approved" timestamp with time zone DEFAULT now() NOT NULL,
	"b_approved_by" text NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fdm"."data_request_ending" (
	"b_id_request" text PRIMARY KEY NOT NULL,
	"b_request_ended" timestamp with time zone DEFAULT now() NOT NULL,
	"b_ended_by" text NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fdm"."data_request_joining" (
	"b_id_request" text NOT NULL,
	"b_id_farm" text NOT NULL,
	"b_request_joined" timestamp with time zone DEFAULT now() NOT NULL,
	"b_joined_by" text NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone,
	CONSTRAINT "data_request_joining_b_id_request_b_id_farm_b_request_joined_pk" PRIMARY KEY("b_id_request","b_id_farm","b_request_joined")
);
--> statement-breakpoint
CREATE TABLE "fdm"."data_request_leaving" (
	"b_id_request" text NOT NULL,
	"b_id_farm" text NOT NULL,
	"b_request_leaved" timestamp with time zone DEFAULT now() NOT NULL,
	"b_leaved_by" text NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone,
	CONSTRAINT "data_request_leaving_b_id_request_b_id_farm_b_request_leaved_pk" PRIMARY KEY("b_id_request","b_id_farm","b_request_leaved")
);
--> statement-breakpoint
CREATE TABLE "fdm"."data_request_placing" (
	"b_id_placing" text PRIMARY KEY NOT NULL,
	"b_id_request" text NOT NULL,
	"b_request_placed" timestamp with time zone DEFAULT now() NOT NULL,
	"b_placed_by" text NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fdm"."data_request_rejecting" (
	"b_id_rejecting" text PRIMARY KEY NOT NULL,
	"b_id_request" text NOT NULL,
	"b_request_rejected" timestamp with time zone DEFAULT now() NOT NULL,
	"b_rejected_by" text NOT NULL,
	"b_request_rejecting_reason" text NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fdm"."data_requests" (
	"b_id_request" text PRIMARY KEY NOT NULL,
	"b_id_organization" text NOT NULL,
	"b_request_title" text NOT NULL,
	"b_request_purpose" text NOT NULL,
	"b_report_type" text NOT NULL,
	"b_request_years" integer[] NOT NULL,
	"b_request_deadline" timestamp with time zone,
	"b_request_access_end" timestamp with time zone,
	"b_request_region" geometry(MultiPolygon,4326),
	"b_request_cultivations" text[],
	"b_request_croprotations" text[],
	"b_request_species" text[],
	"b_request_businessids" text[],
	"b_request_matching_fields_only" boolean DEFAULT false NOT NULL,
	"b_request_link_only" boolean DEFAULT false NOT NULL,
	"b_created_by" text NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fdm"."report_type_granting" (
	"b_id_granting" text PRIMARY KEY NOT NULL,
	"b_report_type" text NOT NULL,
	"b_id_organization" text NOT NULL,
	"b_granting_date" timestamp with time zone DEFAULT now() NOT NULL,
	"b_granted_by" text NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fdm"."report_type_revoking" (
	"b_id_granting" text PRIMARY KEY NOT NULL,
	"b_revoking_date" timestamp with time zone DEFAULT now() NOT NULL,
	"b_revoked_by" text NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "fdm"."report_sharing" ADD COLUMN "b_id_request" text;--> statement-breakpoint
ALTER TABLE "fdm-authn"."organization" ADD COLUMN "is_verified" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "fdm"."data_request_approving" ADD CONSTRAINT "data_request_approving_b_id_request_data_requests_b_id_request_fk" FOREIGN KEY ("b_id_request") REFERENCES "fdm"."data_requests"("b_id_request") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."data_request_ending" ADD CONSTRAINT "data_request_ending_b_id_request_data_requests_b_id_request_fk" FOREIGN KEY ("b_id_request") REFERENCES "fdm"."data_requests"("b_id_request") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."data_request_joining" ADD CONSTRAINT "data_request_joining_b_id_request_data_requests_b_id_request_fk" FOREIGN KEY ("b_id_request") REFERENCES "fdm"."data_requests"("b_id_request") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."data_request_joining" ADD CONSTRAINT "data_request_joining_b_id_farm_farms_b_id_farm_fk" FOREIGN KEY ("b_id_farm") REFERENCES "fdm"."farms"("b_id_farm") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."data_request_leaving" ADD CONSTRAINT "data_request_leaving_b_id_request_data_requests_b_id_request_fk" FOREIGN KEY ("b_id_request") REFERENCES "fdm"."data_requests"("b_id_request") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."data_request_leaving" ADD CONSTRAINT "data_request_leaving_b_id_farm_farms_b_id_farm_fk" FOREIGN KEY ("b_id_farm") REFERENCES "fdm"."farms"("b_id_farm") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."data_request_placing" ADD CONSTRAINT "data_request_placing_b_id_request_data_requests_b_id_request_fk" FOREIGN KEY ("b_id_request") REFERENCES "fdm"."data_requests"("b_id_request") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."data_request_rejecting" ADD CONSTRAINT "data_request_rejecting_b_id_request_data_requests_b_id_request_fk" FOREIGN KEY ("b_id_request") REFERENCES "fdm"."data_requests"("b_id_request") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."report_type_revoking" ADD CONSTRAINT "report_type_revoking_b_id_granting_report_type_granting_b_id_granting_fk" FOREIGN KEY ("b_id_granting") REFERENCES "fdm"."report_type_granting"("b_id_granting") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "b_id_placing_idx" ON "fdm"."data_request_placing" USING btree ("b_id_placing");--> statement-breakpoint
CREATE INDEX "data_request_placing_request_idx" ON "fdm"."data_request_placing" USING btree ("b_id_request");--> statement-breakpoint
CREATE UNIQUE INDEX "b_id_rejecting_idx" ON "fdm"."data_request_rejecting" USING btree ("b_id_rejecting");--> statement-breakpoint
CREATE INDEX "data_request_rejecting_request_idx" ON "fdm"."data_request_rejecting" USING btree ("b_id_request");--> statement-breakpoint
CREATE UNIQUE INDEX "b_id_request_idx" ON "fdm"."data_requests" USING btree ("b_id_request");--> statement-breakpoint
CREATE INDEX "data_requests_organization_idx" ON "fdm"."data_requests" USING btree ("b_id_organization");--> statement-breakpoint
CREATE INDEX "b_request_region_idx" ON "fdm"."data_requests" USING gist ("b_request_region");--> statement-breakpoint
CREATE UNIQUE INDEX "b_id_granting_idx" ON "fdm"."report_type_granting" USING btree ("b_id_granting");--> statement-breakpoint
CREATE INDEX "report_type_granting_type_idx" ON "fdm"."report_type_granting" USING btree ("b_report_type");--> statement-breakpoint
ALTER TABLE "fdm"."report_sharing" ADD CONSTRAINT "report_sharing_b_id_request_data_requests_b_id_request_fk" FOREIGN KEY ("b_id_request") REFERENCES "fdm"."data_requests"("b_id_request") ON DELETE no action ON UPDATE no action;