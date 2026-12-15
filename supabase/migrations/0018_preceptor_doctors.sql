-- ============================================================
-- 0018 — Medico responsavel (preceptor) sem conta no sistema
--
-- Residentes preenchem a LME, mas quem assina e responde pela
-- indicacao e o preceptor. O preceptor nao tem conta no sistema:
-- e um registro em `doctors` com owner_user_id nulo, cadastrado
-- pelo admin do ambulatorio e escolhido como medico responsavel
-- na hora de criar/renovar a LME.
--
-- `lmes.doctor_id` passa a significar "medico responsavel que
-- assina" (proprio usuario OU preceptor). Quem preencheu continua
-- registrado em `lmes.created_by_user_id` — nenhuma coluna nova.
-- ============================================================

alter table doctors add column if not exists is_preceptor boolean not null default false;

comment on column doctors.is_preceptor is
  'Medico responsavel/preceptor sem conta no sistema. Assina LMEs preenchidas por outros membros do ambulatorio.';

-- Preceptor nunca tem conta dona; perfil proprio nunca e preceptor.
alter table doctors drop constraint if exists doctors_preceptor_sem_conta;
alter table doctors add constraint doctors_preceptor_sem_conta
  check (not (is_preceptor and owner_user_id is not null));

-- Lista de preceptores do ambulatorio (usada no seletor do wizard).
create index if not exists doctors_preceptor_idx
  on doctors(workspace_id) where is_preceptor;

-- ── RLS ─────────────────────────────────────────────────────
-- A policy original (`workspace_doctors for all`) deixava qualquer
-- membro criar/editar qualquer medico do ambulatorio. Com preceptor
-- isso vira risco: um residente poderia alterar o CRM de quem assina.
-- Separamos: leitura para todo membro; escrita do perfil proprio para
-- o dono; escrita de preceptor so para admin/owner do ambulatorio.

drop policy if exists "workspace_doctors" on doctors;
drop policy if exists "workspace_doctors_select" on doctors;
drop policy if exists "workspace_doctors_insert" on doctors;
drop policy if exists "workspace_doctors_update" on doctors;
drop policy if exists "workspace_doctors_delete" on doctors;

create policy "workspace_doctors_select" on doctors
  for select using (workspace_id in (select user_workspace_ids()));

create policy "workspace_doctors_insert" on doctors
  for insert with check (
    workspace_id in (select user_workspace_ids())
    and (
      -- perfil proprio do usuario
      owner_user_id = auth.uid()
      -- preceptor: so admin/owner cadastra
      or (
        owner_user_id is null
        and (
          is_platform_admin()
          or exists (
            select 1 from workspace_members wm
            where wm.workspace_id = doctors.workspace_id
              and wm.user_id = auth.uid()
              and wm.role in ('owner', 'admin')
          )
        )
      )
    )
  );

create policy "workspace_doctors_update" on doctors
  for update using (
    workspace_id in (select user_workspace_ids())
    and (
      owner_user_id = auth.uid()
      or (
        owner_user_id is null
        and (
          is_platform_admin()
          or exists (
            select 1 from workspace_members wm
            where wm.workspace_id = doctors.workspace_id
              and wm.user_id = auth.uid()
              and wm.role in ('owner', 'admin')
          )
        )
      )
    )
  )
  with check (
    workspace_id in (select user_workspace_ids())
    and (
      owner_user_id = auth.uid()
      or (
        owner_user_id is null
        and (
          is_platform_admin()
          or exists (
            select 1 from workspace_members wm
            where wm.workspace_id = doctors.workspace_id
              and wm.user_id = auth.uid()
              and wm.role in ('owner', 'admin')
          )
        )
      )
    )
  );

-- Exclusao: so admin/owner, e apenas de preceptor (perfil proprio se
-- desativa pelo is_active, nao se apaga — LMEs antigas apontam pra ele).
create policy "workspace_doctors_delete" on doctors
  for delete using (
    owner_user_id is null
    and (
      is_platform_admin()
      or exists (
        select 1 from workspace_members wm
        where wm.workspace_id = doctors.workspace_id
          and wm.user_id = auth.uid()
          and wm.role in ('owner', 'admin')
      )
    )
  );
