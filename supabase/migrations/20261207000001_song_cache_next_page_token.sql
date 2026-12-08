-- Paginação da busca do YouTube (Fase B, 2026-12-07).
-- `results` continua sendo o array JSONB; a página seguinte fica nesta coluna.
-- Nulo para buscas de 1ª página e para as linhas gravadas antes desta migration
-- (compatível: o leitor trata `next_page_token` ausente como `null`).
alter table public.song_cache
  add column if not exists next_page_token text;
