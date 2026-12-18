-- BriefReady – ClarityGuard 360: Project Vault Migration
-- Run this SQL in your Supabase project's SQL Editor to create the vault schema.
-- This enables authenticated users to privately save, retrieve, rename, and delete
-- project briefs. Row Level Security (RLS) ensures users can only access their own rows.

-- 1. Enable the uuid extension (if not already enabled)
create extension if not exists "uuid-ossp";

-- 2. Create the projects table
create table if not exists public.projects (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_name text not null check (length(project_name) <= 140),
  client_name text default '' check (length(client_name) <= 120),
  original_request text not null check (length(original_request) <= 25000),
  additional_context text default '' check (length(additional_context) <= 25000),
  status text not null default 'Saved — awaiting analysis' check (length(status) <= 80),
  extraction jsonb null,
  sign_off_record jsonb null,
  approved_scenario jsonb null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_opened_at timestamptz null
);

-- 3. Indexes for common queries
create index if not exists idx_projects_user_id on public.projects(user_id);
create index if not exists idx_projects_updated_at on public.projects(updated_at desc);
create index if not exists idx_projects_user_updated on public.projects(user_id, updated_at desc);

-- 4. Enable Row Level Security
alter table public.projects enable row level security;

-- 5. RLS Policies
-- Users can only see their own projects
create policy "Users can view their own projects"
  on public.projects for select
  using (auth.uid() = user_id);

-- Users can only insert their own projects
create policy "Users can insert their own projects"
  on public.projects for insert
  with check (auth.uid() = user_id);

-- Users can only update their own projects
create policy "Users can update their own projects"
  on public.projects for update
  using (auth.uid() = user_id);

-- Users can only delete their own projects
create policy "Users can delete their own projects"
  on public.projects for delete
  using (auth.uid() = user_id);

-- 6. Auto-update updated_at on changes
create or replace function public.update_updated_at_column()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger update_projects_updated_at
  before update on public.projects
  for each row
  execute function public.update_updated_at_column();

-- 7. Comments for documentation
comment on table public.projects is 'User-owned project vault entries for BriefReady – ClarityGuard 360.';
comment on column public.projects.user_id is 'References auth.users(id). Owned by the authenticated user who created the project.';
comment on column public.projects.extraction is 'Complete structured extraction result (JSONB).';
comment on column public.projects.sign_off_record is 'Client sign-off record (JSONB).';
comment on column public.projects.approved_scenario is 'Approved impact simulator scenario (JSONB). Temporary/unapproved scenarios are NOT stored here.';
