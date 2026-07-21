import { createClient } from '@supabase/supabase-js';

// Default connection values provided by the user, with environment variable overrides
const meta = import.meta as any;
export const SUPABASE_URL = meta.env?.VITE_SUPABASE_URL || 'https://yhqwqdsfpjgqpknzzwyp.supabase.co';
export const SUPABASE_ANON_KEY = meta.env?.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlocXdxZHNmcGpncXBrbnp6d3lwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5MzY5NDYsImV4cCI6MjA5OTUxMjk0Nn0.uqXeXl4F0f5gq1Lgd2xHf8bJFwyNLZl_shfYTILAA0o';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// SQL command string to create the necessary tables in Supabase SQL Editor
export const SETUP_SQL_SCRIPT = `-- Fast Send App Setup Script
-- Paste this script into your Supabase SQL Editor (https://supabase.com/dashboard/project/_/sql) and run it!

-- MIGRATION NOTE: If you already have tables and do NOT want to lose your messages,
-- just run these lines to add any missing columns (important for custom status, read receipts and typing indicator features!):
-- ALTER TABLE fastsend_profiles ADD COLUMN IF NOT EXISTS is_approved BOOLEAN DEFAULT FALSE;
-- ALTER TABLE fastsend_profiles ADD COLUMN IF NOT EXISTS email TEXT;
-- ALTER TABLE fastsend_profiles ADD COLUMN IF NOT EXISTS custom_status TEXT;
-- ALTER TABLE fastsend_profiles ADD COLUMN IF NOT EXISTS is_typing BOOLEAN DEFAULT FALSE;
-- ALTER TABLE fastsend_messages ADD COLUMN IF NOT EXISTS is_read BOOLEAN DEFAULT FALSE;
-- ALTER TABLE fastsend_messages ADD COLUMN IF NOT EXISTS reactions JSONB DEFAULT '{}'::jsonb;
-- UPDATE fastsend_profiles SET is_approved = TRUE WHERE username = 'hany';

-- 1. Create the Profiles Table
CREATE TABLE IF NOT EXISTS fastsend_profiles (
  username TEXT PRIMARY KEY,
  password TEXT NOT NULL, -- Stored password (hash or clear for this lightweight app)
  avatar_url TEXT,
  status TEXT DEFAULT 'offline' CHECK (status IN ('online', 'offline')),
  last_seen TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  is_approved BOOLEAN DEFAULT FALSE,
  email TEXT,
  custom_status TEXT,
  is_typing BOOLEAN DEFAULT FALSE
);

-- 2. Create the Messages Table
CREATE TABLE IF NOT EXISTS fastsend_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id TEXT REFERENCES fastsend_profiles(username) ON DELETE CASCADE,
  receiver_id TEXT NOT NULL, -- 'global' for public chat room, or the username of the recipient
  text TEXT,
  file_url TEXT,
  file_name TEXT,
  file_type TEXT,
  voice_url TEXT,
  is_read BOOLEAN DEFAULT FALSE,
  reactions JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Enable Realtime for fastsend_messages, fastsend_profiles, and fastsend_groups
-- Check if table is already in supabase_realtime publication to avoid "already member of publication" errors when run multiple times
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables 
      WHERE pubname = 'supabase_realtime' 
      AND schemaname = 'public' 
      AND tablename = 'fastsend_messages'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE fastsend_messages;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables 
      WHERE pubname = 'supabase_realtime' 
      AND schemaname = 'public' 
      AND tablename = 'fastsend_profiles'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE fastsend_profiles;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables 
      WHERE pubname = 'supabase_realtime' 
      AND schemaname = 'public' 
      AND tablename = 'fastsend_groups'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE fastsend_groups;
    END IF;
  END IF;
END $$;

-- 4. Create the Groups Table
CREATE TABLE IF NOT EXISTS fastsend_groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  creator_id TEXT NOT NULL,
  members TEXT NOT NULL, -- Comma-separated usernames
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 5. Configure Row Level Security (RLS) & Policies
-- We enable RLS and set public permissive policies so that anonymous/public web users can read and write without auth blockers.
ALTER TABLE fastsend_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE fastsend_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE fastsend_groups ENABLE ROW LEVEL SECURITY;

-- Recreate all policies to avoid conflicts
DROP POLICY IF EXISTS "Allow public read" ON fastsend_profiles;
DROP POLICY IF EXISTS "Allow public insert" ON fastsend_profiles;
DROP POLICY IF EXISTS "Allow public update" ON fastsend_profiles;
DROP POLICY IF EXISTS "Allow public delete" ON fastsend_profiles;

CREATE POLICY "Allow public read" ON fastsend_profiles FOR SELECT USING (true);
CREATE POLICY "Allow public insert" ON fastsend_profiles FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update" ON fastsend_profiles FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Allow public delete" ON fastsend_profiles FOR DELETE USING (true);

DROP POLICY IF EXISTS "Allow public read" ON fastsend_messages;
DROP POLICY IF EXISTS "Allow public insert" ON fastsend_messages;
DROP POLICY IF EXISTS "Allow public update" ON fastsend_messages;
DROP POLICY IF EXISTS "Allow public delete" ON fastsend_messages;

CREATE POLICY "Allow public read" ON fastsend_messages FOR SELECT USING (true);
CREATE POLICY "Allow public insert" ON fastsend_messages FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update" ON fastsend_messages FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Allow public delete" ON fastsend_messages FOR DELETE USING (true);

DROP POLICY IF EXISTS "Allow public read" ON fastsend_groups;
DROP POLICY IF EXISTS "Allow public insert" ON fastsend_groups;
DROP POLICY IF EXISTS "Allow public update" ON fastsend_groups;
DROP POLICY IF EXISTS "Allow public delete" ON fastsend_groups;

CREATE POLICY "Allow public read" ON fastsend_groups FOR SELECT USING (true);
CREATE POLICY "Allow public insert" ON fastsend_groups FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update" ON fastsend_groups FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Allow public delete" ON fastsend_groups FOR DELETE USING (true);
`;

