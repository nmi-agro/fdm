CREATE TYPE "fdm"."l_coatcolor" AS ENUM('rvo_ABO', 'rvo_ACP', 'rvo_APP', 'rvo_AR', 'rvo_ASP', 'rvo_AZ', 'rvo_BB', 'rvo_BBP', 'rvo_BLP', 'rvo_BMP', 'rvo_BNP', 'rvo_BOP', 'rvo_BPP', 'rvo_BR', 'rvo_BRP', 'rvo_BSP', 'rvo_BTP', 'rvo_BZ', 'rvo_CCP', 'rvo_CHP', 'rvo_CRE', 'rvo_DBP', 'rvo_DK', 'rvo_EB', 'rvo_EG', 'rvo_ER', 'rvo_EW', 'rvo_EZ', 'rvo_FOP', 'rvo_FRP', 'rvo_FSP', 'rvo_GBP', 'rvo_GCP', 'rvo_GIP', 'rvo_GNP', 'rvo_GRS', 'rvo_GVP', 'rvo_GZP', 'rvo_ICP', 'rvo_ISP', 'rvo_KBP', 'rvo_KOP', 'rvo_KSP', 'rvo_KVP', 'rvo_KZP', 'rvo_LBP', 'rvo_LPP', 'rvo_LVP', 'rvo_MEP', 'rvo_MKP', 'rvo_MR', 'rvo_MSP', 'rvo_MVP', 'rvo_MZ', 'rvo_OOP', 'rvo_OV', 'rvo_OVP', 'rvo_PAL', 'rvo_PBP', 'rvo_PLP', 'rvo_POP', 'rvo_RB', 'rvo_RBP', 'rvo_RNP', 'rvo_ROP', 'rvo_RSP', 'rvo_RTP', 'rvo_RVP', 'rvo_RW', 'rvo_SAP', 'rvo_SBP', 'rvo_SCP', 'rvo_SFP', 'rvo_SMP', 'rvo_SNP', 'rvo_SOP', 'rvo_SPP', 'rvo_STH', 'rvo_SYP', 'rvo_TBP', 'rvo_TSP', 'rvo_VAP', 'rvo_VB', 'rvo_VHP', 'rvo_VMP', 'rvo_VOS', 'rvo_VPP', 'rvo_VRP', 'rvo_VSP', 'rvo_VTP', 'rvo_VZP', 'rvo_WBP', 'rvo_WIP', 'rvo_WKP', 'rvo_ZAP', 'rvo_ZB', 'rvo_ZBP', 'rvo_ZIP', 'rvo_ZNP', 'rvo_ZPP', 'rvo_ZVP', 'rvo_ZW', 'rvo_ZWP', 'rvo_ZWW', 'rvo_ZZP');--> statement-breakpoint
ALTER TABLE "fdm"."animal_arriving" ALTER COLUMN "l_arriving_method" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "fdm"."animal_arriving" ALTER COLUMN "l_arriving_method" SET DEFAULT 'born'::text;--> statement-breakpoint
ALTER TABLE "fdm"."animal_arriving" ALTER COLUMN "l_arriving_method" SET DEFAULT 'born'::text;--> statement-breakpoint
UPDATE "fdm"."animal_arriving" SET "l_arriving_method" = 'transferred' WHERE "l_arriving_method" = 'purchased';--> statement-breakpoint
DROP TYPE "fdm"."l_arriving_method";--> statement-breakpoint
DROP TYPE "fdm"."l_arriving_method";--> statement-breakpoint
CREATE TYPE "fdm"."l_arriving_method" AS ENUM('born', 'transferred', 'imported');--> statement-breakpoint
ALTER TABLE "fdm"."animal_arriving" ALTER COLUMN "l_arriving_method" SET DEFAULT 'born'::"fdm"."l_arriving_method";--> statement-breakpoint
ALTER TABLE "fdm"."animal_leaving" ALTER COLUMN "l_leaving_method" SET DATA TYPE text;--> statement-breakpoint
UPDATE "fdm"."animal_leaving" SET "l_leaving_method" = 'transferred' WHERE "l_leaving_method" = 'sold';--> statement-breakpoint
DROP TYPE "fdm"."l_leaving_method";--> statement-breakpoint
ALTER TABLE "fdm"."animal_arriving" ALTER COLUMN "l_arriving_method" SET DATA TYPE "fdm"."l_arriving_method" USING "l_arriving_method"::"fdm"."l_arriving_method";--> statement-breakpoint
ALTER TABLE "fdm"."animal_leaving" ALTER COLUMN "l_leaving_method" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "fdm"."l_leaving_method";--> statement-breakpoint
CREATE TYPE "fdm"."l_leaving_method" AS ENUM('transferred', 'slaughtered', 'died', 'exported', 'culled', 'missing');--> statement-breakpoint
ALTER TABLE "fdm"."animal_leaving" ALTER COLUMN "l_leaving_method" SET DATA TYPE "fdm"."l_leaving_method" USING "l_leaving_method"::"fdm"."l_leaving_method";--> statement-breakpoint
ALTER TABLE "fdm"."animals" ALTER COLUMN "l_coatcolor" SET DATA TYPE "fdm"."l_coatcolor" USING "l_coatcolor"::"fdm"."l_coatcolor";--> statement-breakpoint
ALTER TABLE "fdm"."animals" ADD COLUMN "l_id_eartag_mother" text;