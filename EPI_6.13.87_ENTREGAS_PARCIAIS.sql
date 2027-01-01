-- XCMG CONTROL 6.13.87 - entrega parcial de EPI por quantidade/item.
-- Executar o arquivo INTEIRO no projeto Supabase existente.
-- Requisitos: EPI 6.13.42/48 e 6.13.81. Preserva pedidos e histórico anteriores.
BEGIN;
DO $check$
BEGIN
 IF to_regprocedure('public.xcmg_epi_minhas(text)') IS NULL
 OR to_regprocedure('public.xcmg_epi_avancar_etapa(text,bigint,text,text)') IS NULL
 OR to_regprocedure('public.xcmg_epi_link_preparar(text,bigint,integer)') IS NULL
 THEN RAISE EXCEPTION 'Instale primeiro as migrações de EPI 6.13.42, 6.13.48 e 6.13.81.'; END IF;
END;
$check$;

ALTER TABLE public.xcmg_epi_solicitacoes
 ADD COLUMN IF NOT EXISTS entregas jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(entregas)='array'),
 ADD COLUMN IF NOT EXISTS revisao_entrega integer NOT NULL DEFAULT 0 CHECK(revisao_entrega>=0);
ALTER TABLE public.xcmg_epi_solicitacoes DROP CONSTRAINT IF EXISTS xcmg_epi_solicitacoes_status_check;
ALTER TABLE public.xcmg_epi_solicitacoes ADD CONSTRAINT xcmg_epi_solicitacoes_status_check
 CHECK(status IN ('Pendente','Em atendimento','Recebido','Solicitado','Parcial','Entregue','Atendida','Cancelada'));
-- Sem backfill de eventos: entregas antigas continuam com a data original.
-- A posição é o índice de origem (1..20); itens de catálogo repetidos permanecem distintos.

