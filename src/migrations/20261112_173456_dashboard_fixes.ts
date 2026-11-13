import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'
import {migrateReferenceData} from './helpers/reference-data'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    LOCK TABLE site_settings,pages IN SHARE ROW EXCLUSIVE MODE;
    DO $$ BEGIN
      IF (SELECT count(*) FROM site_settings)>1 THEN
        RAISE EXCEPTION 'More than one Site Settings record exists. Review and merge settings before this migration.';
      END IF;
      IF EXISTS(SELECT slug FROM pages GROUP BY slug HAVING count(*)>1) THEN
        RAISE EXCEPTION 'Duplicate page addresses exist. Resolve them before this migration.';
      END IF;
      IF EXISTS(SELECT 1 FROM pages WHERE slug IS NULL OR slug !~ '^[a-z0-9]+(-[a-z0-9]+)*(--[a-z0-9]+(-[a-z0-9]+)*)*$') THEN
        RAISE EXCEPTION 'Invalid page addresses exist. Review them before this migration.';
      END IF;
    END $$;
  `)
  await db.execute(sql`
   ALTER TYPE "public"."enum_inquiries_notification_status" ADD VALUE 'retrying' BEFORE 'sent';
  ALTER TABLE "site_settings" ADD COLUMN "singleton_key" varchar DEFAULT 'site-settings';
  ALTER TABLE "site_settings_locales" ADD COLUMN "reference_content" jsonb;
  ALTER TABLE "_site_settings_v" ADD COLUMN "version_singleton_key" varchar DEFAULT 'site-settings';
  ALTER TABLE "_site_settings_v_locales" ADD COLUMN "version_reference_content" jsonb;
  ALTER TABLE "pages_locales" ADD COLUMN "reference_content" jsonb;
  ALTER TABLE "_pages_v_locales" ADD COLUMN "version_reference_content" jsonb;
  ALTER TABLE "inquiries" ADD COLUMN "notification_error" varchar;
  CREATE UNIQUE INDEX "site_settings_singleton_key_idx" ON "site_settings" USING btree ("singleton_key");
  CREATE INDEX "_site_settings_v_version_version_singleton_key_idx" ON "_site_settings_v" USING btree ("version_singleton_key");
  CREATE UNIQUE INDEX "pages_slug_idx" ON "pages" USING btree ("slug");
  CREATE INDEX "_pages_v_version_version_slug_idx" ON "_pages_v" USING btree ("version_slug");`)
  await db.execute(sql`
    ALTER TABLE site_settings ALTER COLUMN singleton_key SET NOT NULL;
    ALTER TABLE site_settings ADD CONSTRAINT site_settings_singleton_constant CHECK(singleton_key='site-settings');
    ALTER TABLE pages ALTER COLUMN slug SET NOT NULL;
    ALTER TABLE pages ADD CONSTRAINT pages_slug_canonical CHECK(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*(--[a-z0-9]+(-[a-z0-9]+)*)*$');
  `)
  await migrateReferenceData(db,'bind')
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // Render saved edits into the original markup before removing the new fields.
  await migrateReferenceData(db,'unbind')
  await db.execute(sql`
   UPDATE inquiries SET notification_status='pending' WHERE notification_status='retrying';
   ALTER TABLE pages DROP CONSTRAINT pages_slug_canonical;
   ALTER TABLE pages ALTER COLUMN slug DROP NOT NULL;
   ALTER TABLE "inquiries" ALTER COLUMN "notification_status" SET DATA TYPE text;
  ALTER TABLE "inquiries" ALTER COLUMN "notification_status" SET DEFAULT 'pending'::text;
  DROP TYPE "public"."enum_inquiries_notification_status";
  CREATE TYPE "public"."enum_inquiries_notification_status" AS ENUM('pending', 'sent', 'failed');
  ALTER TABLE "inquiries" ALTER COLUMN "notification_status" SET DEFAULT 'pending'::"public"."enum_inquiries_notification_status";
  ALTER TABLE "inquiries" ALTER COLUMN "notification_status" SET DATA TYPE "public"."enum_inquiries_notification_status" USING "notification_status"::"public"."enum_inquiries_notification_status";
  DROP INDEX "site_settings_singleton_key_idx";
  DROP INDEX "_site_settings_v_version_version_singleton_key_idx";
  DROP INDEX "pages_slug_idx";
  DROP INDEX "_pages_v_version_version_slug_idx";
  ALTER TABLE "site_settings" DROP COLUMN "singleton_key";
  ALTER TABLE "site_settings_locales" DROP COLUMN "reference_content";
  ALTER TABLE "_site_settings_v" DROP COLUMN "version_singleton_key";
  ALTER TABLE "_site_settings_v_locales" DROP COLUMN "version_reference_content";
  ALTER TABLE "pages_locales" DROP COLUMN "reference_content";
  ALTER TABLE "_pages_v_locales" DROP COLUMN "version_reference_content";
  ALTER TABLE "inquiries" DROP COLUMN "notification_error";`)
}
