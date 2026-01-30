# Database Migration Instructions

The `marketAnalysis` column needs to be added to the Company table.

## Option 1: Using Prisma Studio (Easiest)

1. Start your PostgreSQL database
2. Run: `npx prisma studio`
3. This will open a browser interface
4. However, Prisma Studio doesn't support adding columns

## Option 2: Using psql Command Line

1. Make sure PostgreSQL is running
2. Run this command:

```bash
psql -h localhost -U postgres -d rankinai -c 'ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "marketAnalysis" JSONB;'
```

Password: `admin`

## Option 3: Using any PostgreSQL Client (DBeaver, pgAdmin, etc.)

Connect with these credentials:
- Host: localhost
- Port: 5432
- Database: rankinai
- Username: postgres
- Password: admin

Then run this SQL:

```sql
ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "marketAnalysis" JSONB;
```

## Option 4: Using the migration script

1. Make sure PostgreSQL is running
2. Run: `node add-column.js`

## After adding the column

1. Regenerate Prisma Client: `npx prisma generate`
2. Restart your backend server

## Verify it worked

Run: `npx prisma studio` and check if the Company table has a `marketAnalysis` column.