CREATE OR REPLACE FUNCTION public.xcmg_epi_registrar_entrega(
 p_token text,p_id bigint,p_revisao integer,p_itens jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $entrega$
DECLARE
 v bigint; r public.xcmg_epi_solicitacoes%rowtype; item jsonb; entrada jsonb; pos integer;
 total integer; recebido integer; qtd integer; saldo integer; motivo text; anterior text;
 eventos jsonb; momento timestamptz; atendente text; novo_status text;
 total_pedido integer:=0; total_entregue integer:=0; abertos integer:=0;
 alterados integer:=0; recebidos_agora integer:=0;
BEGIN
 v:=public.xcmg_epi_uid(p_token,ARRAY['epi_receber']);
 PERFORM public.xcmg_epi_uid(p_token,ARRAY['epi_gerenciar']);
 SELECT * INTO r FROM public.xcmg_epi_solicitacoes WHERE id=p_id AND excluido_em IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Solicitação indisponível.'; END IF;
 IF r.status NOT IN ('Solicitado','Parcial') OR NOT (r.etapas ? 'recebido' AND r.etapas ? 'solicitado') THEN
   RAISE EXCEPTION 'Confirme as etapas de recebimento e solicitação ao almoxarifado antes da entrega.';
 END IF;
 IF p_revisao IS DISTINCT FROM r.revisao_entrega THEN
   RAISE EXCEPTION 'Este pedido foi atualizado. Atualize o atendimento antes de confirmar.';
 END IF;
 IF p_itens IS NULL OR jsonb_typeof(p_itens)<>'array' THEN RAISE EXCEPTION 'Confira os itens.'; END IF;
 IF jsonb_array_length(p_itens) NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'Confira os itens.'; END IF;
 FOR entrada IN SELECT value FROM jsonb_array_elements(p_itens) LOOP
   IF jsonb_typeof(entrada)<>'object' OR coalesce(entrada->>'posicao','') !~ '^[1-9][0-9]?$'
   OR coalesce(entrada->>'quantidade','') !~ '^[0-9]{1,3}$'
   OR length(coalesce(entrada->>'motivo',''))>300 THEN RAISE EXCEPTION 'Item, quantidade ou motivo inválido.'; END IF;
 END LOOP;
 IF (SELECT count(DISTINCT e->>'posicao') FROM jsonb_array_elements(p_itens) e)<>jsonb_array_length(p_itens)
 THEN RAISE EXCEPTION 'Não repita a posição de um item.'; END IF;
 eventos:=r.entregas; momento:=clock_timestamp();
 SELECT nome INTO atendente FROM public.xcmg_usuarios WHERE id=v;
 FOR item,pos IN SELECT j.i,j.ord::integer FROM jsonb_array_elements(r.itens) WITH ORDINALITY AS j(i,ord) LOOP
   total:=(item->>'quantidade')::integer;
   IF total IS NULL OR total NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Quantidade original inválida. Avise o administrador.'; END IF;
   SELECT coalesce(sum((e->>'quantidade')::integer),0)::integer INTO recebido
   FROM jsonb_array_elements(eventos) e WHERE (e->>'posicao')::integer=pos;
   saldo:=total-recebido;
   IF saldo<0 THEN RAISE EXCEPTION 'Saldo inconsistente. Avise o administrador.'; END IF;
   total_pedido:=total_pedido+total;
   IF saldo>0 THEN
     abertos:=abertos+1;
     SELECT e INTO entrada FROM jsonb_array_elements(p_itens) e WHERE (e->>'posicao')::integer=pos;
     IF NOT FOUND THEN RAISE EXCEPTION 'Informe a quantidade e motivo de todos os itens pendentes.'; END IF;
     qtd:=(entrada->>'quantidade')::integer;
     IF qtd<0 OR qtd>saldo THEN RAISE EXCEPTION 'Quantidade acima do saldo do item %.',item->>'nome'; END IF;
     motivo:=btrim(coalesce(entrada->>'motivo',''));
     IF qtd<saldo AND motivo='' THEN RAISE EXCEPTION 'Informe o motivo da pendência de %.',item->>'nome'; END IF;
     IF qtd=saldo THEN motivo:=''; END IF;
     SELECT coalesce(e->>'motivo','') INTO anterior FROM jsonb_array_elements(eventos) WITH ORDINALITY AS e1(e,ord)
     WHERE (e->>'posicao')::integer=pos ORDER BY ord DESC LIMIT 1;
     IF qtd>0 OR motivo IS DISTINCT FROM coalesce(anterior,'') THEN
       eventos:=eventos||jsonb_build_array(jsonb_build_object(
         'posicao',pos,'quantidade',qtd,'motivo',motivo,'em',momento,'nome',atendente,'usuario_id',v));
       alterados:=alterados+1; recebidos_agora:=recebidos_agora+qtd;
     END IF;
     recebido:=recebido+qtd;
   END IF;
   total_entregue:=total_entregue+recebido;
 END LOOP;
 IF abertos<>jsonb_array_length(p_itens) THEN RAISE EXCEPTION 'A lista inclui item já concluído ou inexistente.'; END IF;
 IF total_pedido=0 OR alterados=0 THEN RAISE EXCEPTION 'Nenhuma entrega ou pendência foi alterada.'; END IF;
 novo_status:=CASE WHEN total_entregue=total_pedido THEN 'Entregue' WHEN total_entregue>0 THEN 'Parcial' ELSE 'Solicitado' END;
 IF novo_status='Entregue' THEN
   r.etapas:=r.etapas||jsonb_build_object('entregue',jsonb_build_object('usuario_id',v,'nome',atendente,'em',momento));
 END IF;
 UPDATE public.xcmg_epi_solicitacoes SET entregas=eventos,revisao_entrega=r.revisao_entrega+1,
 status=novo_status,etapas=r.etapas,atendente_id=v,atendente_nome=atendente,atualizado=momento
 WHERE id=p_id;
 RETURN jsonb_build_object('status',novo_status,'entregas',eventos,'revisao_entrega',r.revisao_entrega+1,
 'etapas',r.etapas,'atendente_nome',atendente,'atualizado',momento,'quantidade_agora',recebidos_agora);
END;
$entrega$;

-- Clientes antigos não podem marcar tudo entregue sem registrar os itens.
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
  WHEN ''Solicitado'' THEN RAISE EXCEPTION ''Atualize o aplicativo para registrar a entrega por item.'';
  WHEN ''Parcial'' THEN RAISE EXCEPTION ''Atualize o aplicativo para registrar a entrega por item.'';
  ELSE RAISE EXCEPTION ''Solicitação finalizada. Não há próxima etapa.'';
 END CASE;
 IF p_proximo IS DISTINCT FROM proximo OR auditoria ? chave THEN
  RAISE EXCEPTION ''Etapa inválida. Siga a sequência de atendimento.'';
 END IF;
 IF (proximo=''Solicitado'' AND NOT (auditoria ? ''recebido'')) THEN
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

REVOKE ALL ON FUNCTION public.xcmg_epi_confirmar_entrega(text,bigint),public.xcmg_epi_atender(text,bigint,text,text) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.xcmg_epi_listar(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS '
BEGIN
 PERFORM public.xcmg_epi_uid(p_token,ARRAY[''epi_receber'']);
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
 ''id'',s.id,''criado'',s.criado,''matricula'',s.matricula,''nome'',s.nome,''funcao'',s.funcao,
 ''itens'',s.itens,''observacao'',s.observacao,''status'',s.status,''atualizado'',s.atualizado,
 ''atendente_nome'',s.atendente_nome,''nota'',s.nota,''etapas'',s.etapas,
 ''entregas'',s.entregas,''revisao_entrega'',s.revisao_entrega,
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
 WHERE s.excluido_em IS NULL AND s.status IN (''Pendente'',''Em atendimento'',''Recebido'',''Solicitado'',''Parcial''));
END;
';

CREATE OR REPLACE FUNCTION public.xcmg_epi_minhas(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE v bigint; c bigint;
BEGIN
 v:=public.xcmg_epi_uid(p_token,ARRAY['epi_solicitar']);
 c:=public.xcmg_epi_vinculo(v);
 IF c IS NULL THEN RAISE EXCEPTION 'Acesso individual necessário.' USING ERRCODE='42501'; END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
 'id',s.id,'criado',s.criado,'atualizado',s.atualizado,'status',s.status,
 'itens',coalesce((SELECT jsonb_agg(jsonb_build_object('nome',i->>'nome','quantidade',i->'quantidade','tamanho',i->>'tamanho') ORDER BY ord)
 FROM jsonb_array_elements(s.itens) WITH ORDINALITY AS j(i,ord)),'[]'::jsonb),
 'observacao',s.observacao,
 'entregas',coalesce((SELECT jsonb_agg(jsonb_build_object('posicao',e->'posicao','quantidade',e->'quantidade',
 'motivo',e->>'motivo','em',e->>'em','nome',e->>'nome') ORDER BY ord)
 FROM jsonb_array_elements(s.entregas) WITH ORDINALITY AS z(e,ord)),'[]'::jsonb),
 'etapas',coalesce((
 SELECT jsonb_object_agg(e.key,jsonb_build_object('nome',e.value->>'nome','em',e.value->>'em'))
 FROM jsonb_each(s.etapas) e WHERE e.key IN ('recebido','solicitado','entregue')
 ),'{}'::jsonb))
 ORDER BY s.criado DESC,s.id DESC) FROM public.xcmg_epi_solicitacoes s
 WHERE s.colaborador_id=c AND s.excluido_em IS NULL),'[]'::jsonb);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.xcmg_epi_link_preparar(p_token text,p_id bigint,p_posicao integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS '
DECLARE
 v bigint;
 caminho text;
 pronto boolean;
BEGIN
 v := public.xcmg_epi_uid(p_token,ARRAY[''epi_receber'']);
 PERFORM public.xcmg_epi_uid(p_token,ARRAY[''epi_exportar'']);
 IF NOT EXISTS (
  SELECT 1 FROM public.xcmg_epi_fotos f
  JOIN public.xcmg_epi_solicitacoes s ON s.id=f.solicitacao_id
  WHERE f.solicitacao_id=p_id AND f.posicao=p_posicao
  AND s.excluido_em IS NULL
  AND (s.status=''Entregue'' OR (s.status=''Parcial'' AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(s.entregas) e WHERE (e->>''posicao'')::integer=f.posicao
    AND (e->>''quantidade'')::integer>0)))
 ) THEN RAISE EXCEPTION ''Foto do EPI entregue indisponível.''; END IF;
 IF NOT EXISTS (SELECT 1 FROM storage.buckets b WHERE b.id=''xcmg-ocorrencias'' AND b.public) THEN
  RAISE EXCEPTION ''O bucket de anexos dos registros não está público ou não existe. Avise o administrador.'';
 END IF;
 INSERT INTO public.xcmg_epi_links_exportados(solicitacao_id,posicao,objeto,criado_por,autorizado_ate)
 VALUES(p_id,p_posicao,''epi-documentos/''||pg_catalog.gen_random_uuid()::text||''.jpg'',v,clock_timestamp()+interval ''10 minutes'')
 ON CONFLICT(solicitacao_id,posicao) DO UPDATE SET autorizado_ate=CASE
  WHEN EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id=''xcmg-ocorrencias'' AND o.name=xcmg_epi_links_exportados.objeto)
  THEN clock_timestamp() ELSE clock_timestamp()+interval ''10 minutes'' END;
 caminho := (SELECT l.objeto FROM public.xcmg_epi_links_exportados l WHERE l.solicitacao_id=p_id AND l.posicao=p_posicao);
 pronto := EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id=''xcmg-ocorrencias'' AND o.name=caminho);
 RETURN jsonb_build_object(''objeto'',caminho,''pronto'',pronto);
