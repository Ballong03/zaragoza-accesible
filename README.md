# Zaragoza Accesible

Mapa web de Zaragoza con rutas a pie adaptadas a personas con movilidad reducida o dificultades de visión, y avisos de incidencias (obras, ascensores averiados…) validados por un administrador.

Práctica final del Máster Full-Stack JS. Diseño completo en [`docs/superpowers/specs`](docs/superpowers/specs/).

## Arranque en local

Requisitos: Node 22 y Docker.

```bash
cp .env.example .env          # y rellena JWT_SECRET
docker compose up -d db       # PostgreSQL 16 + PostGIS
cd backend && npm install && npm run dev
```

La API queda en http://localhost:3000/api/health.

## Pruebas

```bash
cd backend && npm test
```
