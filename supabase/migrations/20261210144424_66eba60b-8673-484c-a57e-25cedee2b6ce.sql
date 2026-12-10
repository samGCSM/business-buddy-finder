ALTER TABLE public.accounts
  ADD COLUMN IF NOT EXISTS prospect_id uuid REFERENCES public.prospects(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.accounts.prospect_id IS 'Prospect this call account was created from; source of phone and contact details on the Calls Report.';

CREATE INDEX IF NOT EXISTS accounts_prospect_id_idx ON public.accounts (prospect_id);

UPDATE public.accounts a
SET prospect_id = p.id
FROM public.prospects p
WHERE a.prospect_id IS NULL
  AND a.source = 'prospect'
  AND a.customer_number = 'PR-' || left(replace(p.id::text, '-', ''), 8);