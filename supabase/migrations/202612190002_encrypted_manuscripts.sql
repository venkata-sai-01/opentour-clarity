-- Keep existing OT1 reports readable. OT2 wraps raw PDF or DOCX bytes.
alter table public.clarity_reports
 drop constraint clarity_reports_envelope_check,
 add constraint clarity_reports_envelope_check check (
   (length(envelope) between 64 and 3000000 and envelope like 'OT1.%')
   or (length(envelope) between 64 and 6000000 and envelope like 'OT2.%')
 );
