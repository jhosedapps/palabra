# Pa'labra: diccionario pa' leer

https://palabra.beltec.me

Diccionario en español para lectores de manga, manhwa y novelas. Funciona sin internet y sin cuentas. Es hermano de [Pa'leer](https://leer.beltec.me/).

## Cómo está armado

La web es la carpeta `docs/`, sin compilar nada. GitHub Pages la publica tal cual, y la app de Android (Capacitor) usará la misma carpeta como `webDir`.

- `docs/index.html`, `docs/css/app.css`, `docs/js/app.js`: la app.
- `docs/sw.js`: hace que funcione sin internet.
- `docs/datos/diccionario-es.json`: el diccionario, con cada fuente en su propia sección.

Para probarla: `python3 -m http.server -d docs` y abrir http://localhost:8000.

Todas las rutas son relativas, así que funciona en un dominio propio, en una subcarpeta o dentro de la app.

## Licencias de los datos

- `wikcionario` y `formas`: [Wikcionario en español](https://es.wiktionary.org), de sus autores, CC BY-SA 4.0. Esa parte se comparte con la misma licencia.
- `ejemplos`: [Tatoeba](https://tatoeba.org/es), CC BY 2.0 FR. Cada frase lleva su autor y su número.
- `externos`: escritura original de [JMdict](https://www.edrdg.org/jmdict/j_jmdict.html) (EDRDG, CC BY-SA 4.0) y del [Diccionario básico de coreano](https://krdict.korean.go.kr/spa) (NIKL, CC BY-SA 2.0 KR). Las definiciones son propias.
- `propias` y las definiciones de `externos`: de Jhosed.
- Selección de palabras más usadas: FrequencyWords de Hermit Dave.
- Letras Outfit y Literata: SIL Open Font License 1.1.

Detalle completo en [`docs/datos/CREDITOS.txt`](docs/datos/CREDITOS.txt).

Contacto: contacto@beltec.me
