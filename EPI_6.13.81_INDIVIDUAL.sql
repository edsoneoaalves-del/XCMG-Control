-- XCMG CONTROL 6.13.81 - EPI individual vinculado ao Efetivo Geral.
-- Executar integralmente no Supabase existente, antes de publicar o ZIP.
-- Requer EPI 6.13.42 e usuários 6.13.78. Sem exclusão ou alteração de pedidos.
BEGIN;
DO $check$
BEGIN
 IF to_regclass('public.xcmg_colaboradores_acessos') IS NULL
 OR to_regprocedure('public.xcmg_colab_perfil_ler(text,bigint)') IS NULL
 OR to_regprocedure('public.xcmg_epi_avancar_etapa(text,bigint,text,text)') IS NULL
 THEN RAISE EXCEPTION 'Instale primeiro as migrações anteriores de usuários e EPI.'; END IF;
END;
$check$;

-- Resolve o ID estável exclusivamente pelo usuário validado no servidor.
-- Conta manual de liderança não vinculada mantém o fluxo anterior.
CREATE OR REPLACE FUNCTION public.xcmg_epi_vinculo(p_uid bigint)
RETURNS bigint LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE v bigint; marcado boolean;
BEGIN
 SELECT coalesce(u.permissoes ? 'colaborador_acesso_individual_v1',false) AND NOT u.administrador
 INTO marcado FROM public.xcmg_usuarios u WHERE u.id=p_uid;
 SELECT a.colaborador_id INTO v FROM public.xcmg_colaboradores_acessos a
 WHERE a.usuario_id=p_uid;
 IF v IS NULL THEN
   IF marcado THEN RAISE EXCEPTION 'Acesso individual sem vínculo com o efetivo.' USING ERRCODE='42501'; END IF;
   RETURN NULL;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.xcmg_colaboradores_acessos a
 JOIN public.xcmg_usuarios u ON u.id=a.usuario_id
 JOIN public.xcmg_colaboradores c ON c.id=a.colaborador_id
 WHERE a.usuario_id=p_uid AND a.colaborador_id=v AND u.ativo AND NOT a.bloqueio_manual
 AND lower(btrim(coalesce(nullif(btrim(c.status),''),'Ativo')))='ativo'
 AND btrim(coalesce(c.matricula,''))<>'' AND lower(btrim(c.matricula))=lower(btrim(u.login)))
 THEN RAISE EXCEPTION 'Vínculo inativo ou bloqueado. Avise a programação.' USING ERRCODE='42501'; END IF;
 RETURN v;
END;
$fn$;
REVOKE ALL ON FUNCTION public.xcmg_epi_vinculo(bigint) FROM PUBLIC,anon,authenticated;

-- O envio existente chama buscar; a restrição vale inclusive para clientes antigos.
CREATE OR REPLACE FUNCTION public.xcmg_epi_buscar(p_token text,p_matricula text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $epi$
DECLARE c jsonb; v bigint; vinculo bigint;
BEGIN
  v := public.xcmg_epi_uid(p_token,ARRAY['epi_solicitar']);
  vinculo := public.xcmg_epi_vinculo(v);
  IF length(btrim(coalesce(p_matricula,''))) NOT BETWEEN 1 AND 40 THEN RAISE EXCEPTION 'Informe a matrícula.'; END IF;
  c := (SELECT jsonb_build_object('id',x.id,'nome',x.nome_completo,'matricula',x.matricula,'funcao',coalesce(x.funcao,''))
   FROM public.xcmg_colaboradores x WHERE btrim(x.matricula)=btrim(p_matricula)
     AND lower(coalesce(nullif(btrim(x.status),''),'Ativo'))='ativo'
     AND (vinculo IS NULL OR x.id=vinculo) LIMIT 1);
  IF c IS NULL THEN RAISE EXCEPTION 'Matrícula ativa não encontrada.'; END IF;
  RETURN c;
END;
$epi$;

CREATE OR REPLACE FUNCTION public.xcmg_epi_buscar_nome(p_token text, p_nome text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $epi$
DECLARE
  q text := translate(lower(btrim(coalesce(p_nome,''))),
    'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn');
  termos text[]; v bigint; vinculo bigint;
BEGIN
  v := public.xcmg_epi_uid(p_token, ARRAY['epi_solicitar']::text[]);
  vinculo := public.xcmg_epi_vinculo(v);
  IF length(regexp_replace(q, '[[:space:]]', '', 'g')) < 3 OR length(q) > 120 THEN
    RAISE EXCEPTION 'Digite pelo menos 3 letras do nome.';
  END IF;
  termos := regexp_split_to_array(q, '[[:space:]]+');

  RETURN coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'id', c.id, 'nome', c.nome_completo, 'matricula', c.matricula,
      'funcao', coalesce(c.funcao, '')
    ) ORDER BY c.nome_completo, c.id)
    FROM (
      SELECT x.id, x.nome_completo, x.matricula, x.funcao
      FROM public.xcmg_colaboradores x
      WHERE lower(coalesce(nullif(btrim(x.status),''),'Ativo')) = 'ativo'
        AND btrim(coalesce(x.matricula,'')) <> ''
        AND (vinculo IS NULL OR x.id=vinculo)
        AND NOT EXISTS (
          SELECT 1 FROM unnest(termos) AS t(termo)
          WHERE strpos(translate(lower(coalesce(x.nome_completo,'')),
            'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), t.termo) = 0
        )
      ORDER BY x.nome_completo, x.id
      LIMIT 30
    ) c
  ), '[]'::jsonb);
