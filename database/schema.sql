--  PLATAFORMA OMNICANAL · PAPELERÍA DE ILE  (Arandas, Jalisco)
--  Esquema PostgreSQL para Supabase
--
--  Contenido
--   0. Extensiones, tipos ENUM y utilidades
--   1. Tablas maestras (14)
--   2. Índices
--   3. Triggers de integridad (stock ACID, geografía, máquina de estados)
--   4. RPCs transaccionales (crear_pedido, cerrar_caja, ajustar_stock)
--   5. Row Level Security
--   6. Storage (comprobantes / imágenes de producto)
--   7. Vista pública del catálogo + Realtime
--
--  Ejecutar completo en el SQL Editor de Supabase (o `supabase db push`).
--  Es idempotente en la medida de lo posible; para reiniciar en desarrollo
--  usa `database/reset.sql` (no incluido en producción).

begin;

-- 0. EXTENSIONES, TIPOS Y UTILIDADES
create extension if not exists citext;

do $$ begin
  create type rol_staff        as enum ('admin', 'cajero', 'almacen', 'repartidor');
  create type canal_pedido     as enum ('pos', 'web', 'movil');
  create type tipo_entrega     as enum ('mostrador', 'recoger_tienda', 'envio_local');
  create type estado_pedido    as enum ('nuevo', 'empacado', 'en_camino', 'entregado', 'cancelado');
  create type metodo_pago      as enum ('efectivo', 'tarjeta', 'transferencia');
  create type estado_pago      as enum ('pendiente', 'confirmado', 'rechazado');
  create type estado_caja      as enum ('abierta', 'cerrada');
  create type tipo_mov_inv     as enum ('venta', 'cancelacion', 'compra', 'ajuste');
  create type tipo_mov_caja    as enum ('ingreso', 'retiro');
exception when duplicate_object then null; end $$;

create or replace function public.tg_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.actualizado_en := now();
  return new;
end $$;

-- 1. TABLAS MAESTRAS

-- 1/14 · Personal de la tienda (vinculado a Supabase Auth)
create table if not exists public.usuarios_staff (
  id           uuid primary key references auth.users(id) on delete cascade,
  nombre       text not null check (char_length(nombre) between 2 and 120),
  rol          rol_staff not null default 'cajero',
  activo       boolean not null default true,
  creado_en    timestamptz not null default now()
);

-- 2/14 · Clientes (e-commerce y app móvil)
create table if not exists public.clientes (
  id              uuid primary key references auth.users(id) on delete cascade,
  nombre          text not null check (char_length(nombre) between 2 and 120),
  email           citext not null unique check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  telefono        text check (telefono ~ '^[0-9]{10}$'),
  acepta_promos   boolean not null default false,
  creado_en       timestamptz not null default now()
);

-- 3/14 · Zonas de envío permitidas (única fuente de verdad geográfica)
--        Solo Arandas. Agrega CPs adicionales ÚNICAMENTE tras validarlos en
--        el catálogo oficial de SEPOMEX / Correos de México.
create table if not exists public.zonas_envio_cp (
  codigo_postal  char(5) primary key check (codigo_postal ~ '^[0-9]{5}$'),
  municipio      text not null default 'Arandas' check (municipio = 'Arandas'),
  estado         text not null default 'Jalisco' check (estado = 'Jalisco'),
  costo_envio    numeric(10,2) not null default 30 check (costo_envio >= 0),
  pedido_minimo  numeric(10,2) not null default 0  check (pedido_minimo >= 0),
  activo         boolean not null default true
);

-- 4/14 · Direcciones guardadas del cliente
create table if not exists public.direcciones_cliente (
  id             uuid primary key default gen_random_uuid(),
  cliente_id     uuid not null references public.clientes(id) on delete cascade,
  alias          text not null default 'Casa' check (char_length(alias) between 1 and 40),
  calle          text not null check (char_length(calle) between 2 and 120),
  num_exterior   text not null check (char_length(num_exterior) between 1 and 15),
  num_interior   text check (num_interior is null or char_length(num_interior) <= 15),
  colonia        text not null check (char_length(colonia) between 2 and 80),
  codigo_postal  char(5) not null check (codigo_postal ~ '^[0-9]{5}$'),
  referencias    text check (referencias is null or char_length(referencias) <= 250),
  es_principal   boolean not null default false,
  creado_en      timestamptz not null default now()
);

-- 5/14 · Categorías
create table if not exists public.categorias (
  id        uuid primary key default gen_random_uuid(),
  nombre    text not null unique check (char_length(nombre) between 2 and 60),
  slug      text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  activo    boolean not null default true
);

-- 6/14 · Proveedores
create table if not exists public.proveedores (
  id         uuid primary key default gen_random_uuid(),
  nombre     text not null unique check (char_length(nombre) between 2 and 120),
  telefono   text check (telefono is null or telefono ~ '^[0-9]{10}$'),
  email      citext check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  activo     boolean not null default true
);

