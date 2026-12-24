-- XCMG CONTROL 6.13.30 — Solicitações de EPI e notificações em Recados.
-- Executar o arquivo INTEIRO no SQL Editor do mesmo projeto Supabase.
-- Requer o módulo Recados e a migração de permissões 6.13.23 já instalados.
BEGIN;

CREATE TABLE IF NOT EXISTS public.xcmg_epi_catalogo (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nome text NOT NULL UNIQUE CHECK (length(btrim(nome)) BETWEEN 1 AND 120),
  tamanho_obrigatorio boolean NOT NULL DEFAULT false,
  ativo boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS public.xcmg_epi_solicitacoes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  criado timestamptz NOT NULL DEFAULT now(),
  usuario_id bigint NOT NULL,
  chave text NOT NULL,
  colaborador_id bigint NOT NULL,
  matricula text NOT NULL,
  nome text NOT NULL,
  funcao text NOT NULL DEFAULT '',
  itens jsonb NOT NULL CHECK (jsonb_typeof(itens)='array'),
  observacao text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'Pendente' CHECK (status IN ('Pendente','Em atendimento','Atendida','Cancelada')),
  atualizado timestamptz NOT NULL DEFAULT now(),
  atendente_id bigint,
  atendente_nome text,
  nota text NOT NULL DEFAULT '',
  recado_id bigint UNIQUE REFERENCES public.xcmg_recados(id) ON DELETE SET NULL,
  UNIQUE(usuario_id,chave)
);
CREATE TABLE IF NOT EXISTS public.xcmg_epi_instalacao (
  chave text PRIMARY KEY
);
ALTER TABLE public.xcmg_epi_catalogo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.xcmg_epi_solicitacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.xcmg_epi_instalacao ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.xcmg_epi_catalogo,public.xcmg_epi_solicitacoes,public.xcmg_epi_instalacao FROM PUBLIC,anon,authenticated;

-- Inicialização única: não reativa itens ou permissões revogados posteriormente.
WITH primeira AS (
  INSERT INTO public.xcmg_epi_instalacao(chave) VALUES ('catalogo_v1')
  ON CONFLICT DO NOTHING RETURNING chave
)
INSERT INTO public.xcmg_epi_catalogo(nome,tamanho_obrigatorio)
SELECT v.nome,v.tamanho FROM primeira CROSS JOIN (VALUES
 ('Capacete',false),('Luva de proteção',true),('Óculos de segurança',false),
 ('Protetor auricular',false),('Botina de segurança',true),('Uniforme',true),('Outro',false)
) v(nome,tamanho) ON CONFLICT(nome) DO NOTHING;

-- Somente se existir login exatamente "michele". Não adivinha usuários.
WITH primeira AS (
  INSERT INTO public.xcmg_epi_instalacao(chave) VALUES ('michele_v1')
  ON CONFLICT DO NOTHING RETURNING chave
)
UPDATE public.xcmg_usuarios u
SET permissoes = COALESCE(u.permissoes,'[]'::jsonb)
  || CASE WHEN u.permissoes ? 'epi_receber' THEN '[]'::jsonb ELSE '["epi_receber"]'::jsonb END
  || CASE WHEN u.permissoes ? 'epi_gerenciar' THEN '[]'::jsonb ELSE '["epi_gerenciar"]'::jsonb END
  || CASE WHEN u.permissoes ? 'recados_ver' THEN '[]'::jsonb ELSE '["recados_ver"]'::jsonb END
FROM primeira WHERE lower(btrim(u.login))='michele' AND u.ativo;

CREATE OR REPLACE FUNCTION public.xcmg_epi_uid(p_token text,p_perms text[])
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $epi$
DECLARE v bigint;
BEGIN
  v := (SELECT u.id FROM public.xcmg_sessoes s JOIN public.xcmg_usuarios u ON u.id=s.usuario_id
    WHERE s.token=p_token AND s.expira_em>now() AND u.ativo
      AND (u.administrador OR u.permissoes ?| p_perms) LIMIT 1);
  IF v IS NULL THEN RAISE EXCEPTION 'Acesso não autorizado ao EPI.' USING ERRCODE='42501'; END IF;
  RETURN v;
