-- XCMG CONTROL 6.13.76 — status de acesso sincronizado com Efetivo Geral.
-- Requer as migrações 6.13.68 a 6.13.75 já instaladas. Não redefine senhas.
BEGIN;

DO $preflight$
BEGIN
 IF to_regclass('public.xcmg_colaboradores_acessos') IS NULL
    OR to_regprocedure('public.xcmg_colab_acessos_bloquear()') IS NULL
    OR to_regprocedure('public.xcmg_colab_acessos_guardar()') IS NULL
    OR to_regprocedure('public.xcmg_colab_acesso_automatico()') IS NULL
    OR to_regprocedure('public.xcmg_colab_senha_gerar_padrao()') IS NULL THEN
  RAISE EXCEPTION 'Pré-requisitos ausentes. Instale as versões anteriores, até 6.13.75.';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger
    WHERE tgrelid='public.xcmg_colaboradores'::regclass
      AND tgname='xcmg_colab_acesso_automatico_trg' AND tgenabled IN ('O','A'))
    OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger
    WHERE tgrelid='public.xcmg_usuarios'::regclass
      AND tgname='xcmg_colab_acessos_guardar_trg' AND tgenabled IN ('O','A'))
    OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger
    WHERE tgrelid='public.xcmg_usuarios'::regclass
      AND tgname='xcmg_colab_senha_invalidar_trg' AND tgenabled IN ('O','A')) THEN
  RAISE EXCEPTION 'Proteções de acesso individual ausentes/desabilitadas. Verifique as migrações anteriores.';
 END IF;
END;
$preflight$;

-- Serializa a pequena migração com escritas de efetivo/usuários.
LOCK TABLE public.xcmg_colaboradores IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE public.xcmg_usuarios IN SHARE ROW EXCLUSIVE MODE;

DO $coluna$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_attribute
   WHERE attrelid='public.xcmg_colaboradores_acessos'::regclass
     AND attname='bloqueio_manual' AND attnum>0 AND NOT attisdropped) THEN
  ALTER TABLE public.xcmg_colaboradores_acessos
    ADD COLUMN bloqueio_manual boolean NOT NULL DEFAULT false;
  -- A versão anterior não registrava o motivo do bloqueio. Preservar
  -- todas as contas vinculadas já bloqueadas como exceções de segurança até
  -- a revisão/liberação individual; não presumir que eram bloqueios automáticos.
  UPDATE public.xcmg_colaboradores_acessos a SET bloqueio_manual=true
    FROM public.xcmg_usuarios u
    WHERE u.id=a.usuario_id AND NOT u.ativo;
 END IF;
END;
$coluna$;
ALTER TABLE public.xcmg_colaboradores_acessos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.xcmg_colaboradores_acessos FROM PUBLIC,anon,authenticated;

-- Mantém o marcador de acesso individual, impede ativação indevida e
-- distingue uma suspensão de segurança de uma inativação pelo efetivo.
CREATE OR REPLACE FUNCTION public.xcmg_colab_acessos_guardar()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $guard$
DECLARE
 c public.xcmg_colaboradores%rowtype;
 v_cid bigint;
 v_elegivel boolean;
BEGIN
 SELECT a.colaborador_id INTO v_cid
 FROM public.xcmg_colaboradores_acessos a WHERE a.usuario_id=OLD.id;
 IF v_cid IS NULL THEN RETURN NEW; END IF;

 SELECT z.* INTO c FROM public.xcmg_colaboradores z WHERE z.id=v_cid;
 IF NEW.login IS DISTINCT FROM OLD.login THEN
  RAISE EXCEPTION 'O login do acesso vinculado é a matrícula. Não altere o login manualmente.';
 END IF;
 v_elegivel:=coalesce(c.id IS NOT NULL
  AND lower(btrim(coalesce(nullif(c.status,''),'Ativo')))='ativo'
  AND lower(btrim(coalesce(c.matricula,'')))=lower(btrim(NEW.login))
  AND btrim(coalesce(c.matricula,''))<>'',false);
 IF NEW.ativo AND NOT v_elegivel THEN
  RAISE EXCEPTION 'O colaborador não está ativo no Efetivo Geral ou sua matrícula foi alterada.';
 END IF;

 -- A sincronização ocorre AFTER a mudança de efetivo. Logo, um bloqueio
 -- de colaborador ainda elegível é manual; um bloqueio de cadastro
 -- inelegível é automático e NÃO apaga eventual exceção de segurança.
 IF NEW.ativo IS DISTINCT FROM OLD.ativo THEN
  IF NEW.ativo THEN
   UPDATE public.xcmg_colaboradores_acessos SET bloqueio_manual=false WHERE usuario_id=OLD.id;
  ELSIF v_elegivel THEN
   UPDATE public.xcmg_colaboradores_acessos SET bloqueio_manual=true WHERE usuario_id=OLD.id;
  END IF;
  IF NOT NEW.ativo THEN
   DELETE FROM public.xcmg_sessoes WHERE usuario_id=OLD.id;
  END IF;
 END IF;

 IF jsonb_typeof(to_jsonb(NEW.permissoes)) IS DISTINCT FROM 'array' THEN
  NEW.permissoes:=jsonb_build_array('colaborador_acesso_individual_v1');
 ELSIF NOT (to_jsonb(NEW.permissoes) ? 'colaborador_acesso_individual_v1') THEN
  NEW.permissoes:=to_jsonb(NEW.permissoes)||jsonb_build_array('colaborador_acesso_individual_v1');
 END IF;
 RETURN NEW;