-- 7/14 · Productos
create table if not exists public.productos (
  id                 uuid primary key default gen_random_uuid(),
  sku                text not null unique check (char_length(sku) between 2 and 40),
  codigo_barras      text not null unique check (codigo_barras ~ '^[0-9A-Za-z\-]{4,32}$'),
  nombre             text not null check (char_length(nombre) between 2 and 160),
  descripcion        text check (descripcion is null or char_length(descripcion) <= 1000),
  categoria_id       uuid references public.categorias(id) on delete set null,
  proveedor_id       uuid references public.proveedores(id) on delete set null,
  precio_costo       numeric(10,2) not null default 0 check (precio_costo >= 0),
  precio_venta       numeric(10,2) not null check (precio_venta > 0),
  stock_actual       integer not null default 0 check (stock_actual >= 0),   -- ← última línea de defensa anti-sobreventa
  stock_minimo       integer not null default 5 check (stock_minimo >= 0),
  imagen_url         text,
  activo             boolean not null default true,
  visible_en_tienda  boolean not null default true,
  creado_en          timestamptz not null default now(),
  actualizado_en     timestamptz not null default now()
);
drop trigger if exists trg_productos_updated on public.productos;
create trigger trg_productos_updated before update on public.productos
  for each row execute function public.tg_set_updated_at();

-- 8/14 · Kardex de inventario (auditoría inmutable de cada movimiento de stock)
create table if not exists public.movimientos_inventario (
  id                bigint generated always as identity primary key,
  producto_id       uuid not null references public.productos(id) on delete restrict,
  tipo              tipo_mov_inv not null,
  cantidad          integer not null check (cantidad <> 0),           -- con signo: negativo = salida
  stock_resultante  integer not null check (stock_resultante >= 0),
  pedido_id         uuid,
  usuario_id        uuid references auth.users(id) on delete set null,
  motivo            text check (motivo is null or char_length(motivo) <= 250),
  creado_en         timestamptz not null default now()
);

-- 9/14 · Sesiones (turnos) de caja
create table if not exists public.sesiones_caja (
  id                      uuid primary key default gen_random_uuid(),
  cajero_id               uuid not null references public.usuarios_staff(id) on delete restrict,
  fondo_inicial           numeric(10,2) not null check (fondo_inicial >= 0),
  monto_esperado          numeric(12,2),
  monto_declarado         numeric(12,2) check (monto_declarado is null or monto_declarado >= 0),
  diferencia              numeric(12,2),
  estado                  estado_caja not null default 'abierta',
  abierta_en              timestamptz not null default now(),
  cerrada_en              timestamptz,
  constraint ck_caja_estado_coherente check (
    (estado = 'abierta' and cerrada_en is null) or
    (estado = 'cerrada' and cerrada_en is not null and monto_declarado is not null)
  )
);
-- Un cajero solo puede tener UNA caja abierta a la vez
create unique index if not exists uq_caja_abierta_por_cajero
  on public.sesiones_caja (cajero_id) where estado = 'abierta';

-- 10/14 · Ingresos / retiros de efectivo durante el turno
create table if not exists public.movimientos_caja (
  id          bigint generated always as identity primary key,
  sesion_id   uuid not null references public.sesiones_caja(id) on delete restrict,
  tipo        tipo_mov_caja not null,
  monto       numeric(10,2) not null check (monto > 0),
  concepto    text not null check (char_length(concepto) between 3 and 200),
  creado_en   timestamptz not null default now()
);

-- 11/14 · Pedidos (cabecera) — POS, web y móvil
create sequence if not exists public.pedidos_folio_seq start 1000;

create table if not exists public.pedidos (
  id              uuid primary key default gen_random_uuid(),
  folio           bigint not null unique default nextval('public.pedidos_folio_seq'),
  canal           canal_pedido not null,
  tipo_entrega    tipo_entrega not null,
  estado          estado_pedido not null default 'nuevo',
  cliente_id      uuid references public.clientes(id) on delete set null,
  cajero_id       uuid references public.usuarios_staff(id) on delete set null,
  sesion_caja_id  uuid references public.sesiones_caja(id) on delete restrict,
  subtotal        numeric(12,2) not null default 0 check (subtotal >= 0),
  costo_envio     numeric(10,2) not null default 0 check (costo_envio >= 0),
  total           numeric(12,2) not null default 0 check (total >= 0),
  notas           text check (notas is null or char_length(notas) <= 500),
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now(),
  constraint ck_pedido_total check (total = subtotal + costo_envio),
  constraint ck_pedido_pos check (
    (canal = 'pos' and tipo_entrega = 'mostrador' and sesion_caja_id is not null and cajero_id is not null)
    or (canal <> 'pos' and tipo_entrega in ('recoger_tienda', 'envio_local') and cliente_id is not null)
  ),
  constraint ck_pedido_envio_costo check (tipo_entrega = 'envio_local' or costo_envio = 0)
);
drop trigger if exists trg_pedidos_updated on public.pedidos;
create trigger trg_pedidos_updated before update on public.pedidos
  for each row execute function public.tg_set_updated_at();

-- 12/14 · Detalle de pedido (con snapshot de nombre/precio)
create table if not exists public.detalles_pedido (
  id                       uuid primary key default gen_random_uuid(),
  pedido_id                uuid not null references public.pedidos(id) on delete cascade,
  producto_id              uuid not null references public.productos(id) on delete restrict,
  nombre_snapshot          text not null,
  codigo_barras_snapshot   text not null,
  cantidad                 integer not null check (cantidad > 0 and cantidad <= 999),
  precio_unitario          numeric(10,2) not null check (precio_unitario >= 0),
  subtotal                 numeric(12,2) generated always as (cantidad * precio_unitario) stored,
  unique (pedido_id, producto_id)
);

