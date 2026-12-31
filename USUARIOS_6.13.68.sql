-- XCMG CONTROL 6.13.68 — geração de acessos de colaboradores.
-- Executar integralmente no SQL Editor. Não modifica contas preexistentes.
BEGIN;
DO $preflight$
BEGIN
 IF to_regprocedure('public.xcmg_criar_usuario(text,text,text,text,boolean,jsonb)') IS NULL
 AND to_regprocedure('public.xcmg_criar_usuario(text,text,text,text,boolean,json)') IS NULL
 AND to_regprocedure('public.xcmg_criar_usuario(text,text,text,text,boolean,text[])') IS NULL THEN
  RAISE EXCEPTION 'A assinatura de xcmg_criar_usuario não é compatível; migração interrompida sem alterações.';
 END IF;
END;
$preflight$;
CREATE TABLE IF NOT EXISTS public.xcmg_colaboradores_acessos (
 colaborador_id bigint PRIMARY KEY, -- mantém vínculo bloqueado mesmo se o efetivo for excluído
 usuario_id bigint NOT NULL UNIQUE REFERENCES public.xcmg_usuarios(id) ON DELETE CASCADE,
 criado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.xcmg_colaboradores_acessos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.xcmg_colaboradores_acessos FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.xcmg_colab_acessos_admin(p_token text)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE v bigint;
BEGIN
 SELECT u.id INTO v FROM public.xcmg_sessoes s JOIN public.xcmg_usuarios u ON u.id=s.usuario_id
 WHERE s.token=p_token AND s.expira_em>now() AND u.ativo AND u.administrador LIMIT 1;
 IF v IS NULL THEN RAISE EXCEPTION 'Apenas administradores podem gerar acessos em lote.' USING ERRCODE='42501'; END IF;
 RETURN v;
END;
$fn$;
REVOKE ALL ON FUNCTION public.xcmg_colab_acessos_admin(text) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.xcmg_colab_acessos_listar(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
BEGIN
 PERFORM public.xcmg_colab_acessos_admin(p_token);
 RETURN COALESCE((
 SELECT jsonb_agg(jsonb_build_object('id',c.id::text,'nome',c.nome_completo,'matricula',btrim(coalesce(c.matricula,'')),
 'funcao',coalesce(c.funcao,''),'status',CASE
 WHEN a.usuario_id IS NOT NULL THEN CASE WHEN u.ativo THEN 'Ativo' ELSE 'Bloqueado' END
 WHEN btrim(coalesce(c.matricula,''))='' THEN 'Sem matrícula'
 WHEN EXISTS(SELECT 1 FROM public.xcmg_colaboradores z WHERE z.id<>c.id AND lower(btrim(coalesce(z.matricula,'')))=lower(btrim(c.matricula))) THEN 'Matrícula duplicada'
 WHEN EXISTS(SELECT 1 FROM public.xcmg_usuarios z WHERE lower(btrim(z.login))=lower(btrim(c.matricula))) THEN 'Login já existe'
 ELSE 'Pendente' END) ORDER BY c.nome_completo)
 FROM public.xcmg_colaboradores c
 LEFT JOIN public.xcmg_colaboradores_acessos a ON a.colaborador_id=c.id
 LEFT JOIN public.xcmg_usuarios u ON u.id=a.usuario_id
 WHERE lower(btrim(coalesce(nullif(c.status,''),'Ativo')))='ativo'
 ),'[]'::jsonb);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.xcmg_colab_acessos_gerar(p_token text,p_ids bigint[],p_permissoes text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE
 cid bigint; c public.xcmg_colaboradores%rowtype; novo bigint; senha text; v_login text; saida jsonb:='[]'::jsonb;
 permitidas constant text[]:=ARRAY['escala_ver','escala_exportar_pdf','ferias_ver','epi_solicitar','dashboard_ver','dashboard_efetivo','dashboard_disponiveis','dashboard_ferias','dashboard_falta_mao_obra','dashboard_proximas_ferias','dashboard_disponibilidade','dashboard_distribuicao_local','homem_frota_ver','ativos_ver'];
 perms text[];
BEGIN
 PERFORM public.xcmg_colab_acessos_admin(p_token);
 IF p_ids IS NULL OR cardinality(p_ids) NOT BETWEEN 1 AND 10 THEN RAISE EXCEPTION 'Selecione de 1 a 10 colaboradores por operação.'; END IF;
 IF p_permissoes IS NULL OR cardinality(p_permissoes)=0 OR EXISTS(SELECT 1 FROM unnest(p_permissoes) AS p(perm) WHERE perm IS NULL OR NOT (perm=ANY(permitidas))) THEN
  RAISE EXCEPTION 'Perfil de colaborador inválido.';
 END IF;
 SELECT array_agg(DISTINCT perm ORDER BY perm) INTO perms FROM unnest(p_permissoes) AS p(perm)
 WHERE perm NOT LIKE 'dashboard_%' OR perm='dashboard_ver' OR 'dashboard_ver'=ANY(p_permissoes);
 IF perms IS NULL OR cardinality(perms)=0 THEN RAISE EXCEPTION 'Selecione permissões válidas.'; END IF;
 perms:=perms||ARRAY['matriz_permissoes_v2','dashboard_permissoes_v1','colaborador_acesso_individual_v1'];
 -- Ordem de bloqueio: colaboradores, depois usuários. Evita vínculo com conta preexistente.
 PERFORM 1 FROM public.xcmg_colaboradores WHERE id=ANY(p_ids) ORDER BY id FOR UPDATE;
 LOCK TABLE public.xcmg_usuarios IN SHARE ROW EXCLUSIVE MODE;
 FOREACH cid IN ARRAY p_ids LOOP
  SELECT * INTO c FROM public.xcmg_colaboradores WHERE id=cid;
  v_login:=btrim(coalesce(c.matricula,''));
  IF c.id IS NULL OR lower(btrim(coalesce(nullif(c.status,''),'Ativo')))<>'ativo' OR v_login='' OR length(v_login)>80 OR btrim(coalesce(c.nome_completo,''))='' OR
     EXISTS(SELECT 1 FROM public.xcmg_colaboradores_acessos WHERE colaborador_id=cid) OR
     EXISTS(SELECT 1 FROM public.xcmg_colaboradores z WHERE z.id<>cid AND lower(btrim(coalesce(z.matricula,'')))=lower(v_login)) OR
     EXISTS(SELECT 1 FROM public.xcmg_usuarios u WHERE lower(btrim(u.login))=lower(v_login)) THEN
   saida:=saida||jsonb_build_array(jsonb_build_object('id',cid::text,'status','Ignorado','matricula',v_login)); CONTINUE;
  END IF;
  senha:='Xc!'||substr(replace(gen_random_uuid()::text,'-',''),1,24)||'7';
  -- Reusa a função oficial do aplicativo e sua política de hash de senha.
  IF to_regprocedure('public.xcmg_criar_usuario(text,text,text,text,boolean,jsonb)') IS NOT NULL THEN
   EXECUTE 'SELECT public.xcmg_criar_usuario(p_token=>$1,p_nome=>$2,p_login=>$3,p_senha=>$4,p_administrador=>false,p_permissoes=>$5)' USING p_token,c.nome_completo,v_login,senha,to_jsonb(perms);
  ELSIF to_regprocedure('public.xcmg_criar_usuario(text,text,text,text,boolean,json)') IS NOT NULL THEN
   EXECUTE 'SELECT public.xcmg_criar_usuario(p_token=>$1,p_nome=>$2,p_login=>$3,p_senha=>$4,p_administrador=>false,p_permissoes=>$5)' USING p_token,c.nome_completo,v_login,senha,to_json(perms);
  ELSE
   EXECUTE 'SELECT public.xcmg_criar_usuario(p_token=>$1,p_nome=>$2,p_login=>$3,p_senha=>$4,p_administrador=>false,p_permissoes=>$5)' USING p_token,c.nome_completo,v_login,senha,perms;
  END IF;
  SELECT u.id INTO novo FROM public.xcmg_usuarios u WHERE lower(btrim(u.login))=lower(v_login) AND u.ativo AND NOT u.administrador;
  IF novo IS NULL THEN RAISE EXCEPTION 'A criação do usuário de matrícula % não foi confirmada.',v_login; END IF;
  UPDATE public.xcmg_usuarios SET permissoes=to_jsonb(perms) WHERE id=novo;
  INSERT INTO public.xcmg_colaboradores_acessos(colaborador_id,usuario_id) VALUES(cid,novo);
  saida:=saida||jsonb_build_array(jsonb_build_object('id',cid::text,'status','Criado','nome',c.nome_completo,'matricula',v_login,'senha',senha));
 END LOOP;
 RETURN saida;
END;
$fn$;
REVOKE ALL ON FUNCTION public.xcmg_colab_acessos_listar(text),public.xcmg_colab_acessos_gerar(text,bigint[],text[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_colab_acessos_listar(text),public.xcmg_colab_acessos_gerar(text,bigint[],text[]) TO anon,authenticated;

-- Bloqueia somente contas vinculadas por esta atualização. Não toca nas contas manuais.
CREATE OR REPLACE FUNCTION public.xcmg_colab_acessos_bloquear()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE uid bigint;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF lower(btrim(coalesce(nullif(NEW.status,''),'Ativo')))='ativo'
     AND lower(btrim(coalesce(NEW.matricula,'')))=lower(btrim(coalesce(OLD.matricula,''))) THEN RETURN NEW; END IF;
 END IF;
 SELECT usuario_id INTO uid FROM public.xcmg_colaboradores_acessos WHERE colaborador_id=OLD.id;
 IF uid IS NOT NULL THEN
  UPDATE public.xcmg_usuarios SET ativo=false WHERE id=uid;
  DELETE FROM public.xcmg_sessoes WHERE usuario_id=uid;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public.xcmg_colab_acessos_bloquear() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS xcmg_colab_acessos_bloquear_trg ON public.xcmg_colaboradores;
CREATE TRIGGER xcmg_colab_acessos_bloquear_trg BEFORE UPDATE OF status,matricula OR DELETE ON public.xcmg_colaboradores
FOR EACH ROW EXECUTE FUNCTION public.xcmg_colab_acessos_bloquear();

CREATE OR REPLACE FUNCTION public.xcmg_colab_acessos_guardar()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE c public.xcmg_colaboradores%rowtype;
BEGIN
 SELECT z.* INTO c FROM public.xcmg_colaboradores_acessos a JOIN public.xcmg_colaboradores z ON z.id=a.colaborador_id WHERE a.usuario_id=OLD.id;
 IF NOT EXISTS(SELECT 1 FROM public.xcmg_colaboradores_acessos WHERE usuario_id=OLD.id) THEN RETURN NEW; END IF;
 IF NEW.login IS DISTINCT FROM OLD.login THEN RAISE EXCEPTION 'O login do acesso vinculado é a matrícula. Não altere o login manualmente.'; END IF;
 IF NEW.ativo AND (c.id IS NULL OR lower(btrim(coalesce(nullif(c.status,''),'Ativo')))<>'ativo' OR lower(btrim(coalesce(c.matricula,'')))<>lower(btrim(NEW.login))) THEN
  RAISE EXCEPTION 'O colaborador não está ativo ou sua matrícula foi alterada.';
 END IF;
 -- Mantém o marcador de acesso individual mesmo após ajuste de permissões pelo editor.
 IF jsonb_typeof(to_jsonb(NEW.permissoes)) IS DISTINCT FROM 'array' THEN
  NEW.permissoes:=jsonb_build_array('colaborador_acesso_individual_v1');
 ELSIF NOT (to_jsonb(NEW.permissoes) ? 'colaborador_acesso_individual_v1') THEN
  NEW.permissoes:=to_jsonb(NEW.permissoes)||jsonb_build_array('colaborador_acesso_individual_v1');
 END IF;
 RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public.xcmg_colab_acessos_guardar() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS xcmg_colab_acessos_guardar_trg ON public.xcmg_usuarios;
CREATE TRIGGER xcmg_colab_acessos_guardar_trg BEFORE UPDATE OF ativo,login,permissoes ON public.xcmg_usuarios
FOR EACH ROW EXECUTE FUNCTION public.xcmg_colab_acessos_guardar();
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'OK - Usuários 6.13.68' AS resultado;
