-- XCMG CONNECT 6.13.92 | Monitor de acessos (somente atividade do aplicativo).
-- Execute integralmente no SQL Editor do Supabase existente, antes de publicar.
BEGIN;
DO $check$
BEGIN
 IF to_regclass('public.xcmg_usuarios') IS NULL
 OR to_regclass('public.xcmg_sessoes') IS NULL
 OR to_regclass('public.xcmg_colaboradores_acessos') IS NULL THEN
  RAISE EXCEPTION 'Pré-requisitos: usuários e acessos individuais existentes.';
 END IF;
END;
$check$;

CREATE TABLE IF NOT EXISTS public.xcmg_monitor_presenca (
 usuario_id bigint NOT NULL REFERENCES public.xcmg_usuarios(id) ON DELETE CASCADE,
 sessao_hash text NOT NULL CHECK (length(sessao_hash)=64),
 dispositivo text NOT NULL CHECK (dispositivo IN ('Android','iPhone/iPad','Computador','Outro')),
 primeiro_acesso timestamptz NOT NULL DEFAULT now(),
 ultimo_acesso timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (usuario_id,sessao_hash,dispositivo)
);
CREATE INDEX IF NOT EXISTS xcmg_monitor_ultimo_idx ON public.xcmg_monitor_presenca(ultimo_acesso);
CREATE TABLE IF NOT EXISTS public.xcmg_monitor_lideres (
 usuario_id bigint PRIMARY KEY REFERENCES public.xcmg_usuarios(id) ON DELETE CASCADE
);
ALTER TABLE public.xcmg_monitor_presenca ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.xcmg_monitor_lideres ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.xcmg_monitor_presenca,public.xcmg_monitor_lideres FROM PUBLIC,anon,authenticated;

-- Never trust a client-supplied user ID or administrator flag.
CREATE OR REPLACE FUNCTION public.xcmg_monitor_uid(p_token text)
RETURNS bigint LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE v bigint;
BEGIN
 SELECT u.id INTO v FROM public.xcmg_sessoes s JOIN public.xcmg_usuarios u ON u.id=s.usuario_id
 WHERE s.token=p_token AND s.expira_em>now() AND u.ativo LIMIT 1;
 IF v IS NULL THEN RAISE EXCEPTION 'Sessão inválida.' USING ERRCODE='42501'; END IF;
 RETURN v;
END;
$fn$;
CREATE OR REPLACE FUNCTION public.xcmg_monitor_elegivel(p_uid bigint)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
 SELECT EXISTS(SELECT 1 FROM public.xcmg_usuarios u WHERE u.id=p_uid AND u.ativo AND NOT u.administrador
 AND coalesce(u.permissoes ? 'dashboard_ver',false)
 AND NOT coalesce(u.permissoes ? 'colaborador_acesso_individual_v1',false)
 AND NOT EXISTS(SELECT 1 FROM public.xcmg_colaboradores_acessos a WHERE a.usuario_id=u.id));
$fn$;
CREATE OR REPLACE FUNCTION public.xcmg_monitor_admin(p_uid bigint)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
 SELECT EXISTS(SELECT 1 FROM public.xcmg_usuarios WHERE id=p_uid AND ativo AND administrador);
$fn$;
REVOKE ALL ON FUNCTION public.xcmg_monitor_uid(text),public.xcmg_monitor_elegivel(bigint),public.xcmg_monitor_admin(bigint) FROM PUBLIC,anon,authenticated;

