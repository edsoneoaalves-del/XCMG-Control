-- XCMG Control 6.13.64: habilitar realização dos documentos. Requer 6.13.61.
BEGIN;
UPDATE public.xcmg_treinamentos_catalogo SET possui_realizacao=true WHERE id IN (2,3,9);
CREATE OR REPLACE FUNCTION public.xcmg_treinamentos_salvar(p_token text,p_itens jsonb,p_importacao boolean DEFAULT false)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $train$
DECLARE v bigint; x jsonb; cid bigint; cur integer; rev integer; old public.xcmg_treinamentos%rowtype; novo public.xcmg_treinamentos%rowtype; d1 date; d2 date; dp date; obs text; n integer:=0;
BEGIN
 v:=public.xcmg_treinamentos_uid(p_token,CASE WHEN p_importacao THEN 'treinamentos_importar' ELSE 'treinamentos_editar' END);
 IF jsonb_typeof(p_itens) IS DISTINCT FROM 'array' OR jsonb_array_length(p_itens) NOT BETWEEN 1 AND 3000 THEN RAISE EXCEPTION 'Seleção inválida.'; END IF;
 FOR x IN SELECT value FROM jsonb_array_elements(p_itens) ORDER BY (value->>'colaborador_id')::bigint,(value->>'curso')::integer LOOP
  cid:=(x->>'colaborador_id')::bigint;cur:=(x->>'curso')::integer;rev:=coalesce((x->>'revisao')::integer,0);
  IF cur IS NULL OR (cur<2 OR NOT EXISTS(SELECT 1 FROM public.xcmg_treinamentos_catalogo k WHERE k.id=cur)) OR NOT EXISTS(SELECT 1 FROM public.xcmg_colaboradores c WHERE c.id=cid AND lower(coalesce(nullif(btrim(c.status),''),'Ativo'))='ativo') THEN RAISE EXCEPTION 'Colaborador ou treinamento inválido.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('xcmg_treinamentos:'||cid||':'||cur,0));
  SELECT * INTO old FROM public.xcmg_treinamentos WHERE colaborador_id=cid AND curso=cur;
  IF coalesce(old.revisao,0)<>rev THEN RAISE EXCEPTION 'Registro atualizado por outro usuário. Atualize e tente novamente.'; END IF;
  d1:=nullif(x->>'realizacao','')::date;d2:=nullif(x->>'vencimento','')::date;
  dp:=nullif(x->>'programacao','')::date;obs:=coalesce(x->>'observacao','');
  IF NOT coalesce(p_importacao,false) AND (d2 IS NULL OR (cur NOT IN (2,3,9) AND d1 IS NULL)) THEN RAISE EXCEPTION 'Informe as datas obrigatórias do treinamento.'; END IF;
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

CREATE OR REPLACE FUNCTION public.xcmg_treinamentos_novo(p_token text,p_colaborador_id bigint,p_nome text,p_realizacao date,p_vencimento date)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $train$
DECLARE v bigint; nome_normal text; novo_id integer;
BEGIN
 v:=public.xcmg_treinamentos_uid(p_token,'treinamentos_editar');
 PERFORM public.xcmg_treinamentos_uid(p_token,'treinamentos_configurar');
 nome_normal:=regexp_replace(btrim(coalesce(p_nome,'')),'[[:space:]]+',' ','g');
 IF length(nome_normal) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Informe um nome de treinamento de até 120 caracteres.'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.xcmg_colaboradores c WHERE c.id=p_colaborador_id AND lower(coalesce(nullif(btrim(c.status),''),'Ativo'))='ativo') THEN RAISE EXCEPTION 'Colaborador inválido ou inativo.'; END IF;
 IF p_realizacao IS NULL OR p_vencimento IS NULL OR p_realizacao<date '1920-01-01' OR p_realizacao>current_date OR p_vencimento<p_realizacao THEN RAISE EXCEPTION 'Datas de realização e vencimento inválidas.'; END IF;
 -- Evita duplicidade e mantém o limite físico de colunas do Excel.
 PERFORM pg_advisory_xact_lock(hashtextextended('xcmg_treinamentos_catalogo_novo',0));
 IF EXISTS(SELECT 1 FROM public.xcmg_treinamentos_catalogo k WHERE lower(regexp_replace(btrim(k.nome),'[[:space:]]+',' ','g'))=lower(nome_normal)) THEN RAISE EXCEPTION 'Treinamento já cadastrado. Use Editar na ficha.'; END IF;
 IF (SELECT count(*) FROM public.xcmg_treinamentos_catalogo WHERE id>25)>=5435 THEN RAISE EXCEPTION 'Limite de colunas do Excel atingido.'; END IF;
 INSERT INTO public.xcmg_treinamentos_catalogo(nome,possui_realizacao) VALUES(nome_normal,true) RETURNING id INTO novo_id;
 PERFORM public.xcmg_treinamentos_salvar(p_token,jsonb_build_array(jsonb_build_object('colaborador_id',p_colaborador_id,'curso',novo_id,'revisao',0,'realizacao',p_realizacao,'vencimento',p_vencimento)),false);
 RETURN novo_id;
END;
$train$;

REVOKE ALL ON FUNCTION public.xcmg_treinamentos_novo(text,bigint,text,date,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_treinamentos_novo(text,bigint,text,date,date) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'OK - Treinamentos 6.13.64' AS resultado;