END;
$epi$;

CREATE OR REPLACE FUNCTION public.xcmg_epi_buscar(p_token text,p_matricula text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $epi$
DECLARE c jsonb;
BEGIN
  PERFORM public.xcmg_epi_uid(p_token,ARRAY['epi_solicitar']);
  IF length(btrim(coalesce(p_matricula,''))) NOT BETWEEN 1 AND 40 THEN RAISE EXCEPTION 'Informe a matrícula.'; END IF;
  c := (SELECT jsonb_build_object('id',x.id,'nome',x.nome_completo,'matricula',x.matricula,'funcao',coalesce(x.funcao,''))
   FROM public.xcmg_colaboradores x WHERE btrim(x.matricula)=btrim(p_matricula)
     AND lower(coalesce(nullif(btrim(x.status),''),'Ativo'))='ativo' LIMIT 1);
  IF c IS NULL THEN RAISE EXCEPTION 'Matrícula ativa não encontrada.'; END IF;
  RETURN c;
END;
$epi$;

CREATE OR REPLACE FUNCTION public.xcmg_epi_catalogo_ler(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $epi$
DECLARE v bigint; todos boolean;
BEGIN
  v := public.xcmg_epi_uid(p_token,ARRAY['epi_solicitar','epi_configurar']);
  todos := EXISTS(SELECT 1 FROM public.xcmg_usuarios u WHERE u.id=v AND (u.administrador OR u.permissoes ? 'epi_configurar'));
  RETURN coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.nome) FROM public.xcmg_epi_catalogo c WHERE c.ativo OR todos),'[]'::jsonb);
END;
$epi$;

