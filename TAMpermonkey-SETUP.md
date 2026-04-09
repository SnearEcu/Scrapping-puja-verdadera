# Instalar el bot en la pagina real

## Archivo a usar

- [tampermonkey/puja-bot.user.js](/C:/Users/omega/Programas/Scrapping%20puja%20verdadera/tampermonkey/puja-bot.user.js)

## Pasos

1. Instala la extension `Tampermonkey` en tu navegador.
2. Abre el panel de Tampermonkey y crea un script nuevo.
3. Reemplaza el contenido por el archivo `puja-bot.user.js`.
4. Guarda el script.
5. Inicia sesion en `compraspublicas.gob.ec`.
6. Veras un boton flotante `BOT` abajo a la izquierda.
7. Haz clic en `BOT` para abrir o cerrar el panel.
8. Si la pagina no es compatible, el panel mostrara `No se han encontrado los ID's requeridos`.
9. Si entras a la pantalla real de puja, el panel cambiara a `Pagina compatible detectada`.

## Uso

- `Variacion del bot`: cuanto bajara en cada intento.
- `Limite minimo`: si la siguiente puja cae por debajo de este valor, el bot se detiene.
- `Iniciar bot`: empieza a monitorear y pujar solo cuando el estado indica que vas perdiendo.

## Recomendaciones

- Prueba primero con valores altos y sin necesidad real de competir.
- Deja una sola pestaña abierta de la puja.
- No uses el bot sin supervisarlo al menos en las primeras pruebas reales.
- Si la pagina cambia sus ids o funciones internas, el script tendra que ajustarse.
