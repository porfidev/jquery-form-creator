import { cp, mkdir, rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = new URL('../', import.meta.url);
const site = new URL('_site/', project);

const files = {
  'index.html': 'index.html',
  'dist/jquery-form-creator.browser.js': 'assets/jquery-form-creator.js',
  'resources/templates': 'resources/templates',
  'resources/images': 'resources/images',
  'node_modules/jquery/dist/jquery.min.js': 'assets/jquery/jquery.min.js',
  'node_modules/bootstrap/dist': 'assets/bootstrap',
  'node_modules/font-awesome/css/font-awesome.min.css':
    'assets/font-awesome/css/font-awesome.min.css',
  'node_modules/font-awesome/fonts': 'assets/font-awesome/fonts',
};

await rm(site, { recursive: true, force: true });

for (const [source, target] of Object.entries(files)) {
  const destination = fileURLToPath(new URL(target, site));
  await mkdir(dirname(destination), { recursive: true });
  await cp(new URL(source, project), destination, { recursive: true });
}
