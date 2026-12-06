-- Fase D.1 — pareamento de TV por código (`/tv`).
--
-- Spec: docs/engenharia/tv-pairing-por-codigo.md
-- ADR:  docs/decisions/ADR-004-tv-pairing-por-codigo.md
--
-- O QUE MUDA
-- A TV deixa de depender de `?token=<uuid>` na URL e passa a usar uma
-- credencial de DISPOSITIVO guardada em cookie HttpOnly. O caminho antigo
-- (token da sala) continua válido — a migration é aditiva.
--
-- MODELO (aprovado pelo PO em 2026-12-01)
--   - uma principal + N secundárias por sala (`is_primary`, índice parcial);
--   - principal avança/tranca; secundária só espelha o vídeo;
--   - o código tem 6 dígitos, TTL de 10 min e é de uso único;
--   - o banco guarda só sha256(device_token); o token bruto fica no cookie.
--
-- PRECEDÊNCIA DE AUTORIZAÇÃO (`player_room_id` de 3 args)
--   1. `p_token`  → token da sala (legado; token errado NÃO cai para os outros);
--   2. `p_device_token_hash` → dispositivo pareado NA MESMA sala do código da
--      URL (cookie velho pode cair para sessão, para não travar participante);
--   3. sessão (`auth.uid()` dono/membro `approved`).
--
-- RPCs antigas continuam com a MESMA assinatura, delegando para funções
-- internas por `room_id` — é o que permite os overloads novos sem duplicar
-- regra. Os overloads novos NÃO têm `default` (lição do `reorder_queue`,
-- migration 20261014000001: default nos dois lados deixa a chamada ambígua).

-- ── Tabela ───────────────────────────────────────────────────────────────────
create type public.tv_pairing_status as enum (
  'pending', 'paired', 'expired', 'revoked'
);

create table public.tv_pairings (
  id                uuid primary key default gen_random_uuid(),
  code              text not null check (code ~ '^[0-9]{6}$'),
  device_token_hash text not null check (device_token_hash ~ '^[0-9a-f]{64}$'),
  room_id           uuid references public.rooms (id) on delete cascade,
  status            public.tv_pairing_status not null default 'pending',
  device_label      text,
  is_primary        boolean not null default false,
  claim_attempts    integer not null default 0,
  created_at        timestamptz not null default now(),
  -- null após parear/revogar (TTL vale só para pending).
  expires_at        timestamptz default now() + interval '10 minutes',
  paired_at         timestamptz,
  revoked_at        timestamptz,
  last_seen_at      timestamptz
);

-- Código ativo único: só `pending` disputa o código; ao expirar/revogar, ele
-- volta a ficar livre.
create unique index tv_pairings_pending_code_uidx
  on public.tv_pairings (code) where status = 'pending';

-- No máximo UMA principal por sala pareada.
create unique index tv_pairings_one_primary_per_room_uidx
  on public.tv_pairings (room_id) where status = 'paired' and is_primary;

create index tv_pairings_device_hash_idx on public.tv_pairings (device_token_hash);
create index tv_pairings_room_idx on public.tv_pairings (room_id);

alter table public.tv_pairings enable row level security;
-- Sem policies: nenhum acesso direto por PostgREST. Tudo via RPC security definer.
revoke all on table public.tv_pairings from anon, authenticated;

-- ── Núcleo do player por `room_id` (extraído das RPCs atuais) ────────────────
-- As funções abaixo são internas: as RPCs públicas (2/3 args) e os overloads
-- com dispositivo delegam para elas. `revoke all` + sem grant = não aparecem
-- para anon/authenticated no PostgREST.

