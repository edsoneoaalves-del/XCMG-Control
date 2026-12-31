-- XCMG Control 6.13.56. Requer migração 6.13.54 instalada.
-- Não exclui dados existentes. Acrescenta exclusão lógica com histórico e recadastro.
BEGIN;
ALTER TABLE public.xcmg_treinamentos ADD COLUMN IF NOT EXISTS excluido_em timestamptz;

CREATE OR REPLACE FUNCTION public.xcmg_treinamentos_salvar(p_token text,p_itens jsonb,p_importacao boolean DEFAULT false)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $train$
DECLARE v bigint; x jsonb; cid bigint; cur integer; rev integer; old public.xcmg_treinamentos%rowtype; novo public.xcmg_treinamentos%rowtype; d1 date; d2 date; dp date; obs text; n integer:=0;
BEGIN
 v:=public.xcmg_treinamentos_uid(p_token,CASE WHEN p_importacao THEN 'treinamentos_importar' ELSE 'treinamentos_editar' END);
 IF jsonb_typeof(p_itens) IS DISTINCT FROM 'array' OR jsonb_array_length(p_itens) NOT BETWEEN 1 AND 3000 THEN RAISE EXCEPTION 'Seleção inválida.'; END IF;
 FOR x IN SELECT value FROM jsonb_array_elements(p_itens) ORDER BY (value->>'colaborador_id')::bigint,(value->>'curso')::integer LOOP
  cid:=(x->>'colaborador_id')::bigint;cur:=(x->>'curso')::integer;rev:=coalesce((x->>'revisao')::integer,0);
  IF cur IS NULL OR cur NOT BETWEEN 2 AND 25 OR NOT EXISTS(SELECT 1 FROM public.xcmg_colaboradores c WHERE c.id=cid AND lower(coalesce(nullif(btrim(c.status),''),'Ativo'))='ativo') THEN RAISE EXCEPTION 'Colaborador ou treinamento inválido.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('xcmg_treinamentos:'||cid||':'||cur,0));
  SELECT * INTO old FROM public.xcmg_treinamentos WHERE colaborador_id=cid AND curso=cur;
  IF coalesce(old.revisao,0)<>rev THEN RAISE EXCEPTION 'Registro atualizado por outro usuário. Atualize e tente novamente.'; END IF;
  d1:=nullif(x->>'realizacao','')::date;d2:=nullif(x->>'vencimento','')::date;
  dp:=nullif(x->>'programacao','')::date;obs:=coalesce(x->>'observacao','');
  IF NOT coalesce(p_importacao,false) AND (d2 IS NULL OR (cur NOT IN (2,3,9) AND d1 IS NULL)) THEN RAISE EXCEPTION 'Informe as datas obrigatórias do treinamento.'; END IF;
  IF cur IN (2,3,9) AND d1 IS NOT NULL THEN RAISE EXCEPTION 'Este item possui somente vencimento.'; END IF;
  IF d1 IS NOT NULL AND (d1<date '1920-01-01' OR d1>current_date) OR d2 IS NOT NULL AND d2<date '1920-01-01' OR dp IS NOT NULL AND dp<date '1920-01-01' OR d1 IS NOT NULL AND d2 IS NOT NULL AND d2<d1 OR length(obs)>300 THEN RAISE EXCEPTION 'Datas ou observação inválidas.'; END IF;
  IF old.revisao IS NOT NULL AND old.excluido_em IS NULL AND old.realizacao IS NOT DISTINCT FROM d1 AND old.vencimento IS NOT DISTINCT FROM d2 AND old.programacao IS NOT DISTINCT FROM dp AND old.observacao=obs THEN CONTINUE; END IF;
  INSERT INTO public.xcmg_treinamentos(colaborador_id,curso,realizacao,vencimento,programacao,observacao,revisao)
  VALUES(cid,cur,d1,d2,dp,obs,rev+1)
  ON CONFLICT(colaborador_id,curso) DO UPDATE SET realizacao=excluded.realizacao,vencimento=excluded.vencimento,programacao=excluded.programacao,observacao=excluded.observacao,revisao=excluded.revisao,atualizado_em=now(),excluido_em=NULL
  RETURNING * INTO novo;
  INSERT INTO public.xcmg_treinamentos_historico(colaborador_id,curso,anterior,novo,usuario_id)
  VALUES(cid,cur,CASE WHEN old.revisao IS NULL THEN NULL ELSE to_jsonb(old) END,to_jsonb(novo),v);
  n:=n+1;
 END LOOP;
 RETURN n;
END;
$train$;

REVOKE ALL ON FUNCTION public.xcmg_treinamentos_salvar(text,jsonb,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_treinamentos_salvar(text,jsonb,boolean) TO anon,authenticated;

CREATE OR REPLACE FUNCTION public.xcmg_treinamentos_excluir(p_token text,p_colaborador_id bigint,p_curso integer,p_revisao integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $train$
DECLARE v bigint; old public.xcmg_treinamentos%rowtype; novo public.xcmg_treinamentos%rowtype;
BEGIN
 v:=public.xcmg_treinamentos_uid(p_token,'treinamentos_editar');
 IF p_colaborador_id IS NULL OR p_curso IS NULL OR p_curso NOT BETWEEN 2 AND 25 OR p_revisao IS NULL OR NOT EXISTS(SELECT 1 FROM public.xcmg_colaboradores c WHERE c.id=p_colaborador_id AND lower(coalesce(nullif(btrim(c.status),''),'Ativo'))='ativo') THEN
  RAISE EXCEPTION 'Colaborador ou treinamento inválido.';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('xcmg_treinamentos:'||p_colaborador_id||':'||p_curso,0));
 SELECT * INTO old FROM public.xcmg_treinamentos WHERE colaborador_id=p_colaborador_id AND curso=p_curso;
 IF old.revisao IS NULL OR old.excluido_em IS NOT NULL OR (old.realizacao IS NULL AND old.vencimento IS NULL) THEN RAISE EXCEPTION 'Treinamento não cadastrado.'; END IF;
 IF old.revisao<>p_revisao THEN RAISE EXCEPTION 'Registro atualizado por outro usuário. Atualize e tente novamente.'; END IF;
 UPDATE public.xcmg_treinamentos SET realizacao=NULL,vencimento=NULL,programacao=NULL,observacao='',excluido_em=now(),revisao=old.revisao+1,atualizado_em=now()
 WHERE colaborador_id=p_colaborador_id AND curso=p_curso RETURNING * INTO novo;
 INSERT INTO public.xcmg_treinamentos_historico(colaborador_id,curso,anterior,novo,usuario_id) VALUES(p_colaborador_id,p_curso,to_jsonb(old),to_jsonb(novo),v);
 RETURN 1;
END;
$train$;
REVOKE ALL ON FUNCTION public.xcmg_treinamentos_excluir(text,bigint,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_treinamentos_excluir(text,bigint,integer,integer) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'OK - Treinamentos 6.13.56' AS resultado;