-- 13/14 · Pagos
create table if not exists public.pagos (
  id               uuid primary key default gen_random_uuid(),
  pedido_id        uuid not null references public.pedidos(id) on delete cascade,
  metodo           metodo_pago not null,
  monto            numeric(12,2) not null check (monto > 0),
  estado           estado_pago not null default 'pendiente',
  comprobante_url  text check (comprobante_url is null or char_length(comprobante_url) <= 500),
  confirmado_por   uuid references public.usuarios_staff(id) on delete set null,
  confirmado_en    timestamptz,
  creado_en        timestamptz not null default now(),
  constraint ck_pago_transferencia_comprobante check (metodo <> 'transferencia' or comprobante_url is not null)
);

-- 14/14 · Envíos locales (solo Arandas)
create table if not exists public.envios_locales (
  id             uuid primary key default gen_random_uuid(),
  pedido_id      uuid not null unique references public.pedidos(id) on delete cascade,
  destinatario   text not null check (char_length(destinatario) between 2 and 120),
  telefono       text not null check (telefono ~ '^[0-9]{10}$'),
  calle          text not null check (char_length(calle) between 2 and 120),
  num_exterior   text not null check (char_length(num_exterior) between 1 and 15),
  num_interior   text check (num_interior is null or char_length(num_interior) <= 15),
  colonia        text not null check (char_length(colonia) between 2 and 80),
  codigo_postal  char(5) not null check (codigo_postal ~ '^[0-9]{5}$'),
  municipio      text not null default 'Arandas' check (municipio = 'Arandas'),
  referencias    text check (referencias is null or char_length(referencias) <= 250),
  repartidor_id  uuid references public.usuarios_staff(id) on delete set null,
  entregado_en   timestamptz
);

-- 2. ÍNDICES
create extension if not exists pg_trgm with schema extensions;
create index if not exists ix_productos_nombre_trgm on public.productos using gin (nombre extensions.gin_trgm_ops);
create index if not exists ix_productos_categoria   on public.productos (categoria_id);
create index if not exists ix_productos_stock_bajo  on public.productos (stock_actual) where activo;
create index if not exists ix_pedidos_estado        on public.pedidos (estado, creado_en desc);
create index if not exists ix_pedidos_cliente       on public.pedidos (cliente_id, creado_en desc);
create index if not exists ix_pedidos_sesion        on public.pedidos (sesion_caja_id);
create index if not exists ix_detalles_pedido       on public.detalles_pedido (pedido_id);
create index if not exists ix_pagos_pedido          on public.pagos (pedido_id);
create index if not exists ix_mov_inv_producto      on public.movimientos_inventario (producto_id, creado_en desc);
create index if not exists ix_dir_cliente           on public.direcciones_cliente (cliente_id);

-- 3. FUNCIONES AUXILIARES DE SEGURIDAD
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from usuarios_staff where id = auth.uid() and activo);
$$;

create or replace function public.staff_rol()
returns rol_staff language sql stable security definer set search_path = public as $$
  select rol from usuarios_staff where id = auth.uid() and activo;
$$;

create or replace function public.has_rol(variadic roles rol_staff[])
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.staff_rol() = any (roles), false);
$$;

-- Alta automática de cliente cuando alguien se registra desde web/móvil.
-- (El personal se da de alta manualmente en usuarios_staff.)
create or replace function public.tg_handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_nombre text := nullif(btrim(new.raw_user_meta_data ->> 'nombre'), '');
  v_tel    text := new.raw_user_meta_data ->> 'telefono';
begin
  if v_nombre is not null and new.email is not null then
    insert into clientes (id, nombre, email, telefono)
    values (new.id, v_nombre, new.email, case when v_tel ~ '^[0-9]{10}$' then v_tel end)
    on conflict (id) do nothing;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.tg_handle_new_user();

-- 3.1 VALIDACIÓN GEOGRÁFICA (solo Arandas, Jalisco)
create or replace function public.fn_validar_cp_arandas(p_cp text)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if p_cp is null or not exists (
    select 1 from zonas_envio_cp where codigo_postal = p_cp and activo and municipio = 'Arandas'
  ) then
    raise exception 'CP_FUERA_DE_COBERTURA: el código postal % no pertenece a la zona de reparto de Arandas, Jalisco.', coalesce(p_cp, '(vacío)')
      using errcode = 'AR001';
  end if;
end $$;

create or replace function public.tg_validar_cp()
returns trigger language plpgsql as $$
begin
  perform public.fn_validar_cp_arandas(new.codigo_postal);
  return new;
end $$;

drop trigger if exists trg_dir_validar_cp on public.direcciones_cliente;
create trigger trg_dir_validar_cp before insert or update of codigo_postal on public.direcciones_cliente
  for each row execute function public.tg_validar_cp();

drop trigger if exists trg_envio_validar_cp on public.envios_locales;
create trigger trg_envio_validar_cp before insert or update of codigo_postal on public.envios_locales
  for each row execute function public.tg_validar_cp();

