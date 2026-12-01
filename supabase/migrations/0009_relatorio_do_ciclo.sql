-- Relatório do ciclo: acompanhamento aluno ↔ personal, ciclos, itens (treinos,
-- avaliações e assinaturas) e o código com que o personal entra sem conta.
--
-- As tabelas não têm policy nenhuma: tudo passa pelas funções abaixo, que
-- conferem quem pede e o que aquela pessoa pode mudar. Com acesso direto, o
-- aluno conseguiria gravar a avaliação ou a assinatura do personal.

create table if not exists acompanhamentos (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null references auth.users on delete cascade,
  aluno_nome text not null,
  -- O personal não tem conta: este id é a identidade dele neste acompanhamento.
  personal_id uuid not null default gen_random_uuid(),
  personal_nome text not null,
  academia text not null,
  inicio date not null,
  fim date not null,
  encerrado_em date,
  criado_em timestamptz not null default now(),
  check (fim > inicio)
);
create index if not exists acompanhamentos_aluno_idx on acompanhamentos (aluno_id);

create table if not exists ciclos (
  id uuid primary key default gen_random_uuid(),
  acompanhamento_id uuid not null references acompanhamentos on delete cascade,
  titulo text not null check (char_length(titulo) between 1 and 80),
  inicio date not null,
  fim date not null,
  horas_minimas numeric(6,2) not null check (horas_minimas > 0),
  horas_periodo numeric(6,2) not null,
  status text not null default 'em_andamento'
    check (status in ('em_andamento', 'aguardando_aprovacao', 'aprovado', 'devolvido')),
  -- [{ motivo, em }]
  devolucoes jsonb not null default '[]',
  aprovado_em timestamptz,
  criado_em timestamptz not null default now(),
  check (fim >= inicio),
  check (horas_minimas <= horas_periodo)
);
create index if not exists ciclos_acompanhamento_idx on ciclos (acompanhamento_id);

create table if not exists ciclo_itens (
  ciclo_id uuid not null references ciclos on delete cascade,
  -- id da atividade, 'avaliacao:aluno', 'assinatura:personal'…
  chave text not null check (char_length(chave) between 1 and 60),
  tipo text not null check (tipo in ('atividade', 'avaliacao', 'assinatura')),
  dados jsonb not null,
  criado_em timestamptz not null default now(),
  primary key (ciclo_id, chave)
);

-- Só o hash do código: quem lê o banco não consegue entrar com ele.
create table if not exists codigos_personal (
  hash text primary key,
  acompanhamento_id uuid not null references acompanhamentos on delete cascade,
  emitido_em timestamptz not null default now(),
  expira_em timestamptz not null,
  revogado_em timestamptz
);
create index if not exists codigos_personal_acomp_idx on codigos_personal (acompanhamento_id);

alter table acompanhamentos enable row level security;
alter table ciclos enable row level security;
alter table ciclo_itens enable row level security;
alter table codigos_personal enable row level security;
revoke all on acompanhamentos, ciclos, ciclo_itens, codigos_personal from anon, authenticated;

-- ───────────── internas (ninguém chama de fora) ─────────────

create or replace function _ciclo_hash(p_codigo text)
returns text language sql immutable set search_path = public, pg_temp as $$
  select encode(sha256(convert_to(upper(trim(p_codigo)), 'UTF8')), 'hex');
$$;

-- Papel de quem chama naquele acompanhamento; null = não participa. Com código
-- vale só o código: uma conta logada no mesmo aparelho não empresta o papel dela.
create or replace function _ciclo_papel(p_acompanhamento uuid, p_codigo text)
returns text language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if p_codigo is not null then
    if exists (
      select 1 from codigos_personal c
      join acompanhamentos a on a.id = c.acompanhamento_id
      where c.hash = _ciclo_hash(p_codigo) and c.acompanhamento_id = p_acompanhamento
        and c.revogado_em is null and c.expira_em > now() and a.encerrado_em is null
    ) then return 'personal'; end if;
    return null;
  end if;
  if auth.uid() is null then return null; end if;
  -- Aluno antes de coordenação: ninguém aprova o próprio relatório.
  if exists (select 1 from acompanhamentos where id = p_acompanhamento and aluno_id = auth.uid()) then
    return 'aluno';
  end if;
  if auth.jwt() -> 'app_metadata' ->> 'papel' = 'coordenacao' then return 'coordenacao'; end if;
  return null;
end;
$$;

