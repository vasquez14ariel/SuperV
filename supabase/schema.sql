-- =====================================================================
--  Ultimate IT Supervisor Command Center : Supabase schema
--  Run once in  Supabase Dashboard > SQL Editor > New query > Run.
--  Safe to re-run (idempotent). Column names are the snake_case form of the app's field names,
--  which is what lib/sync.ts sends, so do not rename columns.
-- =====================================================================

-- ---------- 1. Profiles & roles ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text,
  full_name   text,
  role        text not null default 'auditor'
              check (role in ('it_manager','it_supervisor','it_engineer','auditor')),
  created_at  timestamptz not null default now()
);

-- Role of the calling user. SECURITY DEFINER avoids RLS recursion on profiles.
create or replace function public.app_role() returns text
language sql stable security definer set search_path = public as
$$ select role from public.profiles where id = auth.uid() $$;

-- Every new auth user gets a profile with the LEAST privileged role.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Stamps created_by / updated_by / updated_at on every business table.
create or replace function public.set_audit_cols() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then new.created_by := coalesce(new.created_by, auth.uid()); end if;
  new.updated_at := now(); new.updated_by := auth.uid();
  return new;
end $$;

-- ---------- 2. Business tables (ids are client-generated text UUIDs so offline creates can sync) ----------
create table if not exists public.vendors (
  id text primary key default gen_random_uuid()::text,
  name text not null, service text, contact text, email text, phone text,
  sla_target numeric(5,2) check (sla_target between 0 and 100),
  current_sla numeric(5,2) check (current_sla between 0 and 100),
  avg_resolution_hrs numeric(7,2) check (avg_resolution_hrs >= 0),
  status text check (status in ('Active','Under Review','Inactive')),
  created_at timestamptz default now(), updated_at timestamptz default now(), created_by uuid, updated_by uuid
);

create table if not exists public.assets (
  id text primary key default gen_random_uuid()::text,
  tag text not null unique, type text, brand text, model text, serial text,
  assigned_user text, department text, location text,
  date_issued date, warranty date,
  condition text check (condition in ('New','Good','Fair','Poor')),
  status text check (status in ('Available','Assigned','Under Repair','Retired','Lost')),
  verified boolean default true,
  created_at timestamptz default now(), updated_at timestamptz default now(), created_by uuid, updated_by uuid
);
create unique index if not exists assets_serial_uq on public.assets (lower(serial)) where serial is not null;

create table if not exists public.tickets (
  id text primary key default gen_random_uuid()::text,
  number text not null unique,
  date_opened timestamptz not null default now(),
  reported_by text, department text, category text,
  title text not null, description text,
  priority text check (priority in ('Low','Medium','High','Critical')),
  status text check (status in ('Open','In Progress','Pending','Resolved','Closed')),
  assigned_to text, date_closed timestamptz, resolution text,
  csat smallint check (csat between 1 and 5),
  created_at timestamptz default now(), updated_at timestamptz default now(), created_by uuid, updated_by uuid,
  constraint closed_after_opened check (date_closed is null or date_closed >= date_opened),
  constraint resolved_needs_notes check (status not in ('Resolved','Closed') or coalesce(resolution,'') <> '')
);
create index if not exists tickets_status_idx on public.tickets (status, priority);
create index if not exists tickets_opened_idx on public.tickets (date_opened desc);

create table if not exists public.rcas (
  id text primary key default gen_random_uuid()::text,
  incident_number text not null unique,            -- usually matches tickets.number
  date date, system text, affected_users integer check (affected_users >= 0), impact text,
  why1 text, why2 text, why3 text, why4 text, why5 text, root_cause text,
  category text check (category in ('People','Process','Technology','Vendor','Environment')),
  corrective text, preventive text, lessons text,
  status text check (status in ('Open','In Review','Closed')),
  created_at timestamptz default now(), updated_at timestamptz default now(), created_by uuid, updated_by uuid
);

create table if not exists public.maintenance_tasks (
  id text primary key default gen_random_uuid()::text,
  asset text not null,                               -- asset tag or system name
  type text, frequency text check (frequency in ('Weekly','Monthly','Quarterly','Semi-annual','Annual','One-time')),
  assigned_to text, scheduled date, completed date,
  status text check (status in ('Scheduled','In Progress','Completed','Overdue')),
  created_at timestamptz default now(), updated_at timestamptz default now(), created_by uuid, updated_by uuid
);

