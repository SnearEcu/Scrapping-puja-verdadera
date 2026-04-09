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

## Uso en la pagina real

Tambien deje una version para Tampermonkey en [tampermonkey/puja-bot.user.js](/C:/Users/omega/Programas/Scrapping%20puja%20verdadera/tampermonkey/puja-bot.user.js) con instrucciones en [TAMpermonkey-SETUP.md](/C:/Users/omega/Programas/Scrapping%20puja%20verdadera/TAMpermonkey-SETUP.md).

Si quieres ver el bot sobre el entorno local, abre la URL de `localhost` con Tampermonkey activo. El servidor local ya no inyecta ningun panel por su cuenta.

## Endpoints utiles

- Estado interno: `GET /__mock/state`
- Reiniciar simulacion: `POST /__mock/reset`

## Comportamiento del mock

- Sirve el HTML y assets originales sin cambiar la apariencia visual.
- Responde a `/ProcesoContratacion/compras/servicio/interfazWeb.php`.
- Simula una puja semidinámica con competidores y permite enviar ofertas.
- Cuando expira la simulacion, el frontend recibe el fin de puja y bloquea el campo de oferta.
