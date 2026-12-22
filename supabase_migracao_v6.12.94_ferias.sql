-- XCMG CONTROL 6.12.94. Executar uma vez, antes de publicar a nova versão.
-- Migração aditiva, sem excluir ou alterar programações existentes.
begin;
alter table public.xcmg_programacao_ferias add column if not exists periodo_aquisitivo_inicio date;
alter table public.xcmg_programacao_ferias add column if not exists concordancia_fracionamento boolean not null default false;
create table if not exists public.xcmg_ferias_direitos (
 colaborador_id bigint not null references public.xcmg_colaboradores(id) on delete restrict,
 periodo_inicio date not null,
 faltas integer not null default 0 check(faltas between 0 and 366),
 atualizado_em timestamptz not null default now(),
 primary key(colaborador_id,periodo_inicio)
);
create table if not exists public.xcmg_ferias_direitos_historico (
 id bigint generated always as identity primary key,
 colaborador_id bigint not null references public.xcmg_colaboradores(id) on delete restrict,
 periodo_inicio date not null, faltas_anteriores integer not null, faltas_novas integer not null,
 usuario text not null, motivo text not null, created_at timestamptz not null default now()
);
alter table public.xcmg_ferias_direitos enable row level security;
alter table public.xcmg_ferias_direitos_historico enable row level security;
drop policy if exists xcmg_ferias_direitos_acesso on public.xcmg_ferias_direitos;
create policy xcmg_ferias_direitos_acesso on public.xcmg_ferias_direitos for select to anon,authenticated using (true);
drop policy if exists xcmg_ferias_direitos_hist_acesso on public.xcmg_ferias_direitos_historico;
create policy xcmg_ferias_direitos_hist_acesso on public.xcmg_ferias_direitos_historico for select to anon,authenticated using (true);
grant select on public.xcmg_ferias_direitos,public.xcmg_ferias_direitos_historico to anon,authenticated;
do $$ begin alter publication supabase_realtime add table public.xcmg_ferias_direitos; exception when duplicate_object then null; end $$;

-- A alteração do direito, a programação e o histórico são uma única transação.
-- Mantém o modelo de acesso do aplicativo existente (login/permissões no cliente).
create or replace function public.xcmg_ferias_salvar_v94(
 p_colaborador bigint, p_periodo date, p_faltas integer, p_programacao jsonb,
 p_id bigint, p_usuario text, p_motivo text
) returns bigint language plpgsql security definer set search_path=public,pg_temp as $$
declare
 c public.xcmg_colaboradores%rowtype;
 v public.xcmg_programacao_ferias%rowtype;
 antigo public.xcmg_programacao_ferias%rowtype;
 d integer; anterior integer; total integer; qtd integer; abonos integer; maior integer; menor integer;
 restante integer; abono_dias integer; abertura date; limite date; resultado bigint;