create table if not exists public.onboarding_records (
  id text primary key default gen_random_uuid()::text,
  employee text not null, department text, date date, items jsonb not null default '{}'::jsonb, notes text,
  created_at timestamptz default now(), updated_at timestamptz default now(), created_by uuid, updated_by uuid
);
create table if not exists public.offboarding_records (like public.onboarding_records including all);

create table if not exists public.roadmap_items (
  id text primary key default gen_random_uuid()::text,
  phase smallint not null check (phase in (30,60,90)),
  title text not null, owner text, done boolean not null default false, done_date date,
  created_at timestamptz default now(), updated_at timestamptz default now(), created_by uuid, updated_by uuid
);

-- ---------- 3. Append-only logs ----------
create table if not exists public.audit_log (
  id text primary key, ts timestamptz not null, actor text, role text, action text not null,
  entity text, entity_id text, summary text, before_state text, after_state text,
  prev_hash text, hash text
);
create index if not exists audit_ts_idx on public.audit_log (ts desc);
create table if not exists public.activity_log (
  id text primary key, ts timestamptz not null, actor text, role text, type text, message text
);
create index if not exists activity_ts_idx on public.activity_log (ts desc);

create or replace function public.block_log_changes() returns trigger language plpgsql as $$
begin raise exception '% is append-only', tg_table_name using errcode = '42501'; end $$;
drop trigger if exists audit_immutable on public.audit_log;
create trigger audit_immutable before update or delete on public.audit_log for each row execute function public.block_log_changes();
drop trigger if exists activity_immutable on public.activity_log;
create trigger activity_immutable before update or delete on public.activity_log for each row execute function public.block_log_changes();

-- ---------- 4. Audit-column triggers ----------
do $$ declare t text; begin
  foreach t in array array['vendors','assets','tickets','rcas','maintenance_tasks','onboarding_records','offboarding_records','roadmap_items'] loop
    execute format('drop trigger if exists %1$s_audit_cols on public.%1$I', t);
    execute format('create trigger %1$s_audit_cols before insert or update on public.%1$I for each row execute function public.set_audit_cols()', t);
  end loop;
end $$;

-- ---------- 5. Row Level Security (the real access-control boundary) ----------
alter table public.profiles enable row level security;
drop policy if exists "profiles read"  on public.profiles;
drop policy if exists "profiles admin" on public.profiles;
create policy "profiles read"  on public.profiles for select to authenticated using (id = auth.uid() or public.app_role() in ('it_manager','it_supervisor'));
create policy "profiles admin" on public.profiles for update to authenticated using (public.app_role() = 'it_manager') with check (public.app_role() = 'it_manager');

-- Everyone signed in can READ business data. WRITE rules mirror lib/rbac.ts:
--   engineer: create/update tickets, assets, rcas, maintenance, on/offboarding (never delete)
--   supervisor + manager: everything incl. delete, vendors and roadmap
do $$ declare t text; begin
  foreach t in array array['vendors','assets','tickets','rcas','maintenance_tasks','onboarding_records','offboarding_records','roadmap_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%1$s read" on public.%1$I', t);
    execute format('drop policy if exists "%1$s insert" on public.%1$I', t);
    execute format('drop policy if exists "%1$s update" on public.%1$I', t);
    execute format('drop policy if exists "%1$s delete" on public.%1$I', t);
    execute format('create policy "%1$s read" on public.%1$I for select to authenticated using (true)', t);
    execute format('create policy "%1$s delete" on public.%1$I for delete to authenticated using (public.app_role() in (''it_manager'',''it_supervisor''))', t);
    if t in ('vendors','roadmap_items') then
      execute format('create policy "%1$s insert" on public.%1$I for insert to authenticated with check (public.app_role() in (''it_manager'',''it_supervisor''))', t);
      execute format('create policy "%1$s update" on public.%1$I for update to authenticated using (public.app_role() in (''it_manager'',''it_supervisor'')) with check (public.app_role() in (''it_manager'',''it_supervisor''))', t);
    else
      execute format('create policy "%1$s insert" on public.%1$I for insert to authenticated with check (public.app_role() in (''it_manager'',''it_supervisor'',''it_engineer''))', t);
      execute format('create policy "%1$s update" on public.%1$I for update to authenticated using (public.app_role() in (''it_manager'',''it_supervisor'',''it_engineer'')) with check (public.app_role() in (''it_manager'',''it_supervisor'',''it_engineer''))', t);
    end if;
  end loop;
end $$;

