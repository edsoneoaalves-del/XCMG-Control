-- XCMG CONTROL 6.13.35 — Busca de colaboradores por nome no EPI.
-- Execute o arquivo inteiro no SQL Editor do projeto Supabase existente.
-- Requer o módulo EPI 6.13.30 já instalado.
-- Mantém o envio pela matrícula selecionada e também habilita a exclusão
-- de itens do catálogo (correção anterior). Pode ser executado novamente.
BEGIN;

CREATE OR REPLACE FUNCTION public.xcmg_epi_buscar_nome(p_token text, p_nome text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $epi$
DECLARE
  q text := translate(lower(btrim(coalesce(p_nome,''))),
    'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn');
  termos text[];
BEGIN
  PERFORM public.xcmg_epi_uid(p_token, ARRAY['epi_solicitar']::text[]);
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

REVOKE ALL ON FUNCTION public.xcmg_epi_buscar_nome(text,text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_epi_buscar_nome(text,text)
  TO anon, authenticated;

-- Correção de exclusão do catálogo: não exclui itens durante a instalação.
CREATE OR REPLACE FUNCTION public.xcmg_epi_catalogo_excluir(p_token text, p_id bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $epi$
BEGIN
  PERFORM public.xcmg_epi_uid(p_token, ARRAY['epi_configurar']::text[]);
  DELETE FROM public.xcmg_epi_catalogo WHERE id = p_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Item não encontrado.'; END IF;
END;
$epi$;

REVOKE ALL ON FUNCTION public.xcmg_epi_catalogo_excluir(text,bigint)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_epi_catalogo_excluir(text,bigint)
  TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;

SELECT 'OK - Busca por nome e exclusão de EPI habilitadas' AS resultado;
