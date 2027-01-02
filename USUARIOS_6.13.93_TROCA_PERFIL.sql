-- XCMG CONNECT 6.13.93 - Alterar perfil de acesso sem recriar conta.
-- Requer as migrações de usuários até 6.13.78, EPI 6.13.81 e Monitor 6.13.92.
BEGIN;
DO $preflight$
BEGIN
 IF to_regprocedure('public.xcmg_colab_perms_compor(jsonb,jsonb)') IS NULL
 OR to_regprocedure('public.xcmg_colab_acessos_admin(text)') IS NULL
 OR to_regprocedure('public.xcmg_monitor_elegivel(bigint)') IS NULL
 OR to_regprocedure('public.xcmg_epi_vinculo(bigint)') IS NULL THEN
  RAISE EXCEPTION 'Instale primeiro as migrações anteriores, inclusive MONITOR_ACESSOS_6.13.92.sql.';
 END IF;
END;
$preflight$;
LOCK TABLE public.xcmg_colaboradores IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE public.xcmg_usuarios IN SHARE ROW EXCLUSIVE MODE;
ALTER TABLE public.xcmg_colaboradores_acessos ADD COLUMN IF NOT EXISTS perfil_lideranca boolean NOT NULL DEFAULT false;

-- Perfil vinculado de liderança é independente do perfil geral.
-- A matrícula e o marcador individual permanecem, inclusive para EPI e status.
CREATE OR REPLACE FUNCTION public.xcmg_lider_perms_permitidas()
RETURNS text[] LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog,public,pg_temp AS $fn$
 SELECT ARRAY(SELECT p FROM unnest(public.xcmg_colab_perms_permitidas(false)) q(p)
 WHERE p NOT IN ('usuarios_gerenciar','backup_gerenciar','configuracoes_alterar'));
