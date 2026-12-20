-- ==========================================
-- Giant Strides: Separate Tutor-Copy Email Status Migration
-- Run this in Supabase SQL Editor (Giant Strides Test)
-- ==========================================

ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS tutor_copy_requested BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS tutor_copy_status VARCHAR(20) NOT NULL DEFAULT 'not_requested',
  ADD COLUMN IF NOT EXISTS tutor_copy_sent_at TIMESTAMP WITH TIME ZONE;