-- Logs: any signed-in user may append; only audit-capable roles may read the audit trail; nobody may edit/delete.
alter table public.audit_log enable row level security;
alter table public.activity_log enable row level security;
drop policy if exists "audit insert" on public.audit_log;   drop policy if exists "audit read" on public.audit_log;
drop policy if exists "activity insert" on public.activity_log; drop policy if exists "activity read" on public.activity_log;
create policy "audit insert" on public.audit_log for insert to authenticated with check (true);
create policy "audit read"   on public.audit_log for select to authenticated using (public.app_role() in ('it_manager','it_supervisor','auditor'));
create policy "activity insert" on public.activity_log for insert to authenticated with check (true);
create policy "activity read"   on public.activity_log for select to authenticated using (true);
revoke update, delete, truncate on public.audit_log, public.activity_log from anon, authenticated;
revoke all on all tables in schema public from anon;   -- no anonymous access at all

-- ---------- 6. Optional sample data (delete this section for a clean production start) ----------
insert into public.vendors (id,name,service,contact,email,phone,sla_target,current_sla,avg_resolution_hrs,status) values
 ('v1','NetLink Telecom','Internet & WAN','Rina Santos','support@netlink.example','+63 2 8555 0101',99.5,99.1,3.5,'Active'),
 ('v2','CloudNine Hosting','Cloud hosting','Daniel Ortiz','noc@cloudnine.example','+63 2 8555 0102',99.9,99.95,2.1,'Active'),
 ('v3','PrintPro Services','Printer maintenance','Mae Lopez','help@printpro.example','+63 2 8555 0103',97.0,93.4,9.8,'Under Review'),
 ('v4','SecureShield MSP','Managed security','Ken Tan','soc@secureshield.example','+63 2 8555 0104',99.0,99.3,1.8,'Active'),
 ('v5','PowerGuard UPS','UPS & power','Ana Cruz','service@powerguard.example','+63 2 8555 0105',98.0,98.4,5.2,'Active'),
 ('v6','DataVault Backup','Backup & DR','Leo Reyes','care@datavault.example','+63 2 8555 0106',99.0,97.9,4.6,'Active')
on conflict (id) do nothing;

insert into public.assets (id,tag,type,brand,model,serial,assigned_user,department,location,date_issued,warranty,condition,status,verified) values
 ('a1','AST-2001','Laptop','Dell','Latitude 5440','SN-LT-0001','Patricia Gomez','Finance','HQ Floor 1',current_date-90,current_date+640,'Good','Assigned',true),
 ('a2','AST-2002','Laptop','Lenovo','ThinkPad T14','SN-LT-0002','Luis Ortega','Sales','HQ Floor 2',current_date-200,current_date+45,'Good','Assigned',true),
 ('a3','AST-2003','Laptop','HP','EliteBook 840','SN-LT-0003',null,'IT','HQ Floor 1',null,current_date+400,'New','Available',true),
 ('a4','AST-2004','Monitor','Dell','U2723QE','SN-MN-0004','Grace Yu','Engineering','HQ Floor 2',current_date-120,current_date+300,'Good','Assigned',true),
 ('a5','AST-2005','Switch','Cisco','Catalyst 9200','SN-SW-0005',null,'IT','Server Room',current_date-700,current_date+20,'Fair','Assigned',true),
 ('a6','AST-2006','Printer','Brother','HL-L8360','SN-PR-0006',null,'Admin','HQ Floor 1',current_date-500,current_date-30,'Poor','Under Repair',false),
 ('a7','AST-2007','Server','Dell','PowerEdge R650','SN-SV-0007',null,'IT','Server Room',current_date-900,current_date+500,'Good','Assigned',true),
 ('a8','AST-2008','Laptop','Apple','MacBook Pro 14','SN-LT-0008',null,'Marketing','HQ Floor 2',current_date-800,current_date-10,'Fair','Retired',true)
on conflict (id) do nothing;