$fn$;
CREATE OR REPLACE FUNCTION public.xcmg_lider_perms_compor(p_escolhidas jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog,pg_temp AS $fn$
 SELECT coalesce(jsonb_agg(DISTINCT p ORDER BY p),'[]'::jsonb)
 FROM jsonb_array_elements_text(coalesce(p_escolhidas,'[]'::jsonb)||
 '["matriz_permissoes_v2","dashboard_permissoes_v1","colaborador_acesso_individual_v1","lideranca_vinculada_v1","epi_solicitar"]'::jsonb) q(p);
$fn$;
REVOKE ALL ON FUNCTION public.xcmg_lider_perms_permitidas(),public.xcmg_lider_perms_compor(jsonb) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.xcmg_colab_perms_proteger()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $protect$
DECLARE v_extra jsonb; v_esperada jsonb; v_base jsonb; v_lider boolean;
BEGIN
 SELECT a.permissoes_adicionais,a.perfil_lideranca INTO v_extra,v_lider FROM public.xcmg_colaboradores_acessos a WHERE a.usuario_id=OLD.id;
 IF NOT FOUND THEN RETURN NEW; END IF;
 IF v_lider THEN
  IF NEW.administrador AND NOT OLD.administrador THEN RAISE EXCEPTION 'Perfil de liderança vinculado não pode ser promovido por este editor.'; END IF;
  v_esperada:=public.xcmg_lider_perms_compor(v_extra);
  IF NOT (NEW.permissoes @> v_esperada AND v_esperada @> NEW.permissoes) THEN RAISE EXCEPTION 'Use o editor de perfil de liderança vinculado.'; END IF;
  NEW.permissoes:=v_esperada; RETURN NEW;
 END IF;
 IF NEW.administrador THEN RETURN NEW; END IF;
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
CREATE OR REPLACE FUNCTION public.xcmg_colab_perfil_ler(p_token text,p_uid bigint DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $read$
DECLARE v_row public.xcmg_colab_perfil_geral%rowtype; v_extra jsonb:='[]'::jsonb; v_total bigint;
BEGIN
 PERFORM public.xcmg_colab_acessos_admin(p_token);
 SELECT * INTO STRICT v_row FROM public.xcmg_colab_perfil_geral WHERE id=1;
 SELECT count(*) INTO v_total FROM public.xcmg_colaboradores_acessos a JOIN public.xcmg_usuarios u ON u.id=a.usuario_id WHERE NOT u.administrador AND NOT a.perfil_lideranca;
 IF p_uid IS NOT NULL THEN
  SELECT a.permissoes_adicionais INTO v_extra FROM public.xcmg_colaboradores_acessos a JOIN public.xcmg_usuarios u ON u.id=a.usuario_id WHERE a.usuario_id=p_uid AND NOT u.administrador AND NOT a.perfil_lideranca;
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
  WHERE u.id=a.usuario_id AND NOT u.administrador AND NOT a.perfil_lideranca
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
 SELECT a.permissoes_adicionais INTO v_ant FROM public.xcmg_colaboradores_acessos a JOIN public.xcmg_usuarios u ON u.id=a.usuario_id WHERE a.usuario_id=p_uid AND NOT u.administrador AND NOT a.perfil_lideranca FOR UPDATE OF a;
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
CREATE OR REPLACE FUNCTION public.xcmg_monitor_elegivel(p_uid bigint)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
 SELECT EXISTS(SELECT 1 FROM public.xcmg_usuarios u WHERE u.id=p_uid AND u.ativo AND NOT u.administrador
 AND coalesce(u.permissoes ? 'dashboard_ver',false)
 AND ((NOT coalesce(u.permissoes ? 'colaborador_acesso_individual_v1',false)
 AND NOT EXISTS(SELECT 1 FROM public.xcmg_colaboradores_acessos a WHERE a.usuario_id=u.id))
 OR EXISTS(SELECT 1 FROM public.xcmg_colaboradores_acessos a WHERE a.usuario_id=u.id AND a.perfil_lideranca)));
$fn$;

-- Consulta administrativa do estado e de vínculos possíveis (sem revelar senha).
CREATE OR REPLACE FUNCTION public.xcmg_perfil_troca_ler(p_token text,p_uid bigint)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE u public.xcmg_usuarios%rowtype; a public.xcmg_colaboradores_acessos%rowtype; v_tipo text; v_candidatos jsonb:='[]'::jsonb;
BEGIN
 PERFORM public.xcmg_colab_acessos_admin(p_token);
 SELECT * INTO u FROM public.xcmg_usuarios WHERE id=p_uid;
 IF NOT FOUND OR u.administrador THEN RAISE EXCEPTION 'Conta não encontrada ou administrativa protegida.' USING ERRCODE='42501'; END IF;
 SELECT * INTO a FROM public.xcmg_colaboradores_acessos WHERE usuario_id=p_uid;
 v_tipo:=CASE WHEN a.usuario_id IS NULL THEN 'manual' WHEN a.perfil_lideranca THEN 'lideranca' ELSE 'colaborador' END;
 IF v_tipo='manual' THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',c.id::text,'nome',c.nome_completo,'matricula',btrim(c.matricula)) ORDER BY c.nome_completo),'[]'::jsonb)
  INTO v_candidatos FROM public.xcmg_colaboradores c
  WHERE lower(btrim(coalesce(nullif(c.status,''),'Ativo')))='ativo'
  AND btrim(coalesce(c.matricula,''))<>'' AND length(btrim(c.matricula))<=80
  AND NOT EXISTS(SELECT 1 FROM public.xcmg_colaboradores_acessos x WHERE x.colaborador_id=c.id)
  AND NOT EXISTS(SELECT 1 FROM public.xcmg_colaboradores z WHERE z.id<>c.id AND lower(btrim(coalesce(z.matricula,'')))=lower(btrim(c.matricula)))
  AND NOT EXISTS(SELECT 1 FROM public.xcmg_usuarios z WHERE z.id<>p_uid AND lower(btrim(z.login))=lower(btrim(c.matricula)));
 END IF;
 RETURN jsonb_build_object('tipo',v_tipo,'nome',u.nome,'login',u.login,'permissoes',u.permissoes,'permitidas',to_jsonb(public.xcmg_lider_perms_permitidas()),'candidatos',v_candidatos);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.xcmg_perfil_troca_salvar(p_token text,p_uid bigint,p_destino text,p_esperado text,p_anteriores jsonb,p_permissoes text[],p_cid bigint DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE u public.xcmg_usuarios%rowtype; a public.xcmg_colaboradores_acessos%rowtype; c public.xcmg_colaboradores%rowtype;
 v_tipo text; v_perms jsonb; v_login text; v_admin bigint;
BEGIN
 PERFORM public.xcmg_colab_acessos_admin(p_token);
 -- Mesma ordem de bloqueios da criação automática.
 LOCK TABLE public.xcmg_colaboradores IN SHARE ROW EXCLUSIVE MODE;
 LOCK TABLE public.xcmg_usuarios IN SHARE ROW EXCLUSIVE MODE;
 v_admin:=public.xcmg_colab_acessos_admin(p_token);
 SELECT * INTO u FROM public.xcmg_usuarios WHERE id=p_uid FOR UPDATE;
 IF NOT FOUND OR u.administrador OR u.id=v_admin THEN RAISE EXCEPTION 'Conta administrativa protegida.' USING ERRCODE='42501'; END IF;
 SELECT * INTO a FROM public.xcmg_colaboradores_acessos WHERE usuario_id=p_uid FOR UPDATE;
 v_tipo:=CASE WHEN a.usuario_id IS NULL THEN 'manual' WHEN a.perfil_lideranca THEN 'lideranca' ELSE 'colaborador' END;
 IF v_tipo IS DISTINCT FROM p_esperado OR u.permissoes IS DISTINCT FROM p_anteriores THEN
  RAISE EXCEPTION 'Perfil alterado. Reabra e revise.';
 END IF;
 IF p_destino='lideranca' AND v_tipo IN ('colaborador','lideranca') THEN
  IF p_permissoes IS NULL OR EXISTS(SELECT 1 FROM unnest(p_permissoes) q(p) WHERE p IS NULL OR NOT(p=ANY(public.xcmg_lider_perms_permitidas()))) THEN
   RAISE EXCEPTION 'Permissão não autorizada para liderança vinculada.';
  END IF;
  SELECT coalesce(jsonb_agg(DISTINCT p ORDER BY p),'[]'::jsonb) INTO v_perms FROM unnest(p_permissoes) q(p);
  UPDATE public.xcmg_colaboradores_acessos SET perfil_lideranca=true,permissoes_adicionais=v_perms WHERE usuario_id=p_uid;
  UPDATE public.xcmg_usuarios SET permissoes=public.xcmg_lider_perms_compor(v_perms),updated_at=now() WHERE id=p_uid;
 ELSIF p_destino='colaborador' AND v_tipo IN ('manual','lideranca') THEN
  IF v_tipo='manual' THEN
   IF p_cid IS NULL THEN RAISE EXCEPTION 'Selecione o cadastro no Efetivo Geral.'; END IF;
   SELECT * INTO c FROM public.xcmg_colaboradores WHERE id=p_cid FOR UPDATE;
   IF NOT FOUND OR lower(btrim(coalesce(nullif(c.status,''),'Ativo')))<>'ativo'
    OR btrim(coalesce(c.matricula,''))='' OR length(btrim(c.matricula))>80 THEN RAISE EXCEPTION 'Cadastro não elegível.'; END IF;
   v_login:=lower(btrim(c.matricula));
   IF EXISTS(SELECT 1 FROM public.xcmg_colaboradores_acessos WHERE colaborador_id=c.id)
    OR EXISTS(SELECT 1 FROM public.xcmg_usuarios WHERE id<>p_uid AND lower(btrim(login))=v_login)
    OR EXISTS(SELECT 1 FROM public.xcmg_colaboradores WHERE id<>c.id AND lower(btrim(coalesce(matricula,'')))=v_login) THEN
    RAISE EXCEPTION 'Matrícula já vinculada ou duplicada. Nenhuma conta foi alterada.';
   END IF;
   -- Login deve ser a matrícula. Alterar antes de criar o vínculo; nunca alterar hash ou senha.
   UPDATE public.xcmg_usuarios SET login=v_login WHERE id=p_uid;
   INSERT INTO public.xcmg_colaboradores_acessos(colaborador_id,usuario_id,bloqueio_manual,permissoes_adicionais,perfil_lideranca)
   VALUES(c.id,p_uid,NOT u.ativo,'[]'::jsonb,false);
  ELSE
   UPDATE public.xcmg_colaboradores_acessos SET perfil_lideranca=false,permissoes_adicionais='[]'::jsonb WHERE usuario_id=p_uid;
  END IF;
  UPDATE public.xcmg_usuarios SET permissoes=public.xcmg_colab_perms_compor(public.xcmg_colab_base(),'[]'::jsonb),updated_at=now() WHERE id=p_uid;
  DELETE FROM public.xcmg_monitor_lideres WHERE usuario_id=p_uid;
 ELSE RAISE EXCEPTION 'Alteração de perfil inválida.';
 END IF;
 DELETE FROM public.xcmg_sessoes WHERE usuario_id=p_uid;
 RETURN jsonb_build_object('id',p_uid::text,'tipo',p_destino,'login',coalesce(v_login,u.login));
END;
$fn$;
REVOKE ALL ON FUNCTION public.xcmg_perfil_troca_ler(text,bigint),public.xcmg_perfil_troca_salvar(text,bigint,text,text,jsonb,text[],bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_perfil_troca_ler(text,bigint),public.xcmg_perfil_troca_salvar(text,bigint,text,text,jsonb,text[],bigint) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
