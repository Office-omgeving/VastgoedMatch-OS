UPDATE public.leads
SET
  quality_block_distribution = false,
  quality_status = CASE
    WHEN quality_status = 'failed' THEN quality_status
    ELSE 'review'
  END,
  quality_summary = CASE
    WHEN COALESCE(quality_phone_line_status, '') = '' THEN
      'Twilio Line Status is nog niet actief; lead blijft zichtbaar voor review maar wordt niet geblokkeerd.'
    ELSE quality_summary
  END
WHERE
  quality_status IN ('pending', 'review')
  AND quality_block_distribution = true
  AND COALESCE(quality_phone_line_status, '') = '';
