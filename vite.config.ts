import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'
import { resolve } from 'node:path'

export default defineConfig({
  plugins: [vue(), vuetify({ autoImport: true })],
  build: {
    emptyOutDir: false,
    lib: {
      entry: {
        index: resolve(__dirname, 'src/index.ts'),
        tokens: resolve(__dirname, 'src/tokens/index.ts'),
        // Vuetify-fri entry for webflatene (nettside/konto-app) — se src/web/.
        web: resolve(__dirname, 'src/web/index.ts'),
        // Bjellen alene (SIGN-1295): nettsiden laster den bare for innloggede.
        bell: resolve(__dirname, 'src/web/bell.ts'),
        // Plantegningen (SIGN-2041): tegningen, redigeringen og 3D-visningen,
        // delt av Sign og Sketch. Appene importerer bare `floor-plan`; delene
        // er egne filer i bygget, så en side som bare viser en tegning
        // (kundens tilbud, utskriften) ikke laster ned redigeringen og 3D.
        // Alt som hører til plantegningen havner under `dist/floor-plan/`
        // (se `chunkFileNames` under), så appene kan kjenne det igjen.
        'floor-plan': resolve(__dirname, 'src/floor-plan/index.ts'),
        // Romdokumentet alene: appenes API-lag bruker typene og
        // `toFloorPlanRoomInput` fra første side, og skal ikke få med
        // tegningen og reglene for det.
        'floor-plan/model': resolve(__dirname, 'src/floor-plan/model.ts'),
        'floor-plan/view': resolve(__dirname, 'src/floor-plan/view.ts'),
        'floor-plan/fields': resolve(__dirname, 'src/floor-plan/fields.ts'),
        'floor-plan/editor': resolve(__dirname, 'src/floor-plan/editor.ts'),
        'floor-plan/view3d': resolve(__dirname, 'src/floor-plan/view3d.ts'),
        // The plan as a picture or on paper (SIGN-2048): «Download as picture» and «Print».
        'floor-plan/image': resolve(__dirname, 'src/floor-plan/image.ts'),
        // Prosjektlisten (SIGN-2048): kort, tabell og rader under ett listehode,
        // delt av Sign og Sketch.
        'project-list': resolve(__dirname, 'src/project-list/index.ts'),
        // Kontaktregisteret (SIGN-2048): listen, skjemaet, kortene, hurtigopprettelsen
        // og kontaktfeltet, delt av Sign og Sketch.
        contacts: resolve(__dirname, 'src/contacts/index.ts'),
        // The procedure document (SIGN-2105): the reading view, the comparison and
        // the editor, shared by Proof and Backoffice. Apps import only
        // `procedure-document`; the parts are files of their own under
        // `dist/procedure-document/`, so a page that only shows a document never
        // downloads the editor — and TipTap (the editor's, an optional peer
        // dependency) is never bundled.
        'procedure-document': resolve(__dirname, 'src/procedure-document/index.ts'),
        'procedure-document/model': resolve(__dirname, 'src/procedure-document/model.ts'),
        'procedure-document/view': resolve(__dirname, 'src/procedure-document/view.ts'),
        'procedure-document/editor': resolve(__dirname, 'src/procedure-document/editor.ts'),
        // The camera and the photo editor (SIGN-2195): one full-screen camera with
        // the phone's sharpness check, video and the photo editor, from Sign's
        // customer intake, for every app where a photo is taken (Proof, Sign).
        camera: resolve(__dirname, 'src/camera/index.ts'),
      },
      formats: ['es'],
      fileName: (_format, entryName) => `${entryName}.js`,
      cssFileName: 'index',
    },
    rollupOptions: {
      // NB: regexen må med — `'vuetify'` alene matcher ikke subpaths som
      // `vuetify/components` og `vuetify/lib/**/*.css`, og da bundles hele
      // Vuetify (JS + kompilert CSS med default-settings) inn i pakka.
      // Appene eier Vuetify-oppsettet (inkl. vuetify-settings.scss).
      // three.js (3D-visningen av plantegninger) er appens egen avhengighet og
      // lastes først når en 3D-visning åpnes — aldri bundlet inn her.
      // TipTap (the procedure editor, SIGN-2105) is the app's own dependency as
      // well; ProseMirror comes through `@tiptap/pm/*`.
      external: ['vue', 'vuetify', /^vuetify\//, /^libphonenumber-js/, '@stripe/stripe-js', 'three', /^three\//, /^@tiptap\//],
      output: {
        // Delte filer som bare inneholder plantegningskode legges i
        // `dist/floor-plan/`. Appene samler ellers alt fra `node_modules` i én
        // leverandørfil (`manualChunks`); med en fast mappe kan de unnta
        // plantegningen, så den deles opp etter hvilke sider som bruker den —
        // og tegneren som henter three.js forblir en fil som lastes ved behov.
        // The procedure document (SIGN-2105) gets a folder of its own the same way.
        chunkFileNames: (chunk) => {
          const folder = ['floor-plan', 'procedure-document'].find(
            (name) => chunk.moduleIds.length > 0 && chunk.moduleIds.every((id) => id.includes(`/src/${name}/`)),
          )

          return folder ? `${folder}/[name]-[hash].js` : '[name]-[hash].js'
        },
        globals: {
          vue: 'Vue',
          vuetify: 'Vuetify',
        },
      },
    },
  },
})
