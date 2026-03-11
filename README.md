# Mock local de puja

Este proyecto sirve tu copia local de la pantalla de puja con un backend mock en memoria.

## Requisitos

- Node.js 22 o compatible

## Instalacion

```bash
npm install
```

## Uso

```bash
npm start
```

La pagina queda disponible en:

```text
http://localhost:3000/ProcesoContratacion/compras/PC/ProcesoPujasSubastaN.cpe
```

La pagina incluye un panel flotante local llamado `Bot de Puja` con:

- `Variacion del bot`: cuanto baja el bot en cada nueva puja
- `Limite minimo`: precio minimo a partir del cual deja de pujar
- `Iniciar bot` / `Detener bot`

El bot solo puja cuando el estado visible indica que vas perdiendo.

## Endpoints utiles

- Estado interno: `GET /__mock/state`
- Reiniciar simulacion: `POST /__mock/reset`

## Comportamiento del mock

- Sirve el HTML y assets originales sin cambiar la apariencia visual.
- Responde a `/ProcesoContratacion/compras/servicio/interfazWeb.php`.
- Simula una puja semidinámica con competidores y permite enviar ofertas.
- Cuando expira la simulacion, el frontend recibe el fin de puja y bloquea el campo de oferta.