begin
 if p_faltas is null or p_faltas not between 0 and 366 or p_periodo is null then raise exception 'Faltas ou período inválido.'; end if;
 perform pg_advisory_xact_lock(p_colaborador);
 select * into strict c from public.xcmg_colaboradores where id=p_colaborador;
 if c.data_admissao is null or p_periodo<c.data_admissao or not exists(
 select 1 from generate_series(0,79) i where (c.data_admissao + make_interval(years=>i))::date=p_periodo
 ) then raise exception 'Período aquisitivo incompatível com a admissão.'; end if;
 abertura:=(p_periodo+interval '1 year')::date; limite:=(abertura+interval '1 year')::date-1;
 d:=case when p_faltas<=5 then 30 when p_faltas<=14 then 24 when p_faltas<=23 then 18 when p_faltas<=32 then 12 else 0 end;
 select coalesce((select faltas from public.xcmg_ferias_direitos where colaborador_id=p_colaborador and periodo_inicio=p_periodo),0) into anterior;
 if anterior<>p_faltas and nullif(btrim(p_motivo),'') is null then raise exception 'Justificativa obrigatória para alterar faltas.'; end if;
 if p_programacao is null and abertura>current_date then raise exception 'Período aquisitivo ainda não encerrado.'; end if;
 if p_programacao is not null then
  v:=jsonb_populate_record(null::public.xcmg_programacao_ferias,p_programacao);
  if v.colaborador_id is distinct from p_colaborador or v.inicio is null or v.fim is null or v.inicio<abertura or v.fim>limite or v.fim<v.inicio or v.dias is distinct from (v.fim-v.inicio+1) or v.retorno is distinct from v.fim+1 then raise exception 'Datas ou quantidade de dias inválidas para o período.'; end if;
  if p_id is not null then
   select * into strict antigo from public.xcmg_programacao_ferias where id=p_id;
   if not coalesce((antigo.colaborador_id=p_colaborador or (c.matricula<>'' and antigo.matricula=c.matricula)),false) then raise exception 'Registro pertence a outro colaborador.'; end if;
   if antigo.inicio<=current_date and upper(antigo.status_aprovacao) not in ('CANCELADO','NÃO APROVADO','REPROGRAMAR') then raise exception 'Férias em andamento/realizadas: altere somente faltas.'; end if;
   if (antigo.periodo_aquisitivo_inicio is not null and antigo.periodo_aquisitivo_inicio<>p_periodo) or (antigo.periodo_aquisitivo_inicio is null and antigo.inicio not between abertura and limite) then raise exception 'Não altere o ciclo de uma programação existente.'; end if;
  end if;
  if exists(select 1 from public.xcmg_programacao_ferias r where (r.colaborador_id=p_colaborador or (c.matricula<>'' and r.matricula=c.matricula)) and r.id is distinct from p_id and upper(r.status_aprovacao) not in ('CANCELADO','NÃO APROVADO','REPROGRAMAR') and r.inicio<=v.fim and r.fim>=v.inicio) then raise exception 'Já existem férias sobrepostas para o colaborador.'; end if;
 end if;
 select coalesce(sum(r.fim-r.inicio+1),0),count(*)::int,
 count(*) filter(where upper(r.abono) in ('SIM','10','10 DIAS','8','8 DIAS','6','6 DIAS','4','4 DIAS'))::int,
 coalesce(max(r.fim-r.inicio+1),0),coalesce(min(r.fim-r.inicio+1),999)
 into total,qtd,abonos,maior,menor
 from public.xcmg_programacao_ferias r
 where (r.colaborador_id=p_colaborador or (c.matricula<>'' and r.matricula=c.matricula))
 and (p_programacao is null or r.id is distinct from p_id)
 and upper(r.status_aprovacao) not in ('CANCELADO','NÃO APROVADO','REPROGRAMAR')
 and (r.periodo_aquisitivo_inicio=p_periodo or (r.periodo_aquisitivo_inicio is null and r.inicio between abertura and limite));
 if p_programacao is not null then
  total:=total+v.dias; qtd:=qtd+1; maior:=greatest(maior,v.dias); menor:=least(menor,v.dias);
  if upper(v.abono)='SIM' then abonos:=abonos+1; end if;
 end if;
 abono_dias:=case when abonos>0 then d/3 else 0 end; restante:=d-total-abono_dias;
 if restante<0 or abonos>1 then raise exception 'Saldo insuficiente ou abono duplicado.'; end if;
 if p_programacao is not null then
  if qtd>3 or (not(qtd=1 and restante=0) and (menor<5 or (maior<14 and restante<14) or (restante between 1 and 4) or (qtd=3 and restante>0))) then raise exception 'Fracionamento inválido: até três parcelas, uma de 14 dias e demais de pelo menos 5.'; end if;
  if (qtd>1 or restante>0) and not coalesce(v.concordancia_fracionamento,false) then raise exception 'Concordância do colaborador obrigatória.'; end if;
 end if;
 insert into public.xcmg_ferias_direitos(colaborador_id,periodo_inicio,faltas) values(p_colaborador,p_periodo,p_faltas)
 on conflict(colaborador_id,periodo_inicio) do update set faltas=excluded.faltas,atualizado_em=now();
 if anterior<>p_faltas then
  insert into public.xcmg_ferias_direitos_historico(colaborador_id,periodo_inicio,faltas_anteriores,faltas_novas,usuario,motivo)
  values(p_colaborador,p_periodo,anterior,p_faltas,coalesce(p_usuario,'Usuário'),coalesce(p_motivo,''));
 end if;
 if p_programacao is null then return null; end if;
 if p_id is null then
  insert into public.xcmg_programacao_ferias(nome_chave,nome_completo,matricula,funcao,area,inicio,fim,retorno,origem,colaborador_id,data_admissao,dias,abono,decimo_terceiro,status_aprovacao,observacao,justificativa_conflito,periodo_aquisitivo_inicio,concordancia_fracionamento)
  values(v.nome_chave,v.nome_completo,v.matricula,v.funcao,v.area,v.inicio,v.fim,v.retorno,'aplicativo',p_colaborador,c.data_admissao,v.dias,v.abono,v.decimo_terceiro,'PRÉ-PROGRAMADO',v.observacao,v.justificativa_conflito,p_periodo,coalesce(v.concordancia_fracionamento,false)) returning id into resultado;
 else
  update public.xcmg_programacao_ferias set nome_chave=v.nome_chave,nome_completo=v.nome_completo,matricula=v.matricula,funcao=v.funcao,area=v.area,inicio=v.inicio,fim=v.fim,retorno=v.retorno,origem='aplicativo',colaborador_id=p_colaborador,data_admissao=c.data_admissao,dias=v.dias,abono=v.abono,decimo_terceiro=v.decimo_terceiro,status_aprovacao='PRÉ-PROGRAMADO',observacao=v.observacao,justificativa_conflito=v.justificativa_conflito,periodo_aquisitivo_inicio=p_periodo,concordancia_fracionamento=coalesce(v.concordancia_fracionamento,false),atualizado_em=now(),aprovado_por='',aprovado_em=null where id=p_id returning id into resultado;
 end if;
 insert into public.xcmg_ferias_historico(programacao_id,acao,status_anterior,status_novo,usuario,observacao)
 values(resultado,case when p_id is null then 'CADASTRO' else 'EDIÇÃO' end,coalesce(antigo.status_aprovacao,''),'PRÉ-PROGRAMADO',coalesce(p_usuario,'Usuário'),coalesce(p_motivo,''));
 return resultado;
end $$;
revoke all on function public.xcmg_ferias_salvar_v94(bigint,date,integer,jsonb,bigint,text,text) from public;
grant execute on function public.xcmg_ferias_salvar_v94(bigint,date,integer,jsonb,bigint,text,text) to anon,authenticated;
notify pgrst,'reload schema';
commit;
