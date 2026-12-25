-- Add interactive checkout state on conversations & optional product image URL
alter table public.conversations
  add column if not exists checkout_state jsonb default null;

alter table public.products
  add column if not exists image_url text default null;