-- Todo pedido "envio_local" DEBE tener su registro de envío al cerrar la transacción.
create or replace function public.tg_pedido_exige_envio()
returns trigger language plpgsql as $$
begin
  if new.tipo_entrega = 'envio_local'
     and not exists (select 1 from envios_locales where pedido_id = new.id) then
    raise exception 'ENVIO_INCOMPLETO: el pedido % requiere datos de envío local.', new.folio
      using errcode = 'AR002';
  end if;
  return null;
end $$;

drop trigger if exists ctrg_pedido_exige_envio on public.pedidos;
create constraint trigger ctrg_pedido_exige_envio after insert on public.pedidos
  deferrable initially deferred
  for each row execute function public.tg_pedido_exige_envio();

-- 3.2 STOCK ACID
--     BEFORE INSERT  → bloquea la fila del producto (FOR UPDATE), valida
--                      existencias y fija precio/nombre desde la BD.
--                      Si no alcanza, RAISE → rollback de TODA la venta.
--     AFTER  INSERT  → descuenta el stock y escribe el kardex.
--     CHECK (stock_actual >= 0) queda como red de seguridad final.
create or replace function public.tg_detalle_validar_stock()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_prod productos%rowtype;
begin
  select * into v_prod from productos where id = new.producto_id for update;  -- serializa ventas concurrentes

  if not found then
    raise exception 'PRODUCTO_INEXISTENTE: %', new.producto_id using errcode = 'ST002';
  end if;
  if not v_prod.activo then
    raise exception 'PRODUCTO_INACTIVO: "%" no está disponible.', v_prod.nombre using errcode = 'ST003';
  end if;
  if v_prod.stock_actual < new.cantidad then
    raise exception 'STOCK_INSUFICIENTE: "%" tiene % pza(s) disponibles y se solicitaron %.',
      v_prod.nombre, v_prod.stock_actual, new.cantidad using errcode = 'ST001';
  end if;

  -- El cliente NUNCA decide el precio: siempre sale de la base de datos.
  new.precio_unitario        := v_prod.precio_venta;
  new.nombre_snapshot        := v_prod.nombre;
  new.codigo_barras_snapshot := v_prod.codigo_barras;
  return new;
end $$;

drop trigger if exists trg_detalle_validar_stock on public.detalles_pedido;
create trigger trg_detalle_validar_stock before insert on public.detalles_pedido
  for each row execute function public.tg_detalle_validar_stock();

create or replace function public.tg_detalle_descontar_stock()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_stock integer;
begin
  update productos
     set stock_actual = stock_actual - new.cantidad
   where id = new.producto_id
  returning stock_actual into v_stock;

  insert into movimientos_inventario (producto_id, tipo, cantidad, stock_resultante, pedido_id, usuario_id, motivo)
  values (new.producto_id, 'venta', -new.cantidad, v_stock, new.pedido_id, auth.uid(), 'Venta de pedido');
  return new;
end $$;

drop trigger if exists trg_detalle_descontar_stock on public.detalles_pedido;
create trigger trg_detalle_descontar_stock after insert on public.detalles_pedido
  for each row execute function public.tg_detalle_descontar_stock();

-- Devolución de stock al cancelar un pedido
create or replace function public.tg_pedido_restaurar_stock()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_stock integer;
begin
  if new.estado = 'cancelado' and old.estado <> 'cancelado' then
    for r in select producto_id, cantidad from detalles_pedido where pedido_id = new.id order by producto_id loop
      update productos set stock_actual = stock_actual + r.cantidad
       where id = r.producto_id returning stock_actual into v_stock;
      insert into movimientos_inventario (producto_id, tipo, cantidad, stock_resultante, pedido_id, usuario_id, motivo)
      values (r.producto_id, 'cancelacion', r.cantidad, v_stock, new.id, auth.uid(), 'Cancelación de pedido');
    end loop;
  end if;
  return new;
end $$;

drop trigger if exists trg_pedido_restaurar_stock on public.pedidos;
create trigger trg_pedido_restaurar_stock after update of estado on public.pedidos
  for each row execute function public.tg_pedido_restaurar_stock();

-- 3.3 MÁQUINA DE ESTADOS DEL PEDIDO (Kanban a prueba de saltos ilegales)
--     nuevo → empacado → (en_camino) → entregado      ·  cualquiera → cancelado
create or replace function public.tg_pedido_validar_transicion()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_ok boolean;
  v_pago_pendiente boolean;
begin
  if new.estado = old.estado then return new; end if;

  v_ok := case old.estado
    when 'nuevo'     then new.estado in ('empacado', 'cancelado')
    when 'empacado'  then new.estado in ('nuevo', 'en_camino', 'entregado', 'cancelado')
    when 'en_camino' then new.estado in ('entregado', 'cancelado')
    else false  -- entregado y cancelado son estados terminales
  end;
  if not v_ok then
    raise exception 'TRANSICION_INVALIDA: no se puede pasar de "%" a "%".', old.estado, new.estado
      using errcode = 'PD001';
  end if;

  if new.estado = 'en_camino' and new.tipo_entrega <> 'envio_local' then
    raise exception 'TRANSICION_INVALIDA: solo los envíos locales pueden ir "en camino".' using errcode = 'PD001';
  end if;

  -- No se empaca un pedido en línea con transferencia sin confirmar
  if new.estado = 'empacado' and new.canal <> 'pos' then
    select exists (
      select 1 from pagos where pedido_id = new.id and metodo = 'transferencia' and estado <> 'confirmado'
    ) into v_pago_pendiente;
    if v_pago_pendiente then
      raise exception 'PAGO_PENDIENTE: confirma la transferencia antes de empacar el pedido.' using errcode = 'PD002';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_pedido_validar_transicion on public.pedidos;
