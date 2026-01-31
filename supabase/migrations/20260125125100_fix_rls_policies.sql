-- Re-apply RLS policies for app tables and storage buckets

-- Tables
ALTER TABLE IF EXISTS public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.farms ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.marketplace_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.plant_scans ENABLE ROW LEVEL SECURITY;

-- Profiles
DROP POLICY IF EXISTS "Users can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;

CREATE POLICY "Users can view all profiles" ON public.profiles
FOR SELECT USING (true);

CREATE POLICY "Users can update own profile" ON public.profiles
FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can insert own profile" ON public.profiles
FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Farms
DROP POLICY IF EXISTS "Anyone can view farms" ON public.farms;
DROP POLICY IF EXISTS "Users can insert own farm" ON public.farms;
DROP POLICY IF EXISTS "Users can update own farm" ON public.farms;
DROP POLICY IF EXISTS "Users can delete own farm" ON public.farms;

CREATE POLICY "Anyone can view farms" ON public.farms
FOR SELECT USING (true);

CREATE POLICY "Users can insert own farm" ON public.farms
FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own farm" ON public.farms
FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own farm" ON public.farms
FOR DELETE USING (auth.uid() = user_id);

-- Marketplace
DROP POLICY IF EXISTS "Anyone can view listings" ON public.marketplace_listings;
DROP POLICY IF EXISTS "Users can insert own listing" ON public.marketplace_listings;
DROP POLICY IF EXISTS "Users can update own listing" ON public.marketplace_listings;
DROP POLICY IF EXISTS "Users can delete own listing" ON public.marketplace_listings;

CREATE POLICY "Anyone can view listings" ON public.marketplace_listings
FOR SELECT USING (true);

CREATE POLICY "Users can insert own listing" ON public.marketplace_listings
FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own listing" ON public.marketplace_listings
FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own listing" ON public.marketplace_listings
FOR DELETE USING (auth.uid() = user_id);

-- Plant scans
DROP POLICY IF EXISTS "Users can view own scans" ON public.plant_scans;
DROP POLICY IF EXISTS "Users can insert own scans" ON public.plant_scans;
DROP POLICY IF EXISTS "Users can delete own scans" ON public.plant_scans;

CREATE POLICY "Users can view own scans" ON public.plant_scans
FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own scans" ON public.plant_scans
FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own scans" ON public.plant_scans
FOR DELETE USING (auth.uid() = user_id);

