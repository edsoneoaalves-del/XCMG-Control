-- XCMG CONTROL 6.13.70 — senhas iniciais recuperáveis apenas por administrador.
-- Requer a migração USUARIOS_6.13.68.sql. Não altera senhas existentes automaticamente.
BEGIN;
DO $check$
BEGIN
 IF to_regclass('public.xcmg_colaboradores_acessos') IS NULL OR to_regprocedure('public.xcmg_colab_acessos_admin(text)') IS NULL THEN
  RAISE EXCEPTION 'Execute primeiro USUARIOS_6.13.68.sql.';
 END IF;
 IF to_regprocedure('public.xcmg_redefinir_senha_usuario(text,bigint,text)') IS NULL AND to_regprocedure('public.xcmg_redefinir_senha_usuario(text,integer,text)') IS NULL THEN
  RAISE EXCEPTION 'Assinatura da função de redefinição não identificada. Migração interrompida.';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid='public.xcmg_usuarios'::regclass AND attnum>0 AND NOT attisdropped AND attname ~* '(senha|password|passwd|credencial|credential|hash)') THEN
  RAISE EXCEPTION 'Coluna de senha não identificada: envie a estrutura da tabela xcmg_usuarios.';
 END IF;
END;
$check$;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS public.xcmg_colab_senha_chave (
 id integer PRIMARY KEY CHECK(id=1), segredo text NOT NULL
);
ALTER TABLE public.xcmg_colab_senha_chave ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.xcmg_colab_senha_chave FROM PUBLIC,anon,authenticated;
INSERT INTO public.xcmg_colab_senha_chave(id,segredo)
VALUES(1,gen_random_uuid()::text||gen_random_uuid()::text) ON CONFLICT(id) DO NOTHING;
CREATE TABLE IF NOT EXISTS public.xcmg_colab_senhas_iniciais (
 usuario_id bigint PRIMARY KEY REFERENCES public.xcmg_colaboradores_acessos(usuario_id) ON DELETE CASCADE,
 cifra bytea NOT NULL, criado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.xcmg_colab_senhas_iniciais ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.xcmg_colab_senhas_iniciais FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.xcmg_colab_senha_guardar(p_uid bigint,p_senha text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE chave text; ns text; cifra bytea;
BEGIN
 SELECT segredo INTO STRICT chave FROM public.xcmg_colab_senha_chave WHERE id=1;
 SELECT n.nspname INTO STRICT ns FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE e.extname='pgcrypto';
 EXECUTE format('SELECT %I.pgp_sym_encrypt($1,$2)',ns) INTO cifra USING p_senha,chave;
 INSERT INTO public.xcmg_colab_senhas_iniciais(usuario_id,cifra) VALUES(p_uid,cifra)
 ON CONFLICT(usuario_id) DO UPDATE SET cifra=excluded.cifra,criado_em=now();
END;
$fn$;
REVOKE ALL ON FUNCTION public.xcmg_colab_senha_guardar(bigint,text) FROM PUBLIC,anon,authenticated;

-- Invalida a senha inicial recuperável quando a credencial ou o status do usuário mudar.
CREATE OR REPLACE FUNCTION public.xcmg_colab_senha_invalidar()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
BEGIN
 IF NOT NEW.ativo OR NEW.administrador OR EXISTS(
  SELECT 1 FROM jsonb_each(to_jsonb(NEW)) n WHERE n.key ~* '(senha|password|passwd|credencial|credential|hash)' AND n.value IS DISTINCT FROM (to_jsonb(OLD)->n.key)
 ) THEN DELETE FROM public.xcmg_colab_senhas_iniciais WHERE usuario_id=NEW.id; END IF;
 RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public.xcmg_colab_senha_invalidar() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS xcmg_colab_senha_invalidar_trg ON public.xcmg_usuarios;
CREATE TRIGGER xcmg_colab_senha_invalidar_trg AFTER UPDATE ON public.xcmg_usuarios FOR EACH ROW EXECUTE FUNCTION public.xcmg_colab_senha_invalidar();

CREATE OR REPLACE FUNCTION public.xcmg_colab_senhas_listar(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
BEGIN
 PERFORM public.xcmg_colab_acessos_admin(p_token);
 RETURN COALESCE((SELECT jsonb_agg(jsonb_build_object('id',u.id::text,'nome',c.nome_completo,'matricula',u.login,'disponivel',s.usuario_id IS NOT NULL) ORDER BY c.nome_completo)
 FROM public.xcmg_colaboradores_acessos a JOIN public.xcmg_usuarios u ON u.id=a.usuario_id JOIN public.xcmg_colaboradores c ON c.id=a.colaborador_id
 LEFT JOIN public.xcmg_colab_senhas_iniciais s ON s.usuario_id=u.id
 WHERE u.ativo AND NOT u.administrador AND lower(btrim(coalesce(nullif(c.status,''),'Ativo')))='ativo'
 AND lower(btrim(coalesce(c.matricula,'')))=lower(btrim(u.login))), '[]'::jsonb);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.xcmg_colab_senha_revelar(p_token text,p_uid bigint)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE chave text; ns text; v_cifra bytea; v_senha text;
BEGIN
 PERFORM public.xcmg_colab_acessos_admin(p_token);
 SELECT s.cifra INTO v_cifra FROM public.xcmg_colab_senhas_iniciais s JOIN public.xcmg_colaboradores_acessos a ON a.usuario_id=s.usuario_id JOIN public.xcmg_usuarios u ON u.id=a.usuario_id JOIN public.xcmg_colaboradores c ON c.id=a.colaborador_id
 WHERE u.id=p_uid AND u.ativo AND NOT u.administrador AND lower(btrim(coalesce(nullif(c.status,''),'Ativo')))='ativo' AND lower(btrim(coalesce(c.matricula,'')))=lower(btrim(u.login));
 IF v_cifra IS NULL THEN RAISE EXCEPTION 'Senha inicial indisponível. Gere uma nova senha.'; END IF;
 SELECT segredo INTO STRICT chave FROM public.xcmg_colab_senha_chave WHERE id=1;
 SELECT n.nspname INTO STRICT ns FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE e.extname='pgcrypto';
 EXECUTE format('SELECT %I.pgp_sym_decrypt($1,$2)',ns) INTO v_senha USING v_cifra,chave;
 RETURN v_senha;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.xcmg_colab_senha_nova(p_token text,p_uid bigint)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE v_senha text; cid bigint;
BEGIN
 PERFORM public.xcmg_colab_acessos_admin(p_token);
 SELECT colaborador_id INTO cid FROM public.xcmg_colaboradores_acessos WHERE usuario_id=p_uid;
 IF cid IS NULL THEN RAISE EXCEPTION 'Acesso não vinculado.'; END IF;
 PERFORM 1 FROM public.xcmg_colaboradores WHERE id=cid FOR UPDATE;
 PERFORM 1 FROM public.xcmg_usuarios u JOIN public.xcmg_colaboradores c ON c.id=cid JOIN public.xcmg_colaboradores_acessos a ON a.usuario_id=u.id AND a.colaborador_id=c.id
 WHERE u.id=p_uid AND u.ativo AND NOT u.administrador AND lower(btrim(coalesce(nullif(c.status,''),'Ativo')))='ativo' AND lower(btrim(coalesce(c.matricula,'')))=lower(btrim(u.login)) FOR UPDATE OF u;
 IF NOT FOUND THEN RAISE EXCEPTION 'Acesso inativo ou inválido.'; END IF;
 v_senha:='Xc!'||substr(replace(gen_random_uuid()::text,'-',''),1,24)||'7';
 IF to_regprocedure('public.xcmg_redefinir_senha_usuario(text,bigint,text)') IS NOT NULL THEN
  EXECUTE 'SELECT public.xcmg_redefinir_senha_usuario(p_token=>$1,p_id=>$2,p_nova_senha=>$3)' USING p_token,p_uid,v_senha;
 ELSE
  EXECUTE 'SELECT public.xcmg_redefinir_senha_usuario(p_token=>$1,p_id=>$2,p_nova_senha=>$3)' USING p_token,p_uid::integer,v_senha;
 END IF;
 DELETE FROM public.xcmg_sessoes WHERE usuario_id=p_uid;
 PERFORM public.xcmg_colab_senha_guardar(p_uid,v_senha);
 RETURN v_senha;
END;
$fn$;
REVOKE ALL ON FUNCTION public.xcmg_colab_senhas_listar(text),public.xcmg_colab_senha_revelar(text,bigint),public.xcmg_colab_senha_nova(text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_colab_senhas_listar(text),public.xcmg_colab_senha_revelar(text,bigint),public.xcmg_colab_senha_nova(text,bigint) TO anon,authenticated;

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
  PERFORM public.xcmg_colab_senha_guardar(novo,senha);
  saida:=saida||jsonb_build_array(jsonb_build_object('id',cid::text,'status','Criado','nome',c.nome_completo,'matricula',v_login,'senha',senha));
 END LOOP;
 RETURN saida;
END;
$fn$;
REVOKE ALL ON FUNCTION public.xcmg_colab_acessos_gerar(text,bigint[],text[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_colab_acessos_gerar(text,bigint[],text[]) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'OK - Usuários 6.13.70' AS resultado;
