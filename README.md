# jquery-form-creator

Plugin de jQuery para crear y editar formularios con Bootstrap 5.

```sh
npm install jquery-form-creator
```

Carga el CSS de Bootstrap 5 y Font Awesome 4. Carga también el JavaScript de
Bootstrap 5 después de cargar la versión completa de jQuery 4. El plugin usa AJAX para
cargar las plantillas y la integración de Bootstrap con `window.jQuery`.

Copia la carpeta `node_modules/jquery-form-creator/resources/` al directorio
público de tu proyecto. Usa `templatesFolder` para indicar la ruta a los HTML
e `imagesFolder` para indicar la ruta a las imágenes del selector.

```js
import registerFormCreator from 'jquery-form-creator';

function initFormCreator($) {
    registerFormCreator($);
    const fields = JSON.parse(localStorage.getItem('form-fields') ?? '[]');
    return $('.jfc-container').jqueryFormCreator({
        templatesFolder: '/resources/templates/',
        imagesFolder: '/resources/images/',
        fields,
    });
}

// Ejecutar después de cargar jQuery y Bootstrap y de que el DOM esté listo.
const creator = initFormCreator(window.jQuery);
```

Si cargas `dist/jquery-form-creator.browser.js` con una etiqueta `<script>`
después de jQuery y Bootstrap, `jqueryFormCreator` se registra automáticamente.

Para guardar los campos y recuperarlos en la siguiente recarga:

```js
localStorage.setItem('form-fields', JSON.stringify(creator.getFields()));
```

Si la API devuelve un arreglo de campos, puedes cargarlo después de inicializar
el componente. `setFields` reemplaza la lista actual. Usa `setFields([])` para
vaciarla.

```js
const response = await fetch('/api/form-fields');
if (!response.ok) throw new Error('No se pudieron cargar los campos');
creator.setFields(await response.json());
```

## Compilar TypeScript

```sh
npm ci
npm run typecheck
npm run build
```

La compilación genera el módulo ES, las declaraciones TypeScript y el
archivo para el navegador en `dist/`. `npm pack` y `npm publish` ejecutan la
compilación mediante `prepack`.

En TypeScript puedes importar los tipos por nombre, por ejemplo
`import type { Options, Field } from 'jquery-form-creator'`.

## Estilo de código

- `npm run lint` revisa JavaScript y TypeScript con ESLint.
- `npm run format` formatea el código fuente y los scripts con Prettier.
- `npm run format:check` comprueba el formato sin editar archivos.

`eslint-config-prettier` desactiva las reglas de estilo que compiten con
Prettier. En el editor, usa Prettier como formateador y ESLint para los
diagnósticos del código.

## Demo en GitHub Pages

En **Settings → Pages → Build and deployment**, selecciona **GitHub Actions**
como origen. El flujo publica la demo al hacer push a `main` y también se puede
ejecutar manualmente desde **Actions**.

La demo se publica en `https://porfidev.github.io/jquery-form-creator/`.

## Desarrollo local

Con Node.js instalado, ejecuta estos comandos para compilar el plugin y servir
la página de prueba.

```sh
npm ci
npm run dev
```

Abre `http://127.0.0.1:8000/`. La página se recarga automáticamente al guardar
cambios en el código TypeScript, en `index.html` o en las plantillas HTML.
