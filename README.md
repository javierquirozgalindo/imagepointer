# Anotador de imágenes

**Devbros Designer Software** · Sin fines de lucro / Non-profit · App 1.0.0

[Español](#español) · [English](#english) · [Contacto / Contact](https://tellmeanything.link/u/devbro)

## Español

Editor de imágenes local e instalable como PWA. Añade anotaciones numéricas o de texto (incluidos saltos de línea), flechas rectas y curvas, y conecta varias flechas a una misma etiqueta. Incluye zoom, desplazamiento, tema claro/oscuro y español/inglés.

- Importa imágenes PNG, JPEG o WebP estáticas mediante el selector o arrastrando y soltando.
- Configura el color ARGB, grosores, fuente, forma y espaciado. Tus preferencias se guardan en el navegador.
- Exporta la imagen anotada con el formato y dimensiones decodificadas originales. JPEG/WebP se recomprimen; no se garantiza conservar metadatos.
- Las imágenes permanecen en el dispositivo. No hay dependencias externas, servidor de procesamiento ni base de datos.
- Los proyectos no se guardan al cerrar la aplicación: exporta antes de salir o actualizar.

### Ejecutar localmente

Abre `index.html` directamente para editar imágenes. Para instalar la PWA y usar su caché offline, sirve la carpeta por HTTP en localhost (o HTTPS en un servidor). Con Python:

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

En Windows también puedes usar `py -m http.server 8000 --bind 127.0.0.1`. Abre http://localhost:8000 y, si el navegador lo permite, instala la aplicación. En móviles, usa una URL HTTPS accesible desde el dispositivo.

### Publicar en GitHub Pages

1. Crea un repositorio y copia **el contenido de esta carpeta**, incluido `.nojekyll`, de modo que `index.html` esté en la raíz.
2. Sube los archivos a la rama `main`.
3. En **Settings → Pages**, selecciona **Deploy from a branch**, `main`, `/(root)` y guarda.
4. Abre la dirección HTTPS que indique GitHub Pages. Carga la aplicación completamente una primera vez para habilitar el uso offline.

No requiere compilación. Las rutas relativas permiten publicar también en la subruta de un repositorio. El archivo vacío `.nojekyll` evita el procesamiento con Jekyll. [Documentación de GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

### Personalización y actualizaciones

- `config.js`: nombre único de la interfaz, versión visible, autor, contacto y revisión de caché (`cacheRevision`).
- `i18n.js`: textos traducibles; el nombre de producto no cambia con el idioma.
- `manifest.json`: metadatos de instalación PWA. Si cambias el nombre del producto, sincroniza `name` y `short_name` aquí y el título HTML de respaldo.
- `icons/app/`: iconos de instalación; `icons/ui/`: archivos SVG de las herramientas.
- `styles.css`: estilos y disposición adaptable.

Incrementa `cacheRevision` en `config.js` cada vez que publiques cambios en los recursos. Conserva el mismo `id` y alcance del manifiesto para las instalaciones existentes. Si añades archivos necesarios para trabajar offline, inclúyelos en `FILES` de `sw.js`.

La actualización descarga una nueva copia de los recursos y espera a que se cierren las ventanas que utilizan la versión activa. No recarga automáticamente ni borra las preferencias. Exporta el trabajo, cierra todas las pestañas/ventanas de la aplicación y vuelve a abrirla para utilizar la versión nueva.

## English

Local, installable image annotation PWA with numbered or multiline text labels, straight and freehand curved arrows, multiple arrows per label, zoom/pan, light/dark themes and English/Spanish interface.

- Import static PNG, JPEG or WebP via file picker or drag and drop.
- Customize ARGB color, stroke widths, font size, shape and padding. Preferences are stored in the browser.
- Export in the original supported format and decoded dimensions; lossy formats are recompressed and metadata may be lost.
- Images stay on the device. No external dependencies, processing server or database.
- Projects are not persisted on close: export before leaving or updating.

### Run locally

Open `index.html` for basic editing, or serve the directory on localhost/HTTPS to install and enable offline caching. For example:

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Open http://localhost:8000. On Windows, use `py` instead of `python3` if needed. On phones, use an accessible HTTPS address.

### Publish to GitHub Pages

Upload the contents of the extracted folder, including the empty `.nojekyll` file, to a repository with `index.html` at its root. Under **Settings → Pages**, select **Deploy from a branch → main → /(root)**. Open the resulting HTTPS URL. After a complete first load, offline use is enabled. No build step is required.

### Customize and update

Edit `config.js` for the app name, display version, author, contact, and cache revision. Edit `i18n.js` for translations; `manifest.json` for installation metadata; `icons/app/` and `icons/ui/` for icons. Keep the manifest's name/short name and HTML fallback title aligned with the configured product name.

Increment `cacheRevision` on each resource release; add new offline assets to `FILES` in `sw.js`. Keep the manifest identity/scope stable. The new worker waits for existing app windows to close so in-progress edits are not automatically reloaded. Export your work and close all app windows before reopening to apply the update.

See `LEEME.txt` for more detailed keyboard, touch and editing instructions.
