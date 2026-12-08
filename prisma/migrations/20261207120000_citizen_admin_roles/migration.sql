-- Two roles only: citizens (USER) send claims, admins review them and run the workspace.
-- Anyone who was a reviewer becomes an admin, then the REVIEWER value is removed.
UPDATE "Profile" SET "role" = 'ADMIN' WHERE "role" = 'REVIEWER';

CREATE TYPE "Role_new" AS ENUM ('USER', 'ADMIN');
ALTER TABLE "Profile" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "Profile" ALTER COLUMN "role" TYPE "Role_new" USING ("role"::text::"Role_new");
ALTER TYPE "Role" RENAME TO "Role_old";
ALTER TYPE "Role_new" RENAME TO "Role";
DROP TYPE "Role_old";
ALTER TABLE "Profile" ALTER COLUMN "role" SET DEFAULT 'USER';

-- Supabase serves every table in the public schema through its REST API, where the public
-- (publishable) key could read them. The app reads and writes only through Prisma on the
-- server, which connects as the table owner and is not affected by row level security.
-- With RLS on and no policies, the public key gets nothing.
ALTER TABLE "Profile" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Submission" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Claim" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Evidence" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Review" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Source" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AuditLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY;