create or replace function _ciclo_json(p_ciclo uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', c.id, 'acompanhamentoId', c.acompanhamento_id,
    'alunoId', a.aluno_id, 'personalId', a.personal_id,
    'titulo', c.titulo, 'inicio', c.inicio, 'fim', c.fim,
    'horasMinimas', c.horas_minimas, 'horasPeriodo', c.horas_periodo,
    'status', c.status, 'devolucoes', c.devolucoes, 'aprovadoEm', c.aprovado_em,
    'itens', coalesce((
      select jsonb_agg(jsonb_build_object('chave', i.chave, 'tipo', i.tipo, 'dados', i.dados) order by i.criado_em, i.chave)
      from ciclo_itens i where i.ciclo_id = c.id), '[]'::jsonb),
    'acompanhamento', jsonb_build_object(
      'id', a.id, 'alunoId', a.aluno_id, 'alunoNome', a.aluno_nome,
      'personalId', a.personal_id, 'personalNome', a.personal_nome,
      'academia', a.academia, 'inicio', a.inicio, 'fim', a.fim, 'encerradoEm', a.encerrado_em)
  )
  from ciclos c join acompanhamentos a on a.id = c.acompanhamento_id
  where c.id = p_ciclo;
$$;

-- Confere o conteúdo de um item (as mesmas regras do domínio do app).
create or replace function _ciclo_validar_item(p_ciclo ciclos, p_tipo text, p_dados jsonb)
returns void language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_criterio jsonb;
  v_nota numeric;
begin
  if p_tipo = 'atividade' then
    if (p_dados ->> 'data')::date is null
       or (p_dados ->> 'data')::date not between p_ciclo.inicio and p_ciclo.fim then
      raise exception 'O treino está fora das datas do ciclo.';
    end if;
    if coalesce((p_dados ->> 'horas')::numeric, 0) <= 0 or (p_dados ->> 'horas')::numeric > 4 then
      raise exception 'Um treino dura entre 0 e 4 horas.';
    end if;
    if char_length(coalesce(p_dados ->> 'descricao', '')) not between 3 and 300 then
      raise exception 'Descreva o treino (de 3 a 300 letras).';
    end if;
  elsif p_tipo = 'avaliacao' then
    if jsonb_typeof(p_dados -> 'criterios') is distinct from 'array'
       or jsonb_array_length(p_dados -> 'criterios') not between 1 and 20 then
      raise exception 'Avalie pelo menos um critério.';
    end if;
    for v_criterio in select * from jsonb_array_elements(p_dados -> 'criterios') loop
      v_nota := (v_criterio ->> 'nota')::numeric;
      if v_nota is null or v_nota not between 0 and 10 or v_nota * 2 <> trunc(v_nota * 2) then
        raise exception 'Nota inválida: use de 0 a 10, de 0,5 em 0,5.';
      end if;
      if char_length(coalesce(v_criterio ->> 'nome', '')) not between 1 and 80 then
        raise exception 'O critério precisa de um nome.';
      end if;
    end loop;
    if char_length(coalesce(p_dados ->> 'comentario', '')) > 500 then
      raise exception 'Comentário passa de 500 caracteres.';
    end if;
  else
    if char_length(coalesce(p_dados ->> 'base64', '')) not between 24 and 200000
       or (p_dados ->> 'base64') !~ '^[A-Za-z0-9+/]+={0,2}$' then
      raise exception 'Assinatura vazia ou grande demais.';
    end if;
  end if;
end;
$$;

-- ───────────── chamadas pelo app ─────────────