create trigger trg_pedido_validar_transicion before update of estado on public.pedidos
  for each row execute function public.tg_pedido_validar_transicion();

-- Al entregar, marcar fecha en el envío y confirmar pagos contra-entrega en efectivo
create or replace function public.tg_pedido_entregado()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.estado = 'entregado' and old.estado <> 'entregado' then
    update envios_locales set entregado_en = now() where pedido_id = new.id;
    update pagos set estado = 'confirmado', confirmado_en = now(), confirmado_por = auth.uid()
     where pedido_id = new.id and metodo in ('efectivo', 'tarjeta') and estado = 'pendiente';
  end if;
  return new;
end $$;

drop trigger if exists trg_pedido_entregado on public.pedidos;
create trigger trg_pedido_entregado after update of estado on public.pedidos
  for each row execute function public.tg_pedido_entregado();

-- 4. RPCs TRANSACCIONALES (única vía de escritura de pedidos)

-- 4.1 crear_pedido: POS, web y móvil. Atómico: o se guarda todo o nada.
create or replace function public.crear_pedido(
  p_canal            canal_pedido,
  p_tipo_entrega     tipo_entrega,
  p_items            jsonb,                 -- [{"producto_id":"uuid","cantidad":2}, ...]
  p_metodo_pago      metodo_pago,
  p_sesion_caja_id   uuid    default null,  -- solo POS
  p_envio            jsonb   default null,  -- solo envio_local
  p_comprobante_url  text    default null,  -- solo transferencia
  p_notas            text    default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid         uuid := auth.uid();
  v_pedido_id   uuid;
  v_folio       bigint;
  v_costo_envio numeric(10,2) := 0;
  v_minimo      numeric(10,2) := 0;
  v_subtotal    numeric(12,2);
  v_total       numeric(12,2);
  v_cp          text;
  r             record;
begin
  if v_uid is null then
    raise exception 'NO_AUTENTICADO' using errcode = '28000';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) not between 1 and 100 then
    raise exception 'ITEMS_INVALIDOS: el carrito debe tener entre 1 y 100 renglones.' using errcode = '22023';
  end if;

  -- Reglas por canal  if p_canal = 'pos' then
    if not public.has_rol('admin', 'cajero') then
      raise exception 'SIN_PERMISO: solo cajeros pueden vender en mostrador.' using errcode = '42501';
    end if;
    if p_tipo_entrega <> 'mostrador' then
      raise exception 'ENTREGA_INVALIDA: el POS solo vende en mostrador.' using errcode = '22023';
    end if;
    if p_metodo_pago = 'transferencia' then
      raise exception 'PAGO_INVALIDO: transferencia no está disponible en el POS.' using errcode = '22023';
    end if;
    if not exists (select 1 from sesiones_caja where id = p_sesion_caja_id and cajero_id = v_uid and estado = 'abierta') then
      raise exception 'CAJA_CERRADA: abre tu caja antes de vender.' using errcode = 'CJ001';
    end if;
  else
    if not exists (select 1 from clientes where id = v_uid) then
      raise exception 'SIN_PERFIL_CLIENTE: completa tu registro para comprar.' using errcode = '42501';
    end if;
    if p_tipo_entrega not in ('recoger_tienda', 'envio_local') then
      raise exception 'ENTREGA_INVALIDA: elige "recoger en tienda" o "envío local".' using errcode = '22023';
    end if;
    if p_metodo_pago = 'tarjeta' then
      raise exception 'PAGO_INVALIDO: pago con tarjeta no disponible en línea.' using errcode = '22023';
    end if;
  end if;

  if p_metodo_pago = 'transferencia' and (p_comprobante_url is null or btrim(p_comprobante_url) = '') then
    raise exception 'COMPROBANTE_REQUERIDO: sube tu comprobante de transferencia.' using errcode = '22023';
  end if;

  -- Envío local: validación geográfica + costo  if p_tipo_entrega = 'envio_local' then
    if p_envio is null then
      raise exception 'ENVIO_INCOMPLETO: faltan los datos de envío.' using errcode = 'AR002';
    end if;
    v_cp := p_envio ->> 'codigo_postal';
    perform public.fn_validar_cp_arandas(v_cp);
    select costo_envio, pedido_minimo into v_costo_envio, v_minimo from zonas_envio_cp where codigo_postal = v_cp;
  end if;

  -- Cabecera  insert into pedidos (canal, tipo_entrega, cliente_id, cajero_id, sesion_caja_id, costo_envio, total, notas)
  values (
    p_canal, p_tipo_entrega,
    case when p_canal = 'pos' then null else v_uid end,
    case when p_canal = 'pos' then v_uid else null end,
    case when p_canal = 'pos' then p_sesion_caja_id else null end,
    v_costo_envio, v_costo_envio, left(p_notas, 500)
  )
  returning id, folio into v_pedido_id, v_folio;

  -- Detalles: consolidados y ORDENADOS por producto_id para evitar  --      deadlocks entre transacciones concurrentes. -------------------
  for r in
    select (e ->> 'producto_id')::uuid as producto_id, sum((e ->> 'cantidad')::int) as cantidad
      from jsonb_array_elements(p_items) e
     group by 1
     order by 1
  loop
    insert into detalles_pedido (pedido_id, producto_id, cantidad)
    values (v_pedido_id, r.producto_id, r.cantidad);        -- triggers: valida + descuenta
  end loop;

  select sum(subtotal) into v_subtotal from detalles_pedido where pedido_id = v_pedido_id;
  v_total := v_subtotal + v_costo_envio;

  if p_tipo_entrega = 'envio_local' and v_subtotal < v_minimo then
    raise exception 'PEDIDO_MINIMO: el pedido mínimo para envío a % es $%.', v_cp, v_minimo using errcode = 'AR003';
  end if;

  update pedidos set subtotal = v_subtotal, total = v_total where id = v_pedido_id;

  -- Envío  if p_tipo_entrega = 'envio_local' then
    insert into envios_locales (pedido_id, destinatario, telefono, calle, num_exterior, num_interior, colonia, codigo_postal, referencias)
    values (
      v_pedido_id,
      p_envio ->> 'destinatario', p_envio ->> 'telefono', p_envio ->> 'calle', p_envio ->> 'num_exterior',
      nullif(p_envio ->> 'num_interior', ''), p_envio ->> 'colonia', v_cp, nullif(p_envio ->> 'referencias', '')
    );
  end if;

  -- Pago  insert into pagos (pedido_id, metodo, monto, estado, comprobante_url, confirmado_por, confirmado_en)
  values (
    v_pedido_id, p_metodo_pago, v_total,
    case when p_canal = 'pos' then 'confirmado'::estado_pago else 'pendiente'::estado_pago end,
    case when p_metodo_pago = 'transferencia' then p_comprobante_url end,
    case when p_canal = 'pos' then v_uid end,
    case when p_canal = 'pos' then now() end
  );

  -- Las ventas de mostrador nacen entregadas
  if p_canal = 'pos' then
    update pedidos set estado = 'empacado' where id = v_pedido_id;
    update pedidos set estado = 'entregado' where id = v_pedido_id;
  end if;

  return jsonb_build_object('id', v_pedido_id, 'folio', v_folio, 'subtotal', v_subtotal, 'costo_envio', v_costo_envio, 'total', v_total);
