-- Rollback of 046-payment-reports.sql. Export public.payment_reports and the payment-slips
-- objects first if any real reports exist: this deletes them.
begin;
drop table if exists public.payment_reports;
delete from storage.objects where bucket_id = 'payment-slips';
delete from storage.buckets where id = 'payment-slips';
commit;
