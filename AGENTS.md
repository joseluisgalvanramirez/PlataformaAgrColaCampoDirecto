# plataforma-campo-directo

Aplicación React + Vite + Tailwind CSS preparada para desarrollo en VS Code.

## Requisitos

- Node.js 22.12 o posterior.
- pnpm 10.34.3 mediante Corepack. Usa `corepack pnpm <comando>` si el shim `pnpm` no está habilitado.

## Servidor de desarrollo

El servidor no se inicia automáticamente en VS Code. Inicia `corepack pnpm dev` o la tarea **Vite: dev server**.

- URL: `http://localhost:5173`
- Recarga: Vite actualiza los cambios del código fuente automáticamente.

## Estructura del proyecto

Esta es la estructura canónica. Comienza por los archivos relevantes para la tarea y sigue imports solo cuando sea necesario.

- `src/main.tsx`: punto de entrada de React; importa `src/index.css` y monta `src/App.tsx`.
- `src/App.tsx`: aplicación principal y navegación por estado entre pantallas.
- `src/index.css`: estilos globales y entrada de Tailwind CSS v4.
- `src/components/`: componentes reutilizables y estructura de navegación.
- `src/screens/`: pantallas por módulo y rol.
- `src/store/StoreContext.tsx`: estado global y persistencia en `localStorage`.
- `src/data/seed.ts`: datos de demostración.
- `src/types.ts`: tipos compartidos del dominio.
- `index.html`: documento HTML generado por Vite.
- `vite.config.ts`: React, Tailwind CSS v4 y alias `@` para `src`.
- `.vscode/`: ajustes, tareas, depuración y extensiones recomendadas.
- `.mise.toml`: versiones de Node.js y pnpm.

## Dependencias

- Runtime: React 19 y React DOM 19.
- Estilos: Tailwind CSS v4 mediante `@tailwindcss/vite`.
- Build: Vite 8, TypeScript 5.7 y `@vitejs/plugin-react`.
- Formateo: oxfmt.

## Estilos

El proyecto usa Tailwind CSS v4. `src/index.css` importa Tailwind con `@import 'tailwindcss';`. Usa utilidades Tailwind directamente en JSX y coloca estilos globales o personalizaciones del tema en `src/index.css`.

Mantén los `@import` al inicio del CSS. Los estilos globales de elementos deben quedar dentro de `@layer base` para que las utilidades de Tailwind puedan sobrescribirlos. Tailwind Preflight ya aplica `box-sizing: border-box`, elimina márgenes predeterminados y hereda la tipografía en controles de formulario.

## Comandos de validación

- `corepack pnpm typecheck`: comprueba TypeScript.
- `corepack pnpm check`: comprueba TypeScript y formato.
- `corepack pnpm build`: valida TypeScript y genera `dist/`.
- `corepack pnpm format`: formatea el proyecto con oxfmt.

Usa la extensión oficial `oxc.oxc-vscode` para que el formateo al guardar coincida con Oxfmt.