end $$;

-- 4.2 cerrar_caja: calcula el efectivo esperado y la diferencia
create or replace function public.cerrar_caja(p_sesion_id uuid, p_monto_declarado numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_ses       sesiones_caja%rowtype;
  v_ventas    numeric(12,2);
  v_ingresos  numeric(12,2);
  v_retiros   numeric(12,2);
  v_esperado  numeric(12,2);
begin
  select * into v_ses from sesiones_caja where id = p_sesion_id for update;
  if not found or v_ses.estado <> 'abierta' then
    raise exception 'CAJA_INVALIDA: la sesión no existe o ya está cerrada.' using errcode = 'CJ001';
  end if;
  if v_ses.cajero_id <> auth.uid() and not public.has_rol('admin') then
    raise exception 'SIN_PERMISO' using errcode = '42501';
  end if;
  if p_monto_declarado is null or p_monto_declarado < 0 then
    raise exception 'MONTO_INVALIDO' using errcode = '22023';
  end if;

  select coalesce(sum(pg.monto), 0) into v_ventas
    from pagos pg join pedidos pe on pe.id = pg.pedido_id
   where (pe.sesion_caja_id = p_sesion_id or (pe.canal <> 'pos' and coalesce(pg.confirmado_en, pe.creado_en) >= v_ses.abierta_en)) and pg.metodo = 'efectivo'
     and pg.estado = 'confirmado' and pe.estado <> 'cancelado';
  select coalesce(sum(monto) filter (where tipo = 'ingreso'), 0),
         coalesce(sum(monto) filter (where tipo = 'retiro'), 0)
    into v_ingresos, v_retiros from movimientos_caja where sesion_id = p_sesion_id;

  v_esperado := v_ses.fondo_inicial + v_ventas + v_ingresos - v_retiros;

  update sesiones_caja
     set estado = 'cerrada', cerrada_en = now(), monto_declarado = p_monto_declarado,
         monto_esperado = v_esperado, diferencia = p_monto_declarado - v_esperado
   where id = p_sesion_id;

  return jsonb_build_object('esperado', v_esperado, 'declarado', p_monto_declarado, 'diferencia', p_monto_declarado - v_esperado);
end $$;

-- 4.3 ajustar_stock: entradas de mercancía / mermas (almacén y admin)
create or replace function public.ajustar_stock(p_producto_id uuid, p_delta integer, p_motivo text, p_tipo tipo_mov_inv default 'ajuste')
returns integer language plpgsql security definer set search_path = public as $$
declare v_stock integer;
begin
  if not public.has_rol('admin', 'almacen') then
    raise exception 'SIN_PERMISO' using errcode = '42501';
  end if;
  if p_delta = 0 or p_tipo not in ('ajuste', 'compra') then
    raise exception 'AJUSTE_INVALIDO' using errcode = '22023';
  end if;
  update productos set stock_actual = stock_actual + p_delta where id = p_producto_id returning stock_actual into v_stock;
  if not found then raise exception 'PRODUCTO_INEXISTENTE' using errcode = 'ST002'; end if;
  insert into movimientos_inventario (producto_id, tipo, cantidad, stock_resultante, usuario_id, motivo)
  values (p_producto_id, p_tipo, p_delta, v_stock, auth.uid(), left(p_motivo, 250));
  return v_stock;
end $$;

-- Permisos de ejecución: nunca para anónimos
revoke all on function public.crear_pedido(canal_pedido, tipo_entrega, jsonb, metodo_pago, uuid, jsonb, text, text) from public, anon;
revoke all on function public.cerrar_caja(uuid, numeric) from public, anon;
revoke all on function public.ajustar_stock(uuid, integer, text, tipo_mov_inv) from public, anon;
grant execute on function public.crear_pedido(canal_pedido, tipo_entrega, jsonb, metodo_pago, uuid, jsonb, text, text) to authenticated;
grant execute on function public.cerrar_caja(uuid, numeric) to authenticated;
grant execute on function public.ajustar_stock(uuid, integer, text, tipo_mov_inv) to authenticated;

-- 5. ROW LEVEL SECURITY
alter table public.usuarios_staff          enable row level security;
alter table public.clientes                enable row level security;
alter table public.zonas_envio_cp          enable row level security;
alter table public.direcciones_cliente     enable row level security;
alter table public.categorias              enable row level security;
alter table public.proveedores             enable row level security;
alter table public.productos               enable row level security;
alter table public.movimientos_inventario  enable row level security;
alter table public.sesiones_caja           enable row level security;
alter table public.movimientos_caja        enable row level security;
alter table public.pedidos                 enable row level security;
alter table public.detalles_pedido         enable row level security;
alter table public.pagos                   enable row level security;
alter table public.envios_locales          enable row level security;

-- usuarios_staff
drop policy if exists staff_select on public.usuarios_staff;
create policy staff_select on public.usuarios_staff for select to authenticated
  using (id = auth.uid() or public.has_rol('admin'));
drop policy if exists staff_admin_all on public.usuarios_staff;
create policy staff_admin_all on public.usuarios_staff for all to authenticated
  using (public.has_rol('admin')) with check (public.has_rol('admin'));

-- clientes
drop policy if exists clientes_select on public.clientes;
create policy clientes_select on public.clientes for select to authenticated
  using (id = auth.uid() or public.is_staff());
drop policy if exists clientes_update_own on public.clientes;
create policy clientes_update_own on public.clientes for update to authenticated
  using (id = auth.uid() or public.has_rol('admin', 'cajero'))
  with check (id = auth.uid() or public.has_rol('admin', 'cajero'));

-- zonas_envio_cp (lectura pública para validar en el checkout)
drop policy if exists zonas_select on public.zonas_envio_cp;
create policy zonas_select on public.zonas_envio_cp for select to anon, authenticated
  using (activo or public.has_rol('admin'));
drop policy if exists zonas_admin on public.zonas_envio_cp;
create policy zonas_admin on public.zonas_envio_cp for all to authenticated
  using (public.has_rol('admin')) with check (public.has_rol('admin'));

-- direcciones_cliente
drop policy if exists dir_own on public.direcciones_cliente;
create policy dir_own on public.direcciones_cliente for all to authenticated
  using (cliente_id = auth.uid()) with check (cliente_id = auth.uid());
drop policy if exists dir_staff_select on public.direcciones_cliente;
create policy dir_staff_select on public.direcciones_cliente for select to authenticated
  using (public.is_staff());

-- categorias
drop policy if exists cat_select on public.categorias;
create policy cat_select on public.categorias for select to anon, authenticated
  using (activo or public.is_staff());
drop policy if exists cat_write on public.categorias;
create policy cat_write on public.categorias for all to authenticated
  using (public.has_rol('admin', 'almacen')) with check (public.has_rol('admin', 'almacen'));

-- proveedores
drop policy if exists prov_all on public.proveedores;
create policy prov_all on public.proveedores for all to authenticated
  using (public.has_rol('admin', 'almacen')) with check (public.has_rol('admin', 'almacen'));

-- productos: el público NO accede a la tabla (expone precio_costo); usa la vista catalogo_publico.
drop policy if exists prod_staff_select on public.productos;
create policy prod_staff_select on public.productos for select to authenticated
  using (public.is_staff());
drop policy if exists prod_write on public.productos;
create policy prod_write on public.productos for all to authenticated
  using (public.has_rol('admin', 'almacen')) with check (public.has_rol('admin', 'almacen'));
-- El stock solo cambia vía triggers/RPC: bloquea UPDATE directo de esa columna.
-- (REVOKE por columna no funciona si existe GRANT a nivel tabla → se revoca la tabla y se otorgan columnas.)
revoke update on public.productos from authenticated, anon;
grant  update (sku, codigo_barras, nombre, descripcion, categoria_id, proveedor_id, precio_costo,
               precio_venta, stock_minimo, imagen_url, activo, visible_en_tienda)
  on public.productos to authenticated;

-- movimientos_inventario (solo lectura para staff; escritura únicamente por triggers/RPC)
drop policy if exists movinv_select on public.movimientos_inventario;
create policy movinv_select on public.movimientos_inventario for select to authenticated
  using (public.has_rol('admin', 'almacen'));

-- sesiones_caja
drop policy if exists caja_select on public.sesiones_caja;
create policy caja_select on public.sesiones_caja for select to authenticated
  using (cajero_id = auth.uid() or public.has_rol('admin'));
drop policy if exists caja_insert on public.sesiones_caja;
create policy caja_insert on public.sesiones_caja for insert to authenticated
  with check (cajero_id = auth.uid() and public.has_rol('admin', 'cajero') and estado = 'abierta');
-- El cierre se hace solo con cerrar_caja(); sin UPDATE directo.

-- movimientos_caja
drop policy if exists mcaja_select on public.movimientos_caja;
create policy mcaja_select on public.movimientos_caja for select to authenticated
  using (exists (select 1 from sesiones_caja s where s.id = sesion_id and (s.cajero_id = auth.uid() or public.has_rol('admin'))));
drop policy if exists mcaja_insert on public.movimientos_caja;
create policy mcaja_insert on public.movimientos_caja for insert to authenticated
  with check (exists (select 1 from sesiones_caja s where s.id = sesion_id and s.cajero_id = auth.uid() and s.estado = 'abierta'));

-- pedidos: el cliente ve los suyos; el staff ve todos. INSERT solo vía crear_pedido().
drop policy if exists ped_select on public.pedidos;
create policy ped_select on public.pedidos for select to authenticated
  using (cliente_id = auth.uid() or public.is_staff());
drop policy if exists ped_update_staff on public.pedidos;
create policy ped_update_staff on public.pedidos for update to authenticated
  using (public.has_rol('admin', 'cajero', 'almacen', 'repartidor'))
  with check (public.has_rol('admin', 'cajero', 'almacen', 'repartidor'));
revoke update on public.pedidos from authenticated, anon;
grant  update (estado, notas) on public.pedidos to authenticated;

-- detalles_pedido
drop policy if exists det_select on public.detalles_pedido;
create policy det_select on public.detalles_pedido for select to authenticated
  using (exists (select 1 from pedidos p where p.id = pedido_id and (p.cliente_id = auth.uid() or public.is_staff())));

-- pagos
drop policy if exists pago_select on public.pagos;
create policy pago_select on public.pagos for select to authenticated
  using (exists (select 1 from pedidos p where p.id = pedido_id and (p.cliente_id = auth.uid() or public.is_staff())));
drop policy if exists pago_update_staff on public.pagos;
create policy pago_update_staff on public.pagos for update to authenticated
  using (public.has_rol('admin', 'cajero')) with check (public.has_rol('admin', 'cajero'));
revoke update on public.pagos from authenticated, anon;
grant  update (estado, confirmado_por, confirmado_en) on public.pagos to authenticated;

-- envios_locales
drop policy if exists env_select on public.envios_locales;
create policy env_select on public.envios_locales for select to authenticated
  using (exists (select 1 from pedidos p where p.id = pedido_id and (p.cliente_id = auth.uid() or public.is_staff())));
drop policy if exists env_update_staff on public.envios_locales;
create policy env_update_staff on public.envios_locales for update to authenticated
  using (public.has_rol('admin', 'repartidor')) with check (public.has_rol('admin', 'repartidor'));
revoke update on public.envios_locales from authenticated, anon;
grant  update (repartidor_id, entregado_en) on public.envios_locales to authenticated;

-- 6. STORAGE
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('comprobantes', 'comprobantes', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('productos',    'productos',    true,  2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Comprobantes: cada cliente solo escribe dentro de su carpeta <uid>/…
drop policy if exists comprobantes_insert_own on storage.objects;
create policy comprobantes_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'comprobantes' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists comprobantes_select on storage.objects;
create policy comprobantes_select on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff()));
drop policy if exists comprobantes_delete_own on storage.objects;
create policy comprobantes_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'comprobantes' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff()));

drop policy if exists productos_img_write on storage.objects;
create policy productos_img_write on storage.objects for all to authenticated
  using (bucket_id = 'productos' and public.has_rol('admin', 'almacen'))
  with check (bucket_id = 'productos' and public.has_rol('admin', 'almacen'));

-- 7. VISTA PÚBLICA DEL CATÁLOGO + REALTIME
-- Vista con privilegios del dueño (por diseño): publica SOLO columnas seguras
-- (sin precio_costo, proveedor ni SKU interno).
create or replace view public.catalogo_publico as
  select p.id, p.codigo_barras, p.nombre, p.descripcion, p.precio_venta, p.stock_actual,
         p.imagen_url, p.categoria_id, c.nombre as categoria, c.slug as categoria_slug
    from public.productos p
    left join public.categorias c on c.id = p.categoria_id
   where p.activo and p.visible_en_tienda;
grant select on public.catalogo_publico to anon, authenticated;

do $$ begin
  alter publication supabase_realtime add table public.pedidos;
exception when others then null; end $$;

commit;
