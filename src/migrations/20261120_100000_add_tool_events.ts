import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * tool_events only (download / install tracking for /tools).
 * Idempotent: DB-la already irundhaalum fail aagaadhu.
 */

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  DO $$ BEGIN
    CREATE TYPE "public"."enum_tool_events_action" AS ENUM('download', 'install');
  EXCEPTION
    WHEN duplicate_object THEN null;
  END $$;

  DO $$ BEGIN
    CREATE TYPE "public"."enum_tool_events_device_type" AS ENUM('desktop', 'mobile', 'tablet');
  EXCEPTION
    WHEN duplicate_object THEN null;
  END $$;

  CREATE TABLE IF NOT EXISTS "tool_events" (
    "id" serial PRIMARY KEY NOT NULL,
    "tool" varchar NOT NULL,
    "action" "enum_tool_events_action" NOT NULL,
    "file_type" varchar,
    "country_code" varchar,
    "country" varchar,
    "device_type" "enum_tool_events_device_type",
    "visitor_id" varchar,
    "page" varchar,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "tool_events_id" integer;

  DO $$ BEGIN
    ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_tool_events_fk" FOREIGN KEY ("tool_events_id") REFERENCES "public"."tool_events"("id") ON DELETE cascade ON UPDATE no action;
  EXCEPTION
    WHEN duplicate_object THEN null;
  END $$;

  CREATE INDEX IF NOT EXISTS "tool_events_tool_idx" ON "tool_events" USING btree ("tool");
  CREATE INDEX IF NOT EXISTS "tool_events_action_idx" ON "tool_events" USING btree ("action");
  CREATE INDEX IF NOT EXISTS "tool_events_visitor_id_idx" ON "tool_events" USING btree ("visitor_id");
  CREATE INDEX IF NOT EXISTS "tool_events_updated_at_idx" ON "tool_events" USING btree ("updated_at");
  CREATE INDEX IF NOT EXISTS "tool_events_created_at_idx" ON "tool_events" USING btree ("created_at");
  CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_tool_events_id_idx" ON "payload_locked_documents_rels" USING btree ("tool_events_id");
  `)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_tool_events_fk";
  DROP INDEX IF EXISTS "payload_locked_documents_rels_tool_events_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "tool_events_id";
  DROP TABLE IF EXISTS "tool_events" CASCADE;
  DROP TYPE IF EXISTS "public"."enum_tool_events_action";
  DROP TYPE IF EXISTS "public"."enum_tool_events_device_type";
  `)
}