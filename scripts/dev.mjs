import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { context } from 'esbuild';

const project = fileURLToPath(new URL('../', import.meta.url));
const server = await context({
  absWorkingDir: project,
  entryPoints: [
    { in: 'scripts/browser.ts', out: 'assets/jquery-form-creator' },
    'index.html',
    'resources/templates/*.html',
    'resources/templates/*.png',
  ],
  outbase: '.',
  outdir: '_site',
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2019',
  write: false,
  loader: { '.html': 'copy', '.png': 'copy' },
  plugins: [
    {
      name: 'live-reload',
      setup(build) {
        build.onLoad({ filter: /[/\\]index\.html$/ }, async ({ path }) => {
          const html = await readFile(path, 'utf8');
          return {
            contents: html.replace(
              '</body>',
              "<script>new EventSource('/esbuild').addEventListener('change', () => location.reload());</script>\n</body>",
            ),
            loader: 'copy',
            watchFiles: [path],
          };
        });
      },
    },
  ],
});

try {
  await server.watch();
  const { port } = await server.serve({
    host: '127.0.0.1',
    port: Number(process.env.PORT ?? 8000),
    servedir: '_site',
  });
  console.log(`Demo con recarga automática en http://127.0.0.1:${port}/`);
} catch (error) {
  await server.dispose();
  throw error;
}
