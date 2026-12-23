CREATE INDEX "cultivation_harvesting_b_lu_idx" ON "fdm"."cultivation_harvesting" USING btree ("b_lu");--> statement-breakpoint
CREATE INDEX "cultivation_harvesting_b_id_harvestable_idx" ON "fdm"."cultivation_harvesting" USING btree ("b_id_harvestable");--> statement-breakpoint
CREATE INDEX "cultivation_starting_b_lu_idx" ON "fdm"."cultivation_starting" USING btree ("b_lu");--> statement-breakpoint
CREATE INDEX "harvestable_sampling_b_id_harvestable_analysis_idx" ON "fdm"."harvestable_sampling" USING btree ("b_id_harvestable_analysis");