BEGIN;
ALTER TABLE public.xcmg_epi_solicitacoes
 DROP CONSTRAINT IF EXISTS xcmg_epi_solicitacoes_status_check;
ALTER TABLE public.xcmg_epi_solicitacoes
 ADD CONSTRAINT xcmg_epi_solicitacoes_status_check
 CHECK (status IN ('Pendente','Em atendimento','Atendida','Cancelada','Entregue'));

CREATE OR REPLACE FUNCTION public.xcmg_epi_confirmar_entrega(p_token text,p_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE
 v bigint;
 r public.xcmg_epi_solicitacoes%ROWTYPE;
BEGIN
 v := public.xcmg_epi_uid(p_token,ARRAY['epi_receber']);
 PERFORM public.xcmg_epi_uid(p_token,ARRAY['epi_gerenciar']);
 UPDATE public.xcmg_epi_solicitacoes s
 SET status='Entregue',atendente_id=v,
 atendente_nome=(SELECT nome FROM public.xcmg_usuarios WHERE id=v),
 atualizado=now()
 WHERE s.id=p_id AND s.status IN ('Pendente','Em atendimento')
 RETURNING s.* INTO r;
 IF NOT FOUND THEN
  SELECT * INTO r FROM public.xcmg_epi_solicitacoes
  WHERE id=p_id AND status='Entregue';
  IF NOT FOUND THEN RAISE EXCEPTION 'Solicitacao indisponivel para entrega.'; END IF;
 END IF;
 RETURN jsonb_build_object('status',r.status,'atendente_nome',r.atendente_nome,'atualizado',r.atualizado);
END;
$$;
REVOKE ALL ON FUNCTION public.xcmg_epi_confirmar_entrega(text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_epi_confirmar_entrega(text,bigint) TO anon,authenticated;
REVOKE ALL ON FUNCTION public.xcmg_epi_atender(text,bigint,text,text) FROM PUBLIC,anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'OK - Confirmar entrega habilitado' AS resultado;
