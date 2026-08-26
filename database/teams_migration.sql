-- ============================================================
-- Supabase SQL Migration for Teams & Team Leaders
-- Copy & Run this SQL script in Supabase Dashboard -> SQL Editor
-- ============================================================

-- 1. Enable UUID Extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. Create TEAMS Table
CREATE TABLE IF NOT EXISTS teams (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  leader_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ensure Columns exist if table already existed without them
ALTER TABLE teams ADD COLUMN IF NOT EXISTS leader_id UUID REFERENCES profiles(id) ON DELETE SET NULL;
ALTER TABLE teams ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE teams ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- 3. Create TEAM_MEMBERS Table
CREATE TABLE IF NOT EXISTS team_members (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  team_id UUID REFERENCES teams(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  role TEXT DEFAULT 'member',
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(team_id, user_id)
);

ALTER TABLE team_members ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'member';

-- 4. Enable Row Level Security (RLS) & Policies for full access
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated select on teams" ON teams;
CREATE POLICY "Allow authenticated select on teams" ON teams FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow authenticated all on teams" ON teams;
CREATE POLICY "Allow authenticated all on teams" ON teams FOR ALL USING (true);

DROP POLICY IF EXISTS "Allow authenticated select on team_members" ON team_members;
CREATE POLICY "Allow authenticated select on team_members" ON team_members FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow authenticated all on team_members" ON team_members;
CREATE POLICY "Allow authenticated all on team_members" ON team_members FOR ALL USING (true);