-- A presença é registrada com o hash da sessão (não é armazenado o token bruto).
-- Atualização por usuário/sessão/categoria de dispositivo; contagem por usuário.
CREATE OR REPLACE FUNCTION public.xcmg_monitor_pulso(p_token text,p_dispositivo text,p_detalhes boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE v bigint; adm boolean; permitido boolean; disp text; agora timestamptz:=now(); resultado jsonb;
BEGIN
 v:=public.xcmg_monitor_uid(p_token);
 disp:=CASE WHEN p_dispositivo IN ('Android','iPhone/iPad','Computador','Outro') THEN p_dispositivo ELSE 'Outro' END;
 INSERT INTO public.xcmg_monitor_presenca AS pres(usuario_id,sessao_hash,dispositivo,primeiro_acesso,ultimo_acesso)
 VALUES(v,encode(sha256(convert_to(p_token,'UTF8')),'hex'),disp,agora,agora)
 ON CONFLICT(usuario_id,sessao_hash,dispositivo) DO UPDATE SET ultimo_acesso=EXCLUDED.ultimo_acesso
 WHERE pres.ultimo_acesso<agora-interval '20 seconds';
 -- Retenção de 30 dias, limpeza oportunista no próximo acesso.
 DELETE FROM public.xcmg_monitor_presenca WHERE ultimo_acesso<agora-interval '30 days';
 adm:=public.xcmg_monitor_admin(v);
 permitido:=adm OR (public.xcmg_monitor_elegivel(v) AND EXISTS(SELECT 1 FROM public.xcmg_monitor_lideres WHERE usuario_id=v));
 IF NOT permitido THEN RETURN jsonb_build_object('permitido',false); END IF;
 WITH recentes AS (
  SELECT p.usuario_id,p.dispositivo,p.ultimo_acesso,
   (p.ultimo_acesso>=agora-interval '3 minutes' AND EXISTS(
    SELECT 1 FROM public.xcmg_sessoes s WHERE s.usuario_id=p.usuario_id AND s.expira_em>agora
    AND encode(sha256(convert_to(s.token::text,'UTF8')),'hex')=p.sessao_hash
   )) AS online
  FROM public.xcmg_monitor_presenca p JOIN public.xcmg_usuarios u ON u.id=p.usuario_id
  WHERE p.ultimo_acesso>=agora-interval '30 days' AND u.ativo
 ), pessoas AS (
  SELECT usuario_id,max(ultimo_acesso) AS ultimo_acesso,bool_or(online) AS online,
   bool_or(online AND dispositivo IN ('Android','iPhone/iPad')) AS celular,
   array_agg(DISTINCT dispositivo ORDER BY dispositivo) FILTER (WHERE online) AS dispositivos,
   (array_agg(dispositivo ORDER BY ultimo_acesso DESC,dispositivo))[1] AS ultimo_dispositivo
  FROM recentes GROUP BY usuario_id
 )
 SELECT jsonb_build_object(
   'permitido',true,'administrador',adm,'agora',agora,
   'online',count(*) FILTER(WHERE p.online),'celulares',count(*) FILTER(WHERE p.celular),
   'pessoas',CASE WHEN coalesce(p_detalhes,false) THEN coalesce(jsonb_agg(jsonb_build_object(
    'nome',u.nome,'matricula',c.matricula,'login',CASE WHEN c.matricula IS NULL THEN u.login ELSE NULL END,
    'online',p.online,'ultimo_acesso',p.ultimo_acesso,'dispositivos',coalesce(p.dispositivos,ARRAY[p.ultimo_dispositivo])
   ) ORDER BY p.online DESC,p.ultimo_acesso DESC,u.nome),'[]'::jsonb) ELSE '[]'::jsonb END
 ) INTO resultado
 FROM pessoas p JOIN public.xcmg_usuarios u ON u.id=p.usuario_id
 LEFT JOIN public.xcmg_colaboradores_acessos a ON a.usuario_id=u.id
 LEFT JOIN public.xcmg_colaboradores c ON c.id=a.colaborador_id;
 RETURN resultado;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.xcmg_monitor_autorizacoes(p_token text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE v bigint;
BEGIN
 v:=public.xcmg_monitor_uid(p_token);
 IF NOT public.xcmg_monitor_admin(v) THEN RAISE EXCEPTION 'Somente administrador.' USING ERRCODE='42501'; END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',u.id::text,'nome',u.nome,'login',u.login,'autorizado',l.usuario_id IS NOT NULL) ORDER BY u.nome)
 FROM public.xcmg_usuarios u LEFT JOIN public.xcmg_monitor_lideres l ON l.usuario_id=u.id
 WHERE public.xcmg_monitor_elegivel(u.id)),'[]'::jsonb);
END;
$fn$;
CREATE OR REPLACE FUNCTION public.xcmg_monitor_autorizar(p_token text,p_usuario bigint,p_autorizar boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE v bigint;
BEGIN
 v:=public.xcmg_monitor_uid(p_token);
 IF NOT public.xcmg_monitor_admin(v) THEN RAISE EXCEPTION 'Somente administrador.' USING ERRCODE='42501'; END IF;
 IF p_autorizar IS TRUE THEN
  IF NOT public.xcmg_monitor_elegivel(p_usuario) THEN RAISE EXCEPTION 'Usuário não elegível.' USING ERRCODE='42501'; END IF;
  INSERT INTO public.xcmg_monitor_lideres(usuario_id) VALUES(p_usuario) ON CONFLICT DO NOTHING;
 ELSE DELETE FROM public.xcmg_monitor_lideres WHERE usuario_id=p_usuario;
 END IF;
END;
$fn$;
REVOKE ALL ON FUNCTION public.xcmg_monitor_pulso(text,text,boolean),public.xcmg_monitor_autorizacoes(text),public.xcmg_monitor_autorizar(text,bigint,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_monitor_pulso(text,text,boolean),public.xcmg_monitor_autorizacoes(text),public.xcmg_monitor_autorizar(text,bigint,boolean) TO anon,authenticated;
COMMIT;
