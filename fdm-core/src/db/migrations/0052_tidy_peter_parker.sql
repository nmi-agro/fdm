CREATE TABLE "fdm"."data_request_declining" (
	"b_id_request" text NOT NULL,
	"b_id_farm" text NOT NULL,
	"b_request_declined" timestamp with time zone DEFAULT now() NOT NULL,
	"b_declined_by" text NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"updated" timestamp with time zone,
	CONSTRAINT "data_request_declining_b_id_request_b_id_farm_pk" PRIMARY KEY("b_id_request","b_id_farm")
);
--> statement-breakpoint
ALTER TABLE "fdm"."data_request_declining" ADD CONSTRAINT "data_request_declining_b_id_request_data_requests_b_id_request_fk" FOREIGN KEY ("b_id_request") REFERENCES "fdm"."data_requests"("b_id_request") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fdm"."data_request_declining" ADD CONSTRAINT "data_request_declining_b_id_farm_farms_b_id_farm_fk" FOREIGN KEY ("b_id_farm") REFERENCES "fdm"."farms"("b_id_farm") ON DELETE cascade ON UPDATE no action;