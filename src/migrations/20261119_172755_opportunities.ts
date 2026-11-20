import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_opportunities_segment" AS ENUM('business', 'reseller', 'services', 'other');
  CREATE TYPE "public"."enum_opportunities_solution" AS ENUM('procurement', 'licensing', 'professional-services');
  CREATE TYPE "public"."enum_opportunities_stage" AS ENUM('discussion', 'proposed', 'won');
  CREATE TABLE "opportunities" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"company" varchar NOT NULL,
  	"segment" "enum_opportunities_segment" DEFAULT 'business' NOT NULL,
  	"solution" "enum_opportunities_solution" DEFAULT 'procurement' NOT NULL,
  	"stage" "enum_opportunities_stage" DEFAULT 'discussion' NOT NULL,
  	"owner_id" integer NOT NULL,
  	"followup" varchar,
  	"due" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "opportunities_followup_due_pair" CHECK ((NULLIF(btrim("followup"), '') IS NOT NULL) = ("due" IS NOT NULL))
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "opportunities_id" integer;
  ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "opportunities_stage_idx" ON "opportunities" USING btree ("stage");
  CREATE INDEX "opportunities_owner_idx" ON "opportunities" USING btree ("owner_id");
  CREATE INDEX "opportunities_due_idx" ON "opportunities" USING btree ("due");
  CREATE INDEX "opportunities_updated_at_idx" ON "opportunities" USING btree ("updated_at");
  CREATE INDEX "opportunities_created_at_idx" ON "opportunities" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_opportunities_fk" FOREIGN KEY ("opportunities_id") REFERENCES "public"."opportunities"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_opportunities_id_idx" ON "payload_locked_documents_rels" USING btree ("opportunities_id");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_opportunities_fk";
  
  DROP INDEX "payload_locked_documents_rels_opportunities_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "opportunities_id";
  DROP TABLE "opportunities";
  DROP TYPE "public"."enum_opportunities_segment";
  DROP TYPE "public"."enum_opportunities_solution";
  DROP TYPE "public"."enum_opportunities_stage";`)
}
