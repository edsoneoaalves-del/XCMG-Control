-- Correção documental de abono em férias confirmadas já iniciadas ou realizadas.
-- Não altera datas, status, aprovação, faltas nem gera novas programações.
begin;
create or replace function public.xcmg_ferias_corrigir_abono_v132(
 p_id bigint,p_colaborador bigint,p_periodo date,p_abono boolean,p_abono_anterior boolean,p_usuario text,p_motivo text
) returns bigint language plpgsql security definer set search_path=public,pg_temp as $$
declare
 c public.xcmg_colaboradores%rowtype;
 r public.xcmg_programacao_ferias%rowtype;
 abertura date; limite date; f integer; d integer; total integer; qtd integer;
 abonos integer; maior integer; menor integer; restante integer; anterior boolean;
begin
 if p_colaborador is null or p_periodo is null or p_abono is null or p_abono_anterior is null or nullif(btrim(p_motivo),'') is null then raise exception 'Informe identificação, abono e justificativa.'; end if;
 perform pg_advisory_xact_lock(p_colaborador);
 select * into strict c from public.xcmg_colaboradores where id=p_colaborador;
 select * into strict r from public.xcmg_programacao_ferias where id=p_id for update;
 if not coalesce(r.colaborador_id=c.id or (c.matricula<>'' and r.matricula=c.matricula),false) then raise exception 'Registro pertence a outro colaborador.'; end if;
 if r.inicio is null or r.fim is null or r.fim<r.inicio or r.inicio>(now() at time zone 'America/Sao_Paulo')::date or not (upper(coalesce(r.status_aprovacao,'')) in ('APROVADO','PROGRAMADO','APROVADO PELO RH','REALIZADO','EM FÉRIAS') or (lower(coalesce(r.origem,''))='registro' and upper(coalesce(r.status_aprovacao,'')) not in ('CANCELADO','NÃO APROVADO','REPROGRAMAR'))) then raise exception 'Registro não elegível para correção de abono.'; end if;
 if c.data_admissao is null or not exists(select 1 from generate_series(0,79) i where (c.data_admissao+make_interval(years=>i))::date=p_periodo) then raise exception 'Período incompatível com admissão.'; end if;
 abertura:=(p_periodo+interval '1 year')::date; limite:=(abertura+interval '1 year')::date-1;
 if (r.periodo_aquisitivo_inicio is not null and r.periodo_aquisitivo_inicio<>p_periodo) or (r.periodo_aquisitivo_inicio is null and r.inicio not between abertura and limite) then raise exception 'Período incompatível com o registro.'; end if;
 anterior:=upper(coalesce(r.abono,'')) in ('SIM','10','10 DIAS','8','8 DIAS','6','6 DIAS','4','4 DIAS');
 if anterior is distinct from p_abono_anterior then raise exception 'Registro alterado em outro dispositivo. Atualize a tela.'; end if;
 if anterior=p_abono then return p_id; end if;
 select coalesce((select faltas from public.xcmg_ferias_direitos where colaborador_id=p_colaborador and periodo_inicio=p_periodo),0) into f;
 d:=case when f<=5 then 30 when f<=14 then 24 when f<=23 then 18 when f<=32 then 12 else 0 end;
 select coalesce(sum(x.fim-x.inicio+1),0),count(*)::int,
 count(*) filter(where upper(coalesce(x.abono,'')) in ('SIM','10','10 DIAS','8','8 DIAS','6','6 DIAS','4','4 DIAS'))::int,
 coalesce(max(x.fim-x.inicio+1),0),coalesce(min(x.fim-x.inicio+1),999)
 into total,qtd,abonos,maior,menor from public.xcmg_programacao_ferias x
 where (x.colaborador_id=p_colaborador or (c.matricula<>'' and x.matricula=c.matricula))
 and x.id<>p_id and upper(coalesce(x.status_aprovacao,'')) not in ('CANCELADO','NÃO APROVADO','REPROGRAMAR')
 and (x.periodo_aquisitivo_inicio=p_periodo or (x.periodo_aquisitivo_inicio is null and x.inicio between abertura and limite));
 total:=total+r.fim-r.inicio+1; qtd:=qtd+1; maior:=greatest(maior,r.fim-r.inicio+1); menor:=least(menor,r.fim-r.inicio+1);
 if p_abono then abonos:=abonos+1; end if;
 restante:=d-total-(case when abonos>0 then d/3 else 0 end);
 if restante<0 or abonos>1 then raise exception 'Saldo insuficiente ou abono duplicado.'; end if;
 if qtd>3 or (not(qtd=1 and restante=0) and (menor<5 or (maior<14 and restante<14) or (restante between 1 and 4) or (qtd=3 and restante>0))) then raise exception 'Fracionamento inválido.'; end if;
 update public.xcmg_programacao_ferias set abono=case when p_abono then 'SIM' else 'NÃO' end,atualizado_em=now() where id=p_id;
 insert into public.xcmg_ferias_historico(programacao_id,acao,status_anterior,status_novo,usuario,observacao)
 values(p_id,'CORREÇÃO DE ABONO',coalesce(r.status_aprovacao,''),coalesce(r.status_aprovacao,''),coalesce(p_usuario,'Usuário'),concat('Abono ',r.abono,' → ',case when p_abono then 'SIM' else 'NÃO' end,'. ',p_motivo));
 return p_id;
end $$;
revoke all on function public.xcmg_ferias_corrigir_abono_v132(bigint,bigint,date,boolean,boolean,text,text) from public;
grant execute on function public.xcmg_ferias_corrigir_abono_v132(bigint,bigint,date,boolean,boolean,text,text) to anon,authenticated;
notify pgrst,'reload schema';
commit;