create or replace function abrir_ciclo(p_dados jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_acomp uuid;
  v_ciclo uuid;
  v_inicio date := (p_dados ->> 'inicio')::date;
  v_fim date := (p_dados ->> 'fim')::date;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  if (select count(*) from acompanhamentos where aluno_id = auth.uid()) >= 60 then
    raise exception 'Você chegou ao limite de ciclos.';
  end if;
  if char_length(trim(coalesce(p_dados ->> 'personalNome', ''))) not between 2 and 80
     or char_length(trim(coalesce(p_dados ->> 'academia', ''))) not between 2 and 80
     or char_length(trim(coalesce(p_dados ->> 'alunoNome', ''))) not between 1 and 80 then
    raise exception 'Preencha o nome do personal e a academia.';
  end if;
  if v_fim - v_inicio > 366 then raise exception 'Um ciclo dura no máximo um ano.'; end if;

  -- 60 dias depois do fim do ciclo ainda dá pra avaliar, assinar e corrigir.
  insert into acompanhamentos (aluno_id, aluno_nome, personal_nome, academia, inicio, fim)
  values (auth.uid(), trim(p_dados ->> 'alunoNome'), trim(p_dados ->> 'personalNome'),
          trim(p_dados ->> 'academia'), least(v_inicio, (now() - interval '1 day')::date), v_fim + 60)
  returning id into v_acomp;

  insert into ciclos (acompanhamento_id, titulo, inicio, fim, horas_minimas, horas_periodo)
  values (v_acomp, trim(p_dados ->> 'titulo'), v_inicio, v_fim,
          (p_dados ->> 'horasMinimas')::numeric, (p_dados ->> 'horasPeriodo')::numeric)
  returning id into v_ciclo;

  return _ciclo_json(v_ciclo);
end;
$$;

create or replace function listar_ciclos(p_codigo text default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  return coalesce((
    select jsonb_agg(_ciclo_json(c.id) order by c.inicio desc)
    from ciclos c
    where _ciclo_papel(c.acompanhamento_id, p_codigo) is not null
  ), '[]'::jsonb);
end;
$$;

-- Recebe os itens pendentes de quem chama, tudo ou nada. A ordem importa:
-- treinos e avaliações antes da assinatura, que depende deles.
create or replace function enviar_itens_ciclo(p_ciclo uuid, p_itens jsonb, p_codigo text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  c ciclos;
  v_papel text;
  v_item record;
  v_existente jsonb;
  v_horas numeric;
begin
  select * into c from ciclos where id = p_ciclo for update;
  v_papel := case when c.id is null then null else _ciclo_papel(c.acompanhamento_id, p_codigo) end;
  if v_papel is null then raise exception 'Ciclo não encontrado.' using errcode = '42501'; end if;
  if jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens) not between 1 and 400 then
    raise exception 'Nada para enviar.';
  end if;

  for v_item in
    select i ->> 'chave' as chave, i ->> 'tipo' as tipo, i -> 'dados' as dados
    from jsonb_array_elements(p_itens) i
    order by case i ->> 'tipo' when 'atividade' then 0 when 'avaliacao' then 1 else 2 end
  loop
    -- Cada um só mexe no que é seu.
    if not (
      (v_papel = 'aluno' and v_item.tipo = 'atividade' and v_item.chave !~ ':')
      or (v_papel in ('aluno', 'personal') and v_item.tipo = 'avaliacao' and v_item.chave = 'avaliacao:' || v_papel)
      or (v_papel in ('aluno', 'personal') and v_item.tipo = 'assinatura' and v_item.chave = 'assinatura:' || v_papel)
    ) then
      raise exception 'Você não pode enviar este item.' using errcode = '42501';
    end if;

    -- Reenvio do que já chegou (a resposta se perdeu): não é erro.
    select dados into v_existente from ciclo_itens where ciclo_id = p_ciclo and chave = v_item.chave;
    if found and v_existente = v_item.dados then continue; end if;

    if c.status not in ('em_andamento', 'devolvido') then
      raise exception 'Este relatório não está mais aberto.';
    end if;
    perform _ciclo_validar_item(c, v_item.tipo, v_item.dados);

    if v_item.tipo = 'assinatura' then
      if v_existente is not null then raise exception 'Este relatório já foi assinado por você.'; end if;
      select coalesce(sum((dados ->> 'horas')::numeric), 0) into v_horas
        from ciclo_itens where ciclo_id = p_ciclo and tipo = 'atividade';
      if v_horas < c.horas_minimas then raise exception 'Faltam horas de treino para assinar.'; end if;
      if (select count(*) from ciclo_itens where ciclo_id = p_ciclo and tipo = 'avaliacao') < 2 then
        raise exception 'Faltam avaliações para assinar.';
      end if;
    elsif exists (select 1 from ciclo_itens where ciclo_id = p_ciclo and tipo = 'assinatura') then
      raise exception 'Relatório já assinado: não dá mais para mudar (peça a devolução).';
    end if;

    insert into ciclo_itens (ciclo_id, chave, tipo, dados)
    values (p_ciclo, v_item.chave, v_item.tipo, v_item.dados)
    on conflict (ciclo_id, chave) do update set dados = excluded.dados;

    if v_item.tipo = 'atividade' then
      select sum((dados ->> 'horas')::numeric) into v_horas
        from ciclo_itens where ciclo_id = p_ciclo and tipo = 'atividade';
      if v_horas > c.horas_periodo then raise exception 'As horas passam do que o período comporta.'; end if;
    end if;
  end loop;

  if (select count(*) from ciclo_itens where ciclo_id = p_ciclo and tipo = 'assinatura') = 2
     and c.status in ('em_andamento', 'devolvido') then
    update ciclos set status = 'aguardando_aprovacao' where id = p_ciclo;
  end if;
  return _ciclo_json(p_ciclo);
end;
$$;

-- A coordenação aprova, ou devolve com motivo (o que apaga as assinaturas).
create or replace function decidir_ciclo(p_ciclo uuid, p_aprovar boolean, p_motivo text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  c ciclos;
begin
  select * into c from ciclos where id = p_ciclo for update;
  if c.id is null or _ciclo_papel(c.acompanhamento_id, null) is distinct from 'coordenacao' then
    raise exception 'Só a coordenação decide sobre relatórios.' using errcode = '42501';
  end if;
  if c.status <> 'aguardando_aprovacao' then
    raise exception 'Este relatório não está aguardando aprovação.';
  end if;
  if p_aprovar is true then
    update ciclos set status = 'aprovado', aprovado_em = now() where id = p_ciclo;
  else
    if char_length(trim(coalesce(p_motivo, ''))) not between 10 and 500 then
      raise exception 'Explique o motivo (de 10 a 500 caracteres).';
    end if;
    delete from ciclo_itens where ciclo_id = p_ciclo and tipo = 'assinatura';
    update ciclos set status = 'devolvido',
      devolucoes = devolucoes || jsonb_build_object('motivo', trim(p_motivo), 'em', now())
      where id = p_ciclo;
  end if;
  return _ciclo_json(p_ciclo);
end;
$$;

-- Código novo do personal (vale 30 dias). Os anteriores deixam de valer.
create or replace function emitir_codigo_personal(p_acompanhamento uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  -- sem 0/O, 1/I/L e U: menos erro ao ditar
  v_alfabeto constant text := 'ABCDEFGHJKMNPQRSTVWXYZ23456789AB';
  v_bytes bytea := sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8'));
  v_codigo text := '';
  v_expira timestamptz := now() + interval '30 days';
begin
  if _ciclo_papel(p_acompanhamento, null) is distinct from 'aluno' then
    raise exception 'Só o aluno gera o código.' using errcode = '42501';
  end if;
  for i in 0..11 loop
    if i = 6 then v_codigo := v_codigo || '-'; end if;
    v_codigo := v_codigo || substr(v_alfabeto, (get_byte(v_bytes, i) % 30) + 1, 1);
  end loop;
  update codigos_personal set revogado_em = now()
    where acompanhamento_id = p_acompanhamento and revogado_em is null;
  insert into codigos_personal (hash, acompanhamento_id, expira_em)
    values (_ciclo_hash(v_codigo), p_acompanhamento, v_expira);
  return jsonb_build_object('codigo', v_codigo, 'expiraEm', v_expira);
end;
$$;

create or replace function revogar_codigo_personal(p_acompanhamento uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if _ciclo_papel(p_acompanhamento, null) is distinct from 'aluno' then
    raise exception 'Só o aluno revoga o código.' using errcode = '42501';
  end if;
  update codigos_personal set revogado_em = now()
    where acompanhamento_id = p_acompanhamento and revogado_em is null;
end;
$$;

-- O que o app precisa pra entrar com um código; null = código desconhecido.
create or replace function consultar_codigo_personal(p_codigo text)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'emitidoEm', c.emitido_em, 'expiraEm', c.expira_em, 'revogadoEm', c.revogado_em,
    'acompanhamento', jsonb_build_object(
      'id', a.id, 'alunoId', a.aluno_id, 'alunoNome', a.aluno_nome,
      'personalId', a.personal_id, 'personalNome', a.personal_nome,
      'academia', a.academia, 'inicio', a.inicio, 'fim', a.fim, 'encerradoEm', a.encerrado_em))
  from codigos_personal c join acompanhamentos a on a.id = c.acompanhamento_id
  where c.hash = _ciclo_hash(p_codigo);
$$;

revoke all on function _ciclo_hash(text), _ciclo_papel(uuid, text), _ciclo_json(uuid),
  _ciclo_validar_item(ciclos, text, jsonb) from public, anon, authenticated;
revoke all on function abrir_ciclo(jsonb), decidir_ciclo(uuid, boolean, text),
  emitir_codigo_personal(uuid), revogar_codigo_personal(uuid),
  listar_ciclos(text), enviar_itens_ciclo(uuid, jsonb, text), consultar_codigo_personal(text)
  from public, anon, authenticated;
grant execute on function abrir_ciclo(jsonb), decidir_ciclo(uuid, boolean, text),
  emitir_codigo_personal(uuid), revogar_codigo_personal(uuid) to authenticated;
-- O personal entra sem conta (anon): quem autoriza é o código.
grant execute on function listar_ciclos(text), enviar_itens_ciclo(uuid, jsonb, text),
  consultar_codigo_personal(text) to anon, authenticated;
