-- Blog section + admin Blog CMS.
-- Idempotent: migrate.ts re-runs every file on every run.

create table if not exists public.blog_posts (
	id uuid primary key default gen_random_uuid(),
	slug text not null unique,
	title text not null,
	-- Short summary for cards; also the default meta description.
	excerpt text not null default '',
	content_md text not null default '',
	cover_image_url text not null default '',
	cover_image_alt text not null default '',
	cover_storage_path text not null default '',
	seo_title text not null default '',
	seo_description text not null default '',
	target_keyword text not null default '',
	category text not null default '',
	tags text[] not null default '{}',
	author_name text not null default 'Auto Royal Team',
	-- draft | published (a published post with a future published_at is "scheduled")
	status text not null default 'draft',
	published_at timestamptz,
	reading_minutes integer not null default 1,
	created_by uuid references public.admin_users (id) on delete set null,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);
alter table public.blog_posts enable row level security;

create index if not exists idx_blog_posts_status_published
	on public.blog_posts (status, published_at desc);

-- Images uploaded for blog posts (body attachments and covers). Files live in the
-- public blog-media Storage bucket under blog/; these rows hold their paths and alt text.
create table if not exists public.blog_media (
	id uuid primary key default gen_random_uuid(),
	post_id uuid references public.blog_posts (id) on delete set null,
	storage_path text not null unique,
	public_url text not null,
	alt_text text not null default '',
	mime_type text not null default '',
	size_bytes integer not null default 0,
	width integer,
	height integer,
	uploaded_by uuid references public.admin_users (id) on delete set null,
	created_at timestamptz not null default now()
);
alter table public.blog_media enable row level security;

create index if not exists idx_blog_media_post_id
	on public.blog_media (post_id);
