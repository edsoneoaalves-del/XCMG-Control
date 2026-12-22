-- XCMG Control v6.13.5: no máximo uma nova sugestão automática por colaborador e ano de início.
-- Requer v6.12.95; nenhuma linha existente é alterada.
begin;
create or replace function public.xcmg_ferias_gerar_v135(p_itens jsonb,p_usuario text,p_motivo text)
returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare item jsonb; c_id bigint; periodo date; faltas_atual integer; faltas_prev integer; n integer:=0; payload jsonb; inicio_ano date; fim_ano date; data_inicio date;
begin
 if jsonb_typeof(p_itens) is distinct from 'array' then raise exception 'Lote inválido.'; end if;
 if jsonb_array_length(p_itens)<1 or jsonb_array_length(p_itens)>500 then raise exception 'Lote deve conter de 1 a 500 linhas.'; end if;
 -- Ordem de locks consistente também para lotes simultâneos.
 for c_id in select distinct (x->>'colaborador')::bigint from jsonb_array_elements(p_itens) x order by 1 loop
   if c_id is null then raise exception 'Colaborador inválido.'; end if;
   perform pg_advisory_xact_lock(c_id);
 end loop;
 for item in select value from jsonb_array_elements(p_itens) loop
   c_id:=(item->>'colaborador')::bigint; periodo:=(item->>'periodo')::date; faltas_prev:=(item->>'faltas')::integer; payload:=item->'programacao';
   if c_id is null or periodo is null or faltas_prev is null or jsonb_typeof(payload) is distinct from 'object' then raise exception 'Linha inválida.'; end if;
   if not exists(select 1 from public.xcmg_colaboradores c where c.id=c_id and lower(btrim(coalesce(c.status,'')))='ativo') then raise exception 'Colaborador % não está ativo.',c_id; end if;
   data_inicio:=nullif(payload->>'inicio','')::date;
   if data_inicio is null then raise exception 'Data de início inválida.'; end if;
   inicio_ano:=date_trunc('year',data_inicio)::date;
   fim_ano:=(inicio_ano+interval '1 year')::date;
   -- A regra anual aplica-se somente ao lote automático. A RPC manual permanece intacta.
   if exists(
     select 1 from public.xcmg_programacao_ferias r
     join public.xcmg_colaboradores c on c.id=c_id
     where r.inicio>=inicio_ano and r.inicio<fim_ano
       and upper(btrim(coalesce(r.status_aprovacao,''))) not in ('CANCELADO','NÃO APROVADO','NAO APROVADO','REPROGRAMAR')
       and (r.colaborador_id=c_id or
         (r.colaborador_id is null and nullif(btrim(c.matricula),'') is not null and btrim(r.matricula)=btrim(c.matricula))
         or (r.colaborador_id is null and nullif(btrim(r.matricula),'') is null and nullif(btrim(r.nome_completo),'') is not null
             and upper(btrim(r.nome_completo))=upper(btrim(c.nome_completo))
             and (select count(*) from public.xcmg_colaboradores nc where upper(btrim(nc.nome_completo))=upper(btrim(c.nome_completo)))=1))
   ) then raise exception 'Colaborador % já possui programação no ano de início. Atualize a prévia; registros existentes foram preservados.',c_id; end if;
   select coalesce((select faltas from public.xcmg_ferias_direitos where colaborador_id=c_id and periodo_inicio=periodo),0) into faltas_atual;
   if faltas_atual<>faltas_prev then raise exception 'Direito de férias alterado em outro dispositivo. Gere uma nova prévia.'; end if;
   perform public.xcmg_ferias_salvar_v94(c_id,periodo,faltas_atual,payload,null,p_usuario,p_motivo);
   n:=n+1;
 end loop;
 return n;
end $$;
revoke all on function public.xcmg_ferias_gerar_v135(jsonb,text,text) from public;
grant execute on function public.xcmg_ferias_gerar_v135(jsonb,text,text) to anon,authenticated;

-- Proteção também para clientes anteriores, sem alterar cadastro manual.
create or replace function public.xcmg_ferias_gerar_v95(p_itens jsonb,p_usuario text,p_motivo text)
returns integer language sql security definer set search_path=public,pg_temp as $$
 select public.xcmg_ferias_gerar_v135(p_itens,p_usuario,p_motivo)
$$;
revoke all on function public.xcmg_ferias_gerar_v95(jsonb,text,text) from public;
grant execute on function public.xcmg_ferias_gerar_v95(jsonb,text,text) to anon,authenticated;
notify pgrst,'reload schema';
commit;
