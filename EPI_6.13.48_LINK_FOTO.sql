-- XCMG CONTROL 6.13.48 - links diretos das fotos exportadas de EPI.
-- Executar o arquivo inteiro no SQL Editor, após a migração corrigida 6.13.42.
-- Usa o bucket público xcmg-ocorrencias já utilizado pelos atestados.
-- Não altera a visibilidade do bucket, não publica fotos ao executar a migração
-- e não modifica as fotos originais privadas nem as permissões do módulo.
BEGIN;

CREATE TABLE IF NOT EXISTS public.xcmg_epi_links_exportados (
 solicitacao_id bigint NOT NULL,
 posicao integer NOT NULL,
 objeto text NOT NULL UNIQUE CHECK (objeto ~ '^epi-documentos/[0-9a-f-]{36}[.]jpg$'),
 criado_por bigint NOT NULL,
 criado_em timestamptz NOT NULL DEFAULT now(),
 autorizado_ate timestamptz NOT NULL,
 PRIMARY KEY(solicitacao_id,posicao),
 FOREIGN KEY(solicitacao_id,posicao) REFERENCES public.xcmg_epi_fotos(solicitacao_id,posicao) ON DELETE CASCADE
);
ALTER TABLE public.xcmg_epi_links_exportados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.xcmg_epi_links_exportados FROM PUBLIC,anon,authenticated;

-- Gera um nome aleatório para a cópia de uma foto de pedido entregue.
-- Retorna o mesmo endereço quando o arquivo já foi exportado.
CREATE OR REPLACE FUNCTION public.xcmg_epi_link_preparar(p_token text,p_id bigint,p_posicao integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS '
DECLARE
 v bigint;
 caminho text;
 pronto boolean;
BEGIN
 v := public.xcmg_epi_uid(p_token,ARRAY[''epi_receber'']);
 PERFORM public.xcmg_epi_uid(p_token,ARRAY[''epi_exportar'']);
 IF NOT EXISTS (
  SELECT 1 FROM public.xcmg_epi_fotos f
  JOIN public.xcmg_epi_solicitacoes s ON s.id=f.solicitacao_id
  WHERE f.solicitacao_id=p_id AND f.posicao=p_posicao
  AND s.status=''Entregue'' AND s.excluido_em IS NULL
 ) THEN RAISE EXCEPTION ''Foto do EPI entregue indisponível.''; END IF;
 IF NOT EXISTS (SELECT 1 FROM storage.buckets b WHERE b.id=''xcmg-ocorrencias'' AND b.public) THEN
  RAISE EXCEPTION ''O bucket de anexos dos registros não está público ou não existe. Avise o administrador.'';
 END IF;
 INSERT INTO public.xcmg_epi_links_exportados(solicitacao_id,posicao,objeto,criado_por,autorizado_ate)
 VALUES(p_id,p_posicao,''epi-documentos/''||pg_catalog.gen_random_uuid()::text||''.jpg'',v,clock_timestamp()+interval ''10 minutes'')
 ON CONFLICT(solicitacao_id,posicao) DO UPDATE SET autorizado_ate=CASE
  WHEN EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id=''xcmg-ocorrencias'' AND o.name=xcmg_epi_links_exportados.objeto)
  THEN clock_timestamp() ELSE clock_timestamp()+interval ''10 minutes'' END;
 caminho := (SELECT l.objeto FROM public.xcmg_epi_links_exportados l WHERE l.solicitacao_id=p_id AND l.posicao=p_posicao);
 pronto := EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id=''xcmg-ocorrencias'' AND o.name=caminho);
 RETURN jsonb_build_object(''objeto'',caminho,''pronto'',pronto);
END;
';

-- Permite apenas a criação do objeto aleatório reservado por uma sessão
-- autorizada. Não permite sobrescrita, listagem ou exclusão por clientes.
CREATE OR REPLACE FUNCTION public.xcmg_epi_link_upload_permitido(p_objeto text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS '
 SELECT EXISTS (
  SELECT 1 FROM public.xcmg_epi_links_exportados l
  JOIN public.xcmg_epi_solicitacoes s ON s.id=l.solicitacao_id
  WHERE l.objeto=p_objeto AND l.autorizado_ate>now()
  AND s.status=''Entregue'' AND s.excluido_em IS NULL
 )
';
REVOKE ALL ON FUNCTION public.xcmg_epi_link_preparar(text,bigint,integer),public.xcmg_epi_link_upload_permitido(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xcmg_epi_link_preparar(text,bigint,integer),public.xcmg_epi_link_upload_permitido(text) TO anon,authenticated;

-- Restringe exclusivamente o novo prefixo; as regras dos atestados e demais
-- objetos do bucket permanecem como estão. O endpoint público permite obter a
-- imagem pelo URL completo, mas clientes comuns não podem listar esse prefixo.
DROP POLICY IF EXISTS xcmg_epi_link_insert ON storage.objects;
CREATE POLICY xcmg_epi_link_insert ON storage.objects FOR INSERT TO anon,authenticated
 WITH CHECK (bucket_id='xcmg-ocorrencias' AND name LIKE 'epi-documentos/%' AND public.xcmg_epi_link_upload_permitido(name));
DROP POLICY IF EXISTS xcmg_epi_link_insert_guard ON storage.objects;
CREATE POLICY xcmg_epi_link_insert_guard ON storage.objects AS RESTRICTIVE FOR INSERT TO anon,authenticated
 WITH CHECK (NOT (bucket_id='xcmg-ocorrencias' AND name LIKE 'epi-documentos/%') OR public.xcmg_epi_link_upload_permitido(name));
DROP POLICY IF EXISTS xcmg_epi_link_no_list ON storage.objects;
CREATE POLICY xcmg_epi_link_no_list ON storage.objects AS RESTRICTIVE FOR SELECT TO anon,authenticated
 USING (NOT (bucket_id='xcmg-ocorrencias' AND name LIKE 'epi-documentos/%'));
DROP POLICY IF EXISTS xcmg_epi_link_no_update ON storage.objects;
CREATE POLICY xcmg_epi_link_no_update ON storage.objects AS RESTRICTIVE FOR UPDATE TO anon,authenticated
 USING (NOT (bucket_id='xcmg-ocorrencias' AND name LIKE 'epi-documentos/%'))
 WITH CHECK (NOT (bucket_id='xcmg-ocorrencias' AND name LIKE 'epi-documentos/%'));
DROP POLICY IF EXISTS xcmg_epi_link_no_delete ON storage.objects;
CREATE POLICY xcmg_epi_link_no_delete ON storage.objects AS RESTRICTIVE FOR DELETE TO anon,authenticated
 USING (NOT (bucket_id='xcmg-ocorrencias' AND name LIKE 'epi-documentos/%'));

NOTIFY pgrst,'reload schema';
COMMIT;
SELECT 'OK - EPI 6.13.48: links diretos de fotos habilitados' AS resultado;
