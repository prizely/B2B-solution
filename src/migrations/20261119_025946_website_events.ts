import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_website_events_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__website_events_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__website_events_v_published_locale" AS ENUM('zh-Hant', 'en');
  CREATE TABLE "website_events" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"photo_id" integer,
  	"date" timestamp(3) with time zone,
  	"slug" varchar NOT NULL CHECK (length("slug") <= 100 AND "slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"_status" "enum_website_events_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "website_events_locales" (
  	"title" varchar,
  	"summary" varchar,
  	"body" varchar,
  	"photo_alt" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "_website_events_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_photo_id" integer,
  	"version_date" timestamp(3) with time zone,
  	"version_slug" varchar,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version__status" "enum__website_events_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"snapshot" boolean,
  	"published_locale" "enum__website_events_v_published_locale",
  	"latest" boolean
  );
  
  CREATE TABLE "_website_events_v_locales" (
  	"version_title" varchar,
  	"version_summary" varchar,
  	"version_body" varchar,
  	"version_photo_alt" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "website_events_id" integer;
  ALTER TABLE "website_events" ADD CONSTRAINT "website_events_photo_id_media_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "website_events_locales" ADD CONSTRAINT "website_events_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."website_events"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_website_events_v" ADD CONSTRAINT "_website_events_v_parent_id_website_events_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."website_events"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_website_events_v" ADD CONSTRAINT "_website_events_v_version_photo_id_media_id_fk" FOREIGN KEY ("version_photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_website_events_v_locales" ADD CONSTRAINT "_website_events_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_website_events_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "website_events_photo_idx" ON "website_events" USING btree ("photo_id");
  CREATE UNIQUE INDEX "website_events_slug_idx" ON "website_events" USING btree ("slug");
  CREATE INDEX "website_events_updated_at_idx" ON "website_events" USING btree ("updated_at");
  CREATE INDEX "website_events_created_at_idx" ON "website_events" USING btree ("created_at");
  CREATE INDEX "website_events__status_idx" ON "website_events" USING btree ("_status");
  CREATE UNIQUE INDEX "website_events_locales_locale_parent_id_unique" ON "website_events_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "website_events_locales_parent_id_idx" ON "website_events_locales" USING btree ("_parent_id");
  CREATE INDEX "_website_events_v_parent_idx" ON "_website_events_v" USING btree ("parent_id");
  CREATE INDEX "_website_events_v_version_version_photo_idx" ON "_website_events_v" USING btree ("version_photo_id");
  CREATE INDEX "_website_events_v_version_version_slug_idx" ON "_website_events_v" USING btree ("version_slug");
  CREATE INDEX "_website_events_v_version_version_updated_at_idx" ON "_website_events_v" USING btree ("version_updated_at");
  CREATE INDEX "_website_events_v_version_version_created_at_idx" ON "_website_events_v" USING btree ("version_created_at");
  CREATE INDEX "_website_events_v_version_version__status_idx" ON "_website_events_v" USING btree ("version__status");
  CREATE INDEX "_website_events_v_created_at_idx" ON "_website_events_v" USING btree ("created_at");
  CREATE INDEX "_website_events_v_updated_at_idx" ON "_website_events_v" USING btree ("updated_at");
  CREATE INDEX "_website_events_v_snapshot_idx" ON "_website_events_v" USING btree ("snapshot");
  CREATE INDEX "_website_events_v_published_locale_idx" ON "_website_events_v" USING btree ("published_locale");
  CREATE INDEX "_website_events_v_latest_idx" ON "_website_events_v" USING btree ("latest");
  CREATE UNIQUE INDEX "_website_events_v_locales_locale_parent_id_unique" ON "_website_events_v_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_website_events_v_locales_parent_id_idx" ON "_website_events_v_locales" USING btree ("_parent_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_website_events_fk" FOREIGN KEY ("website_events_id") REFERENCES "public"."website_events"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_website_events_id_idx" ON "payload_locked_documents_rels" USING btree ("website_events_id");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_website_events_fk";
  ALTER TABLE "website_events" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "website_events_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_website_events_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_website_events_v_locales" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "website_events" CASCADE;
  DROP TABLE "website_events_locales" CASCADE;
  DROP TABLE "_website_events_v" CASCADE;
  DROP TABLE "_website_events_v_locales" CASCADE;
  
  DROP INDEX "payload_locked_documents_rels_website_events_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "website_events_id";
  DROP TYPE "public"."enum_website_events_status";
  DROP TYPE "public"."enum__website_events_v_version_status";
  DROP TYPE "public"."enum__website_events_v_published_locale";`)
}
