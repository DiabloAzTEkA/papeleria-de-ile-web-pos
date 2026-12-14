# 🛍️ Papelería de Ile — Plataforma Web Omnicanal, POS y App Android

Sistema integral de **tienda en línea (e-commerce)**, **punto de venta (POS)**, **panel administrativo** y **app móvil Android**, construido con **Next.js 16**, **React 19**, **TypeScript**, **Tailwind CSS**, **Zustand** y **PostgreSQL en Supabase**.

---

## ✨ Módulos Principales

- **Tienda en Línea (`/tienda`)**: Catálogo público, carrito de compras con estado global (Zustand), validación de envíos locales y proceso de pago (*checkout*).
- **Acceso y Autenticación (`/acceso`)**: Inicio de sesión y registro integrados con Supabase Auth + políticas RLS en PostgreSQL.
- **Panel Administrativo (`/admin`)**:
  - **Punto de Venta (POS)** con soporte para escáner de código de barras y audio de confirmación.
  - **Tablero Kanban de Pedidos** interactivo (*drag & drop* con `@dnd-kit/core`).
  - **Inventario, Cortes de Caja, Envíos Locales, Clientes, Reportes y Configuración**.
- **App Móvil Android (`app_movil_android/`)**: Aplicación nativa/contenedor para administración móvil.

---

## 📁 Estructura del Proyecto

```text
Proyecto_Papeleria_de_Ile/
├── database/
│   ├── schema.sql              # Tablas PostgreSQL, restricciones, triggers, RPC y políticas RLS
│   └── seed.sql                # Datos semilla (categorías, productos y zona de envío CP 47180)
├── web/                        # Aplicación Next.js 16 + React 19 + TypeScript + Tailwind CSS
│   ├── .env.example            # Plantilla de variables de entorno (Supabase y datos bancarios)
│   └── src/
│       ├── app/                # Rutas: tienda, acceso, admin y API (/api/pedidos)
│       ├── components/         # Componentes de POS, Kanban, Inventario, Tienda y UI
│       ├── hooks/              # Hooks personalizados (lector de código de barras, etc.)
│       ├── lib/                # Clientes Supabase, validaciones Zod y utilidades
│       └── stores/             # Estado global Zustand (cart.ts, pos.ts)
└── app_movil_android/          # Código fuente Android (manifest, recursos y paquete)
```

---

## 🚀 Instalación y Ejecución Local

### Requisitos
- **Node.js 20.9+**
- Proyecto activo en **Supabase**

### Pasos
```bash
# 1. Clonar el repositorio
git clone https://github.com/DiabloAzTEkA/papeleria-de-ile-web-pos.git
cd papeleria-de-ile-web-pos

# 2. Configurar base de datos en Supabase
# Ejecutar database/schema.sql y después database/seed.sql en el SQL Editor de Supabase.

# 3. Instalar dependencias del frontend/backend Next.js
cd web
npm install

# 4. Configurar variables de entorno
cp .env.example .env.local
# Editar .env.local con NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY

# 5. Iniciar servidor de desarrollo
npm run dev
```

Abrir en el navegador: `http://localhost:3000/tienda`.

---

## 📄 Licencia

Distribuido bajo la licencia **MIT**. Consulta [LICENSE](LICENSE).