insert into public.tickets (id,number,date_opened,reported_by,department,category,title,description,priority,status,assigned_to,date_closed,resolution,csat) values
 ('t1','INC-1001',now()-interval '2 hours','Maria Santos','Finance','Network','ERP not reachable','Finance team cannot open the ERP application.','Critical','In Progress','Ariel Vasquez',null,null,null),
 ('t2','INC-1002',now()-interval '1 day','Luis Ortega','Sales','Account','VPN will not connect','VPN tunnel fails from home network.','High','Open','Kevin Dela Cruz',null,null,null),
 ('t3','INC-1003',now()-interval '3 days','Grace Yu','Engineering','Hardware','Laptop running slow','Frequent freezes during builds.','Medium','Pending','Sofia Lim',null,null,null),
 ('t4','INC-1004',now()-interval '9 days','Admin Desk','Admin','Hardware','Printer offline','Floor 1 printer shows offline.','Medium','Open','Marco Pineda',null,null,null),
 ('t5','INC-1005',now()-interval '12 days','Patricia Gomez','Finance','Software','Outlook not syncing','Mailbox stuck on updating.','Medium','Closed','Sofia Lim',now()-interval '11 days','Rebuilt Outlook profile.',5),
 ('t6','INC-1006',now()-interval '20 days','Luis Ortega','Sales','Account','Password reset','Account locked after travel.','Low','Closed','Kevin Dela Cruz',now()-interval '20 days','Password reset and MFA re-enrolled.',5),
 ('t7','INC-1007',now()-interval '25 days','Grace Yu','Engineering','Network','Wi-Fi drops in meeting rooms','Intermittent drops on Floor 2.','High','Closed','Ariel Vasquez',now()-interval '24 days','Replaced faulty access point.',4),
 ('t8','INC-1008',now()-interval '30 days','Maria Santos','Finance','Security','Phishing email reported','Suspicious invoice email.','High','Closed','Marco Pineda',now()-interval '30 days','Message purged, sender blocked.',5)
on conflict (id) do nothing;

insert into public.rcas (id,incident_number,date,system,affected_users,impact,why1,why2,why3,why4,why5,root_cause,category,corrective,preventive,lessons,status) values
 ('r1','INC-1007',current_date-24,'Floor 2 Wi-Fi',40,'Meetings disrupted for two days.','Access point rebooted repeatedly.','Firmware crashed under load.','Firmware was 3 versions behind.','No patch schedule for network gear.','Network maintenance was not on the PM calendar.','Network firmware was never included in preventive maintenance.','Process','Replaced the access point and upgraded firmware.','Added quarterly firmware reviews to Preventive Maintenance.','Every device class needs a maintenance owner and cadence.','Closed')
on conflict (id) do nothing;

insert into public.maintenance_tasks (id,asset,type,frequency,assigned_to,scheduled,completed,status) values
 ('m1','AST-2007','Backup verification','Monthly','Ariel Vasquez',current_date-5,null,'Overdue'),
 ('m2','AST-2005','Firmware update','Quarterly','Kevin Dela Cruz',current_date+6,null,'Scheduled'),
 ('m3','Server Room UPS','Battery test','Semi-annual','Marco Pineda',current_date+20,null,'Scheduled'),
 ('m4','AST-2006','Cleaning & rollers','Quarterly','Sofia Lim',current_date-40,current_date-38,'Completed')
on conflict (id) do nothing;

insert into public.onboarding_records (id,employee,department,date,items) values
 ('o1','Patricia Gomez','Finance',current_date-3,'{"Laptop":true,"Email":true,"Microsoft 365":true,"VPN":true,"Application Access":true,"Printer Access":true,"Shared Folder Access":true,"IT Orientation":true}'),
 ('o2','Luis Ortega','Sales',current_date-1,'{"Laptop":true,"Email":true,"Microsoft 365":true,"VPN":true,"Application Access":true,"Printer Access":false,"Shared Folder Access":false,"IT Orientation":false}')
on conflict (id) do nothing;

insert into public.roadmap_items (id,phase,title,owner,done,done_date) values
 ('p1',30,'Inventory all systems, assets and vendors','Ariel Vasquez',true,current_date-40),
 ('p2',30,'Review open tickets and clear the aged backlog','Ariel Vasquez',true,current_date-30),
 ('p3',30,'Meet department heads to collect pain points','Ariel Vasquez',true,current_date-25),
 ('p4',60,'Define SLA targets by priority','Ariel Vasquez',true,current_date-6),
 ('p5',60,'Publish onboarding and offboarding SOPs','Sofia Lim',false,null),
 ('p6',60,'Start RCA for every critical incident','Kevin Dela Cruz',false,null),
 ('p7',90,'Reach 95% SLA compliance','Ariel Vasquez',false,null),
 ('p8',90,'Automate recurring requests and password resets','Marco Pineda',false,null)
on conflict (id) do nothing;

-- ---------- 7. After creating your first user (Authentication > Users > Add user), promote yourself: ----------
--   update public.profiles set role = 'it_manager' where email = 'you@yourcompany.com';
