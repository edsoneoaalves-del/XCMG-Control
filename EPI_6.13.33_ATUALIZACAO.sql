BEGIN;
CREATE OR REPLACE FUNCTION public.xcmg_epi_catalogo_excluir(
  p_token text, p_id bigint
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp
AS '
BEGIN
  PERFORM public.xcmg_epi_uid(p_token,ARRAY[''epi_configurar'']);
  DELETE FROM public.xcmg_epi_catalogo WHERE id=p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION ''Item não encontrado.'';
  END IF;
END;
';

REVOKE ALL ON FUNCTION public.xcmg_epi_catalogo_excluir(text,bigint)
FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_epi_catalogo_excluir(text,bigint)
TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
