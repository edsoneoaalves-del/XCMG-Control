BEGIN;
ALTER TABLE public.xcmg_epi_solicitacoes
 ADD COLUMN IF NOT EXISTS excluido_em timestamptz,
 ADD COLUMN IF NOT EXISTS excluido_por bigint;

CREATE OR REPLACE FUNCTION public.xcmg_epi_historico_excluir(p_token text,p_id bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE v bigint;
BEGIN
 v:=public.xcmg_epi_uid(p_token,ARRAY[]::text[]);
 UPDATE public.xcmg_epi_solicitacoes
 SET excluido_em=coalesce(excluido_em,now()),
 excluido_por=coalesce(excluido_por,v)
 WHERE id=p_id AND status IN ('Entregue','Atendida','Cancelada');
 IF NOT FOUND THEN RAISE EXCEPTION 'Historico indisponivel para exclusao.'; END IF;
END;
$$;
CREATE OR REPLACE FUNCTION public.xcmg_epi_listar(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 PERFORM public.xcmg_epi_uid(p_token,ARRAY['epi_receber']);
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
 'id',s.id,'criado',s.criado,'matricula',s.matricula,'nome',s.nome,'funcao',s.funcao,
 'itens',s.itens,'observacao',s.observacao,'status',s.status,'atualizado',s.atualizado,
 'atendente_nome',s.atendente_nome,'nota',s.nota,
 'destinatarios',coalesce((SELECT jsonb_agg(u.nome ORDER BY u.nome,u.id)
 FROM public.xcmg_recados_dest d JOIN public.xcmg_usuarios u ON u.id=d.usuario
 WHERE d.id=s.recado_id),'[]'::jsonb)) ORDER BY s.criado DESC,s.id DESC)
 FROM public.xcmg_epi_solicitacoes s WHERE s.excluido_em IS NULL),'[]'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.xcmg_epi_historico_excluir(text,bigint),public.xcmg_epi_listar(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_epi_historico_excluir(text,bigint),public.xcmg_epi_listar(text) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'OK - Exclusao de historico habilitada' AS resultado;
