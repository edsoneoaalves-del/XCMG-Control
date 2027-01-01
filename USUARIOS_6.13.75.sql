-- XCMG CONTROL 6.13.75 — padrão de 10 caracteres para senhas geradas de colaboradores.
-- Requer a versão SQL 6.13.74 instalada. Não redefine credenciais atuais.
BEGIN;

DO $preflight$
BEGIN
  IF to_regprocedure('public.xcmg_colab_acesso_automatico()') IS NULL
     OR to_regprocedure('public.xcmg_colab_acessos_gerar(text,bigint[],text[])') IS NULL
     OR to_regprocedure('public.xcmg_colab_senha_nova(text,bigint)') IS NULL
     OR to_regprocedure('public.xcmg_colab_senha_guardar(bigint,text)') IS NULL
     OR to_regprocedure('extensions.gen_random_bytes(integer)') IS NULL
     OR to_regprocedure('extensions.crypt(text,text)') IS NULL
     OR to_regprocedure('extensions.gen_salt(text)') IS NULL THEN
    RAISE EXCEPTION 'Pré-requisitos ausentes. Execute primeiro USUARIOS_6.13.74.sql.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger
    WHERE tgrelid='public.xcmg_colaboradores'::regclass
      AND tgname='xcmg_colab_acesso_automatico_trg' AND tgenabled IN ('O','A')) THEN
    RAISE EXCEPTION 'Trigger de criação automática ausente/desabilitado. Verifique a versão 6.13.74.';
  END IF;
END;
$preflight$;

-- Gerador privado e compartilhado pelas três rotinas.
-- 3 caracteres fixos + 7 aleatórios independentes. Rejeição dos bytes >=248 evita viés de módulo.
CREATE OR REPLACE FUNCTION public.xcmg_colab_senha_gerar_padrao()
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET search_path = pg_catalog, extensions, pg_temp
AS $senha$
DECLARE
  alfabeto constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  resultado text := 'TD@';
  amostra bytea;
  i integer;
  n integer;
BEGIN
  LOOP
    amostra := extensions.gen_random_bytes(16);
    FOR i IN 0..octet_length(amostra)-1 LOOP
      n := get_byte(amostra,i);
      IF n < 248 THEN
        resultado := resultado || substr(alfabeto,mod(n,62)+1,1);
        IF length(resultado)=10 THEN RETURN resultado; END IF;
      END IF;
    END LOOP;
  END LOOP;
END;
$senha$;
REVOKE ALL ON FUNCTION public.xcmg_colab_senha_gerar_padrao() FROM PUBLIC,anon,authenticated;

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
 v_senha:=public.xcmg_colab_senha_gerar_padrao();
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
  senha:=public.xcmg_colab_senha_gerar_padrao();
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
  v_modelo jsonb;
  v_perms text[];
  v_permitidas constant text[] := ARRAY[
    'escala_ver','escala_exportar_pdf','ferias_ver','epi_solicitar',
    'dashboard_ver','dashboard_efetivo','dashboard_disponiveis','dashboard_ferias',
    'dashboard_falta_mao_obra','dashboard_proximas_ferias','dashboard_disponibilidade',
    'dashboard_distribuicao_local','homem_frota_ver','ativos_ver'
  ];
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

  -- Modelo Turma D: mesma lista segura usada pela geração em lote.
  -- Se não houver modelo utilizável, somente escala, férias e solicitar EPI.
  SELECT u.permissoes INTO v_modelo
  FROM public.xcmg_usuarios u
  WHERE lower(btrim(u.login))='turma.d' AND NOT u.administrador
  ORDER BY u.id LIMIT 1;
  IF jsonb_typeof(v_modelo)='array' THEN
    -- Compatibilidade com o Dashboard legado, igual ao aplicativo, limitada à lista segura.
    IF v_modelo ? 'dashboard_ver' AND NOT (v_modelo ? 'dashboard_permissoes_v1') THEN
      v_modelo:=v_modelo||to_jsonb(ARRAY[
        'dashboard_efetivo','dashboard_disponiveis','dashboard_ferias',
        'dashboard_falta_mao_obra','dashboard_proximas_ferias','dashboard_disponibilidade',
        'dashboard_distribuicao_local'
      ]::text[]);
    END IF;
    SELECT array_agg(DISTINCT p.perm ORDER BY p.perm) INTO v_perms
    FROM jsonb_array_elements_text(v_modelo) AS p(perm)
    WHERE p.perm=ANY(v_permitidas)
      AND (p.perm NOT LIKE 'dashboard_%' OR p.perm='dashboard_ver' OR v_modelo ? 'dashboard_ver');
  END IF;
  IF coalesce(cardinality(v_perms),0)=0 THEN
    v_perms:=ARRAY['escala_ver','ferias_ver','epi_solicitar'];
  END IF;
  v_perms:=v_perms||ARRAY['matriz_permissoes_v2','dashboard_permissoes_v1','colaborador_acesso_individual_v1'];

  -- Mesma criptografia da função oficial xcmg_criar_usuario, confirmada no Supabase.
  -- A função é privada, executada exclusivamente pelo trigger; não cria nem usa token administrativo.
  v_senha:=public.xcmg_colab_senha_gerar_padrao();
  INSERT INTO public.xcmg_usuarios(nome,login,senha_hash,administrador,permissoes,ativo)
  VALUES(v_nome,v_login,extensions.crypt(v_senha,extensions.gen_salt('bf')),false,to_jsonb(v_perms),true)
  RETURNING id INTO STRICT v_uid;
  INSERT INTO public.xcmg_colaboradores_acessos(colaborador_id,usuario_id)
  VALUES(NEW.id,v_uid);
  PERFORM public.xcmg_colab_senha_guardar(v_uid,v_senha);
  -- Cadastro, conta, vínculo e cofre são uma única transação.
  RETURN NEW;
END;
$auto$;

-- Mantém exatamente o acesso administrativo original e as funções internas privadas.
REVOKE ALL ON FUNCTION public.xcmg_colab_senha_nova(text,bigint),
  public.xcmg_colab_acessos_gerar(text,bigint[],text[]),
  public.xcmg_colab_acesso_automatico() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_colab_senha_nova(text,bigint),
  public.xcmg_colab_acessos_gerar(text,bigint[],text[]) TO anon,authenticated;

-- Verifica que o proprietário de cada rotina pode chamar o gerador privado.
DO $priv$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc p
    WHERE p.oid IN ('public.xcmg_colab_senha_nova(text,bigint)'::regprocedure,
      'public.xcmg_colab_acessos_gerar(text,bigint[],text[])'::regprocedure,
      'public.xcmg_colab_acesso_automatico()'::regprocedure)
    AND NOT has_function_privilege(p.proowner,'public.xcmg_colab_senha_gerar_padrao()'::regprocedure,'EXECUTE')
  ) THEN RAISE EXCEPTION 'Proprietário das funções sem acesso ao gerador privado. Migração revertida.'; END IF;
END;
$priv$;

-- Autoteste somente do gerador. Nenhuma senha é exibida nem gravada neste teste.
DO $teste$
DECLARE s text; i integer;
BEGIN
  FOR i IN 1..100 LOOP
    s:=public.xcmg_colab_senha_gerar_padrao();
    IF s IS NULL OR length(s)<>10 OR s !~ '^TD@[A-Za-z0-9]{7}$' THEN
      RAISE EXCEPTION 'Falha no padrão de senha. Migração revertida.';
    END IF;
  END LOOP;
END;
$teste$;

NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'OK - Usuários 6.13.75: padrão TD@ + 7 caracteres instalado' AS resultado;