END;
';

-- Permite apenas a criação do objeto aleatório reservado por uma sessão
-- autorizada. Não permite sobrescrita, listagem ou exclusão por clientes.
CREATE OR REPLACE FUNCTION public.xcmg_epi_link_upload_permitido(p_objeto text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS '
 SELECT EXISTS (
  SELECT 1 FROM public.xcmg_epi_links_exportados l
  JOIN public.xcmg_epi_solicitacoes s ON s.id=l.solicitacao_id
  WHERE l.objeto=p_objeto AND l.autorizado_ate>now()
  AND s.excluido_em IS NULL
  AND (s.status=''Entregue'' OR (s.status=''Parcial'' AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(s.entregas) e WHERE (e->>''posicao'')::integer=l.posicao
    AND (e->>''quantidade'')::integer>0)))
 )
';

REVOKE ALL ON FUNCTION public.xcmg_epi_registrar_entrega(text,bigint,integer,jsonb),
 public.xcmg_epi_avancar_etapa(text,bigint,text,text),public.xcmg_epi_listar(text),
 public.xcmg_epi_contar_pendentes(text),public.xcmg_epi_minhas(text),
 public.xcmg_epi_link_preparar(text,bigint,integer),public.xcmg_epi_link_upload_permitido(text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_epi_registrar_entrega(text,bigint,integer,jsonb),
 public.xcmg_epi_avancar_etapa(text,bigint,text,text),public.xcmg_epi_listar(text),
 public.xcmg_epi_contar_pendentes(text),public.xcmg_epi_minhas(text),
 public.xcmg_epi_link_preparar(text,bigint,integer),public.xcmg_epi_link_upload_permitido(text)
 TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'OK - EPI 6.13.87: entregas parciais habilitadas' AS resultado;
