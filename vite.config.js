import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { readFileSync } from 'node:fs'
const notices = [
  'Mediabunny, Copyright (c) 2026-present, Vanilagy and contributors. MPL 2.0. Unmodified source at https://github.com/Vanilagy/mediabunny/tree/v1.66.8 .',
  ...['mediabunny', '@fontsource-variable/fredoka', '@fontsource-variable/nunito'].map((name) =>
    readFileSync('node_modules/' + name + '/LICENSE', 'utf8'),
  ),
].join('\n')
export default defineConfig({
  base: './',
  plugins: [
    viteSingleFile(),
    {
      name: 'bundled-notices',
      transformIndexHtml(html) {
        return html.replace(
          '</body>',
          '<template id="third-party-licenses">' +
            notices.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
            '</template></body>',
        )
      },
    },
  ],
  build: { target: 'es2022', cssCodeSplit: false },
})