-- Storage policies
-- NOTE: These are required for uploads from the client (storage.objects has RLS).
-- They assume you upload to paths like "<user_id>/...".
DO $$
BEGIN
  EXECUTE 'ALTER TABLE IF EXISTS storage.objects ENABLE ROW LEVEL SECURITY';

  EXECUTE 'DROP POLICY IF EXISTS "Public read for farm images" ON storage.objects';
  EXECUTE 'DROP POLICY IF EXISTS "Users can upload farm images" ON storage.objects';
  EXECUTE 'DROP POLICY IF EXISTS "Users can update farm images" ON storage.objects';
  EXECUTE 'DROP POLICY IF EXISTS "Users can delete farm images" ON storage.objects';

  EXECUTE 'DROP POLICY IF EXISTS "Public read for marketplace images" ON storage.objects';
  EXECUTE 'DROP POLICY IF EXISTS "Users can upload marketplace images" ON storage.objects';
  EXECUTE 'DROP POLICY IF EXISTS "Users can update marketplace images" ON storage.objects';
  EXECUTE 'DROP POLICY IF EXISTS "Users can delete marketplace images" ON storage.objects';

  EXECUTE 'DROP POLICY IF EXISTS "Public read for avatars" ON storage.objects';
  EXECUTE 'DROP POLICY IF EXISTS "Users can upload avatars" ON storage.objects';
  EXECUTE 'DROP POLICY IF EXISTS "Users can update avatars" ON storage.objects';
  EXECUTE 'DROP POLICY IF EXISTS "Users can delete avatars" ON storage.objects';

  EXECUTE $policy_public_farm$
    CREATE POLICY "Public read for farm images" ON storage.objects
    FOR SELECT USING (bucket_id = 'farm-images')
  $policy_public_farm$;

  EXECUTE $policy_insert_farm$
    CREATE POLICY "Users can upload farm images" ON storage.objects
    FOR INSERT WITH CHECK (
      bucket_id = 'farm-images'
      AND auth.role() = 'authenticated'
      AND (storage.foldername(name))[1] = auth.uid()::text
    )
  $policy_insert_farm$;

  EXECUTE $policy_update_farm$
    CREATE POLICY "Users can update farm images" ON storage.objects
    FOR UPDATE USING (
      bucket_id = 'farm-images'
      AND auth.role() = 'authenticated'
      AND (storage.foldername(name))[1] = auth.uid()::text
    ) WITH CHECK (
      bucket_id = 'farm-images'
      AND auth.role() = 'authenticated'
      AND (storage.foldername(name))[1] = auth.uid()::text
    )
  $policy_update_farm$;

  EXECUTE $policy_delete_farm$
    CREATE POLICY "Users can delete farm images" ON storage.objects
    FOR DELETE USING (
      bucket_id = 'farm-images'
      AND auth.role() = 'authenticated'
      AND (storage.foldername(name))[1] = auth.uid()::text
    )
  $policy_delete_farm$;

  EXECUTE $policy_public_market$
    CREATE POLICY "Public read for marketplace images" ON storage.objects
    FOR SELECT USING (bucket_id = 'marketplace-images')
  $policy_public_market$;

  EXECUTE $policy_insert_market$
    CREATE POLICY "Users can upload marketplace images" ON storage.objects
    FOR INSERT WITH CHECK (
      bucket_id = 'marketplace-images'
      AND auth.role() = 'authenticated'
      AND (storage.foldername(name))[1] = auth.uid()::text
    )
  $policy_insert_market$;

  EXECUTE $policy_update_market$
    CREATE POLICY "Users can update marketplace images" ON storage.objects
    FOR UPDATE USING (
      bucket_id = 'marketplace-images'
      AND auth.role() = 'authenticated'
      AND (storage.foldername(name))[1] = auth.uid()::text
    ) WITH CHECK (
      bucket_id = 'marketplace-images'
      AND auth.role() = 'authenticated'
      AND (storage.foldername(name))[1] = auth.uid()::text
    )
  $policy_update_market$;

  EXECUTE $policy_delete_market$
    CREATE POLICY "Users can delete marketplace images" ON storage.objects
    FOR DELETE USING (
      bucket_id = 'marketplace-images'
      AND auth.role() = 'authenticated'
      AND (storage.foldername(name))[1] = auth.uid()::text
    )
  $policy_delete_market$;

  EXECUTE $policy_public_avatars$
    CREATE POLICY "Public read for avatars" ON storage.objects
    FOR SELECT USING (bucket_id = 'avatars')
  $policy_public_avatars$;

  EXECUTE $policy_insert_avatars$
    CREATE POLICY "Users can upload avatars" ON storage.objects
    FOR INSERT WITH CHECK (
      bucket_id = 'avatars'
      AND auth.role() = 'authenticated'
      AND (storage.foldername(name))[1] = auth.uid()::text
    )
  $policy_insert_avatars$;

  EXECUTE $policy_update_avatars$
    CREATE POLICY "Users can update avatars" ON storage.objects
    FOR UPDATE USING (
      bucket_id = 'avatars'
      AND auth.role() = 'authenticated'
      AND (storage.foldername(name))[1] = auth.uid()::text
    ) WITH CHECK (
      bucket_id = 'avatars'
      AND auth.role() = 'authenticated'
      AND (storage.foldername(name))[1] = auth.uid()::text
    )
  $policy_update_avatars$;

  EXECUTE $policy_delete_avatars$
    CREATE POLICY "Users can delete avatars" ON storage.objects
    FOR DELETE USING (
      bucket_id = 'avatars'
      AND auth.role() = 'authenticated'
      AND (storage.foldername(name))[1] = auth.uid()::text
    )
  $policy_delete_avatars$;
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'Skipping storage.objects policy setup due to insufficient privileges. Apply storage policies in Supabase Dashboard SQL editor as postgres.';
END
$$;