END;
$epi$;


CREATE OR REPLACE FUNCTION public.xcmg_epi_meu_cadastro(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE v bigint; c bigint;
BEGIN
 v:=public.xcmg_epi_uid(p_token,ARRAY['epi_solicitar']);
 c:=public.xcmg_epi_vinculo(v);
 IF c IS NULL THEN RETURN NULL; END IF;
 RETURN (SELECT jsonb_build_object('id',x.id,'nome',x.nome_completo,'matricula',x.matricula,'funcao',coalesce(x.funcao,''))
 FROM public.xcmg_colaboradores x WHERE x.id=c);
END;
$fn$;

-- Histórico inclui solicitações feitas antes da criação da conta individual,
-- sempre pelo ID do cadastro associado, nunca por nome ou matrícula informados pelo cliente.
CREATE INDEX IF NOT EXISTS xcmg_epi_por_colaborador_visivel
 ON public.xcmg_epi_solicitacoes(colaborador_id,atualizado DESC) WHERE excluido_em IS NULL;

CREATE TABLE IF NOT EXISTS public.xcmg_epi_vistos (
 usuario_id bigint NOT NULL REFERENCES public.xcmg_usuarios(id) ON DELETE CASCADE,
 colaborador_id bigint NOT NULL,
 visto_ate timestamptz NOT NULL,
 PRIMARY KEY(usuario_id,colaborador_id)
);
ALTER TABLE public.xcmg_epi_vistos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.xcmg_epi_vistos FROM PUBLIC,anon,authenticated;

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
 'observacao',s.observacao,'etapas',coalesce((
 SELECT jsonb_object_agg(e.key,jsonb_build_object('nome',e.value->>'nome','em',e.value->>'em'))
 FROM jsonb_each(s.etapas) e WHERE e.key IN ('recebido','solicitado','entregue')
 ),'{}'::jsonb))
 ORDER BY s.criado DESC,s.id DESC) FROM public.xcmg_epi_solicitacoes s
 WHERE s.colaborador_id=c AND s.excluido_em IS NULL),'[]'::jsonb);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.xcmg_epi_minhas_novidades(p_token text)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE v bigint; c bigint; limite timestamptz;
BEGIN
 v:=public.xcmg_epi_uid(p_token,ARRAY['epi_solicitar']);
 c:=public.xcmg_epi_vinculo(v);
 IF c IS NULL THEN RETURN 0; END IF;
 SELECT visto_ate INTO limite FROM public.xcmg_epi_vistos WHERE usuario_id=v AND colaborador_id=c;
 RETURN (SELECT count(*) FROM public.xcmg_epi_solicitacoes s WHERE s.colaborador_id=c
 AND s.excluido_em IS NULL AND s.status NOT IN ('Pendente','Em atendimento')
 AND s.atualizado>coalesce(limite,'-infinity'::timestamptz));
END;
$fn$;

CREATE OR REPLACE FUNCTION public.xcmg_epi_minhas_vistas(p_token text,p_ate timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE v bigint; c bigint;
BEGIN
 v:=public.xcmg_epi_uid(p_token,ARRAY['epi_solicitar']);
 c:=public.xcmg_epi_vinculo(v);
 IF c IS NULL OR p_ate IS NULL THEN RETURN; END IF;
 INSERT INTO public.xcmg_epi_vistos(usuario_id,colaborador_id,visto_ate)
 VALUES(v,c,least(p_ate,clock_timestamp()))
 ON CONFLICT(usuario_id,colaborador_id) DO UPDATE SET visto_ate=greatest(xcmg_epi_vistos.visto_ate,excluded.visto_ate);
END;
$fn$;

REVOKE ALL ON FUNCTION public.xcmg_epi_buscar(text,text),public.xcmg_epi_buscar_nome(text,text),
 public.xcmg_epi_meu_cadastro(text),public.xcmg_epi_minhas(text),
 public.xcmg_epi_minhas_novidades(text),public.xcmg_epi_minhas_vistas(text,timestamptz)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_epi_buscar(text,text),public.xcmg_epi_buscar_nome(text,text),
 public.xcmg_epi_meu_cadastro(text),public.xcmg_epi_minhas(text),
 public.xcmg_epi_minhas_novidades(text),public.xcmg_epi_minhas_vistas(text,timestamptz)
 TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
