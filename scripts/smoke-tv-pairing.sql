-- Smoke do pareamento de TV por código (Fase D.1).
--
-- Roda contra o seed (`npm run seed`): usa as salas KARAOKEDOZE e BARDAESQUINA
-- e o host real de KARAOKEDOZE. NÃO DESTRUTIVO: `begin` … `rollback`.
--
-- O que ele prova (o que os testes de UI não provam):
--   1. anon cria `pending` e lê o próprio status;
--   2. não-host NÃO consegue dar claim do código;
--   3. host dá claim → `paired`, primeiro vira principal;
--   4. dispositivo pareado lê o player da SUA sala (overload de 3 args);
--   5. código de outra sala na URL → inválido;
--   6. secundária é negada no claim/release (`not_primary`);
--   7. promoção troca a principal; revogar a principal promove a mais antiga;
--   8. expirado recusa e libera o código; `claim_attempts` freia o chute;
--   9. `?token=` legado continua funcionando;
--  10. regressão 00041: sessão NÃO avança fila pela assinatura legada 3-arg;
--  11. `tv_pairings` não é legível direto por anon.
--
-- Uso: node scripts/apply-sql.mjs scripts/smoke-tv-pairing.sql 15000
--
-- Regra de ouro (mesma do smoke-rls-audit): as RPCs devolvem `{ok:false,error}`
-- em vez de exceção; aqui a asserção é sobre o JSON/estado, nunca sobre
-- "não exception".

begin;

do $$
declare
  v_host uuid;
  v_room uuid;
  v_room_code text;
  v_token uuid;
  v_other_room uuid;
  v_other_code text;
  v_id uuid;
  v_json jsonb;
  v_count integer;
  v_err text;
  v_hash1 text := repeat('a', 64);
  v_hash2 text := repeat('b', 64);
  v_hash3 text := repeat('c', 64);
  v_hash4 text := repeat('d', 64);
  v_hash5 text := repeat('e', 64);
  v_code1 text := '654321';
  v_code2 text := '654322';
  v_code3 text := '654323';
  v_code4 text := '654324';