CREATE OR REPLACE FUNCTION public.xcmg_epi_catalogo_salvar(p_token text,p_id bigint,p_nome text,p_tamanho boolean,p_ativo boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $epi$
BEGIN
  PERFORM public.xcmg_epi_uid(p_token,ARRAY['epi_configurar']);
  IF length(btrim(coalesce(p_nome,''))) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Informe o nome do EPI.'; END IF;
  IF EXISTS(SELECT 1 FROM public.xcmg_epi_catalogo c WHERE lower(c.nome)=lower(btrim(p_nome)) AND (p_id IS NULL OR c.id<>p_id)) THEN RAISE EXCEPTION 'Item já cadastrado.'; END IF;
  IF p_id IS NULL THEN
    INSERT INTO public.xcmg_epi_catalogo(nome,tamanho_obrigatorio,ativo) VALUES(btrim(p_nome),coalesce(p_tamanho,false),coalesce(p_ativo,true));
  ELSE
    UPDATE public.xcmg_epi_catalogo SET nome=btrim(p_nome),tamanho_obrigatorio=coalesce(p_tamanho,false),ativo=coalesce(p_ativo,true) WHERE id=p_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Item não encontrado.'; END IF;
  END IF;
END;
$epi$;

CREATE OR REPLACE FUNCTION public.xcmg_epi_enviar(p_token text,p_matricula text,p_itens jsonb,p_observacao text,p_chave text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $epi$
DECLARE
  v bigint; c jsonb; r bigint; rec bigint; dest bigint[]; i jsonb; cat jsonb;
  qtd integer; tam text; lista jsonb:='[]'::jsonb; protocolo text; msg text;
BEGIN
  v := public.xcmg_epi_uid(p_token,ARRAY['epi_solicitar']);
  IF p_chave IS NULL OR p_chave !~ '^[A-Za-z0-9_-]{16,80}$' THEN RAISE EXCEPTION 'Identificação da solicitação inválida.'; END IF;
  -- Serializa a mesma chave para não duplicar pedidos ou recados em reenvios.
  PERFORM pg_advisory_xact_lock(hashtextextended(v::text||':'||p_chave,0));
  r := (SELECT s.id FROM public.xcmg_epi_solicitacoes s WHERE s.usuario_id=v AND s.chave=p_chave);
  IF r IS NOT NULL THEN RETURN jsonb_build_object('id',r,'protocolo','EPI-'||lpad(r::text,greatest(6,length(r::text)),'0')); END IF;
  c := public.xcmg_epi_buscar(p_token,p_matricula);
  IF p_itens IS NULL OR jsonb_typeof(p_itens)<>'array' THEN RAISE EXCEPTION 'Selecione itens.'; END IF;
  IF jsonb_array_length(p_itens) NOT BETWEEN 1 AND 20 OR length(coalesce(p_observacao,''))>500 THEN RAISE EXCEPTION 'Confira a lista de itens e a observação.'; END IF;
  FOR i IN SELECT value FROM jsonb_array_elements(p_itens) LOOP
    IF coalesce(i->>'id','') !~ '^[0-9]{1,18}$' OR coalesce(i->>'quantidade','') !~ '^[0-9]{1,3}$' THEN RAISE EXCEPTION 'Item ou quantidade inválidos.'; END IF;
    qtd := (i->>'quantidade')::integer; tam := btrim(coalesce(i->>'tamanho',''));
    cat := (SELECT to_jsonb(x) FROM public.xcmg_epi_catalogo x WHERE x.id=(i->>'id')::bigint AND x.ativo);
    IF cat IS NULL OR qtd NOT BETWEEN 1 AND 100 OR length(tam)>80 OR ((cat->>'tamanho_obrigatorio')::boolean AND tam='') THEN RAISE EXCEPTION 'Confira o item, quantidade e tamanho.'; END IF;
    lista := lista||jsonb_build_array(jsonb_build_object('id',(cat->>'id')::bigint,'nome',cat->>'nome','quantidade',qtd,'tamanho',tam));
  END LOOP;
  dest := (SELECT array_agg(u.id) FROM public.xcmg_usuarios u
    WHERE u.ativo AND u.permissoes ? 'epi_receber' AND (u.administrador OR u.permissoes ? 'recados_ver'));
  IF coalesce(cardinality(dest),0)=0 THEN RAISE EXCEPTION 'Nenhum responsável por EPI está habilitado. Avise a programação.'; END IF;
  INSERT INTO public.xcmg_epi_solicitacoes(usuario_id,chave,colaborador_id,matricula,nome,funcao,itens,observacao)
    VALUES(v,p_chave,(c->>'id')::bigint,c->>'matricula',c->>'nome',c->>'funcao',lista,btrim(coalesce(p_observacao,''))) RETURNING id INTO r;
  protocolo := 'EPI-'||lpad(r::text,greatest(6,length(r::text)),'0');
  msg := 'Notificação automática • '||protocolo||E'\nNome: '||(c->>'nome')||E'\nMatrícula: '||(c->>'matricula')||E'\nFunção: '||(c->>'funcao')||E'\nItens:\n'||
    (SELECT string_agg((x->>'quantidade')||' × '||(x->>'nome')||CASE WHEN x->>'tamanho'<>'' THEN ' — '||(x->>'tamanho') ELSE '' END,E'\n') FROM jsonb_array_elements(lista) x)||E'\nStatus: Pendente';
  INSERT INTO public.xcmg_recados(remetente,assunto,mensagem)
    VALUES(v,'Nova solicitação de EPI • '||protocolo,msg) RETURNING id INTO rec;
  INSERT INTO public.xcmg_recados_dest(id,usuario) SELECT rec,unnest(dest);
  UPDATE public.xcmg_epi_solicitacoes SET recado_id=rec WHERE id=r;
  RETURN jsonb_build_object('id',r,'protocolo',protocolo);
END;
$epi$;

CREATE OR REPLACE FUNCTION public.xcmg_epi_listar(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $epi$
BEGIN
  PERFORM public.xcmg_epi_uid(p_token,ARRAY['epi_receber']);
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
    'id',s.id,'criado',s.criado,'matricula',s.matricula,'nome',s.nome,'funcao',s.funcao,
    'itens',s.itens,'observacao',s.observacao,'status',s.status,'atualizado',s.atualizado,
    'atendente_nome',s.atendente_nome,'nota',s.nota) ORDER BY s.criado DESC,s.id DESC)
    FROM public.xcmg_epi_solicitacoes s),'[]'::jsonb);
