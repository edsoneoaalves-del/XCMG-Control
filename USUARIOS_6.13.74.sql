-- XCMG CONTROL 6.13.74 — criação automática de usuários pelo Efetivo Geral.
-- Base: funções xcmg_criar_usuario e xcmg_login fornecidas pelo administrador (01/01/2027).
-- Executar integralmente no SQL Editor do mesmo projeto. Não recria contas existentes.
BEGIN;

DO $preflight$
BEGIN
  IF to_regclass('public.xcmg_colaboradores') IS NULL
     OR to_regclass('public.xcmg_usuarios') IS NULL
     OR to_regclass('public.xcmg_colaboradores_acessos') IS NULL
     OR to_regclass('public.xcmg_colab_senhas_iniciais') IS NULL
     OR to_regclass('public.xcmg_colab_senha_chave') IS NULL
     OR to_regprocedure('public.xcmg_colab_senha_guardar(bigint,text)') IS NULL THEN
    RAISE EXCEPTION 'Pré-requisito ausente: execute as migrações USUARIOS_6.13.68 e 6.13.70 antes desta.';
  END IF;
  IF to_regprocedure('public.xcmg_criar_usuario(text,text,text,text,boolean,jsonb)') IS NULL
     OR to_regprocedure('extensions.crypt(text,text)') IS NULL
     OR to_regprocedure('extensions.gen_salt(text)') IS NULL
     OR to_regprocedure('extensions.gen_random_bytes(integer)') IS NULL THEN
    RAISE EXCEPTION 'Funções oficiais de criação/criptografia incompatíveis. Nenhuma alteração realizada.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute
    WHERE attrelid='public.xcmg_usuarios'::regclass AND attname='senha_hash'
      AND atttypid IN ('text'::regtype,'character varying'::regtype)
      AND attnum>0 AND NOT attisdropped
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute
    WHERE attrelid='public.xcmg_usuarios'::regclass AND attname='permissoes'
      AND atttypid='jsonb'::regtype AND attnum>0 AND NOT attisdropped
  ) THEN
    RAISE EXCEPTION 'Estrutura de usuários incompatível. Nenhuma alteração realizada.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.xcmg_colab_senha_chave WHERE id=1) THEN
    RAISE EXCEPTION 'Chave do cofre de senhas não encontrada. Verifique a migração 6.13.70.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger
     WHERE tgrelid='public.xcmg_colaboradores'::regclass
       AND tgname='xcmg_colab_acessos_bloquear_trg' AND tgenabled IN ('O','A'))
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger
     WHERE tgrelid='public.xcmg_usuarios'::regclass
       AND tgname='xcmg_colab_acessos_guardar_trg' AND tgenabled IN ('O','A'))
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger
     WHERE tgrelid='public.xcmg_usuarios'::regclass
       AND tgname='xcmg_colab_senha_invalidar_trg' AND tgenabled IN ('O','A')) THEN
    RAISE EXCEPTION 'Proteções dos acessos individuais ausentes/desabilitadas. Verifique as migrações anteriores.';
  END IF;
END;
$preflight$;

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
  v_senha:='Xc!'||encode(extensions.gen_random_bytes(18),'hex')||'7';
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
REVOKE ALL ON FUNCTION public.xcmg_colab_acesso_automatico() FROM PUBLIC,anon,authenticated;

DROP TRIGGER IF EXISTS xcmg_colab_acesso_automatico_trg ON public.xcmg_colaboradores;
CREATE TRIGGER xcmg_colab_acesso_automatico_trg
AFTER INSERT OR UPDATE OF status,matricula,nome_completo ON public.xcmg_colaboradores
FOR EACH ROW EXECUTE FUNCTION public.xcmg_colab_acesso_automatico();

NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'OK - Usuários 6.13.74: criação automática instalada' AS resultado;
