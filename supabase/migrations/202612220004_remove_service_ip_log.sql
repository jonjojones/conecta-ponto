-- Stop recording the IP address of people who offer a service, and stop refusing those
-- posts when the gateway does not send a cf-connecting-ip header. The log was never shown
-- in the app, the header was never verified on the hosted project, and the mural does not
-- need it: CPF registration and reports are the abuse controls.

drop trigger if exists audit_service_offer on public.publications;
drop trigger if exists prepare_service_offer on public.publications;
drop function if exists private.audit_service_offer();
drop function if exists private.prepare_service_offer();

do $$
begin
  if exists (select 1 from cron.job where jobname = 'conecta-expire-service-submission-audit') then
    perform cron.unschedule('conecta-expire-service-submission-audit');
  end if;
end $$;

drop table if exists private.service_submission_audit;
