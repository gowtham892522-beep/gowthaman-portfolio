-- ============================================================================
-- Migration 002: Storage Buckets & Strict Owner Storage RLS Policies
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('avatars', 'avatars', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('certificates', 'certificates', true, 15728640, ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
  ('resumes', 'resumes', true, 10485760, ARRAY['application/pdf']),
  ('project-images', 'project-images', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('documents', 'documents', true, 15728640, ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Remove any legacy anonymous SELECT policy on storage.objects metadata
DROP POLICY IF EXISTS "Public read portfolio storage" ON storage.objects;

-- Only authenticated admin owner (gowtham892522@gmail.com) can list or query
-- storage.objects metadata inside their own folder (<uid>/...).
-- Public visitors fetch published assets directly via public bucket CDN URLs
-- (/storage/v1/object/public/<bucket>/<path>) without metadata listing access.
DROP POLICY IF EXISTS "Admin read portfolio storage" ON storage.objects;
CREATE POLICY "Admin read portfolio storage"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    AND bucket_id IN ('avatars', 'certificates', 'resumes', 'project-images', 'documents')
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Only authenticated admin owner can upload into their own folder (<uid>/...)
DROP POLICY IF EXISTS "Admin upload portfolio storage" ON storage.objects;
CREATE POLICY "Admin upload portfolio storage"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    AND bucket_id IN ('avatars', 'certificates', 'resumes', 'project-images', 'documents')
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Only authenticated admin owner can update/replace their files
DROP POLICY IF EXISTS "Admin update portfolio storage" ON storage.objects;
CREATE POLICY "Admin update portfolio storage"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    AND bucket_id IN ('avatars', 'certificates', 'resumes', 'project-images', 'documents')
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    public.is_admin()
    AND bucket_id IN ('avatars', 'certificates', 'resumes', 'project-images', 'documents')
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Only authenticated admin owner can delete their files
DROP POLICY IF EXISTS "Admin delete portfolio storage" ON storage.objects;
CREATE POLICY "Admin delete portfolio storage"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    public.is_admin()
    AND bucket_id IN ('avatars', 'certificates', 'resumes', 'project-images', 'documents')
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
