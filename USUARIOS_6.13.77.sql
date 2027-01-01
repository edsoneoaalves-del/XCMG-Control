-- XCMG CONTROL 6.13.77 — perfil geral e adicionais individuais dos colaboradores.
-- Requer 6.13.76 instalada. Não altera credenciais, status ou contas manuais.
BEGIN;
DO $check$
BEGIN
 IF to_regprocedure('public.xcmg_colab_acessos_admin(text)') IS NULL
 OR to_regprocedure('public.xcmg_colab_senha_gerar_padrao()') IS NULL
 OR to_regprocedure('public.xcmg_colab_acesso_automatico()') IS NULL
 OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_attribute
 WHERE attrelid='public.xcmg_colaboradores_acessos'::regclass AND attname='bloqueio_manual' AND NOT attisdropped)
 THEN RAISE EXCEPTION 'Instale as migrações anteriores até USUARIOS_6.13.76.sql.'; END IF;
END;
$check$;
LOCK TABLE public.xcmg_colaboradores IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE public.xcmg_usuarios IN SHARE ROW EXCLUSIVE MODE;

CREATE TABLE IF NOT EXISTS public.xcmg_colab_perfil_geral (
 id integer PRIMARY KEY CHECK(id=1),
 permissoes jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(permissoes)='array'),
 revisao bigint NOT NULL DEFAULT 1
);
ALTER TABLE public.xcmg_colab_perfil_geral ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.xcmg_colab_perfil_geral FROM PUBLIC,anon,authenticated;
ALTER TABLE public.xcmg_colaboradores_acessos
 ADD COLUMN IF NOT EXISTS permissoes_adicionais jsonb NOT NULL DEFAULT '[]'::jsonb;
REVOKE ALL ON public.xcmg_colaboradores_acessos FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.xcmg_colab_perms_permitidas(p_geral boolean)
RETURNS text[] LANGUAGE sql IMMUTABLE SECURITY INVOKER
SET search_path=pg_catalog,pg_temp AS $allow$
 SELECT CASE WHEN p_geral THEN ARRAY['treinamentos_ver','treinamentos_editar','treinamentos_importar','treinamentos_exportar','ativos_ver','ativos_cadastrar','ativos_editar','ativos_importar','ativos_exportar','aso_ver','aso_editar','aso_exportar','dashboard_ver','dashboard_efetivo','dashboard_disponiveis','dashboard_ferias','dashboard_atestados','dashboard_afastamentos','dashboard_faltas','dashboard_falta_mao_obra','dashboard_ocorrencias_dia','dashboard_ocorrencias_atuais','dashboard_aniversariantes','dashboard_proximas_ferias','dashboard_proximos_exames','dashboard_disponibilidade','dashboard_distribuicao_local','dashboard_distribuicao_categoria','dashboard_recados','escala_ver','escala_exportar_pdf','ocorrencias_cadastrar','ocorrencias_editar','ocorrencias_fotos','registros_ver','registros_editar','registros_exportar','colaboradores_ver','colaboradores_cadastrar','colaboradores_editar','colaboradores_importar','colaboradores_exportar','homem_frota_ver','homem_frota_vincular','homem_frota_desvincular','homem_frota_adicionar','homem_frota_editar','homem_frota_importar','homem_frota_exportar','ferias_ver','ferias_cadastrar','ferias_editar','ferias_importar','ferias_aprovar','ferias_exportar','whatsapp_gerar','epi_solicitar','epi_receber','epi_gerenciar','epi_exportar','recados_ver']::text[] ELSE ARRAY['treinamentos_ver','treinamentos_editar','treinamentos_importar','treinamentos_exportar','treinamentos_configurar','ativos_ver','ativos_cadastrar','ativos_editar','ativos_importar','ativos_exportar','aso_ver','aso_editar','aso_exportar','aso_configurar','dashboard_ver','dashboard_alterar_data','dashboard_efetivo','dashboard_disponiveis','dashboard_ferias','dashboard_atestados','dashboard_afastamentos','dashboard_faltas','dashboard_falta_mao_obra','dashboard_ocorrencias_dia','dashboard_ocorrencias_atuais','dashboard_aniversariantes','dashboard_proximas_ferias','dashboard_proximos_exames','dashboard_disponibilidade','dashboard_distribuicao_local','dashboard_distribuicao_categoria','dashboard_recados','escala_ver','escala_exportar_pdf','ocorrencias_cadastrar','ocorrencias_editar','ocorrencias_excluir','ocorrencias_fotos','registros_ver','registros_editar','registros_excluir','registros_exportar','registros_limpar','colaboradores_ver','colaboradores_cadastrar','colaboradores_editar','colaboradores_excluir','colaboradores_importar','colaboradores_exportar','homem_frota_ver','homem_frota_vincular','homem_frota_desvincular','homem_frota_adicionar','homem_frota_editar','homem_frota_excluir','homem_frota_importar','homem_frota_exportar','ferias_ver','ferias_cadastrar','ferias_editar','ferias_importar','ferias_aprovar','ferias_exportar','whatsapp_gerar','epi_solicitar','epi_receber','epi_gerenciar','epi_exportar','epi_configurar','recados_ver','configuracoes_ver','configuracoes_alterar','backup_gerenciar','usuarios_gerenciar']::text[] END
