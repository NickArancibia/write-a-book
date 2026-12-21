<div align="center">

<img src="public/app-icon.svg" width="96" alt="">

# Write A Book

Una app para planificar y escribir novelas.<br>
Gratis y sin conexión, para Windows, Mac y Linux.

[Descargar](https://github.com/NickArancibia/write-a-book/releases/latest) · [Read in English](README.md)

</div>

![Un capítulo, con un comentario para más adelante](docs/screenshots/es/writing.png)

Empecé a hacer esta app porque tenía mi novela repartida en decenas de notas sueltas. Quería un solo lugar para todo, donde las hojas se
vieran como las de un libro mientras escribo, sin tener que configurar nada ni crear una cuenta.

## Qué tiene

Escribís en hojas con el tamaño, los márgenes y la letra que va a tener el libro impreso, un capítulo atrás del otro. Para releer hay un
modo con dos páginas lado a lado, como un libro abierto. Podés dejarte comentarios y pendientes en cualquier parte del texto, buscar y
reemplazar en todo el libro, y poner la raya de diálogo escribiendo dos guiones.

El corrector de ortografía funciona en español (de Latinoamérica, con voseo, o de España) y en inglés, y ya conoce los nombres de tus
personajes. Si querés, también podés activar las sugerencias de gramática de LanguageTool (más abajo cuento qué implica). Y si te sirve
ponerte una meta de palabras por día, la app lleva la cuenta. Lo que borrás de otro día no te lo resta.

Para planificar hay fichas de personajes, lugares, facciones, eventos y objetos, y mapas que podés dibujar o generar, con ciudades, ríos y
caminos conectados a sus fichas. También hay un árbol familiar con las relaciones entre personajes, y una línea de tiempo con épocas, donde
cada evento dice quiénes participan y en qué capítulos aparece.

Si ya tenés un libro empezado en Word o Google Docs, lo podés traer y la app lo separa en capítulos. También puede traer tus notas de
Obsidian. Cuando terminás, exportás a Word, PDF, EPUB o Markdown.

| | |
|---|---|
| ![Libro abierto](docs/screenshots/es/reading.png) | ![Mapa](docs/screenshots/es/map.png) |
| ![Línea de tiempo](docs/screenshots/es/timeline.png) | ![Árbol familiar](docs/screenshots/es/relations.png) |

La app está en español y en inglés, con modo claro y oscuro. No tiene funciones de inteligencia artificial, ni las va a tener.

## Instalar

Bajá el archivo para tu sistema desde la [última versión](https://github.com/NickArancibia/write-a-book/releases/latest):

| Sistema | Archivo |
|---|---|
| **Windows** 10 u 11 | el que termina en `-setup.exe` |
| **Mac** con chip de Apple (M1 o posterior) | `_aarch64.dmg` |
| **Mac** con chip Intel | `_x64.dmg` |
| **Ubuntu, Debian, Linux Mint** | `.deb` |
| **Fedora** | `.rpm` |
| **Cualquier otro Linux** | `.AppImage` (hay que permitirle ejecutarse como programa, en sus propiedades) |

La app no está firmada. Firmarla cuesta plata todos los años (Microsoft y Apple cobran los certificados), así que la primera vez que la
abras tu sistema te va a avisar que no la conoce:

- **Windows**: «Windows protegió su PC» → **Más información** → **Ejecutar de todas formas**.
- **Mac**: aparece un mensaje que dice que no se puede verificar. Cerralo, andá a **Configuración del Sistema → Privacidad y seguridad** y,
  al lado del mensaje sobre Write A Book, elegí **Abrir igualmente**.

## Tus archivos y tu privacidad

Cada proyecto es un solo archivo `.wab` en tu computadora, que se guarda solo mientras escribís. Para pasarlo a otra compu, copiás ese
archivo y listo.

La app además guarda copias de seguridad de cada proyecto, una cada vez que lo abrís y otras mientras trabajás. Las encontrás en **Copias
de seguridad**, en el inicio del proyecto. Igual quedan en la misma computadora, así que conviene guardar el archivo en otro lado cada
tanto.

Todo funciona sin internet. La única excepción es la gramática, que viene apagada hasta que la activás. Ahí el texto del capítulo en el que
estás se manda a [LanguageTool](https://languagetool.org), un servicio gratuito, para revisarlo. La app te lo explica antes de activarla. La
ortografía se revisa siempre en tu computadora.

## ¿Encontraste un problema? ¿Tenés una idea?

[Contamelo acá](https://github.com/NickArancibia/write-a-book/issues), en español o en inglés. No hace falta saber nada de programación. Si
querés meterte con el código, en [CONTRIBUTING.md](CONTRIBUTING.md) explico cómo hacerlo andar (está en inglés, pero podés preguntar en
español). Está hecha con Tauri, React, TypeScript y SQLite.

Cosas que me gustaría sumar más adelante: mapas del Fantasy Map Generator de Azgaar y más idiomas para el corrector y la interfaz.

## Licencia

Write A Book es software libre, con licencia [GPL-3.0](LICENSE). La podés usar, estudiar, cambiar y compartir, siempre que lo que compartas
también sea libre. Lo que escribas con ella es tuyo. La licencia es sobre la app, no sobre tus libros. Las letras, diccionarios y
bibliotecas de otras personas que usa están en [THIRD-PARTY.md](THIRD-PARTY.md).