END;
$epi$;

CREATE OR REPLACE FUNCTION public.xcmg_epi_atender(p_token text,p_id bigint,p_status text,p_nota text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $epi$
DECLARE v bigint; n text;
BEGIN
  v := public.xcmg_epi_uid(p_token,ARRAY['epi_receber']);
  PERFORM public.xcmg_epi_uid(p_token,ARRAY['epi_gerenciar']);
  IF p_status IS NULL OR p_status NOT IN ('Pendente','Em atendimento','Atendida','Cancelada') OR length(coalesce(p_nota,''))>500 THEN RAISE EXCEPTION 'Status ou observação inválidos.'; END IF;
  n := (SELECT nome FROM public.xcmg_usuarios WHERE id=v);
  UPDATE public.xcmg_epi_solicitacoes SET status=p_status,nota=btrim(coalesce(p_nota,'')),atendente_id=v,atendente_nome=n,atualizado=now() WHERE id=p_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Solicitação não encontrada.'; END IF;
END;
$epi$;

-- Mantém Recados antigos intactos: mensagens automáticas de EPI são visíveis
-- APENAS aos destinatários atuais autorizados, nunca na caixa Enviados da
-- conta compartilhada. O remetente é apresentado como Sistema • EPI.
CREATE OR REPLACE FUNCTION public.xcmg_recados_listar(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $epi$
DECLARE v bigint;
BEGIN
  v := public.xcmg_recados_uid(p_token);
  RETURN coalesce((SELECT jsonb_agg(to_jsonb(q) ORDER BY q.criado DESC) FROM (
    SELECT m.id,m.remetente,CASE WHEN e.id IS NOT NULL THEN 'Sistema • EPI' ELSE u.nome END AS autor,
      m.assunto,m.mensagem,m.criado,m.resposta_a,m.anexo_nome,
      (e.id IS NULL AND m.remetente=v) AS enviado,d.lido,
      CASE WHEN e.id IS NULL AND m.remetente=v THEN
        (SELECT string_agg(x.nome,', ' ORDER BY x.nome) FROM public.xcmg_recados_dest z JOIN public.xcmg_usuarios x ON x.id=z.usuario WHERE z.id=m.id)
      END AS destinatarios,e.id AS epi_id
    FROM public.xcmg_recados m JOIN public.xcmg_usuarios u ON u.id=m.remetente
    LEFT JOIN public.xcmg_recados_dest d ON d.id=m.id AND d.usuario=v
    LEFT JOIN public.xcmg_epi_solicitacoes e ON e.recado_id=m.id
    WHERE (e.id IS NULL AND (m.remetente=v OR d.usuario=v))
      OR (e.id IS NOT NULL AND d.usuario=v AND EXISTS(
        SELECT 1 FROM public.xcmg_usuarios z WHERE z.id=v AND z.ativo AND (z.administrador OR z.permissoes ? 'epi_receber')))
  ) q),'[]'::jsonb);
END;
$epi$;

REVOKE ALL ON FUNCTION public.xcmg_epi_uid(text,text[]) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.xcmg_epi_buscar(text,text),public.xcmg_epi_catalogo_ler(text),public.xcmg_epi_catalogo_salvar(text,bigint,text,boolean,boolean),public.xcmg_epi_enviar(text,text,jsonb,text,text),public.xcmg_epi_listar(text),public.xcmg_epi_atender(text,bigint,text,text),public.xcmg_recados_listar(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_epi_buscar(text,text),public.xcmg_epi_catalogo_ler(text),public.xcmg_epi_catalogo_salvar(text,bigint,text,boolean,boolean),public.xcmg_epi_enviar(text,text,jsonb,text,text),public.xcmg_epi_listar(text),public.xcmg_epi_atender(text,bigint,text,text),public.xcmg_recados_listar(text) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
