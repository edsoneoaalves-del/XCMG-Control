-- XCMG CONTROL 6.13.78 — geração em lote APENAS de senhas iniciais pendentes.
-- Instala uma ação administrativa; não redefine nenhuma senha ao executar a migração.
BEGIN;
DO $check$
BEGIN
 IF to_regclass('public.xcmg_colab_senhas_iniciais') IS NULL
 OR to_regprocedure('public.xcmg_colab_acessos_admin(text)') IS NULL
 OR to_regprocedure('public.xcmg_colab_senha_nova(text,bigint)') IS NULL
 OR to_regprocedure('public.xcmg_colab_senhas_listar(text)') IS NULL
 OR to_regprocedure('public.xcmg_colab_senha_gerar_padrao()') IS NULL
 OR to_regprocedure('public.xcmg_colab_perfil_ler(text,bigint)') IS NULL
 OR NOT EXISTS(SELECT 1 FROM pg_catalog.pg_attribute
   WHERE attrelid='public.xcmg_colaboradores_acessos'::regclass
     AND attname='bloqueio_manual' AND NOT attisdropped)
 THEN RAISE EXCEPTION 'Pré-requisitos ausentes. Instale as migrações até USUARIOS_6.13.77.sql.'; END IF;
END;
$check$;

CREATE OR REPLACE FUNCTION public.xcmg_colab_senhas_pendentes_gerar(p_token text,p_ids bigint[])
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $lote$
DECLARE v_ids bigint[]; v_uid bigint; v_geradas integer:=0; v_ignoradas integer:=0;
BEGIN
 PERFORM public.xcmg_colab_acessos_admin(p_token);
 IF p_ids IS NULL OR cardinality(p_ids) NOT BETWEEN 1 AND 10
    OR EXISTS(SELECT 1 FROM unnest(p_ids) AS q(uid) WHERE uid IS NULL) THEN
   RAISE EXCEPTION 'Selecione de 1 a 10 acessos pendentes por operação.';
 END IF;
 SELECT array_agg(DISTINCT uid ORDER BY uid) INTO v_ids FROM unnest(p_ids) AS q(uid);
 -- Bloqueia os cadastros antes dos usuários, na mesma ordem das rotinas existentes.
 PERFORM c.id FROM public.xcmg_colaboradores c
 JOIN public.xcmg_colaboradores_acessos a ON a.colaborador_id=c.id
 WHERE a.usuario_id=ANY(v_ids) ORDER BY c.id FOR UPDATE OF c;
 -- Reserva o lock necessário aos UPDATEs antes de bloquear as linhas de usuários.
 LOCK TABLE public.xcmg_usuarios IN ROW EXCLUSIVE MODE;
 PERFORM u.id FROM public.xcmg_usuarios u
 JOIN public.xcmg_colaboradores_acessos a ON a.usuario_id=u.id
 WHERE u.id=ANY(v_ids) ORDER BY u.id FOR UPDATE OF u;

 FOREACH v_uid IN ARRAY v_ids LOOP
   -- Revalida depois dos locks: jamais sobrescreve uma senha que passou a
   -- estar disponível enquanto o administrador consultava/confirmava a lista.
   IF EXISTS (
      SELECT 1 FROM public.xcmg_colaboradores_acessos a
      JOIN public.xcmg_usuarios u ON u.id=a.usuario_id
      JOIN public.xcmg_colaboradores c ON c.id=a.colaborador_id
      WHERE a.usuario_id=v_uid AND u.ativo AND NOT u.administrador
        AND NOT a.bloqueio_manual
        AND lower(btrim(coalesce(nullif(c.status,''),'Ativo')))='ativo'
        AND btrim(coalesce(c.matricula,''))<>''
        AND lower(btrim(coalesce(c.matricula,'')))=lower(btrim(u.login))
        AND NOT EXISTS(SELECT 1 FROM public.xcmg_colab_senhas_iniciais s WHERE s.usuario_id=v_uid)
   ) THEN
      -- Usa o gerador TD@, o hash oficial, a revogação de sessões e o cofre existentes.
      -- A senha retornada pela função individual é descartada; não sai desta RPC.
      PERFORM public.xcmg_colab_senha_nova(p_token,v_uid);
      v_geradas:=v_geradas+1;
   ELSE
      v_ignoradas:=v_ignoradas+1;
   END IF;
 END LOOP;
 RETURN jsonb_build_object('geradas',v_geradas,'ignoradas',v_ignoradas);
END;
$lote$;

REVOKE ALL ON FUNCTION public.xcmg_colab_senhas_pendentes_gerar(text,bigint[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_colab_senhas_pendentes_gerar(text,bigint[]) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'OK - Usuários 6.13.78: geração de senhas pendentes disponível' AS resultado;