// SQL command script to cleanly wipe and recreate tables to resolve duplication/conflicts
export const RESET_SQL_SCRIPT = `-- Fast Send App CLEANUP & FRESH RESET Script
-- WARNING: This will delete ALL existing accounts, messages and groups, and rebuild them cleanly.
-- Paste this script into your Supabase SQL Editor (https://supabase.com/dashboard/project/_/sql) and run it!

-- 1. Cleanly delete old duplicate tables with CASCADE
DROP TABLE IF EXISTS fastsend_messages CASCADE;
DROP TABLE IF EXISTS fastsend_groups CASCADE;
DROP TABLE IF EXISTS fastsend_profiles CASCADE;

-- 2. Create the Profiles Table Fresh
CREATE TABLE fastsend_profiles (
  username TEXT PRIMARY KEY,
  password TEXT NOT NULL,
  avatar_url TEXT,
  status TEXT DEFAULT 'offline' CHECK (status IN ('online', 'offline')),
  last_seen TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  is_approved BOOLEAN DEFAULT FALSE,
  email TEXT,
  custom_status TEXT,
  is_typing BOOLEAN DEFAULT FALSE
);

-- 3. Create the Groups Table Fresh
CREATE TABLE fastsend_groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  creator_id TEXT NOT NULL,
  members TEXT NOT NULL, -- Comma-separated usernames
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. Create the Messages Table Fresh
CREATE TABLE fastsend_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id TEXT REFERENCES fastsend_profiles(username) ON DELETE CASCADE,
  receiver_id TEXT NOT NULL,
  text TEXT,
  file_url TEXT,
  file_name TEXT,
  file_type TEXT,
  voice_url TEXT,
  is_read BOOLEAN DEFAULT FALSE,
  reactions JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 5. Enable Realtime
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables 
      WHERE pubname = 'supabase_realtime' 
      AND schemaname = 'public' 
      AND tablename = 'fastsend_messages'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE fastsend_messages;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables 
      WHERE pubname = 'supabase_realtime' 
      AND schemaname = 'public' 
      AND tablename = 'fastsend_profiles'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE fastsend_profiles;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables 
      WHERE pubname = 'supabase_realtime' 
      AND schemaname = 'public' 
      AND tablename = 'fastsend_groups'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE fastsend_groups;
    END IF;
  END IF;
END $$;

-- 6. Configure Row Level Security (RLS) & Policies
ALTER TABLE fastsend_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE fastsend_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE fastsend_groups ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read" ON fastsend_profiles FOR SELECT USING (true);
CREATE POLICY "Allow public insert" ON fastsend_profiles FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update" ON fastsend_profiles FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Allow public delete" ON fastsend_profiles FOR DELETE USING (true);

CREATE POLICY "Allow public read" ON fastsend_messages FOR SELECT USING (true);
CREATE POLICY "Allow public insert" ON fastsend_messages FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update" ON fastsend_messages FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Allow public delete" ON fastsend_messages FOR DELETE USING (true);

CREATE POLICY "Allow public read" ON fastsend_groups FOR SELECT USING (true);
CREATE POLICY "Allow public insert" ON fastsend_groups FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update" ON fastsend_groups FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Allow public delete" ON fastsend_groups FOR DELETE USING (true);
`;