create or replace function public.player_state_for_room(p_room_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
declare
  v_room public.rooms%rowtype;
  v_current public.queue_items%rowtype;
  v_pending integer;
begin
  select * into v_room from public.rooms where id = p_room_id;
  if v_room.id is null then
    return jsonb_build_object('ok', false, 'error', 'player inválido');
  end if;

  if v_room.current_item_id is not null then
    select * into v_current
    from public.queue_items
    where id = v_room.current_item_id;
  end if;

  select count(*) into v_pending
  from public.queue_items
  where room_id = p_room_id and status = 'pending';

  return jsonb_build_object(
    'ok', true,
    'room', jsonb_build_object(
      'code', v_room.code,
      'status', v_room.status,
      'playback_status', v_room.playback_status,
      'queue_approval_mode', v_room.queue_approval_mode,
      'require_song_confirmation', v_room.require_song_confirmation
    ),
    'current', case when v_current.id is null then null
      else public.player_item_payload(v_current) || jsonb_build_object(
        'started_at', v_room.current_item_started_at,
        'elapsed_seconds', case
          when v_room.playback_status = 'playing'
                and v_room.current_item_started_at is not null
          then floor(extract(epoch from (now() - v_room.current_item_started_at)))::integer
          else null
        end
      )
    end,
    'queue', coalesce((
      select jsonb_agg(public.player_item_payload(q) order by q.position)
      from public.queue_items q
      where q.room_id = p_room_id
        and (q.status = 'approved'
             or (q.status = 'playing' and q.id = v_room.current_item_id))
    ), '[]'::jsonb),
    'pending_count', v_pending
  );
end;
$$;

revoke all on function public.player_state_for_room(uuid) from public;

-- Estado do player por token/sessão (assinatura original, agora só delega).
create or replace function public.get_player_state(
  p_room_code text,
  p_token uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
declare
  v_room_id uuid;
begin
  v_room_id := public.player_room_id(p_room_code, p_token);
  if v_room_id is null then
    return jsonb_build_object('ok', false, 'error', 'player inválido');
  end if;
  return public.player_state_for_room(v_room_id);
end;
$$;

create or replace function public.claim_next_song_for_room(
  p_room_id uuid,
  p_finished_item_id uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_catalog
as $$
declare
  v_room public.rooms%rowtype;
  v_item public.queue_items%rowtype;
  v_claimed_id uuid;
begin
  select * into v_room from public.rooms where id = p_room_id;
  if v_room.id is null then
    return jsonb_build_object('ok', false, 'error', 'player inválido');
  end if;

  if v_room.status <> 'active' then
    return jsonb_build_object('ok', false, 'error', 'sala encerrada');
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('karaoke_queue:' || p_room_id::text, 0)
  );

  if v_room.current_item_id is not null then
    select * into v_item from public.queue_items where id = v_room.current_item_id;
  end if;

  if v_room.playback_status = 'paused' then
    return jsonb_build_object(
      'ok', true,
      'playback_status', v_room.playback_status,
      'item', public.player_item_payload(v_item)
    );
  end if;

  if p_finished_item_id is null then
    if v_room.current_item_id is not null then
      return jsonb_build_object(
        'ok', true,
        'playback_status', v_room.playback_status,
        'item', public.player_item_payload(v_item)
      );
    end if;
  elsif v_room.current_item_id is distinct from p_finished_item_id then
    return jsonb_build_object(
      'ok', true,
      'playback_status', v_room.playback_status,
      'item', public.player_item_payload(v_item),
      'already_advanced', true
    );
  else
    update public.queue_items
    set status = 'played'
    where id = p_finished_item_id and status = 'playing';
  end if;

  v_claimed_id := public.claim_next_queue_item(p_room_id);
  if v_claimed_id is not null then
    select * into v_item from public.queue_items where id = v_claimed_id;
  else
    v_item.id := null;
  end if;

  select * into v_room from public.rooms where id = p_room_id;

  return jsonb_build_object(
    'ok', true,
    'playback_status', v_room.playback_status,
    'item', case when v_item.id is null then null
      else public.player_item_payload(v_item)
    end
  );
end;
$$;

revoke all on function public.claim_next_song_for_room(uuid, uuid) from public;

-- Claim por token legado (assinatura original de 3 args).
-- REGRA (20261003000041, preservada aqui): sessão NUNCA avança a fila — só a TV
-- pelo token da sala. A porta de sessão existe só para LEITURA (get_player_state)
-- e para o dispositivo pareado usar o overload de 4 args. Sem este guard, um
-- membro/host logado podia avançar a fila chamando a RPC de 3 args com token nulo
-- (regressão registrada em 2026-12-01).
create or replace function public.claim_next_song(
  p_room_code text,
  p_token uuid default null,
  p_finished_item_id uuid default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_catalog
as $$
declare
  v_code text;
  v_room_id uuid;
begin
  v_code := upper(btrim(coalesce(p_room_code, '')));
  if v_code = '' then
    return jsonb_build_object('ok', false, 'error', 'player inválido');
  end if;

  if p_token is null then
    return jsonb_build_object(
      'ok', false,
      'error', 'só a TV avança a fila: o celular acompanha, não manda'
    );
  end if;

  select r.id into v_room_id
  from public.rooms r
  where r.code = v_code and r.player_token = p_token;
  if v_room_id is null then
    return jsonb_build_object('ok', false, 'error', 'player inválido');
  end if;

  return public.claim_next_song_for_room(v_room_id, p_finished_item_id);
end;
$$;

create or replace function public.release_current_item_for_room(p_room_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_catalog
as $$
declare
  v_room public.rooms%rowtype;
  v_released uuid;
begin
  select * into v_room from public.rooms where id = p_room_id;
  if v_room.id is null then
    return jsonb_build_object('ok', false, 'error', 'player inválido');
  end if;

  if v_room.status <> 'active' then
    return jsonb_build_object('ok', false, 'error', 'sala encerrada');
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('karaoke_queue:' || p_room_id::text, 0)
  );

  if v_room.current_item_id is null then
    return jsonb_build_object(
      'ok', true,
      'released', false,
      'playback_status', v_room.playback_status
    );
  end if;

  update public.queue_items
  set status = 'approved'::public.queue_item_status
  where id = v_room.current_item_id
    and status = 'playing'::public.queue_item_status
  returning id into v_released;

  update public.rooms
  set current_item_id = null,
      playback_status = 'idle'::public.playback_status,
      current_item_started_at = null
  where id = p_room_id;

  return jsonb_build_object(
    'ok', true,
    'released', v_released is not null,
    'playback_status', 'idle'::text
  );
end;
$$;

revoke all on function public.release_current_item_for_room(uuid) from public;

-- Release por token/sessão (assinatura original, agora só delega).
create or replace function public.release_current_item(
  p_room_code text,
  p_token uuid default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_catalog
as $$
declare
  v_room_id uuid;
begin
  v_room_id := public.player_room_id(p_room_code, p_token);
  if v_room_id is null then
    return jsonb_build_object('ok', false, 'error', 'player inválido');
  end if;
  return public.release_current_item_for_room(v_room_id);
end;
$$;

-- ── Portas de autorização ────────────────────────────────────────────────────

-- Pareamento → sala, se válido. Interna e read-only (`last_seen_at` é tocado
-- pelo overload de `get_player_state`, que é volatile).
create or replace function public.tv_room_id(p_device_token_hash text)
returns uuid
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select tp.room_id
  from public.tv_pairings tp
  join public.rooms r on r.id = tp.room_id
  where tp.device_token_hash = lower(btrim(coalesce(p_device_token_hash, '')))
    and tp.status = 'paired'
    and r.status = 'active'
  order by tp.paired_at desc nulls last
  limit 1;
$$;

revoke all on function public.tv_room_id(text) from public;

-- O dispositivo pareado é a principal da sala? (controla avançar/trancar)
create or replace function public.tv_is_primary(p_device_token_hash text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1
    from public.tv_pairings tp
    join public.rooms r on r.id = tp.room_id
    where tp.device_token_hash = lower(btrim(coalesce(p_device_token_hash, '')))
      and tp.status = 'paired'
      and tp.is_primary
      and r.status = 'active'
  );
$$;

revoke all on function public.tv_is_primary(text) from public;

-- Overload de 3 args: token OU dispositivo OU sessão, nesta ordem.
-- Sem `default` de propósito (ver cabeçalho). Fail-safe: se o device hash não
-- resolver ESTA sala, tenta a sessão — um cookie velho não pode trancar o
-- participante do lado de fora do player.
create or replace function public.player_room_id(
  p_room_code text,
  p_token uuid,
  p_device_token_hash text
)
returns uuid
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
declare
  v_code text;
  v_id uuid;
  v_uid uuid := auth.uid();
begin
  v_code := upper(btrim(coalesce(p_room_code, '')));
  if v_code = '' then
    return null;
  end if;

  -- Porta 1: token da sala. Errado = inválido, sem fallback.
  if p_token is not null then
    select r.id into v_id
    from public.rooms r
    where r.code = v_code and r.player_token = p_token;
    return v_id;
  end if;

  -- Porta 2: dispositivo pareado NA MESMA sala do código da URL.
  if p_device_token_hash is not null then
    select r.id into v_id
    from public.tv_pairings tp
    join public.rooms r on r.id = tp.room_id
    where tp.device_token_hash = lower(btrim(p_device_token_hash))
      and tp.status = 'paired'
      and r.code = v_code
      and r.status = 'active'
    order by tp.paired_at desc nulls last
    limit 1;
    if v_id is not null then
      return v_id;
    end if;
    -- Device inválido/revogado ou de outra sala: cai para a sessão abaixo.
  end if;

  -- Porta 3: sessão de quem está chamando (dono ou membro aprovado).
  if v_uid is null then
    return null;
  end if;

  select r.id into v_id
  from public.rooms r
  where r.code = v_code
    and (
      r.host_id = v_uid
      or exists (
        select 1
        from public.room_members m
        where m.room_id = r.id
          and m.user_id = v_uid
          and m.status = 'approved'
      )
    );

  return v_id;
end;
$$;

revoke all on function public.player_room_id(text, uuid, text) from public;

-- ── Overloads do player com credencial de dispositivo ────────────────────────

create or replace function public.get_player_state(
  p_room_code text,
  p_token uuid,
  p_device_token_hash text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_catalog
as $$
declare
  v_room_id uuid;
begin
  v_room_id := public.player_room_id(p_room_code, p_token, p_device_token_hash);
  if v_room_id is null then
    return jsonb_build_object('ok', false, 'error', 'player inválido');
  end if;

  -- "Vista por último" do painel: no máximo uma escrita por leitura de estado
  -- (poll de 5s da TV). Só quando o caminho foi realmente o do dispositivo.
  if p_token is null and p_device_token_hash is not null then
    update public.tv_pairings
    set last_seen_at = now()
    where device_token_hash = lower(btrim(p_device_token_hash))
      and status = 'paired'
      and room_id = v_room_id;
  end if;

  return public.player_state_for_room(v_room_id);
end;
$$;

create or replace function public.claim_next_song(
  p_room_code text,
  p_token uuid,
  p_finished_item_id uuid,
  p_device_token_hash text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_catalog
as $$
declare
  v_room_id uuid;
begin
  v_room_id := public.player_room_id(p_room_code, p_token, p_device_token_hash);
  if v_room_id is null then
    return jsonb_build_object('ok', false, 'error', 'player inválido');
  end if;

  -- Escrita por DISPOSITIVO exige principal; o token legado e a sessão (host)
  -- seguem como antes.
  if p_token is null and p_device_token_hash is not null then
    if not exists (
      select 1
      from public.tv_pairings
      where device_token_hash = lower(btrim(p_device_token_hash))
        and room_id = v_room_id
        and status = 'paired'
        and is_primary
    ) then
      return jsonb_build_object('ok', false, 'error', 'not_primary');
    end if;
  end if;

  return public.claim_next_song_for_room(v_room_id, p_finished_item_id);
end;
$$;

create or replace function public.release_current_item(
  p_room_code text,
  p_token uuid,
  p_device_token_hash text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_catalog
as $$
declare
  v_room_id uuid;
begin
  v_room_id := public.player_room_id(p_room_code, p_token, p_device_token_hash);
  if v_room_id is null then
    return jsonb_build_object('ok', false, 'error', 'player inválido');
  end if;

  if p_token is null and p_device_token_hash is not null then
    if not exists (
      select 1
      from public.tv_pairings
      where device_token_hash = lower(btrim(p_device_token_hash))
        and room_id = v_room_id
        and status = 'paired'
        and is_primary
    ) then
      return jsonb_build_object('ok', false, 'error', 'not_primary');
    end if;
  end if;

  return public.release_current_item_for_room(v_room_id);
end;
$$;

-- ── Criação e status (TV, anônima) ───────────────────────────────────────────

create or replace function public.tv_create_pairing(
  p_code text,
  p_device_token_hash text,
  p_device_label text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_catalog
as $$
declare
  v_code text := btrim(coalesce(p_code, ''));
  v_hash text := lower(btrim(coalesce(p_device_token_hash, '')));
  v_label text := nullif(btrim(coalesce(p_device_label, '')), '');
  v_id uuid;
  v_expires timestamptz;
begin
  if v_code !~ '^[0-9]{6}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_code');
  end if;
  if v_hash !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_device');
  end if;

  -- Reabrir a tela recicla o mesmo aparelho: pendentes antigos morrem aqui.
  update public.tv_pairings
  set status = 'expired'
  where device_token_hash = v_hash and status = 'pending';

  begin
    insert into public.tv_pairings (code, device_token_hash, device_label)
    values (v_code, v_hash, v_label)
    returning id, expires_at into v_id, v_expires;
  exception
    when unique_violation then
      return jsonb_build_object('ok', false, 'error', 'code_taken');
  end;

  return jsonb_build_object(
    'ok', true,
    'pairing_id', v_id,
    'code', v_code,
    'expires_at', v_expires
  );
end;
$$;

revoke all on function public.tv_create_pairing(text, text, text) from public;
grant execute on function public.tv_create_pairing(text, text, text)
  to anon, authenticated;

create or replace function public.tv_pairing_status(p_device_token_hash text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_catalog
as $$
declare
  v_hash text := lower(btrim(coalesce(p_device_token_hash, '')));
  v_row public.tv_pairings%rowtype;
  v_room public.rooms%rowtype;
begin
  if v_hash !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_device');
  end if;

  select * into v_row
  from public.tv_pairings
  where device_token_hash = v_hash
  order by created_at desc
  limit 1;

  if v_row.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  if v_row.status = 'pending' and v_row.expires_at < now() then
    update public.tv_pairings set status = 'expired' where id = v_row.id;
    v_row.status := 'expired';
  end if;

  if v_row.status <> 'paired' then
    return jsonb_build_object(
      'ok', true,
      'status', v_row.status,
      'code', v_row.code,
      'expires_at', v_row.expires_at
    );
  end if;

  select * into v_room from public.rooms where id = v_row.room_id;
  if v_room.id is null then
    return jsonb_build_object('ok', true, 'status', 'revoked');
  end if;

  -- "Vista por último" para o painel, no máximo 1 escrita por minuto por TV
  -- (o poll da `/tv` é de 3 s; não vale escrever a cada leitura).
  update public.tv_pairings
  set last_seen_at = now()
  where id = v_row.id
    and (v_row.last_seen_at is null or v_row.last_seen_at < now() - interval '1 minute');

  return jsonb_build_object(
    'ok', true,
    'status', 'paired',
    'room_code', v_room.code,
    'room_name', v_room.code,
    'room_status', v_room.status,
    'is_primary', v_row.is_primary,
    'device_label', v_row.device_label
  );
end;
$$;

revoke all on function public.tv_pairing_status(text) from public;
grant execute on function public.tv_pairing_status(text) to anon, authenticated;

-- ── Autorização pelo painel (host) ───────────────────────────────────────────

create or replace function public.tv_claim_pairing(p_code text, p_room_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_catalog
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := btrim(coalesce(p_code, ''));
  v_row public.tv_pairings%rowtype;
  v_room public.rooms%rowtype;
  v_has_primary boolean;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated');
  end if;
  if p_room_id is null or not public.is_host(p_room_id, v_uid) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if v_code !~ '^[0-9]{6}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_code');
  end if;

  -- Serializa claims da mesma sala: dois códigos não podem virar principal.
  perform pg_advisory_xact_lock(
    hashtextextended('karaoke_tv_room:' || p_room_id::text, 0)
  );

  select * into v_row
  from public.tv_pairings
  where code = v_code and status = 'pending'
  for update;

  if v_row.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  if v_row.claim_attempts >= 10 then
    return jsonb_build_object('ok', false, 'error', 'too_many_attempts');
  end if;
  update public.tv_pairings
  set claim_attempts = claim_attempts + 1
  where id = v_row.id;

  if v_row.expires_at < now() then
    update public.tv_pairings set status = 'expired' where id = v_row.id;
    return jsonb_build_object('ok', false, 'error', 'expired');
  end if;

  -- Uma TV pertence a UMA sala: reparear revoga os vínculos antigos do mesmo
  -- aparelho. Sem isso, o hash acumulava `paired` em salas diferentes e o
  -- `tv_is_primary` podia dizer "principal" olhando uma sala que a TV já deixou.
  update public.tv_pairings
  set status = 'revoked'
  where device_token_hash = v_row.device_token_hash
    and id <> v_row.id
    and status in ('pending', 'paired');

  select exists (
    select 1
    from public.tv_pairings
    where room_id = p_room_id and status = 'paired' and is_primary
  ) into v_has_primary;

  update public.tv_pairings
  set room_id = p_room_id,
      status = 'paired',
      paired_at = now(),
      expires_at = null,
      is_primary = not v_has_primary
  where id = v_row.id;

  select * into v_room from public.rooms where id = p_room_id;

  return jsonb_build_object(
    'ok', true,
    'room_code', v_room.code,
    'is_primary', not v_has_primary
  );
end;
$$;

revoke all on function public.tv_claim_pairing(text, uuid) from public;
grant execute on function public.tv_claim_pairing(text, uuid) to authenticated;

create or replace function public.tv_revoke_pairing(p_pairing_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_catalog
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.tv_pairings%rowtype;
  v_next uuid;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated');
  end if;

  select * into v_row from public.tv_pairings where id = p_pairing_id;
  if v_row.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_row.room_id is null or not public.is_host(v_row.room_id, v_uid) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('karaoke_tv_room:' || v_row.room_id::text, 0)
  );

  if v_row.status = 'revoked' then
    return jsonb_build_object('ok', true, 'revoked', false);
  end if;

  update public.tv_pairings
  set status = 'revoked', revoked_at = now(), is_primary = false
  where id = v_row.id;

  -- Promoção automática: a secundária mais antiga assume se a principal saiu.
  if v_row.status = 'paired' and v_row.is_primary then
    select id into v_next
    from public.tv_pairings
    where room_id = v_row.room_id
      and status = 'paired'
      and id <> v_row.id
    order by paired_at asc nulls last, created_at asc
    limit 1;

    if v_next is not null then
      update public.tv_pairings set is_primary = true where id = v_next;
    end if;
  end if;

  return jsonb_build_object('ok', true, 'revoked', true, 'promoted_id', v_next);
end;
$$;

revoke all on function public.tv_revoke_pairing(uuid) from public;
grant execute on function public.tv_revoke_pairing(uuid) to authenticated;

create or replace function public.tv_promote_pairing(p_pairing_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_catalog
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.tv_pairings%rowtype;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated');
  end if;

  select * into v_row from public.tv_pairings where id = p_pairing_id;
  if v_row.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_row.room_id is null or not public.is_host(v_row.room_id, v_uid) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if v_row.status <> 'paired' then
    return jsonb_build_object('ok', false, 'error', 'not_paired');
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('karaoke_tv_room:' || v_row.room_id::text, 0)
  );

  -- Rebaixa todas antes de promover: o índice parcial não pode ver duas.
  update public.tv_pairings
  set is_primary = false
  where room_id = v_row.room_id and status = 'paired' and is_primary;

  update public.tv_pairings set is_primary = true where id = v_row.id;

  return jsonb_build_object('ok', true, 'promoted_id', v_row.id);
end;
$$;

revoke all on function public.tv_promote_pairing(uuid) from public;
grant execute on function public.tv_promote_pairing(uuid) to authenticated;

create or replace function public.tv_rename_pairing(
  p_pairing_id uuid,
  p_device_label text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_catalog
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.tv_pairings%rowtype;
  v_label text := nullif(btrim(coalesce(p_device_label, '')), '');
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated');
  end if;

  select * into v_row from public.tv_pairings where id = p_pairing_id;
  if v_row.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_row.room_id is null or not public.is_host(v_row.room_id, v_uid) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if v_row.status <> 'paired' then
    return jsonb_build_object('ok', false, 'error', 'not_paired');
  end if;
  if v_label is not null and char_length(v_label) > 40 then
    return jsonb_build_object('ok', false, 'error', 'invalid_label');
  end if;

  update public.tv_pairings set device_label = v_label where id = v_row.id;

  return jsonb_build_object('ok', true, 'device_label', v_label);
end;
$$;

revoke all on function public.tv_rename_pairing(uuid, text) from public;
grant execute on function public.tv_rename_pairing(uuid, text) to authenticated;

create or replace function public.tv_list_pairings(p_room_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated');
  end if;
  if p_room_id is null or not public.is_host(p_room_id, v_uid) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  return jsonb_build_object(
    'ok', true,
    'pairings', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', tp.id,
          'device_label', tp.device_label,
          'is_primary', tp.is_primary,
          'status', tp.status,
          'created_at', tp.created_at,
          'paired_at', tp.paired_at,
          'last_seen_at', tp.last_seen_at
        )
        order by tp.is_primary desc, tp.paired_at asc nulls last, tp.created_at asc
      )
      from public.tv_pairings tp
      where tp.room_id = p_room_id and tp.status = 'paired'
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.tv_list_pairings(uuid) from public;
grant execute on function public.tv_list_pairings(uuid) to authenticated;

-- ── Grants das RPCs do player (assinaturas antigas + overloads novos) ────────
revoke all on function public.get_player_state(text, uuid) from public;
revoke all on function public.claim_next_song(text, uuid, uuid) from public;
revoke all on function public.release_current_item(text, uuid) from public;
revoke all on function public.get_player_state(text, uuid, text) from public;
revoke all on function public.claim_next_song(text, uuid, uuid, text) from public;
revoke all on function public.release_current_item(text, uuid, text) from public;

grant execute on function public.get_player_state(text, uuid) to anon, authenticated;
grant execute on function public.claim_next_song(text, uuid, uuid) to anon, authenticated;
grant execute on function public.release_current_item(text, uuid) to anon, authenticated;
grant execute on function public.get_player_state(text, uuid, text) to anon, authenticated;
grant execute on function public.claim_next_song(text, uuid, uuid, text) to anon, authenticated;
grant execute on function public.release_current_item(text, uuid, text) to anon, authenticated;

comment on table public.tv_pairings is
  'Credencial de dispositivo da TV (cookie HttpOnly). Guarda só sha256 do token; código de 6 dígitos, TTL 10 min, uma principal por sala. Spec docs/engenharia/tv-pairing-por-codigo.md.';
comment on function public.tv_create_pairing(text, text, text) is
  'TV anônima pede um código de 6 dígitos. Pendentes do mesmo device hash são expirados; colisão de código volta code_taken.';
comment on function public.tv_claim_pairing(text, uuid) is
  'Host vincula o código à própria sala. Primeiro pareado da sala vira principal; claim_attempts freia o chute.';
comment on function public.tv_promote_pairing(uuid) is
  'Host troca a TV principal da sala (rebaixa a atual antes de promover, para o índice parcial).';
comment on function public.tv_rename_pairing(uuid, text) is
  'Host edita o rótulo da TV (até 40 chars; vazio volta ao fallback "TV").';
comment on function public.get_player_state(text, uuid, text) is
  'Estado do player pelo device hash (cookie). Precedência token > dispositivo > sessão; só leitura.';

-- Cache de schema do PostgREST (lição do PGRST201, 27/09).
notify pgrst, 'reload schema';