END;
$guard$;
REVOKE ALL ON FUNCTION public.xcmg_colab_acessos_guardar() FROM PUBLIC,anon,authenticated;

-- Substitui o antigo bloqueio BEFORE por sincronização AFTER,
-- para que o guard enxergue o novo status do colaborador.
CREATE OR REPLACE FUNCTION public.xcmg_colab_acessos_bloquear()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $sync$
DECLARE
 v_cid bigint;
 u public.xcmg_usuarios%rowtype;
 v_manual boolean;
 v_elegivel boolean;
BEGIN
 IF TG_OP='DELETE' THEN v_cid:=OLD.id; ELSE v_cid:=NEW.id; END IF;

 -- O usuário é bloqueado antes de ler o controle manual. Mesma ordem
 -- empregada pelo guard (linha de usuário, depois seu vínculo).
 SELECT z.* INTO u
 FROM public.xcmg_colaboradores_acessos a
 JOIN public.xcmg_usuarios z ON z.id=a.usuario_id
 WHERE a.colaborador_id=v_cid
 FOR UPDATE OF z;
 IF NOT FOUND THEN
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
 END IF;
 SELECT a.bloqueio_manual INTO v_manual
 FROM public.xcmg_colaboradores_acessos a WHERE a.usuario_id=u.id;

 IF TG_OP='DELETE' THEN
  v_elegivel:=false;
 ELSE
  v_elegivel:=coalesce(lower(btrim(coalesce(nullif(NEW.status,''),'Ativo')))='ativo'
    AND btrim(coalesce(NEW.matricula,''))<>''
    AND lower(btrim(coalesce(NEW.matricula,'')))=lower(btrim(u.login)),false);
 END IF;

 IF NOT v_elegivel THEN
  IF u.ativo THEN UPDATE public.xcmg_usuarios SET ativo=false WHERE id=u.id; END IF;
  DELETE FROM public.xcmg_sessoes WHERE usuario_id=u.id;
 ELSIF NOT u.ativo AND NOT coalesce(v_manual,true) AND NOT u.administrador THEN
  -- Não religar uma conta suspensa manualmente nem uma conta promovida
  -- a administrador (esta exige liberação administrativa explícita).
  UPDATE public.xcmg_usuarios SET ativo=true WHERE id=u.id;
 END IF;

 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END;
$sync$;
REVOKE ALL ON FUNCTION public.xcmg_colab_acessos_bloquear() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS xcmg_colab_acessos_bloquear_trg ON public.xcmg_colaboradores;
CREATE TRIGGER xcmg_colab_acessos_bloquear_trg
AFTER UPDATE OF status,matricula OR DELETE ON public.xcmg_colaboradores
FOR EACH ROW EXECUTE FUNCTION public.xcmg_colab_acessos_bloquear();

DROP TRIGGER IF EXISTS xcmg_colab_acessos_guardar_trg ON public.xcmg_usuarios;
CREATE TRIGGER xcmg_colab_acessos_guardar_trg
BEFORE UPDATE OF ativo,login,permissoes ON public.xcmg_usuarios
FOR EACH ROW EXECUTE FUNCTION public.xcmg_colab_acessos_guardar();

-- Corrigir somente acessos vinculados que eventualmente ainda estejam
-- ativos sem um cadastro elegível. Nunca reativar em massa no momento da instalação.
UPDATE public.xcmg_usuarios u SET ativo=false
WHERE u.ativo AND EXISTS (
 SELECT 1 FROM public.xcmg_colaboradores_acessos a
 LEFT JOIN public.xcmg_colaboradores c ON c.id=a.colaborador_id
 WHERE a.usuario_id=u.id AND (
   c.id IS NULL OR lower(btrim(coalesce(nullif(c.status,''),'Ativo')))<>'ativo'
   OR btrim(coalesce(c.matricula,''))=''
   OR lower(btrim(coalesce(c.matricula,'')))<>lower(btrim(u.login))
 )
);
DELETE FROM public.xcmg_sessoes s WHERE EXISTS (
 SELECT 1 FROM public.xcmg_colaboradores_acessos a
 JOIN public.xcmg_usuarios u ON u.id=a.usuario_id
 WHERE a.usuario_id=s.usuario_id AND NOT u.ativo
);

NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'OK - Usuários 6.13.76: sincronização de status instalada' AS resultado;
