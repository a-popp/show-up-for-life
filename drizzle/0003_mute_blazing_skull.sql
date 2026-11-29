ALTER TABLE "groups" DROP CONSTRAINT "groups_owner_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "groups" ALTER COLUMN "owner_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "groups" ADD CONSTRAINT "groups_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
