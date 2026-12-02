ALTER TABLE "public"."users"
ADD COLUMN "username" TEXT,
ALTER COLUMN "email" DROP NOT NULL;

CREATE UNIQUE INDEX "users_username_key" ON "public"."users"("username");