begin
  select id, host_id, code, player_token
    into v_room, v_host, v_room_code, v_token
  from public.rooms
  where code = 'KARAOKEDOZE';

  select id, code into v_other_room, v_other_code
  from public.rooms
  where code = 'BARDAESQUINA';

  if v_room is null or v_other_room is null or v_host is null or v_token is null then
    raise exception 'rode `npm run seed` antes (esperados KARAOKEDOZE/BARDAESQUINA com host/token)';
  end if;

  -- 1. anon cria pending
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  v_json := public.tv_create_pairing(v_code1, v_hash1, 'TV do palco');
  set local role postgres;

  if (v_json->>'ok')::boolean is not true then
    raise exception 'FALHOU 1 (anon cria pending): %', v_json;
  end if;

  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  v_json := public.tv_pairing_status(v_hash1);
  set local role postgres;

  if (v_json->>'status') <> 'pending' or (v_json->>'code') <> v_code1 then
    raise exception 'FALHOU 2 (status pending): %', v_json;
  end if;

  -- 2. não-host não dá claim
  set local role authenticated;
  perform set_config(
    'request.jwt.claims',
    '{"sub":"' || gen_random_uuid() || '","role":"authenticated"}',
    true
  );
  v_json := public.tv_claim_pairing(v_code1, v_room);
  set local role postgres;

  if (v_json->>'ok')::boolean is true or (v_json->>'error') <> 'forbidden' then
    raise exception 'FALHOU 3 (nao-host deu claim): %', v_json;
  end if;

  -- 3. host dá claim → paired + principal
  set local role authenticated;
  perform set_config(
    'request.jwt.claims',
    '{"sub":"' || v_host || '","role":"authenticated"}',
    true
  );
  v_json := public.tv_claim_pairing(v_code1, v_room);
  set local role postgres;

  if (v_json->>'ok')::boolean is not true
     or (v_json->>'is_primary')::boolean is not true then
    raise exception 'FALHOU 4 (host claim + principal): %', v_json;
  end if;

  select id into v_id from public.tv_pairings
  where device_token_hash = v_hash1 and status = 'paired';
  if v_id is null then
    raise exception 'FALHOU 4b (pareamento nao gravado)';
  end if;

  -- 4. dispositivo lê o player da própria sala
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  v_json := public.get_player_state(v_room_code, null, v_hash1);
  set local role postgres;

  if (v_json->>'ok')::boolean is not true or (v_json->'room'->>'code') <> v_room_code then
    raise exception 'FALHOU 5 (device le player): %', v_json;
  end if;

  -- 5. código de outra sala na URL → inválido
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  v_json := public.get_player_state(v_other_code, null, v_hash1);
  set local role postgres;

  if (v_json->>'ok')::boolean is true then
    raise exception 'FALHOU 6 (device de outra sala leu sala): %', v_json;
  end if;

  -- 6. principal avança e tranca
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  v_json := public.claim_next_song(v_room_code, null, null, v_hash1);
  set local role postgres;

  if (v_json->>'ok')::boolean is not true then
    raise exception 'FALHOU 7 (principal nao avancou): %', v_json;
  end if;

  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  v_json := public.release_current_item(v_room_code, null, v_hash1);
  set local role postgres;

  if (v_json->>'ok')::boolean is not true then
    raise exception 'FALHOU 8 (principal nao liberou): %', v_json;
  end if;

  -- 7. segunda TV entra como secundária e é negada no claim
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  v_json := public.tv_create_pairing(v_code2, v_hash2, 'TV do lounge');
  set local role postgres;
  if (v_json->>'ok')::boolean is not true then
    raise exception 'FALHOU 9 (anon cria 2o pending): %', v_json;
  end if;

  set local role authenticated;
  perform set_config(
    'request.jwt.claims',
    '{"sub":"' || v_host || '","role":"authenticated"}',
    true
  );
  v_json := public.tv_claim_pairing(v_code2, v_room);
  set local role postgres;

  if (v_json->>'ok')::boolean is not true
     or (v_json->>'is_primary')::boolean is true then
    raise exception 'FALHOU 10 (2a TV deveria ser secundaria): %', v_json;
  end if;

  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  v_json := public.claim_next_song(v_room_code, null, null, v_hash2);
  set local role postgres;

  if (v_json->>'error') <> 'not_primary' then
    raise exception 'FALHOU 11 (secundaria avancou): %', v_json;
  end if;

  -- 8. promoção manual troca a principal
  select id into v_id from public.tv_pairings
  where device_token_hash = v_hash2 and status = 'paired';

  set local role authenticated;
  perform set_config(
    'request.jwt.claims',
    '{"sub":"' || v_host || '","role":"authenticated"}',
    true
  );
  v_json := public.tv_promote_pairing(v_id);
  set local role postgres;

  if (v_json->>'ok')::boolean is not true then
    raise exception 'FALHOU 12 (promocao): %', v_json;
  end if;

  if not public.tv_is_primary(v_hash2) or public.tv_is_primary(v_hash1) then
    raise exception 'FALHOU 13 (principal nao trocou)';
  end if;

  -- 9. revogar a principal promove a secundária mais antiga (v_hash1)
  set local role authenticated;
  perform set_config(
    'request.jwt.claims',
    '{"sub":"' || v_host || '","role":"authenticated"}',
    true
  );
  v_json := public.tv_revoke_pairing(v_id);
  set local role postgres;

  if (v_json->>'ok')::boolean is not true then
    raise exception 'FALHOU 14 (revogacao): %', v_json;
  end if;

  if not public.tv_is_primary(v_hash1) then
    raise exception 'FALHOU 15 (fallback de principal nao promoveu)';
  end if;

  -- Revogada não lê mais o player, mesmo com o hash na mão.
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  v_json := public.get_player_state(v_room_code, null, v_hash2);
  set local role postgres;
  if (v_json->>'ok')::boolean is true then
    raise exception 'FALHOU 16 (TV revogada ainda leu o player): %', v_json;
  end if;

  -- 10. expirado recusa e libera o código
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  v_json := public.tv_create_pairing(v_code3, v_hash3, 'TV expirada');
  set local role postgres;
  if (v_json->>'ok')::boolean is not true then
    raise exception 'FALHOU 17 (cria expirado): %', v_json;
  end if;

  update public.tv_pairings
  set expires_at = now() - interval '1 minute'
  where device_token_hash = v_hash3 and status = 'pending';

  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  v_json := public.tv_pairing_status(v_hash3);
  set local role postgres;
  if (v_json->>'status') <> 'expired' then
    raise exception 'FALHOU 18 (status expirado): %', v_json;
  end if;

  set local role authenticated;
  perform set_config(
    'request.jwt.claims',
    '{"sub":"' || v_host || '","role":"authenticated"}',
    true
  );
  v_json := public.tv_claim_pairing(v_code3, v_room);
  set local role postgres;
  if (v_json->>'error') <> 'expired' and (v_json->>'error') <> 'not_found' then
    raise exception 'FALHOU 19 (claim de expirado): %', v_json;
  end if;

  -- Código de volta ao mercado: o mesmo código pode ser reusado.
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  v_json := public.tv_create_pairing(v_code3, v_hash5, 'TV nova no mesmo codigo');
  set local role postgres;
  if (v_json->>'ok')::boolean is not true then
    raise exception 'FALHOU 20 (codigo expirado nao liberou): %', v_json;
  end if;

  -- 11. claim_attempts freia o chute
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  v_json := public.tv_create_pairing(v_code4, v_hash4, 'TV brute force');
  set local role postgres;
  if (v_json->>'ok')::boolean is not true then
    raise exception 'FALHOU 21 (cria brute force): %', v_json;
  end if;

  update public.tv_pairings
  set claim_attempts = 10
  where device_token_hash = v_hash4 and status = 'pending';

  set local role authenticated;
  perform set_config(
    'request.jwt.claims',
    '{"sub":"' || v_host || '","role":"authenticated"}',
    true
  );
  v_json := public.tv_claim_pairing(v_code4, v_room);
  set local role postgres;
  if (v_json->>'error') <> 'too_many_attempts' then
    raise exception 'FALHOU 22 (freio de tentativas): %', v_json;
  end if;

  -- 12. `?token=` legado continua funcionando
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  v_json := public.get_player_state(v_room_code, v_token);
  set local role postgres;
  if (v_json->>'ok')::boolean is not true then
    raise exception 'FALHOU 23 (token legado morreu): %', v_json;
  end if;

  -- 13. regressão 20261003000041: sessão (host/membro) NÃO avança a fila pela
  -- assinatura legada de 3 args sem token. Só a TV (token) ou o device principal
  -- (4 args) avançam.
  set local role authenticated;
  perform set_config(
    'request.jwt.claims',
    '{"sub":"' || v_host || '","role":"authenticated"}',
    true
  );
  v_json := public.claim_next_song(v_room_code, null, null);
  set local role postgres;
  if (v_json->>'ok')::boolean is true
     or (v_json->>'error') <> 'só a TV avança a fila: o celular acompanha, não manda' then
    raise exception 'FALHOU 24 (sessao avancou fila pela 3-arg): %', v_json;
  end if;

  -- 14. tabela não é legível direto por anon
  v_err := '';
  begin
    set local role anon;
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    select count(*) into v_count from public.tv_pairings;
    set local role postgres;
  exception when others then
    set local role postgres;
    v_err := sqlerrm;
  end;
  if v_err = '' then
    raise exception 'FALHOU 25 (anon leu tv_pairings direto: % linhas)', v_count;
  end if;

  raise notice 'smoke-tv-pairing: 25 casos ok';
end;
$$;

rollback;
