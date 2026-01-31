ALTER TABLE public.farms
ADD COLUMN IF NOT EXISTS image_urls TEXT[];