$allow$;

CREATE OR REPLACE FUNCTION public.xcmg_colab_base()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $base$
 SELECT permissoes FROM public.xcmg_colab_perfil_geral WHERE id=1
$base$;

CREATE OR REPLACE FUNCTION public.xcmg_colab_perms_compor(p_base jsonb,p_extra jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE SECURITY INVOKER
SET search_path=pg_catalog,pg_temp AS $compose$
 SELECT coalesce(jsonb_agg(DISTINCT x ORDER BY x),'[]'::jsonb)
 FROM jsonb_array_elements_text(coalesce(p_base,'[]'::jsonb)||coalesce(p_extra,'[]'::jsonb)||
 '["matriz_permissoes_v2","dashboard_permissoes_v1","colaborador_acesso_individual_v1"]'::jsonb) AS e(x)
$compose$;

CREATE OR REPLACE FUNCTION public.xcmg_colab_perms_diferenca(p_atual jsonb,p_base jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE SECURITY INVOKER
SET search_path=pg_catalog,pg_temp AS $diff$
 SELECT coalesce(jsonb_agg(DISTINCT x ORDER BY x),'[]'::jsonb)
 FROM jsonb_array_elements_text(coalesce(p_atual,'[]'::jsonb)) AS e(x)
 WHERE NOT (coalesce(p_base,'[]'::jsonb) ? x)
 AND x NOT IN ('matriz_permissoes_v2','dashboard_permissoes_v1','colaborador_acesso_individual_v1')
$diff$;
REVOKE ALL ON FUNCTION public.xcmg_colab_perms_permitidas(boolean),public.xcmg_colab_base(),
 public.xcmg_colab_perms_compor(jsonb,jsonb),public.xcmg_colab_perms_diferenca(jsonb,jsonb)
 FROM PUBLIC,anon,authenticated;

-- Inicializa uma única vez por interseção: nenhum colaborador ganha ou perde acesso na migração.
DO $init$
DECLARE v_base jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.xcmg_colab_perfil_geral WHERE id=1) THEN
  IF EXISTS(SELECT 1 FROM public.xcmg_colaboradores_acessos a JOIN public.xcmg_usuarios u ON u.id=a.usuario_id WHERE NOT u.administrador) THEN
   SELECT coalesce(jsonb_agg(p ORDER BY p),'[]'::jsonb) INTO v_base
   FROM unnest(public.xcmg_colab_perms_permitidas(true)) AS q(p)
   WHERE NOT EXISTS(SELECT 1 FROM public.xcmg_colaboradores_acessos a JOIN public.xcmg_usuarios u ON u.id=a.usuario_id
      WHERE NOT u.administrador AND NOT coalesce(u.permissoes ? p,false));
  ELSE
   v_base:='["escala_ver","ferias_ver","epi_solicitar"]'::jsonb;
  END IF;
  INSERT INTO public.xcmg_colab_perfil_geral(id,permissoes) VALUES(1,v_base);
  UPDATE public.xcmg_colaboradores_acessos a SET permissoes_adicionais=public.xcmg_colab_perms_diferenca(u.permissoes,v_base)
  FROM public.xcmg_usuarios u WHERE u.id=a.usuario_id;
 END IF;
END;
$init$;

-- Defesa contra editores antigos que tentem substituir permissões herdadas.
CREATE OR REPLACE FUNCTION public.xcmg_colab_perms_proteger()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $protect$
DECLARE v_extra jsonb; v_esperada jsonb; v_base jsonb;
BEGIN
 IF NEW.administrador THEN RETURN NEW; END IF;
 SELECT a.permissoes_adicionais INTO v_extra FROM public.xcmg_colaboradores_acessos a WHERE a.usuario_id=OLD.id;
 IF NOT FOUND THEN RETURN NEW; END IF;
 IF NEW.permissoes IS NOT DISTINCT FROM OLD.permissoes AND NEW.administrador IS NOT DISTINCT FROM OLD.administrador THEN RETURN NEW; END IF;
 v_base:=public.xcmg_colab_base();
 IF OLD.administrador AND NOT NEW.administrador THEN
  -- Demissão de perfil administrativo: o colaborador volta ao perfil herdado, preservando adicionais explícitos.
  v_extra:=public.xcmg_colab_perms_diferenca(NEW.permissoes,v_base);
  UPDATE public.xcmg_colaboradores_acessos SET permissoes_adicionais=v_extra WHERE usuario_id=OLD.id;
  NEW.permissoes:=public.xcmg_colab_perms_compor(v_base,v_extra); RETURN NEW;
 END IF;
 v_esperada:=public.xcmg_colab_perms_compor(v_base,v_extra);
 IF NOT (NEW.permissoes @> v_esperada AND v_esperada @> NEW.permissoes) THEN
  RAISE EXCEPTION 'Use Editar acesso geral/adicionais na versão 6.13.77 ou superior.';
 END IF;
 NEW.permissoes:=v_esperada;
 RETURN NEW;
END;
$protect$;
REVOKE ALL ON FUNCTION public.xcmg_colab_perms_proteger() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS xcmg_colab_perms_proteger_trg ON public.xcmg_usuarios;
CREATE TRIGGER xcmg_colab_perms_proteger_trg BEFORE UPDATE OF permissoes,administrador ON public.xcmg_usuarios
 FOR EACH ROW EXECUTE FUNCTION public.xcmg_colab_perms_proteger();

CREATE OR REPLACE FUNCTION public.xcmg_colab_perfil_ler(p_token text,p_uid bigint DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $read$
DECLARE v_row public.xcmg_colab_perfil_geral%rowtype; v_extra jsonb:='[]'::jsonb; v_total bigint;
BEGIN
 PERFORM public.xcmg_colab_acessos_admin(p_token);
 SELECT * INTO STRICT v_row FROM public.xcmg_colab_perfil_geral WHERE id=1;
 SELECT count(*) INTO v_total FROM public.xcmg_colaboradores_acessos a JOIN public.xcmg_usuarios u ON u.id=a.usuario_id WHERE NOT u.administrador;
 IF p_uid IS NOT NULL THEN
  SELECT a.permissoes_adicionais INTO v_extra FROM public.xcmg_colaboradores_acessos a JOIN public.xcmg_usuarios u ON u.id=a.usuario_id WHERE a.usuario_id=p_uid AND NOT u.administrador;
  IF NOT FOUND THEN RAISE EXCEPTION 'Conta não vinculada ou perfil administrativo protegido.'; END IF;
 END IF;
 RETURN jsonb_build_object('gerais',v_row.permissoes,'adicionais',v_extra,'revisao',v_row.revisao,'total',v_total,
  'permitidas_gerais',to_jsonb(public.xcmg_colab_perms_permitidas(true)),
  'permitidas_individuais',to_jsonb(public.xcmg_colab_perms_permitidas(false)));
END;
$read$;

CREATE OR REPLACE FUNCTION public.xcmg_colab_perfil_salvar(p_token text,p_permissoes text[],p_revisao bigint)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $save$
DECLARE v_base jsonb; v_atual bigint; v_alterados integer;
BEGIN
 PERFORM public.xcmg_colab_acessos_admin(p_token);
 IF p_permissoes IS NULL OR EXISTS(SELECT 1 FROM unnest(p_permissoes) AS q(p) WHERE p IS NULL OR NOT (p=ANY(public.xcmg_colab_perms_permitidas(true)))) THEN
  RAISE EXCEPTION 'Permissão geral inválida ou reservada à edição individual.';
 END IF;
 SELECT coalesce(jsonb_agg(DISTINCT p ORDER BY p),'[]'::jsonb) INTO v_base FROM unnest(p_permissoes) AS q(p);
 LOCK TABLE public.xcmg_usuarios IN SHARE ROW EXCLUSIVE MODE;
 SELECT revisao INTO STRICT v_atual FROM public.xcmg_colab_perfil_geral WHERE id=1 FOR UPDATE;
 IF p_revisao IS DISTINCT FROM v_atual THEN RAISE EXCEPTION 'Perfil alterado por outro administrador. Reabra e revise.'; END IF;
 UPDATE public.xcmg_colab_perfil_geral SET permissoes=v_base,revisao=revisao+1 WHERE id=1;
 WITH mudados AS (
  UPDATE public.xcmg_usuarios u SET permissoes=public.xcmg_colab_perms_compor(v_base,a.permissoes_adicionais),updated_at=now()
  FROM public.xcmg_colaboradores_acessos a
  WHERE u.id=a.usuario_id AND NOT u.administrador
     AND NOT (u.permissoes @> public.xcmg_colab_perms_compor(v_base,a.permissoes_adicionais) AND public.xcmg_colab_perms_compor(v_base,a.permissoes_adicionais) @> u.permissoes)
  RETURNING u.id
 ), revogados AS (DELETE FROM public.xcmg_sessoes s USING mudados m WHERE s.usuario_id=m.id RETURNING s.usuario_id)
 SELECT count(*)::integer INTO v_alterados FROM mudados;
 RETURN v_alterados;
END;
$save$;

CREATE OR REPLACE FUNCTION public.xcmg_colab_adicionais_salvar(p_token text,p_uid bigint,p_permissoes text[],p_revisao bigint,p_anteriores jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $extra$
DECLARE v_base jsonb; v_extra jsonb; v_ant jsonb; v_revisao bigint; v_novas jsonb;
BEGIN
 PERFORM public.xcmg_colab_acessos_admin(p_token);
 LOCK TABLE public.xcmg_usuarios IN SHARE ROW EXCLUSIVE MODE;
 SELECT permissoes,revisao INTO STRICT v_base,v_revisao FROM public.xcmg_colab_perfil_geral WHERE id=1;
 IF p_revisao IS DISTINCT FROM v_revisao THEN RAISE EXCEPTION 'Perfil geral alterado. Reabra e revise.'; END IF;
 SELECT a.permissoes_adicionais INTO v_ant FROM public.xcmg_colaboradores_acessos a JOIN public.xcmg_usuarios u ON u.id=a.usuario_id WHERE a.usuario_id=p_uid AND NOT u.administrador FOR UPDATE OF a;
 IF NOT FOUND THEN RAISE EXCEPTION 'Conta não vinculada ou perfil administrativo protegido.'; END IF;
 IF p_anteriores IS DISTINCT FROM v_ant THEN RAISE EXCEPTION 'Adicionais alterados por outro administrador. Reabra e revise.'; END IF;
 IF p_permissoes IS NULL OR EXISTS(SELECT 1 FROM unnest(p_permissoes) AS q(p) WHERE p IS NULL OR NOT (p=ANY(public.xcmg_colab_perms_permitidas(false)) OR v_ant ? p)) THEN RAISE EXCEPTION 'Permissão individual inválida.'; END IF;
 SELECT coalesce(jsonb_agg(DISTINCT p ORDER BY p),'[]'::jsonb) INTO v_extra FROM unnest(p_permissoes) AS q(p);
 UPDATE public.xcmg_colaboradores_acessos SET permissoes_adicionais=v_extra WHERE usuario_id=p_uid;
 v_novas:=public.xcmg_colab_perms_compor(v_base,v_extra);
 UPDATE public.xcmg_usuarios SET permissoes=v_novas,updated_at=now() WHERE id=p_uid AND NOT administrador AND NOT (permissoes @> v_novas AND v_novas @> permissoes);
 IF FOUND THEN DELETE FROM public.xcmg_sessoes WHERE usuario_id=p_uid; END IF;
END;
$extra$;
REVOKE ALL ON FUNCTION public.xcmg_colab_perfil_ler(text,bigint),public.xcmg_colab_perfil_salvar(text,text[],bigint),public.xcmg_colab_adicionais_salvar(text,bigint,text[],bigint,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_colab_perfil_ler(text,bigint),public.xcmg_colab_perfil_salvar(text,text[],bigint),public.xcmg_colab_adicionais_salvar(text,bigint,text[],bigint,jsonb) TO anon,authenticated;

CREATE OR REPLACE FUNCTION public.xcmg_colab_acessos_gerar(p_token text,p_ids bigint[],p_permissoes text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE
 cid bigint; c public.xcmg_colaboradores%rowtype; novo bigint; senha text; v_login text; saida jsonb:='[]'::jsonb;
 v_base jsonb; perms jsonb;
BEGIN
 PERFORM public.xcmg_colab_acessos_admin(p_token);
 IF p_ids IS NULL OR cardinality(p_ids) NOT BETWEEN 1 AND 10 THEN RAISE EXCEPTION 'Selecione de 1 a 10 colaboradores por operação.'; END IF;
 -- Ordem de bloqueio: colaboradores, depois usuários. Evita vínculo com conta preexistente.
 PERFORM 1 FROM public.xcmg_colaboradores WHERE id=ANY(p_ids) ORDER BY id FOR UPDATE;
 LOCK TABLE public.xcmg_usuarios IN SHARE ROW EXCLUSIVE MODE;
 v_base:=public.xcmg_colab_base();
 IF v_base IS NULL OR p_permissoes IS NULL OR NOT (v_base @> to_jsonb(p_permissoes) AND to_jsonb(p_permissoes) @> v_base) THEN
  RAISE EXCEPTION 'O perfil geral mudou. Reabra a geração e confirme o perfil atual.';
 END IF;
 perms:=public.xcmg_colab_perms_compor(v_base,'[]'::jsonb);
 FOREACH cid IN ARRAY p_ids LOOP
  SELECT * INTO c FROM public.xcmg_colaboradores WHERE id=cid;
  v_login:=btrim(coalesce(c.matricula,''));
  IF c.id IS NULL OR lower(btrim(coalesce(nullif(c.status,''),'Ativo')))<>'ativo' OR v_login='' OR length(v_login)>80 OR btrim(coalesce(c.nome_completo,''))='' OR
     EXISTS(SELECT 1 FROM public.xcmg_colaboradores_acessos WHERE colaborador_id=cid) OR
     EXISTS(SELECT 1 FROM public.xcmg_colaboradores z WHERE z.id<>cid AND lower(btrim(coalesce(z.matricula,'')))=lower(v_login)) OR
     EXISTS(SELECT 1 FROM public.xcmg_usuarios u WHERE lower(btrim(u.login))=lower(v_login)) THEN
   saida:=saida||jsonb_build_array(jsonb_build_object('id',cid::text,'status','Ignorado','matricula',v_login)); CONTINUE;
  END IF;
  senha:=public.xcmg_colab_senha_gerar_padrao();
  PERFORM public.xcmg_criar_usuario(p_token,c.nome_completo,v_login,senha,false,perms);
  SELECT u.id INTO novo FROM public.xcmg_usuarios u WHERE lower(btrim(u.login))=lower(v_login) AND u.ativo AND NOT u.administrador;
  IF novo IS NULL THEN RAISE EXCEPTION 'A criação do usuário de matrícula % não foi confirmada.',v_login; END IF;
  UPDATE public.xcmg_usuarios SET permissoes=perms WHERE id=novo;
  INSERT INTO public.xcmg_colaboradores_acessos(colaborador_id,usuario_id) VALUES(cid,novo);
  PERFORM public.xcmg_colab_senha_guardar(novo,senha);
  saida:=saida||jsonb_build_array(jsonb_build_object('id',cid::text,'status','Criado','nome',c.nome_completo,'matricula',v_login,'senha',senha));
 END LOOP;
 RETURN saida;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.xcmg_colab_acesso_automatico()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions, pg_temp
AS $auto$
DECLARE
  v_login text;
  v_nome text;
  v_senha text;
  v_uid bigint;
  v_perms jsonb;
BEGIN
  -- Apenas cadastro ativo com identidade válida. Base de status igual ao módulo anterior.
  IF lower(btrim(coalesce(nullif(NEW.status,''),'Ativo'))) <> 'ativo' THEN RETURN NEW; END IF;
  v_login := lower(btrim(coalesce(NEW.matricula,'')));
  v_nome := btrim(coalesce(NEW.nome_completo,''));
  IF v_login='' OR length(v_login)>80 OR v_nome='' THEN RETURN NEW; END IF;

  -- Em atualização, só tenta se status, matrícula ou nome realmente mudou.
  IF TG_OP='UPDATE' THEN
    IF NEW.status IS NOT DISTINCT FROM OLD.status
       AND NEW.matricula IS NOT DISTINCT FROM OLD.matricula
       AND NEW.nome_completo IS NOT DISTINCT FROM OLD.nome_completo THEN RETURN NEW; END IF;
  END IF;

  -- Não reativa contas bloqueadas, não modifica senhas/permissões e não vincula contas manuais.
  IF EXISTS (SELECT 1 FROM public.xcmg_colaboradores_acessos WHERE colaborador_id=NEW.id) THEN RETURN NEW; END IF;

  -- Mesma ordem de exclusão mútua da geração em lote: colaborador (já bloqueado pela escrita), depois usuários.
  -- O lock serializa a criação automática com a geração em lote e o INSERT do cadastro manual.
  LOCK TABLE public.xcmg_usuarios IN SHARE ROW EXCLUSIVE MODE;
  IF EXISTS (SELECT 1 FROM public.xcmg_colaboradores_acessos WHERE colaborador_id=NEW.id)
     OR EXISTS (SELECT 1 FROM public.xcmg_colaboradores z
                WHERE z.id<>NEW.id AND lower(btrim(coalesce(z.matricula,'')))=v_login)
     OR EXISTS (SELECT 1 FROM public.xcmg_usuarios u WHERE lower(btrim(u.login))=v_login) THEN
    RETURN NEW;
  END IF;

  -- Toda conta nova herda o perfil geral vigente, sem adicionais iniciais.
  v_perms:=public.xcmg_colab_perms_compor(public.xcmg_colab_base(),'[]'::jsonb);

  -- Mesma criptografia da função oficial xcmg_criar_usuario, confirmada no Supabase.
  -- A função é privada, executada exclusivamente pelo trigger; não cria nem usa token administrativo.
  v_senha:=public.xcmg_colab_senha_gerar_padrao();
  INSERT INTO public.xcmg_usuarios(nome,login,senha_hash,administrador,permissoes,ativo)
  VALUES(v_nome,v_login,extensions.crypt(v_senha,extensions.gen_salt('bf')),false,v_perms,true)
  RETURNING id INTO STRICT v_uid;
  INSERT INTO public.xcmg_colaboradores_acessos(colaborador_id,usuario_id)
  VALUES(NEW.id,v_uid);
  PERFORM public.xcmg_colab_senha_guardar(v_uid,v_senha);
  -- Cadastro, conta, vínculo e cofre são uma única transação.
  RETURN NEW;
END;
$auto$;
REVOKE ALL ON FUNCTION public.xcmg_colab_acessos_gerar(text,bigint[],text[]),public.xcmg_colab_acesso_automatico() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_colab_acessos_gerar(text,bigint[],text[]) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'OK - Usuários 6.13.77: perfil geral e adicionais instalados' AS resultado;
