--  SEED · datos iniciales (ejecutar DESPUÉS de schema.sql)

-- Zona de reparto: solo Arandas Centro (47180) está verificado.
-- ⚠ Antes de agregar más CP, valídalos en el catálogo oficial de SEPOMEX.
insert into public.zonas_envio_cp (codigo_postal, costo_envio, pedido_minimo)
values ('47180', 30.00, 100.00)
on conflict (codigo_postal) do nothing;

insert into public.categorias (nombre, slug) values
  ('Escritura',        'escritura'),
  ('Cuadernos',        'cuadernos'),
  ('Papel y cartulina','papel-y-cartulina'),
  ('Arte y manualidades', 'arte-y-manualidades'),
  ('Oficina',          'oficina'),
  ('Mochilas y escolar','mochilas-y-escolar')
on conflict (slug) do nothing;

insert into public.productos (sku, codigo_barras, nombre, descripcion, categoria_id, precio_costo, precio_venta, stock_actual, stock_minimo, imagen_url)
select v.sku, v.cb, v.nombre, v.descr, c.id, v.costo, v.venta, v.stock, v.minimo, v.img
from (values
  ('ESC-001', '7501000100011', 'Bolígrafo BIC Cristal azul',          'Punto mediano 1.0 mm. Pieza individual.',       'escritura',  4.50,   8.00, 200, 40, 'https://images.unsplash.com/photo-1583485088034-697b5bc54ccd?auto=format&fit=crop&w=800&q=80'),
  ('ESC-002', '7501000100028', 'Lápiz Mirado 2 HB (caja 12 pzas)',    'Madera, goma integrada.',                       'escritura', 38.00,  62.00,  60, 10, 'https://images.unsplash.com/photo-1513542789411-b6a5d4f31634?auto=format&fit=crop&w=800&q=80'),
  ('ESC-003', '7501000100035', 'Marcatextos Stabilo amarillo',        'Punta biselada, tinta fluorescente.',           'escritura', 16.00,  28.00,  80, 15, 'https://images.unsplash.com/photo-1568205612837-017257d2310a?auto=format&fit=crop&w=800&q=80'),
  ('CUA-001', '7501000200012', 'Cuaderno profesional cuadro grande 100 h', 'Pasta dura, espiral doble.',               'cuadernos', 32.00,  55.00,  90, 20, 'https://images.unsplash.com/photo-1531346878377-a5be20888e57?auto=format&fit=crop&w=800&q=80'),
  ('CUA-002', '7501000200029', 'Cuaderno francés raya 100 h',         'Pasta flexible, 100 hojas.',                    'cuadernos', 24.00,  42.00,  70, 15, 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=800&q=80'),
  ('PAP-001', '7501000300013', 'Papel bond carta (paquete 500 h)',    'Blancura 92%, 75 g/m².',                        'papel-y-cartulina', 82.00, 129.00, 40, 8, 'https://images.unsplash.com/photo-1586075010923-2dd4570fb338?auto=format&fit=crop&w=800&q=80'),
  ('PAP-002', '7501000300020', 'Cartulina blanca 50x65 cm',           'Pieza individual.',                             'papel-y-cartulina', 3.50, 7.00, 300, 50, 'https://images.unsplash.com/photo-1603484477859-abe6a73f9366?auto=format&fit=crop&w=800&q=80'),
  ('ART-001', '7501000400014', 'Acuarelas Pelikan 12 colores',        'Incluye pincel.',                               'arte-y-manualidades', 58.00, 95.00, 35, 6, 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=800&q=80'),
  ('ART-002', '7501000400021', 'Pegamento Resistol blanco 250 g',     'No tóxico, base agua.',                         'arte-y-manualidades', 22.00, 38.00, 55, 10, 'https://images.unsplash.com/photo-1452860606245-08befc0ff44b?auto=format&fit=crop&w=800&q=80'),
  ('OFI-001', '7501000500015', 'Folder manila carta (paquete 25)',    'Color crema.',                                  'oficina',   39.00,  65.00,  45, 10, 'https://images.unsplash.com/photo-1586281380349-632531db7ed4?auto=format&fit=crop&w=800&q=80'),
  ('OFI-002', '7501000500022', 'Tijeras escolares punta roma',        '13 cm, mango ergonómico.',                      'oficina',   17.00,  30.00,  50, 10, 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=800&q=80')
) as v(sku, cb, nombre, descr, cat, costo, venta, stock, minimo, img)
join public.categorias c on c.slug = v.cat
on conflict (sku) do update set imagen_url = excluded.imagen_url;

-- Alta del primer administrador:
--   1) Crea el usuario en Supabase → Authentication → Users.
--   2) Reemplaza el UUID y ejecuta:
--
-- insert into public.usuarios_staff (id, nombre, rol)
-- values ('00000000-0000-0000-0000-000000000000', 'Ile (Propietaria)', 'admin');
