-- XCMG CONTROL 6.13.42 — migração corrigida para o SQL Editor do Supabase.
-- Pré-requisito: migrações da versão 6.13.41 (incluindo EPI 6.13.40).
-- Executar o arquivo INTEIRO em nova consulta, sem selecionar linhas.
-- Funções definidas com aspas simples; nenhuma tabela nova é criada.
-- Transacional, reaplicável e sem apagar pedidos.
BEGIN;

ALTER TABLE public.xcmg_epi_solicitacoes
 ADD COLUMN IF NOT EXISTS etapas jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.xcmg_epi_solicitacoes
 DROP CONSTRAINT IF EXISTS xcmg_epi_solicitacoes_status_check;
ALTER TABLE public.xcmg_epi_solicitacoes
 ADD CONSTRAINT xcmg_epi_solicitacoes_status_check
 CHECK (status IN ('Pendente','Em atendimento','Recebido','Solicitado','Entregue','Atendida','Cancelada'));

-- Preserva os registros de atendimento anteriores, sem presumir etapas não realizadas.
UPDATE public.xcmg_epi_solicitacoes
 SET etapas=jsonb_build_object('anterior',jsonb_build_object(
  'status',status,'usuario_id',atendente_id,'nome',atendente_nome,
  'em',atualizado,'nota',nota))
 WHERE etapas='{}'::jsonb AND (atendente_id IS NOT NULL OR atendente_nome IS NOT NULL OR status<>'Pendente');

CREATE OR REPLACE FUNCTION public.xcmg_epi_avancar_etapa(
 p_token text,p_id bigint,p_status_esperado text,p_proximo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS '
DECLARE
 v bigint; estado_atual text; auditoria jsonb;
 chave text; proximo text; n text; momento timestamptz;
BEGIN
 v:=public.xcmg_epi_uid(p_token,ARRAY[''epi_receber'']);
 PERFORM public.xcmg_epi_uid(p_token,ARRAY[''epi_gerenciar'']);
 PERFORM s.id FROM public.xcmg_epi_solicitacoes s
 WHERE s.id=p_id AND s.excluido_em IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION ''Solicitação indisponível.''; END IF;
 estado_atual := (SELECT s.status FROM public.xcmg_epi_solicitacoes s WHERE s.id=p_id);
 auditoria := (SELECT s.etapas FROM public.xcmg_epi_solicitacoes s WHERE s.id=p_id);
 IF p_status_esperado IS DISTINCT FROM estado_atual THEN
  RAISE EXCEPTION ''A solicitação já foi atualizada. Atualize a lista.'';
 END IF;
 CASE estado_atual
  WHEN ''Pendente'' THEN proximo:=''Recebido''; chave:=''recebido'';
  WHEN ''Em atendimento'' THEN proximo:=''Recebido''; chave:=''recebido'';
  WHEN ''Recebido'' THEN proximo:=''Solicitado''; chave:=''solicitado'';
  WHEN ''Solicitado'' THEN proximo:=''Entregue''; chave:=''entregue'';
  ELSE RAISE EXCEPTION ''Solicitação finalizada. Não há próxima etapa.'';
 END CASE;
 IF p_proximo IS DISTINCT FROM proximo OR auditoria ? chave THEN
  RAISE EXCEPTION ''Etapa inválida. Siga a sequência de atendimento.'';
 END IF;
 IF (proximo=''Solicitado'' AND NOT (auditoria ? ''recebido''))
 OR (proximo=''Entregue'' AND NOT (auditoria ? ''recebido'' AND auditoria ? ''solicitado'')) THEN
  RAISE EXCEPTION ''Faltam registros das etapas anteriores. Avise o administrador.'';
 END IF;
 -- Horário do servidor após o bloqueio; nome/ID da sessão autorizada.
 momento:=clock_timestamp();
 n := (SELECT u.nome FROM public.xcmg_usuarios u WHERE u.id=v);
 auditoria := auditoria||jsonb_build_object(chave,jsonb_build_object(''usuario_id'',v,''nome'',n,''em'',momento));
 UPDATE public.xcmg_epi_solicitacoes s
 SET status=proximo,atendente_id=v,atendente_nome=n,atualizado=momento,etapas=auditoria
 WHERE s.id=p_id;
 RETURN jsonb_build_object(''status'',proximo,''atendente_nome'',n,
  ''atualizado'',momento,''etapas'',auditoria);
END;
';

-- Impede a confirmação direta ou a alteração manual por clientes antigos.
REVOKE ALL ON FUNCTION public.xcmg_epi_confirmar_entrega(text,bigint),
 public.xcmg_epi_atender(text,bigint,text,text) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.xcmg_epi_listar(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS '
BEGIN
 PERFORM public.xcmg_epi_uid(p_token,ARRAY[''epi_receber'']);
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
 ''id'',s.id,''criado'',s.criado,''matricula'',s.matricula,''nome'',s.nome,''funcao'',s.funcao,
 ''itens'',s.itens,''observacao'',s.observacao,''status'',s.status,''atualizado'',s.atualizado,
 ''atendente_nome'',s.atendente_nome,''nota'',s.nota,''etapas'',s.etapas,
 ''destinatarios'',coalesce((SELECT jsonb_agg(d->>''nome'' ORDER BY d->>''nome'')
 FROM jsonb_array_elements(coalesce(s.destinatarios_epi,''[]''::jsonb)) d),''[]''::jsonb))
 ORDER BY s.criado DESC,s.id DESC)
 FROM public.xcmg_epi_solicitacoes s WHERE s.excluido_em IS NULL),''[]''::jsonb);
END;
';

CREATE OR REPLACE FUNCTION public.xcmg_epi_contar_pendentes(p_token text)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS '
BEGIN
 PERFORM public.xcmg_epi_uid(p_token,ARRAY[''epi_receber'']);
 RETURN (SELECT count(*) FROM public.xcmg_epi_solicitacoes s
 WHERE s.excluido_em IS NULL AND s.status IN (''Pendente'',''Em atendimento'',''Recebido'',''Solicitado''));
END;
';

REVOKE ALL ON FUNCTION public.xcmg_epi_avancar_etapa(text,bigint,text,text),
 public.xcmg_epi_listar(text),public.xcmg_epi_contar_pendentes(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_epi_avancar_etapa(text,bigint,text,text),
 public.xcmg_epi_listar(text),public.xcmg_epi_contar_pendentes(text) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'OK - EPI 6.13.42: fluxo sequencial habilitado' AS resultado;
