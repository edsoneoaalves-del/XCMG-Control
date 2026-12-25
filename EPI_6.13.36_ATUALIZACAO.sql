-- XCMG CONTROL 6.13.36 — Foto por item de EPI.
-- Execute TODO o arquivo no SQL Editor do projeto Supabase existente.
-- Requer módulo EPI 6.13.30 instalado. Não altera nem remove pedidos anteriores.
-- Fotos são obrigatórias em calça, camisa, camiseta, bota e botina.
-- Os demais EPIs admitem foto opcional.
BEGIN;

CREATE TABLE IF NOT EXISTS public.xcmg_epi_fotos (
  solicitacao_id bigint NOT NULL REFERENCES public.xcmg_epi_solicitacoes(id) ON DELETE CASCADE,
  posicao integer NOT NULL CHECK (posicao BETWEEN 1 AND 20),
  imagem bytea NOT NULL CHECK (octet_length(imagem) BETWEEN 5 AND 250000),
  PRIMARY KEY (solicitacao_id,posicao)
);
ALTER TABLE public.xcmg_epi_fotos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.xcmg_epi_fotos FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.xcmg_epi_enviar(p_token text,p_matricula text,p_itens jsonb,p_observacao text,p_chave text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $epi$
DECLARE
  v bigint; c jsonb; r bigint; rec bigint; dest bigint[]; i jsonb; cat jsonb;
  qtd integer; tam text; lista jsonb:='[]'::jsonb; protocolo text; msg text;
  foto_text text; foto bytea; fotos bytea[] := ARRAY[]::bytea[];
  total_fotos integer := 0; posicao integer := 0; exige_foto boolean;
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
    posicao := posicao + 1;
    exige_foto := translate(lower(cat->>'nome'),
      'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')
      ~ '(^|[^a-z0-9])(calcas?|camisas?|camisetas?|botas?|botinas?)([^a-z0-9]|$)';
    foto_text := nullif(i->>'foto_base64','');
    foto := NULL;
    IF foto_text IS NULL AND exige_foto THEN
      RAISE EXCEPTION 'Anexe a foto obrigatória de %.', cat->>'nome';
    END IF;
    IF foto_text IS NOT NULL THEN
      IF length(foto_text)>333336 OR length(foto_text)%4<>0
         OR foto_text !~ '^[A-Za-z0-9+/]+={0,2}$' THEN
        RAISE EXCEPTION 'Foto inválida ou muito grande.';
      END IF;
      foto := decode(foto_text,'base64');
      IF octet_length(foto) NOT BETWEEN 5 AND 250000 THEN
        RAISE EXCEPTION 'Foto excede o limite permitido.';
      END IF;
      IF encode(substring(foto FROM 1 FOR 3),'hex') <> 'ffd8ff'
         OR encode(substring(foto FROM octet_length(foto)-1 FOR 2),'hex') <> 'ffd9' THEN
        RAISE EXCEPTION 'Formato da foto inválido. Anexe a foto novamente.';
      END IF;
      total_fotos := total_fotos + octet_length(foto);
      IF total_fotos > 4000000 THEN
        RAISE EXCEPTION 'As fotos excedem 4 MB. Divida a solicitação.';
      END IF;
    END IF;
    fotos := array_append(fotos, foto);
    lista := lista||jsonb_build_array(jsonb_build_object(
      'id',(cat->>'id')::bigint,'nome',cat->>'nome','quantidade',qtd,'tamanho',tam,
      'tem_foto',foto IS NOT NULL,'foto_posicao',CASE WHEN foto IS NOT NULL THEN posicao ELSE NULL END));
  END LOOP;
  dest := (SELECT array_agg(u.id) FROM public.xcmg_usuarios u
    WHERE u.ativo AND u.permissoes ? 'epi_receber' AND (u.administrador OR u.permissoes ? 'recados_ver'));
  IF coalesce(cardinality(dest),0)=0 THEN RAISE EXCEPTION 'Nenhum responsável por EPI está habilitado. Avise a programação.'; END IF;
  INSERT INTO public.xcmg_epi_solicitacoes(usuario_id,chave,colaborador_id,matricula,nome,funcao,itens,observacao)
    VALUES(v,p_chave,(c->>'id')::bigint,c->>'matricula',c->>'nome',c->>'funcao',lista,btrim(coalesce(p_observacao,''))) RETURNING id INTO r;
  INSERT INTO public.xcmg_epi_fotos(solicitacao_id,posicao,imagem)
    SELECT r, f.ord::integer, f.imagem FROM unnest(fotos) WITH ORDINALITY AS f(imagem,ord)
    WHERE f.imagem IS NOT NULL;
  protocolo := 'EPI-'||lpad(r::text,greatest(6,length(r::text)),'0');
  msg := 'Notificação automática • '||protocolo||E'\nNome: '||(c->>'nome')||E'\nMatrícula: '||(c->>'matricula')||E'\nFunção: '||(c->>'funcao')||E'\nItens:\n'||
    (SELECT string_agg((x->>'quantidade')||' × '||(x->>'nome')||CASE WHEN x->>'tamanho'<>'' THEN ' — '||(x->>'tamanho') ELSE '' END||CASE WHEN (x->>'tem_foto')::boolean THEN ' (foto anexada)' ELSE '' END,E'\n') FROM jsonb_array_elements(lista) x)||E'\nStatus: Pendente';
  INSERT INTO public.xcmg_recados(remetente,assunto,mensagem)
    VALUES(v,'Nova solicitação de EPI • '||protocolo,msg) RETURNING id INTO rec;
  INSERT INTO public.xcmg_recados_dest(id,usuario) SELECT rec,unnest(dest);
  UPDATE public.xcmg_epi_solicitacoes SET recado_id=rec WHERE id=r;
  RETURN jsonb_build_object('id',r,'protocolo',protocolo);
END;
$epi$;

CREATE OR REPLACE FUNCTION public.xcmg_epi_foto_ler(p_token text,p_id bigint,p_posicao integer)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp
AS $epi$
DECLARE result text;
BEGIN
  PERFORM public.xcmg_epi_uid(p_token,ARRAY['epi_receber']);
  SELECT encode(f.imagem,'base64') INTO result
  FROM public.xcmg_epi_fotos f
  WHERE f.solicitacao_id=p_id AND f.posicao=p_posicao;
  IF result IS NULL THEN RAISE EXCEPTION 'Foto não encontrada.'; END IF;
  RETURN result;
END;
$epi$;

REVOKE ALL ON FUNCTION public.xcmg_epi_enviar(text,text,jsonb,text,text),
  public.xcmg_epi_foto_ler(text,bigint,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_epi_enviar(text,text,jsonb,text,text),
  public.xcmg_epi_foto_ler(text,bigint,integer) TO anon,authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'OK - Fotos de EPI habilitadas' AS resultado;
