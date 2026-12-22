# `@nordikode/components`

Shared Vue 3 + Vuetify components for Nordikode applications.

## Purpose

This package is the shared UI component source for Nordikode frontend applications.
Start small, keep APIs stable, and grow the library component by component instead of copying UI between repos.

## Current exports

Chrome (header, app-velger, firmameny, kontomeny, temabryter) bor i
`@nordikode/components/web` — se under. Vuetify-inngangens gamle
chrome-komponenter (`AppTopHeader`, `AppSidebarRail`, `UserIdentityMenu`,
`TenantSelector`, `AppBreadcrumbs`) ble fjernet i 0.24.0 (SIGN-535): alle
flatene bruker `AppHeader` med de delte menyene.

- `IdentityAvatar`
- `NkConversation` — samtalevisning (SIGN-1313): meldinger som bobler (egne til høyre),
  delt per dag, med hendelser i samtalen som sentrerte linjer. `entries`
  (`NkConversationEntry[]`: `id`, `kind` `message`/`event`, `own`, `author`, `text`, `at`,
  `receipt`, `attachments`), `locale`, `timeZone`, `labels` (`list`, `newMessages`). Filer i
  et innslag (SIGN-1317, `NkConversationAttachment`: `name`, `url`, `isImage`, `sizeLabel`)
  vises som bilde i boblen (`<img loading="lazy">` mot den signerte lenken) eller som
  lenke med navn og størrelse; `url` null gir navn uten lenke. Komponenten ruller
  ikke selv — siden ruller, og `#footer` (skrivefeltet) står fast nederst. Åpnes nederst
  og følger med når leseren er nederst; har leseren rullet opp, vises en «nye
  meldinger»-knapp. `seen(lastEntryId)` sendes når nyeste innslag er synlig og fanen er
  framme («lest til og med»). `#empty` vises uten innslag. All tekst kommer fra appen
- `NkConversationListItem` — rad i en samtaleliste (SIGN-1313) på `v-list-item`: `title`,
  `preview`, `meta`, `at` (tid i dag, ellers kort dato), `unreadCount` med `unreadLabel`
  for skjermlesere, og `#status` til et `NkStatusChip`. `to`/`href`/`active` sendes videre
- `NkMessageComposer` — skrivefelt for samtaler (SIGN-1313): vokser med teksten, Enter
  sender og Shift+Enter gir ny linje (på berøringsskjerm sender bare knappen).
  `send(text) => Promise<boolean>`: `true` tømmer feltet, ellers beholdes teksten og
  appen viser årsaken i `error`. `labels` (`field`, `send`), `maxLength` med teller når
  det nærmer seg, `disabled`, valgfri `v-model` for utkastet. Vedlegg (SIGN-1317): med
  `attachments` (`NkMessageComposerAttachments`: `accept`, `multiple`, `validate(file,
  selectedCount) => string | null` — appens egen tekst, null tar imot) og `labels.attach`
  får feltet en legg ved-knapp; valgte filer står som merker som kan fjernes
  (`labels.removeAttachment`), størrelsen formateres med `locale`, og `send(text, files)`
  får dem. En melding kan være filer alene. `#attachments` og `#prepend` er fortsatt
  appens
- `NkTemplateField` — felt for tekster med plassholdere (SIGN-1465), f.eks. SMS-maler:
  plassholderne settes inn med én knapp per plassholder (der markøren står) og vises som
  brikker med navnet i feltet; brikken slettes som ett tegn. `v-model` er
  lagringsformatet, uendret: teksten med `{key}`. `placeholders`
  (`NkTemplatePlaceholder[]`: `key`, `label`, `missingMessage` — satt = obligatorisk, med
  meldingen ved feltet) er appens data, typisk nøklene i standardmalen
  (`templatePlaceholderKeys`). `labels` (`field`, `insert`), `hint`, `emptyText` (vises i
  tomt felt, med brikker), `maxLength` (teller lagringsformatet), `rows`, `disabled`,
  `errorMessages`
- `NkTradeSelect` — fagvelgeren (SIGN-1481), brukt overalt et fag velges. `trades`
  (`NkTradeOption[]`: firmaets fag fra core `tenantTrades`, i firmaets rekkefølge) og
  `v-model` med fagets nøkkel (nøklene med `multiple`). Søket treffer navnet og
  synonymene i `platformTrades` (`NkPlatformTradeOption[]`, core `platformTrades`). Fag
  som settes bort får et merke; arkiverte vises bare når de alt er valgt. Med
  `canManage` (`core.trades.manage`) og `createTrade(input) => Promise<key>` står «Legg
  til …» nederst når ingen fag heter akkurat det: fra Nordikodes fagliste når teksten
  treffer et plattformfag, ellers eget fag. Velgeren spør om levering, med mindre
  flaten sender `delivery`. Nøkkelen kommer alltid fra core. `labels`
  (`NkTradeSelectLabels`), `hint`, `loading`, `disabled`, `errorMessages`; øvrige
  attributter går til `v-autocomplete`
- `templatePlaceholderKeys` / `parseTemplate` / `templateToken` /
  `missingTemplatePlaceholders` — malformatet bak `NkTemplateField`; appen stopper
  lagringen med `missingTemplatePlaceholders(text, placeholders)` (SIGN-1465)
- `formatFileSize(bytes, locale)` — filstørrelse fra `Intl` («48 kB», «1,3 MB»), for
  vedlegg i samtaler (SIGN-1317)
- `formatConversationDay` / `formatConversationTime` / `formatConversationListTime` /
  `groupConversationEntries` — dato og tid i samtaler, formatert av `Intl` med brukerens
  UI-språk («i dag»/«i går» fra `Intl.RelativeTimeFormat`)
- `NkDialog` — felles dialog-wrapper (SIGN-846): `v-dialog` med tilgjengelig navn ut
  av boksen. **Appene bruker aldri rå `v-dialog`.** Dialogen kobles til den synlige
  tittelen med `aria-labelledby`: elementet merket `data-nk-dialog-title`, ellers den
  første overskriften i innholdet (`h1`–`h6`, `role="heading"`, `v-card-title`,
  `v-toolbar-title`) — tittelen får en `id` hvis den mangler. Ingressen merkes
  `data-nk-dialog-description` og blir `aria-describedby`. En dialog uten synlig tittel
  (bildevisning, datovelger) får `aria-label`; uten noen av delene advarer konsollen.
  Fokus går tilbake til elementet som åpnet dialogen (Vuetify gjør det bare med
  `activator`), og Esc lukker som før. Alle `v-dialog`-props, -hendelser og -slots
  sendes videre, eierens `scoped`-stiler treffer fortsatt, og standard-slotten får i
  tillegg `close`. Wrapperen har ingen egen flate: innholdet er appens, eller `NkSheet`
- `NkConfirmDialog` — felles bekreftelse (SIGN-846): `title` (spørsmålet), `message`
  (konsekvensen), `confirmLabel` (handlingen i klartekst — «Slett avdelingen», aldri
  «OK») og `cancelLabel`, alle fra appens i18n og uten standardverdi. `confirm` lukker
  ikke dialogen: eieren utfører handlingen med `loading` (dialogen kan da ikke lukkes),
  lukker selv når den er ferdig, eller setter `error` («Kunne ikke slette avdelingen.»,
  vises som `role="alert"`). Avbryt, Esc og klikk utenfor sender `cancel`.
  `role="alertdialog"` med spørsmålet som navn og meldingen som beskrivelse; fokus
  starter på Avbryt. Standard-slotten er for en kort oversikt eller ett felt — ikke
  skjemaer. Knappene (siden 0.93.0 — SIGN-1763): «Avbryt» er en tekstknapp i appens
  egen knappefarge, lik «Avbryt» i appens andre dialoger (ingen ramme, ingen egen
  farge), og handlingen er den fylte knappen. Fokusmarkeringen på «Avbryt» vises bare
  når dialogen ble åpnet fra tastaturet (elementet som hadde fokus, traff
  `:focus-visible`): Safari tegner den ellers på alt som får fokus fra kode, også etter
  et museklikk. Den kommer tilbake i det brukeren trykker en tast eller flytter fokus.
  `tone="danger"` gir bekreft-knappen feilfargen og er appens valg: **Sign bruker den
  ikke**, der er handlingen alltid i handlingsfargen (berry), også når den ikke kan
  angres
- `NkContactPickerDialog` — kontaktvelgeren (SIGN-1913): standarden for å velge en
  kontakt, uansett type (kunde, leverandør, underleverandør, ansatt). En modal på
  `NkSheet` med kontaktlisten framme med en gang, søk øverst og en kort forhåndsvisning
  av hver kontakt — som liste eller kort (`v-model:view`, appen lagrer valget per
  bruker). Ett trykk velger (`select(id)`). Appen oversetter sine data til
  `NkContactPickerItem` (navn, `kind` person/firma, bilde, rollemerker, én linje under
  navnet, telefon, e-post, sted, og `group` for overskrifter som «Brukes ofte») og eier
  søket mot serveren (`v-model:search`, `loading`, `hasMore` → `load-more`), tekstene
  (`labels`) og «Ny kontakt»-skjemaet (`canCreate` → `create`, vist i `#create` når
  `creating`). `clearable` gir «Fjern valg» (`clear`) når noe er valgt fra før. Med `multiple` + `selectedIds`
  krysses kontaktene av og på (`toggle(id)`) og `labels.done` lukker (`confirm`) — mottakere i
  en melding. `filters` + `v-model:filter` gir brikker for hvilken type som vises (alle,
  kollegaer, kunder …); appen filtrerer dataene. Ingen
  app lager sin egen kontaktvelger eller velger kontakter i et nedtrekk
- `NkEmptyState` — tom-tilstand (SIGN-447): sentrert ikon (valgfritt, `mdi-*`),
  `title`, `description` og `actions`-slot; `size` `default` (primær-tonet ikonsirkel,
  hele flater/paneler) eller `compact` (dempet sirkel, «ingen treff» etter søk/filter).
  All tekst og alle handlinger kommer fra appen
- `NkSortMenu` — sorteringsknappen i listene (SIGN-2233): et lite ikon i dempet farge
  med valgt rekkefølge i verktøytipset, og en meny med hake ved det som er valgt.
  `v-model` (verdien), `options` (`{ value, title, subtitle? }`), `label` (knappens navn
  med valgt rekkefølge i) og `menuLabel` kommer fra appen. `ProjectListPane` bruker den
  selv; en app som trenger en sorteringsknapp i en egen liste bruker denne, aldri en kopi
- `NkSkeleton` — formen på innholdet mens det hentes (SIGN-2085). Regelen: ukjent er
  aldri det samme som tom — ingen tom-tekst, «opprett»-knapp, lås eller standardverdi
  før svaret er kommet. `type` gir Vuetifys bein (`list-item-two-line@5`,
  `table-row-divider@4`, `card`); uten `type` er det én strek i tekstlinjen med
  `width`/`height`. `label` (fra appens i18n) leses opp; uten den er skeletonet pynt
- `NkListPane` — det delte listepanelet i liste/detalj-flater (SIGN-1845): listen til
  venstre, det valgte til høyre. Hodet er tre rader og ikke mer — tittelraden (`title`,
  `#badge`, `#actions`), søkeraden (`v-model:search` + `searchPlaceholder`,
  `#search-append`, og én filterknapp med `filterCount` som åpner `#filters` i en
  nedtrekksmeny med «Nullstill» → `reset-filters`) og verktøyraden (`#toolbar`, brikker og
  teller). Filtre ligger aldri som rekker av nedtrekksfelt i hodet. Komponenten eier
  rullingen i listen (`#default`): når listen rulles, legges verktøyraden sammen og
  tittelraden strammes — tittel, `#badge` og `#actions` blir stående over søket
  (SIGN-1852) — og hodet åpner seg igjen øverst (bare når listen fortsatt kan rulles
  etterpå, så ingenting hopper; alt animerer som én bevegelse, og
  `prefers-reduced-motion` slår den av). `#footer` står fast under listen.
  `headingTag` er `h1` der panelet er sidens overskrift, `labels` (`NkListPaneLabels`)
  og all annen tekst kommer fra appen. Eksponerer `body` (rulleelementet), `scrollToTop()`
  og `condensed`. **Liste først** (`listFirst`, SIGN-1888, slått på i Sign): listen er en
  egen side i full bredde og det valgte åpnes alene på hele flaten; `detailOpen` skjuler
  panelet uten å avmontere det, så rulleposisjon, søk og filtre er de samme når brukeren
  lukker det valgte. Uten `listFirst` er alt som før (backoffice, Time)
- `NkSheet` — det delte dialogskallet (SIGN-733): `v-dialog` + kort med hode
  (`title`, `subtitle`, `#badge`, eller hele hodet i `#head`), rullende kropp
  (`default`) og festet handlingsrad (`#actions`). Bare kroppen ruller; den har
  luft nok til Vuetifys flytende etiketter og fokusrammer, så ingenting klippes
  ved rulleposisjon 0. Uten innhold (tittel, undertittel og knapper, eller en
  `v-if` som ikke slår til) har sheetet ingen tom kropp: luften faller bort, og
  knappene står like langt under teksten som under innhold (siden 0.93.0 —
  SIGN-1763). Under `smAndDown` er sheetet fullskjerm med safe-area
  på handlingsraden (`fullscreenOnMobile`, standard på). Åpen/lukket via
  `v-model` eller `open` + `close`; `maxWidth` (standard 560) og `eager`
  sendes til dialogen. Sekundær handling til venstre: `class="me-auto"` på
  knappen. Erstatter app-kopiene av `.nk-sheet*`-CSS-en — konsumentene har
  ingen egen dialog-CSS; navnet på konsumentens komponent er fortsatt `*Dialog`.
  Bygger på `NkDialog` (SIGN-846): `title` er dialogens navn, `subtitle` beskrivelsen,
  og et eget `#head` får navnet fra overskriften sin. `closeLabel` («Lukk» fra appens
  i18n) gir en lukkeknapp med det navnet i hodet
- `NkStatusChip` — statuschip med to størrelser (`sm`/`md`) og seks semantiske
  toner (`success`/`inflight`/`warning`/`error`/`info`/`neutral`) fra soft-tokenparene;
  teksten kommer alltid fra appens i18n
- `PhoneNumberInput` — `autocomplete` er `off` som standard (SIGN-1907); sett `tel` bare der brukeren skriver sitt eget nummer
- `NK_SEARCH_FIELD_ATTRS` — attributtene som holder nettleserens autofyll ute av søkefelt (`v-bind` på `v-text-field`; `NkListPane` setter dem selv)
- `useWidgetLayout` — kontrolleren for én flates widgetoppsett (SIGN-1850, delt i
  SIGN-1873): hvilke widgeter som vises, i hvilken sone, hvilken størrelse og hvor de
  står. Lagring og tekster er appens (`storage`, `labels`); se «Widgeter» under
- `NkWidgetGrid` — rutenettet på en widgetflate: faste rader med celler på brede
  skjermer, listerekkefølge på smale (`breakpoints`, `rowHeight`); verten tegner
  widgeten i `#widget`
- `NkWidgetColumn` — en kolonne av widgeter i listerekkefølge med naturlig høyde;
  `#widget` og `#empty` (slippsonen når kolonnen er tom i redigeringsmodus)
- `NkWidgetEditBar` — linjen over flaten mens den tilpasses: hint, skjulte widgeter som
  brikker, «Tilbakestill» (bekreftes) og «Ferdig»; `title` overstyrer `labels.editTitle`
- `NkWidgetTools` — verktøyene på hver flis i redigeringsmodus (dra-håndtak med
  piltaster, neste størrelse, skjul); rutenettet og kolonnen tegner den selv
- `NkWidgetCard` — kortet rundt en widget (SIGN-2186), kopiert verdi for verdi fra
  dashbordet i Sign og brukt på Oversikt i Proof: tittel (`title`/`#title`), antall (`#badge`), knapp i hodet
  (`#actions`) og `size="small"` for det lave kortet med ett nøkkeltall. Innholdet bygges
  med klassene i `widgetCards.css`: `nk-widget-figure` (nøkkeltall), `nk-widget-metric`
  (tallflis), `nk-widget-row` (rad med tittel, forklaring og pil), `nk-widget-tabs`
  (faner), `nk-widget-count` (antall) og `nk-widget-more`/`nk-widget-overflow` (lenkene
  nederst)
- `nkIconCustomize` — ikonet for «Tilpass» på en widgetflate (SIGN-1940): tre fliser i omriss,
  en SVG-sti brukt som vanlig ikon (`:prepend-icon="nkIconCustomize"`)
- `NkLineChart` — det delte linjediagrammet (SIGN-1873), også fra `./web`: én eller noen
  få tidsserier som SVG med tokens, trådkors og tooltip for alle seriene (peker og
  piltaster), siste verdi merket direkte, og «Vis som tabell» som tilgjengelig tvilling;
  tekster (`NkLineChartLabels`), tallformat og farger kommer fra appen. Se «Linjediagram»
- `NkSubscriptionCard` — abonnementskortet (SIGN-1790): plan, apper, statuschip, varslene
  (prøveperiode, venter på betaling, feilet betaling, oppsigelse, ventende endring),
  nøkkelrutenettet (brukere, frekvens, binding, neste faktura, betalingsmåte, pris) og
  handlingsraden. Samme kort i firmaappen og Sign-innstillingene; eieren eier data,
  rettigheter og tekster (`NkSubscriptionCardTexts`) og svarer på hendelsene
- `NkPlanCheckoutForm` — utsjekkens skjema (SIGN-1790): planvalg, `NkOfferPicker`,
  `NkSeatStepper`, kampanjekode bak en lenke (SIGN-829) og `NkQuoteSummary`, helt styrt av
  eieren (forhåndsvisning, kjøp, konvertering og planbytte er eierens kall)
- `NkOfferPicker` / `NkSeatStepper` / `NkQuoteSummary` — byggeklossene: frekvens × binding
  avledet av planens tilbud (én mulighet vises som en linje), brukertelleren med grenser og
  hint, og det server-prisede sammendraget med ferdig formaterte linjer
- `NkPaymentElementDialog` — DEN betalingsdialogen (SIGN-95/1790): Stripe Payment Element
  på NkSheet for betaling (`payment`) og kortlagring (`setup`), `redirect: 'if_required'`
  med retur til samme side (`?checkout=return`, les med `readStripeReturn`). `getStripe` og
  `completePaymentIntentAction` er de delte Stripe-hjelperne; publishable key kommer alltid
  fra licensing-svaret, aldri fra env
- `NkPaymentMethodList` / `NkInvoiceTable` — kortlisten (merke, siste fire, utløp,
  lommebok, standard, sett/fjern) og fakturatabellen (nummer, dato, status, total, PDF) med
  ferdig formaterte rader fra appen
- Hjelperne for abonnement (SIGN-1790): `cadenceChoices`, `commitmentChoices`, `findOffer`,
  `defaultOffer`, `initialSeats`, `matchingOffer`, `plansForApp`; `quoteLines`,
  `changePreviewLines`, `changePreviewTerms`, `checkoutTerms`; `trialDaysLeft`,
  `canCancelSubscription`, `cancelBlocked`, `subscriptionStatusTone`; `readStripeReturn`,
  `stripStripeParams`, `createReloadPoller`. Tekstene kommer som funksjoner
  (`NkQuoteLineTexts` m.fl.) — pakka har ingen strenger og ingen språkliste
- `mdiRegistryIconSet(registry)` — Vuetify-ikonsett som slår opp `mdi-*`-navn i et generert
  `@mdi/js`-register (SIGN-521); registeret lages av bin-scriptet `nk-mdi-registry` fra appens
  kildekode, så bare ikonene som brukes bundles (ingen ikonfont).
- `formatMoney` / `formatMinorAmount` / `formatMoneyRange` / `toBcp47` /
  `supportedCurrencyCodes` — **den ene** beløpsformatteren for alle flater
  (SIGN-499). Valuta er alltid data (tenantens `activeTenant.currency` eller
  dokumentets), locale er brukerens UI-locale som full BCP-47-tag. Standard er
  valutaens egne desimaler («100 000,00 kr» / «NOK 100,000.00»); hele beløp
  bes om eksplisitt med `maximumFractionDigits: 0`. Ingen app skal ha sin egen
  `Intl.NumberFormat(..., { style: 'currency' })`, `toFixed(2)` eller «kr»-tekst.
  Eksporteres også fra `@nordikode/components/web`.
- `configureLocales(locales)` — fyller tabellen bak `toBcp47` fra språkregisteret
  (core `platformLocales` / `schemas/locales.json`, SIGN-1157/1164): radene
  `{ code, bcp47, aliases }` erstatter tabellen, så `toBcp47('de')` gir `de-DE`
  den dagen registeret har språket — uten endring her. Dagens språk ligger inne
  som startverdi og gjelder til funksjonen kalles; en tom liste setter tabellen
  tilbake. i18n-motoren i `@nordikode/app-core` (`createNordikodeI18n`) kaller
  den ved oppstart og når registeret hentes på nytt — appene kaller den ikke
  selv. `SharedLocale` er `string`: hvilke språk som finnes, er data.
  Eksporteres også fra `@nordikode/components/web`.

`style.css` contains only this package's own component styles. Vuetify (JS and styles)
and `libphonenumber-js` are externalized — the consuming app owns the Vuetify setup,
including `vuetify-settings.scss`.

**Menus and dropdowns (SIGN-2237).** `style.css` also carries the menu style every
Vuetify app shares (`src/components/menus.css`, from Sign in SIGN-1597/1817): every
`v-menu` whose content is a `v-list`, and the list in `v-select`, `v-autocomplete` and
`v-combobox` (including a list in the menu's `#menu-footer`), get a panel with a
hairline, token radius and a light shadow, 0.875rem rows with the icon close to the
label, section headers as small caps labels, a calm selected row
(`--nk-surface-soft-accent` with ink text, never the field's action colour), a muted
subtitle shown in full, and 44 px rows below 1280 px. It keys on Vuetify's own markup,
so there is no class to set per menu and no app keeps its own copy. Menus with other
content (a card, an emoji picker) are untouched. Colours, radius and spacing are the
app's own `--nk-*` tokens. Storybook: «Komponenter/Menyer».

**Checkboxes and radio buttons (SIGN-2238).** `style.css` also carries the spacing every
Vuetify app shares for `v-checkbox`, `v-checkbox-btn` and `v-radio`
(`src/components/selectionControls.css`): one unit of air between a compact box and its
text (larger boxes have it built in), the box at the first line when the text runs over
several lines or has a description under the title, and one and a half units between
the options in a vertical `v-radio-group`, the same whether an option has a description
or not. A single-line row keeps its height and its place. A title with a description
goes in the `#label` slot or, from Vuetify 4.3, in Vuetify's own `description`; the box
stands at the title in both. A default-size box is taller than a line of text, so its options stand at
least two units apart; in a row or a card that has its own padding, set
`density="compact"` on the group, and the row is no taller than its text. Do not add
padding or `align-items` to the label or its content to move the text: that is what
these rules do. The rules key on Vuetify's own markup and sit in `:where()`, so they
carry no weight: any class in an app overrides them, and no app keeps its own copy.
Switches are untouched. Storybook: «Komponenter/Avkrysning og radioknapper».

### `@nordikode/components/web` (Vuetify-free)

Separate entry for the web surfaces (nordikode.com, admin, account, company)
and for the product apps' chrome (Sign, Time use the same `AppHeader` and
menus, SIGN-442) — no Vuetify anywhere in its import graph, styled with plain scoped CSS against
the web design language's CSS variables (`--color-ink`, `--color-surface-*`,
`--color-line`, `--radius-*`) plus the accent contract `--nk-chrome-accent` /
`--nk-chrome-accent-ink` / `--nk-chrome-on-accent`, which the host app sets
from its own theme (see below).

- `PhoneNumberField` — the phone field with country picker for surfaces
  without Vuetify (the website). Same behaviour as `PhoneNumberInput` in the
  main entry: both run on `usePhoneNumberField`. The country comes from the
  host (`defaultCountryCode`: the user's, the company's or the market's
  country); without one the picker is empty and the user picks a country or
  types `+` and the country code. `v-model` is the number in international
  form (E.164). The host owns the label above and the error text below
  (`id`, `invalid`, `describedBy`) and passes every text in `labels`.
  `isValidInternationalPhoneNumber(value)` tells the host whether the value
  can be submitted. Font size and height follow the host through
  `--nk-phone-font-size` (use 16px where iOS Safari would zoom) and
  `--nk-phone-min-height`. Never pass a fixed country, and never write a country
  code into a hint text (SIGN-1301).
- `AppHeader` — the header shell itself: sticky 3.25rem bar with blur, brand
  (the full brand logo via `brand="nordikode" | "sign"` (SIGN-641), plus
  `#brand-suffix` for products without their own logo, optionally with the
  product's symbol in front of the suffix via `productSymbol="sign"`,
  SIGN-614; client-side routers pass `linkComponent` + `hrefProp` so the
  brand link changes page without a reload, as in `SectionNav`, SIGN-1496),
  the company block in `#tenant` (SIGN-561, see below), nav from a
  `nav` prop rendered both as desktop
  nav (one dropdown level, active by `currentPath` prefix) and as the built-in
  burger drawer below 640px. Widths: `standard` (64rem), `wide` (72rem),
  `full`. **Standard order** on every signed-in surface: brand → thin divider →
  `#tenant` → nav → … → `#actions` → ThemeToggle → NotificationBellMenu →
  AppLauncherMenu → AccountIdentityMenu → burger. The left side says where the
  user is (brand, product, company); the right side holds the user's own tools.
  `#nav-item` lets Inertia/SPA apps render their own link component. z-index
  override: `--nk-chrome-z` (default 50).
  **Support session banner (SIGN-1547):** with `supportSession` set
  (`{ userName, tenantName, appName, mode, expiresAt, busy }`) a banner stays
  above the header row: who the operator is viewing as, time left, the mode in
  words, the «Make changes» switch (confirmed in the banner itself before it
  is turned on) and «End». It cannot be closed. The header calls no API: it
  emits `support-session-mode` (`'READ' | 'WRITE'`) and `support-session-end`.
  The texts live in this package, one file per language in
  `src/web/supportSessionTexts/`, and the banner picks them from `locale` —
  no app keeps its own copy (a language without a file gets English; a new
  language is a new file). `supportSessionTexts(locale)` gives apps the same
  texts for the messages they show when an action is refused
  (`messages.readOnly`, `.forbidden`, `.wrongTenant`, `.modeFailed`,
  `.endFailed`). `supportSessionLabels` only overrides a single text. The
  time is formatted with `Intl` in `locale`. Colours are the warning role
  (`--nk-warning`/`--nk-on-warning`, on the website
  `--color-warning`/`--color-on-warning`; override with `--nk-chrome-support`
  and `--nk-chrome-on-support`). Inside a `v-app-bar` with a fixed height, add
  `useSupportBannerHeight()` (pixels, 0 without a banner) to the height.
  `@nordikode/app-core` gives all of it ready to bind:
  `<AppHeader v-bind="supportBanner">` with `useSupportSessionBanner()`.
- `EmailVerificationBanner` — the «Confirm your e-mail» band (SIGN-1676) every
  signed-in surface shows at the top of its content while the account has no
  verified e-mail address and the deadline is ahead: the address the link went
  to, the deadline (formatted with `Intl` on the user's locale) and one button,
  «Send a new link». It cannot be dismissed; it goes away when `me` no longer
  carries `pendingEmailVerification`. Data via `pending` ({ email, deadlineAt }),
  texts from the package on `locale` (`emailVerificationTexts`, one JSON per
  language), the host owns the sending (`resend` event, `busy`,
  `resendSecondsLeft` for the shared 30 s cooldown). Colours from the warning
  role (`--nk-warning`/`--nk-on-warning`, on the website
  `--color-warning`/`--color-on-warning`).
- `PageHeader` — the page-heading standard: hierarchical back link (always
  one level up, never browser history; top-level pages have none) → the
  page's single H1 → subtitle, with `#badge` (status chip) and `#actions`.
  Scale is the app standard (1.5rem/800 title, 0.9rem secondary subtitle —
  the same heading as Sign and backoffice); a link rendered in `#back` gets
  the back-link style when it carries the `nk-page-header__back` class.
- `SectionNav` — the area navigation shared by the platform apps (SIGN-656)
  and Sign's settings (SIGN-417). `layout="auto"` (default) is a sticky 14rem
  side menu from 1280px up and a scrollable tab row under the page header
  below that; `side`, `tabs` and `list` are fixed forms for consumers that
  choose the breakpoint themselves — `list` is the grouped, full-width list
  with chevrons that serves as the menu screen on phones (iOS Settings
  style). Items with the same `group` stand together (space between groups
  in the side menu, one card per group in the list). Items are links
  (`href`) or selections (`select` event); client-side routers pass their
  link component in `linkComponent` (`hrefProp` = `href` for Inertia, `to`
  for RouterLink). Standard for company, account and developer — the
  header's nav slot stays empty in those apps.
- `ThemeToggle` + `useTheme` — the shared light/dark switch. Theme is the
  `dark` class on `<html>`; the OS preference is the default and an explicit
  choice is stored under `nordikode-theme` only while it differs from the OS
  (self-clearing). `useTheme().applyPreference()` accepts the signed-in
  user's `preferredTheme` from core, and `ThemeToggle` emits `change` with
  the resulting preference (`system`/`light`/`dark`) so signed-in surfaces
  can persist it (the Vuetify product apps map it onto their own theme).
  `style.css` binds `color-scheme` to the class (`html` → light,
  `html.dark` → dark), so native controls and scrollbars follow the chosen
  theme rather than the OS even when the host declares
  `<meta name="color-scheme" content="light dark">`; `productCss()` does the
  same for `nk-dark` in the Vuetify apps.
- `AppLauncherMenu` — the Google-style app grid menu
- `NotificationBellMenu` — the global notification bell (SIGN-459): unread badge,
  panel with the user's feed and «mark all as read»; the host maps app-core's
  `useNotificationStore` items to `{ id, title, body, timeLabel, read }`, translates
  `eventKey` + `params` itself and navigates on `select`. `labels.loading` is the
  text shown while the feed loads the first time — pass it in every language the
  host has. Rows and «mark all as read» carry a visible focus ring, and focus
  returns to the bell when the panel closes (SIGN-1288)
- `AccountIdentityMenu` — the avatar/account menu with service list
- `tenantLogoPresentation` (+ `TenantLogoPresentation`, `TenantLogoFacts`) —
  the smart-logo rule (SIGN-676): `initials` (no logo → circle), `square`,
  `wide` (wide logo without text, shown next to the name) or `wordmark` (wide
  logo with text replaces the name). Fed by core's `logoAspectRatio` /
  `logoContainsText` on the tenant.
- `TenantSwitcherMenu` — the company menu (tenant logo/initials, switch between
  the user's companies, optional personal context via the `personal` prop; the
  host owns the actual switch request; `createHref` + `labels.create` add a
  «New company» link row to the create-company wizard, SIGN-1196; `groups` +
  `labels.group` put each group — «konsern», SIGN-2023 — at the top with its
  companies indented under it, the group row linking to `href` when given;
  without `groups` the panel is unchanged). `variant="block"` is the **company
  block** (SIGN-561): logo (initials when there is none or it fails to load) and
  the full company name, placed in `AppHeader`'s `#tenant` slot right after the
  brand — clicking it opens the company switch, so the small avatar on the right
  is gone. The name truncates with an ellipsis when space is short (full name in
  `title`), the logo always stays; below 480px the header hides the word
  «Nordikode» (the mark stays) to give the company name room. The personal
  context shows the user's name with the person marker. Data comes from the
  session (`sessionTenant`/memberships: `name`, `logoUrl`) — never hardcoded.
- `BrandWordmark` — the brand logo (`brand="nordikode"` or `"sign"`; `lockup`,
  `stacked` or `mark`, SIGN-641/655), light/dark SVG assets shipped in the
  package and swapped by `.dark` on the root element
- `ProductSymbol` — the product's own symbol (`product="sign"`, SIGN-614),
  rendered inline so the ink part follows `currentColor` (light/dark) while
  the brand colour stays fixed (Sign: light berry). Sized by `height` on the
  host; `AppHeader` places it in front of `#brand-suffix` via `productSymbol`
- `webAppIcons` / `webAppIconFor` — the canonical per-app icon registry;
  `webAppTileFor` names the apps with their own app icon (the iOS icon,
  light/dark PNGs shipped in the package), which `AppLauncherMenu` shows as a
  rounded tile instead of the line icon (SIGN-655)
- `NkSignedOutDialog` — the «You are signed out» overlay (SIGN-509): shown by
  every first-party app when the shared platform session is gone (signed out in
  another tab/device, or expired). It never navigates away and cannot be
  dismissed — the page underneath keeps its unsaved state — and emits `sign-in`
  so the host can open the account app's sign-in in a separate window and
  resume in place (`waiting` shows the pending state). Labels via `labels`
  (`title`, `revoked`, `expired`, `signInAgain`, `waiting`); z-index from
  `--nk-overlay-z` (default 60).

The accent contract has three variables, and they mean different things
(SIGN-904):

- `--nk-chrome-accent` — the accent color itself: filled surfaces, 12 % tints,
  the unread dot in the notification list, focus rings.
- `--nk-chrome-accent-ink` — the accent used *as text or icon on a light
  tint* (active company, selected app, section nav). Hosts set it to the
  accent color; it is never text on a filled accent.
- `--nk-chrome-on-accent` — text on a *filled* accent surface (the button in
  `NkSignedOutDialog`). Hosts set it to their on-primary token
  (`--nk-on-action-primary` in the product apps); the fallback is
  `--color-surface`.

The contract is mandatory in both themes: hosts must define all three in light
mode *and* in `.dark` — overriding only some of them in dark mode makes the
chrome pick up mismatched colors.

Count badges have their own contract (SIGN-1318): `--nk-chrome-badge` (fill)
and `--nk-chrome-badge-ink` (the number). Every count in the chrome — the
unread count on `NotificationBellMenu`, the counts in `AppLauncherMenu` and
`SectionNav` — uses it, and every host sets it from its error token, so a
count is red on every surface. A count badge never uses the accent: the accent
is the host's own color and differs per app. `tests/chromeBadge.test.ts` fails
when a badge in `src/web` is filled with anything else.

Import styles once (`@nordikode/components/style.css`) — it carries the scoped
CSS for these components too.

### `@nordikode/components/bell` (the bell alone, SIGN-1295)

`NotificationBellMenu` and its types (`NotificationBellItem`,
`NotificationBellCompany`, `NotificationBellLabels`) in a module of their own.
`web` still exports the bell as before; this entry exists for a surface that
loads the bell only for signed-in users — the website imports it from here in
the lazily loaded notifications module, so a visitor's shared bundle never
carries it. Same component, same styles (`style.css`).

### `@nordikode/components/floor-plan` (the floor plan, SIGN-2041)

ONE implementation of the floor plan for every app that shows or edits rooms:
floor plans live in Sign, sketches in Sketch, and both draw and edit the same
**room document** (rooms with outline, walls, openings and objects in one
coordinate system — metres, seen from above, x to the right and y downwards)
with what this entry exports. The app owns its data — where a plan comes from,
how it is saved, who may edit it — and gives the components the plan and the
user's locale.

```ts
import { FloorPlanDrawing, FloorPlanEditorWorkspace, useFloorPlanEditor, type FloorPlanRoom } from '@nordikode/components/floor-plan'
```

- **The room document** (`FloorPlanRoom`, `FloorPlanWall`, `FloorPlanOpening`,
  `FloorPlanObject`, `FloorPlanMeasurements`, `FloorPlanDocument` = `{ rooms }`):
  the rooms exactly as the API answers them. An app's own plan type (with id,
  name, timestamps) is passed as it is; everything that changes a plan gives the
  same type back. `toFloorPlanRoomInput` is the room as it is saved (without the
  measurements, which the server computes). The type validators
  (`toFloorPlanOpeningKind`, `toFloorPlanObjectCategory`, …) and the lists they
  read from are here too: what a thing is stands in its type field, never in a
  name.
- **`FloorPlanDrawing`** — the plan as an SVG: `plan`, `label` (the name read
  aloud), `locale`, `compact` (the thumbnail), `maxHeight`, `marks` (what a sketch
  has changed, from `sketchMarks`) and `interactive` (`true`: select, drag and
  keyboard — the drawing says what the person did with `select`, `drag`,
  `nudge`, `remove`, `undo`, `redo`, `splitPick`, `splitCancel`, and changes
  nothing itself; `'pick'`: only select). A colour a person chose is seen
  (SIGN-2048): the floor is filled, a painted wall has its colour on the wall
  line and as a band along its inner face (so it shows on a wall two rooms
  share, and when the wall is selected). A ceiling colour is not drawn in a plan
  seen from above (it is seen in 3D); `showCeilingColor` adds a line to the
  room's label that says it, with a patch of the colour. The label stands in the middle of the room, or beside the
  furniture and the door swings when something is there. `magnification` draws
  everything that has a fixed size on a screen — texts, line widths, the air
  around the plan — that many times larger: **a picture wider than a screen
  asks for it** (2 for a picture 1600 px wide), or its measurements are too
  small to read.
- **The pure rules** — `floorPlanGeometry` (areas, distances, door swing),
  `floorPlanCeiling` (sloped walls and ceilings), `floorPlanEditing` (every
  change of a room or a plan as a pure function, with the limits of the
  contract), `floorPlanFurniture` (the symbols, from `floorPlanFurniture.json`),
  `floorPlanColors` (the ready-made tones and the ink that reads on a colour),
  `sketchMarks` (the server's list of differences as marks for the drawings) and
  `measurements` (`formatLength`/`formatArea`/`formatVolume`,
  `parseMeasurement`, `parseLocaleNumber` — numbers written and read the way the
  user's language does, units from `Intl`). A wall's length is changed with
  `setWallLengthInPlan(plan, roomId, wallId, length)` (SIGN-2048): the wall next
  to the end is pushed parallel to itself, so every wall keeps its direction; a
  neighbouring room that shares that wall follows, and the length is turned down
  (`outcome`: `overlap` or `shape`, the plan untouched) when a room would end up
  on top of another. `setWallLength` is the same rule for one room alone. The
  same rules are written in Swift for the Sign app. `floorPlanRooms.ts`
  (SIGN-2263) divides a room into the rooms its walls enclose: `tidyWalls`
  takes away the doubled walls a scan leaves behind, `divideRoom(plan, roomId,
  { name, newId })` makes each enclosed floor of at least 1 m² a room of its
  own — the largest keeps the id, a wall or a door between two rooms is in
  both — and `canDivideRoom`/`enclosedRoomCount` say whether there is anything
  to divide. The rule is specified step by step at the top of the file, and
  `tests/floor-plan/support/wholeFloorScan.json` with
  `wholeFloorScanAnswers.json` (a real scan and what it becomes) lie byte for
  byte in the app too: `tests/floor-plan/floorPlanRooms.test.ts` locks both
  SHA-256, and says how the answers are made again. `floorPlanFurniture.json` is shared byte for byte with the
  app: `tests/floor-plan/floorPlanFurniture.test.ts` locks its SHA-256, and a
  change must be copied to the app with the new number.
- **The editor** — `useFloorPlanEditor<P>({ signature })` holds the plan as it
  stands, the selection, undo/redo and `dirty`. A room is divided with a line
  that starts and ends on its outline and may bend inside the room
  (`splitRoom` with `via`, `splitTarget` for what a press means, SIGN-2056):
  a press inside the room is a bend, a press at a wall ends the line. A room
  whose walls enclose several rooms — a whole floor scanned as one room — is
  divided into them with one press (`editor.divideRoom`, SIGN-2263): the
  inspector offers it only for such a room (`canDivideRoom`). `signature` says what the app
  saves (the default is the rooms; Sign adds the plan's name).
  `FloorPlanEditorWorkspace` (`editor`, `drawingLabel`, `locale`) is the work
  surface: toolbar, drawing and `FloorPlanInspector` (the fields for what is
  selected, with `FloorPlanColorField` and `MeasurementField`). It shows no
  messages and saves nothing: it emits `save` (Cmd/Ctrl+S) and
  `splitRefused(message)` — the text is ready in the user's language — and the
  page shows it the way the app does. The one thing it says itself is why a
  value in a field was turned down (a wall length the plan cannot take): that
  stands under the field (`MeasurementField`'s `error`), where the person is. The layout switches to two columns when
  its container is at least 960 px wide, so the page gives it a container
  (`container-type: inline-size`).
- **3D** — `FloorPlan3dView` (`plan`, `label`, `locale`, `marks`; exposes
  `snapshot()`, `snapshotWithCamera()` and `status`) draws the scene
  `buildFloorPlan3d` computes. `snapshotWithCamera()` (since 0.104.0 —
  SIGN-2054) gives the same PNG together with where the camera stood, in the
  PLAN's coordinates (`FloorPlanCameraView`: `position` and `target` as metres
  with x to the right, y downwards and `height` above the floor, and the
  vertical `fieldOfView` in degrees). The scene is built with the plan's x as
  its x, the plan's y as its z and the height as its y, with nothing moved or
  scaled, so `scenePointInPlan` / `planPointInScene` are the whole conversion.
  **three.js is an optional peer dependency** and is never part of what an app
  starts with: the view fetches its renderer the first time it is shown. An app
  that shows the 3D view installs `three`; an app that does not needs nothing.
  `floorPlan3dRuntime` (`isWebGlAvailable`, `loadRenderer`) is what the view
  asks the browser for — an app's tests replace the two with `vi.spyOn`, since a
  test browser has no WebGL.
- **The plan as a picture or on paper** (SIGN-2048) — «Download as picture»
  and «Print» for a drawing, the same in every app:
  `renderPlanPng({ rooms, marks, heading, legend, locale, theme, magnification })`
  gives a PNG of `PLAN_IMAGE_WIDTH` × `PLAN_IMAGE_HEIGHT` (1600 × 1200),
  `renderPlanSvg` the standalone SVG it is drawn from, and
  `printPlanSvgs(svgs, title)` puts such SVGs on paper, one per page, from a
  frame of their own. The picture is the SAME `FloorPlanDrawing` the page shows,
  drawn off screen in the LIGHT scheme of `theme` (the app's product theme:
  `signTheme`, `sketchTheme`) whatever the person's own theme is, with a
  heading and a legend. The app gives the words (`heading`, the legend's
  `label`s) in the person's language; `magnification` is 2 by default
  (`PLAN_IMAGE_MAGNIFICATION`), so the measurements can be read in the picture.
  `plain: true` (since 0.104.0 — SIGN-2054) gives a map without words instead:
  the walls, the openings and the objects from straight above, filling the
  picture, with no heading, legend, room names or measurements
  (`FloorPlanDrawing`'s `withoutTexts`) — the map that goes along with a
  snapshot of the 3D view.
- **Texts live in this package**, one file per language in
  `src/floor-plan/texts/<set>/` (`names`, `view3d`, `editor`) — the same
  arrangement as the support session and e-mail verification texts. The
  components pick them from `locale`; no app keeps its own copy, the code has no
  list of languages (a new language is a new file in each set), and a language
  without a file gets English. `floorPlanNames(locale)` gives the apps the names
  of the things in a plan (objects, openings, room types, variants) for their
  own sentences; `floorPlanEditorTexts(locale)`, `floorPlan3dTexts(locale)`,
  `fillFloorPlanText(text, values)` and `newFloorPlanRoomName(plan, locale)` are
  exported for the same reason. `tests/floor-plan/texts.test.ts` fails when a
  language lacks a text or a placeholder.
- **One import, several files.** Apps import only this entry. The build keeps
  the parts in files of their own under `dist/floor-plan/` — the room document
  (`model.js`), showing (`view.js`), the measurement field (`fields.js`),
  editing (`editor.js`), 3D (`view3d.js`), the plan as a picture (`image.js`)
  and the renderer that needs three.js —
  so a page downloads only what it uses: an API layer that needs
  `toFloorPlanRoomInput` does not get the drawing, and a page that only shows a
  drawing (the customer's offer, a printed PDF) does not get the editor.
  **An app that gathers `node_modules` in one vendor chunk must leave these
  files out of it**, or every page downloads the editor and the vendor chunk
  pulls in three.js at start-up:

  ```ts
  // vite.config.ts → build.rollupOptions.output.manualChunks
  if (id.includes('/node_modules/three/')) return 'three'
  if (id.includes('/@nordikode/components/dist/floor-plan')) return undefined
  ```

  Check the app's build after wiring it up: `three` must be a chunk of its own
  that only the renderer chunk imports.
- **The trades' layers (SIGN-2034).** A room can carry what an electrician, a
  plumber, a ventilation fitter or a tiler draws on top of it: `points`
  (a socket, a floor drain), `runs` (a pipe, a cable, a duct) and `zones`
  (tiles on a wall, underfloor heating). Each element belongs to a `layer` — a
  trade key from the platform's trade list — and has a `type` from the
  catalogue or a `label` the person wrote. The lists are optional in
  `FloorPlanRoom`: a floor plan from the site survey has none, and a room read
  without a list is saved without it, so the server keeps what it has.
  - `floorPlanLayers.json` is the server's catalogue, byte for byte
    (`nordikode/floor-plan`, `resources/layers.json`); the test locks its
    fingerprint. Changed there, it is copied here. `floorPlanLayerSymbols.json`
    holds the symbols and is this package's own. A new type is a line in the
    catalogue, a name in `texts/layers/<language>.json` and a symbol — never a
    rule that reads a label.
  - **Runs and surfaces in 3D, and a legend that says it hides (since 0.111.0 —
    SIGN-2083).** A run or a surface ends when its last place is pressed once
    more (`editor.placeAt`), so nobody looks for a button; Enter and «Done»
    still work. `FloorPlan3dView` draws them too: with a run or zone `tool` a
    press on a surface says `toolPlace`, the keys say `toolDone`, `toolUndo`
    and `toolCancel`, and `tool.path` shows while it is drawn.
    `FloorPlanLayerLegend` with `toggle` is headed «Layers» and every entry has
    an eye, so it reads as the switch it is where a sketch is only looked at.
  - **Drag and drop, and work in 3D (since 0.109.0 — SIGN-2079).** The layer
    panel shows what can be drawn in the picked layer as a palette of tiles —
    points, runs and surfaces, each with the drawing's own symbol. A point is
    dragged from it (`floorPlanLayerDrag`: `writeLayerDrag`, `readLayerDrag`,
    `hasLayerDrag`) and dropped in the 2D drawing (`dropElement`, which
    `FloorPlanEditorCanvas` hands to `editor.dropPoint`) or in the 3D view. A
    press on a tile draws the same thing in two presses, for touch and
    keyboard. `FloorPlan3dView` with `interactive` is a place to work: a press
    selects (`select`, the selection is tinted), furniture is dragged over the
    floor and a point along a wall and up and down it (`drag`, with `height`),
    a drop or a press with the point tool says `place` with where it sits
    (`LayerPointSeat` — on a wall at the height that was pointed at), Delete
    says `remove`. The host applies them: `editor.select`, `editor.drag`,
    `editor.remove` and `editor.addPointAt(seat.roomId, element, seat)`. The
    renderer finds the surface under the pointer (`pick`); what that means in
    the plan is plain functions (`selectionOf3dHit`, `pointSeatOf3dHit`).
    Walls and corners are still moved in 2D.
  - With `interactive="pick"` a press finds a point, a run or a zone before the
    room under it (since 0.108.0 — SIGN-2036), so the conversation of a sketch
    can be told «move this one»; `marks.picked` outlines them like anything
    else that is pointed at. A hidden layer is never hit.
  - The drawing and the 3D view draw the layers by themselves; `hiddenLayers`
    takes the layers that are not shown. `FloorPlanLayerLegend` is the legend
    (colour → the trade's name, with `toggle` to hide and show).
  - The editor gets its layer panel and the three drawing tools when the app
    gives `layers` (the company's own trades) and `moreLayers` (the rest) to
    `FloorPlanEditorWorkspace`. Without them there is no panel.
  - **The app owns the trades:** the package has no list of them. It reads
    the platform's trade list from core and passes each trade's key and its
    name in the person's language.
  - A layer's colour is `layerTone(key)`: the same in every drawing, on every
    surface (the project service's PDF has the same list).
- **The 3D view shows what is there, nothing more** (since 0.107.0 —
  SIGN-2077). The picture of a sketch is made from the snapshot, and what the
  snapshot showed wrongly was drawn into the picture. Nothing to do in an app:
  - **A wall is two halves only when the room on the other side has a wall
    there.** Next to a room that is an outline only (a terrace) the wall is
    the whole slab, 0.1 m. As a half it ended on the wall line — where the
    backs of the cabinets against it end too — and they showed through on its
    outside as grey patches.
  - **A small box of walls is solid.** Walls of one room that close a ring of
    at most `WALL_BOX_MAX_AREA` (0.6 m²) with no opening in them — a boxed-in
    chimney, a shaft — get a lid just under the lowest wall top
    (`wallBoxes(room)` finds them). A box under a sloped wall top is left open.
  - **The snapshot has no roof film.** `snapshot()` and `snapshotWithCamera()`
    draw `buildIllustration3d(plan)`: the light tones, no marks, no layers, and
    not the translucent roof surface of a room with a sloped ceiling
    (`buildFloorPlan3d(…, { roof: false })`). Seen from above the film dulled
    every colour under it, so one wall had two tones and the floor was not the
    colour the person chose. The view on the screen still has the film.
- **A drawing that fills its box, with zoom** (since 0.106.0 — SIGN-2075).
  Everything here is opt-in: without the new props the drawing, the 3D view,
  the legend and `FloorPlanEditorWorkspace` are exactly as before.
  - `FloorPlanDrawing` **`fill`**: the drawing measures its own box — width
    AND height — and fits the plan into both, in the middle. `maxHeight` is not
    read. The page gives it a box with a height (a flex or grid cell with
    `min-height: 0`); the drawing is `height: 100%` of it and never pushes it.
  - `FloorPlanDrawing` **`zoomable`** (only with `fill`): the wheel or a pinch
    zooms about the pointer; a drag on what cannot be dragged moves the view,
    and so does the middle button or Space held, anywhere; with the keyboard
    `+` `−` zoom, `0` or `Home` fits, and the arrows move the view when nothing
    is selected in the editor (there they move the selection). 1 is fitted,
    `FLOOR_PLAN_ZOOM_MAX` (8) the most. Zoom is view state only — never part
    of the plan — and the page resets it with `fit()` when it shows another
    plan or mode. Texts and line widths keep their size on the screen, so a
    zoomed drawing has room for more measurements, not larger letters. Nothing
    is animated. The page's own buttons call the exposed `zoomIn()`,
    `zoomOut()` and `fit()`, and read `zoomState` (`{ zoom, fitted, canZoomIn,
    canZoomOut }`, also emitted as `zoom`); a zoom by those or by the keyboard
    is read aloud by the drawing itself («Zoom 150 %»), so the page's readout
    is not a live region. Under a drawing that can be zoomed the page does not
    scroll with the wheel or a finger.

    ```vue
    <div class="canvas-area"> <!-- position: relative; flex: 1; min-height: 0 -->
      <FloorPlanDrawing ref="drawing" fill zoomable interactive="pick" :plan="plan" :label="label" :locale="locale" @select="pick" @zoom="zoom = $event" />
      <div class="canvas-zoom"> <!-- the page's own overlay -->
        <v-btn :disabled="!zoom.canZoomOut" @click="drawing?.zoomOut()">−</v-btn>
        <v-btn :disabled="zoom.fitted" @click="drawing?.fit()">{{ t('fit') }}</v-btn>
        <v-btn :disabled="!zoom.canZoomIn" @click="drawing?.zoomIn()">+</v-btn>
      </div>
    </div>
    ```

    Who gets a press is one rule, `floorPlanPressAction`: the middle button or
    Space moves the view; while a room is split or something is drawn in a
    layer, a press places; a press on something that can be dragged selects
    and drags it; any other press moves the view when it is dragged and
    selects when it is let go without a drag. **In a zoomed view, and for a
    finger, `select` for what cannot be dragged therefore comes on
    `pointerup`** — with a mouse on a fitted view it comes on `pointerdown`, as
    without zoom. The numbers are in `floorPlanViewport`
    (`fitFloorPlanView`, `zoomFloorPlanView`, `panFloorPlanView`,
    `clampFloorPlanView`, `floorPlanViewToPixels`/`ToPlan`).
  - `FloorPlan3dView` **`fill`**: the stage takes the whole height of the box,
    and the hint and «Reset» lie over its bottom edge on chips of the surface.
    What the page lays over the stage goes in the **`overlay` slot**: it stands
    above the hint, never on it. Camera, keys and snapshots are the same.

    ```vue
    <FloorPlan3dView ref="view3d" fill :plan="plan" :label="label" :locale="locale" :marks="marks3d" :hidden-layers="hidden">
      <template #overlay><div class="canvas-chip"><FloorPlanLayerLegend dense toggle … /></div></template>
    </FloorPlan3dView>
    ```
  - `FloorPlanLayerLegend` **`dense`**: tighter, for a legend laid over the
    drawing. The legend has no background: the page draws the chip.
  - **The editor as parts.** `useFloorPlanEditorSurface({ editor, locale,
    layers, moreLayers, active, onSave, onSplitRefused })` is the editor
    without a layout — what the toolbar can add and where, the hint by the
    drawing (`hint`: `{ kind: 'split' | 'tool' | 'keyboard', text }`), the
    split that is refused, the layers, and the page's shortcuts (Cmd/Ctrl+Z,
    Shift+Z or Y, S), which rest while `active` is false. It is called once, in
    the `setup` of a component that is an ancestor of the parts. The parts:
    `FloorPlanEditorToolbar` (`surface`), `FloorPlanEditorCanvas` (`surface`,
    `drawingLabel`, `fill`, `zoomable`, `hideHint`, `maxHeight`; exposes and
    emits the drawing's zoom), `FloorPlanLayerPanel` (`editor`, `locale`,
    `choices`) and `FloorPlanInspector`. `FloorPlanEditorWorkspace` is the
    default composition of the same parts, with the layout, props and events
    it has always had. Dirty state and the plan to save are the editor's own
    (`editor.dirty`, `editor.plan`), as before.

    ```vue
    <script setup lang="ts">
    const editor = useFloorPlanEditor<Sketch>()
    const surface = useFloorPlanEditorSurface({ editor, locale, layers, moreLayers, active: () => mode.value === 'hand', onSave: save, onSplitRefused: (message) => toast.error(message) })
    </script>

    <template>
      <FloorPlanEditorToolbar :surface="surface" />
      <div class="canvas-area"><FloorPlanEditorCanvas ref="canvas" fill zoomable hide-hint :drawing-label="label" :surface="surface" @zoom="zoom = $event" /></div>
      <p aria-live="polite">{{ surface.hint.value.text }}</p>
      <aside>
        <FloorPlanLayerPanel v-if="surface.layerChoices.value" :choices="surface.layerChoices.value" :editor="editor" :locale="locale" />
        <FloorPlanInspector :editor="editor" :locale="locale" @split-refused="surface.splitRefused" />
      </aside>
      <footer><span v-if="editor.dirty.value">…</span><v-btn @click="cancel">…</v-btn><v-btn color="primary" :disabled="!editor.dirty.value" @click="save">…</v-btn></footer>
    </template>
    ```
- `floor-plan.d.ts` is written by hand like the other declaration files, but it
  is checked: `npm run type-check` fails when a declared value differs from what
  `src/floor-plan` exports (`src/floor-plan/declarations.check.ts`).

Styles are in `style.css` with the rest and use only tokens (`--nk-*`) and the
host's Vuetify theme (`--v-theme-*`). The colours a person has chosen for a
floor or a wall are data, not theme.

### `@nordikode/components/project-list` (the project list, SIGN-2048)

ONE project list for every app that shows the company's projects. Projects are
shared by the products, so Sign and Sketch show them with the same components:
cards with a picture, a table and narrow rows under one list head (`NkListPane`,
`list-first`).

```ts
import { ProjectListPane, isProjectListView, type ProjectListRow } from '@nordikode/components/project-list'
```

- **`ProjectListPane`** is the whole surface. Props: `title`, `locale`, `rows`
  (`ProjectListRow[]`, already searched, filtered and in order), `columns`
  (`ProjectListColumn[]` — which of `customer`, `address`, `status`,
  `lastActivity`, `assignee`, `value` the table shows; the order is fixed),
  `view` (`cards`/`list`), `search` + `searchPlaceholder` + `searchFieldAttrs`,
  `sorts` + `sort` + `sortLabel` (the menu is shown only with two or more
  choices), `filters` + `filter` (the chips under the search field),
  `selectedId`, `detailOpen`, `empty` (the company has no projects) and `texts`
  (the app's own wording for some of the shared texts). Emits `select(id)`,
  `open-unread(id)`, `update:search`, `update:view`, `update:sort`,
  `update:filter` and `reset`. Slots: `#actions`, `#toolbar` (replaces the
  filter chips), `#body` (replaces the whole list: loading, error, no access),
  `#empty`, `#no-matches`, `#row-badges="{ row }"`, `#row-lines="{ row }"`,
  `#row-footer="{ row }"` (the product's own content in the narrow rows) and
  `#footer`. The list is cards, else a table from `md` up, else rows.
- **`ProjectListCards`, `ProjectListTable`, `ProjectListRows`** are the three
  bodies, for a surface that has its own head.
- **The cards on mobile (since 0.113.0 — SIGN-1951)** stand in two columns
  below 600 px: the title may use two lines, and the time has a line of its
  own under the status. Wider screens are as before.
- **The app owns the data**: the query (field sets differ by licence), the
  mapping to `ProjectListRow`, the realtime subscription, and where the search,
  the filter and the view are stored. The view is the person's own choice: store
  it as a UI preference (`useUiPreferencesStore` in `@nordikode/app-core`) and
  read it back with `isProjectListView`.
- **A product's own vocabulary stays in the product.** The project status is
  Sign's: Sign gives it as `chips` (`{ label, tone, testId? }`), and an app
  without it gives an empty list and leaves the `status` column out. The count
  mark (`unread`) and the value column work the same way.
- **Rules that are the same everywhere** are exported for the apps' own
  mapping: `PROJECT_LIST_VIEWS`, `PROJECT_LIST_VIEW_DEFAULT`, `isProjectListView`,
  `PROJECT_LIST_COLUMNS`, `sortProjectsByActivity(projects, activityAt)`,
  `projectMatchesSearch(fields, search)`, `formatProjectRelativeTime(iso, locale)`
  and `projectAddressFrom(metadata)` (the project's own address, else the one
  from the customer intake).
- **Texts live in this package**, one file per language in
  `src/project-list/texts/` (column heads, view names, «Ingen adresse», the
  street-view pin, the no-match state). The components pick them from `locale`;
  `projectListTexts(locale, overrides?)` gives them to the app. The readers
  (`textsByLocale`, `textsFor`) are shared with the floor plan in
  `src/texts/textFiles.ts`. `tests/project-list/projectList.test.ts` fails when a
  language lacks a text.
- `project-list.d.ts` is written by hand and checked by the type check
  (`src/project-list/declarations.check.ts`), like `floor-plan.d.ts`.

Styles are in `style.css` with the rest and use only tokens.

## Widgeter (SIGN-1850/1873/1911)

En widgetflate (Signs dashbord og saksoversikt) er satt sammen av widgeter brukeren
selv plasserer, gir størrelse og skjuler. Rammeverket eier oppsettet, rutenettet,
redigeringsmodusen og draget; appen eier widgetene, tekstene og lagringen.

```ts
const controller = useWidgetLayout({
  preferenceKey: 'sign.dashboard.layout',   // nøkkelen oppsettet lagres under
  definitions,                              // WidgetDefinition[] eller en getter (tilgang)
  zones: [{ key: 'main', kind: 'grid' }, { key: 'side', kind: 'column' }], // uten: ett rutenett `main`
  storage,                                  // WidgetLayoutStorage: load/save(/current) — Sign: UI-preferansene i core
  labels: () => widgetLabels(t),            // WidgetLabels fra appens i18n; en getter følger språkbyttet
  onSaveError: (error) => toast.error(…),   // appen viser feilen slik den pleier
})
```

- **Tre størrelser**, og innholdet er ulikt per størrelse, ikke bare skalert: `small` er
  ett nøkkeltall eller én linje (én kolonne, én rad), `medium` et panel (halve bredden, to
  rader), `large` alt (hele bredden, tre rader). `WidgetDefinition.sizes` sier hvilke en
  widget kan ha; den første er standard.
- **Høyde i hele rader (SIGN-1903)**: i et rutenett med rader er en widget 1, 2 eller 3
  rader høy. Radene er felles for rutenettet, har en minstehøyde (`rowHeight`) og vokser
  når innholdet trenger mer — flisen ruller aldri. Widgeter på samme rad er derfor like
  høye, og to 1-raders widgeter oppå hverandre er nøyaktig like høye som én 2-raders ved
  siden av. Størrelsen gir standardhøyden (1/2/3 for liten/medium/stor, `rows` på
  definisjonen overstyrer per størrelse); brukeren velger en annen med høydeknappen i
  redigeringsmodus (`setRows`/`cycleRows`, lagret som `rows` på widgeten i oppsettet).
  Innhold uten naturlig tak — en lang liste, et diagram som fyller flisen — merkes
  `nk-widget-fill`: det teller ikke med i radhøyden, fyller plassen flisen har og ruller
  selv. Widgetens rot må være en kolonne-flex. Et diagram som måler sin egen høyde skal
  stå i en slik boks, ellers driver det radhøyden.
- **Soner**: et rutenett (`NkWidgetGrid`, `kind: 'grid'`) snapper fliser til celler når
  radene er faste og følger listerekkefølgen ellers; en kolonne (`NkWidgetColumn`,
  `kind: 'column'`) følger alltid listerekkefølgen. Widgeter kan dras mellom sonene på
  samme flate. `WidgetDefinition.zone` er standardsonen.
- **Dele en widget i flere**: gi de nye `after: '<nøkkelen de ble skilt ut av>'`. Brukere med
  et lagret oppsett får dem da rett etter den gamle, i samme sone og like synlige — ikke
  bakerst i standardsonen.
- **Verten tegner widgetene** i `#widget`-slotten på rutenettet og kolonnen, med
  `widgetKey`, `size`, `definition` og `settings`. Rammeverket vet ikke hva en widget viser.
- **Innstillinger per widget (SIGN-1911)**: en widget som kan vises på flere måter
  deklarerer `settings` på definisjonen — ett valg blant noen få per innstilling
  (`{ key, label, options: [{ value, label }], default }`, «hvilket tall står i fokus»).
  I redigeringsmodus får widgeten da et tannhjul i verktøylinjen med valgene. Verdien er
  personlig, lagres i oppsettet ved siden av størrelse og plassering (bare når den avviker
  fra standarden) og følger «Tilbakestill». Verten leser den fra slottens `settings`
  (alltid komplett: valget, ellers standarden) eller `controller.settingsOf(key)`, og
  setter den med `controller.setSetting(key, setting, value)`. Ukjente innstillinger og
  verdier i et lagret oppsett renses bort. Etiketten på tannhjulet er `labels.settings`.
  Større valg enn dette (skjemaer, lister) hører hjemme på en side, ikke i en widget.
- **Lagring og tekster er data.** `storage.load(key)` leses én gang (det som kommer
  renses med `resolveLayout` mot dagens register, så nye widgeter dukker opp og
  fjernede forsvinner), `storage.save(key, layout)` skrives 500 ms etter siste endring,
  og `storage.current(key)` (valgfri, reaktiv) lar en endring fra en annen fane tas i
  bruk. `labels` er alle tekstene i redigeringslinjen og verktøyene; `title` på en
  widget er ferdig oversatt eller en getter.
- Stilene (`nk-widget-*`) ligger i `style.css` og bruker bare tokens.

## Linjediagram (SIGN-1873)

`NkLineChart` tegner utvikling over tid likt i backoffice og produktappene, etter
dataviz-reglene: én akse (to mål med ulik enhet er to diagrammer ved siden av hverandre,
aldri to y-akser), 2 px linje, hårtynne gridlinjer, ingen tall på hvert punkt — siste
verdi merkes direkte, resten leses i tooltipen eller tabellen. Hover og piltaster flytter
trådkorset til nærmeste kategori og viser alle seriene der. Tekst bærer aldri seriefargen.

```vue
<NkLineChart
  :categories="points.map((p) => p.periodStart)"
  :series="[{ key: 'new', label: t('…'), values: points.map((p) => p.newTenants) }]"
  :labels="{ table: t('…showTable'), chart: t('…showChart'), category: t('…period'), empty: t('…empty') }"
  :aria-label="t('…chartLabel')"
  :format-value="(v) => numberFormat.format(v)"
  :format-category="(d) => shortDate.format(new Date(d))"
  :format-category-long="(d) => longDate.format(new Date(d))"
  :loading="store.loading"
/>
```

- Første serie får `--nk-action-primary`; serie to og utover må ha `color` (en token, aldri
  hex), og da vises en forklaring under diagrammet. Status-fargene brukes aldri som
  seriefarge.
- Mens nye tall hentes holdes forrige tegning svakere (`loading`) — ingen skjelett.
- `niceTicks(max, count)` gir akse-trinnene (0, 5, 10 … eller 0, 2,5, 5 …) og kan brukes
  av andre figurer.

### `@nordikode/components/contacts` (the contact register, SIGN-2048)

The contact register's building blocks, moved here from Sign so Sign and Sketch
show one register the same way. A contact is a company or a person; customer,
subcontractor and supplier are **roles** on it. The components show what they
are handed and say what the person did — the app owns the data.
`@nordikode/app-core/contacts` has the data layer (operations, store, search,
lookup by id) and the connected picker.

```ts
import { ContactForm, ContactListPane, contactTexts, type Contact } from '@nordikode/components/contacts'
```

- **`ContactListPane`** — the register as rows on `NkListPane`: letter groups,
  person or company, the roles as chips, paging. Props `contacts`, `meta`,
  `loading`, `search` (v-model), `filters` + `activeFilter`, `canCreate`,
  `sortAscending`, `selectedId`, `detailOpen`; emits `filter`, `select`,
  `create`, `page`, `toggleSort`. Slots `#actions`, `#row-meta="{ contact }"`
  and `#extra-list` (with `combined` + `extraCount`) for what only one app has.
  With `ranked` the server's order stands (no letter heads, no A–Z button);
  `#sort` holds the owner's other orders and `#list-head` what stands above
  the rows. `#columns-head` holds column heads on the line of the contacts'
  head, at the right, and `#row-columns="{ contact }"` the columns on a row
  (Sign: last contact, open offers, won).
  The chip of the filter that is on (`panel-filter--active`) is styled by the
  list itself, from tokens: an app has no rule for it in its own stylesheet.
- **`ContactForm`** — new and changed contact. Starts from `contact` or
  `initialValues`/`initialRoles`, emits `submit(ContactInput)`. `editableRoles`
  says which roles the person may switch; `#role-fields="{ roles, hasRole }"`
  holds the owner's fields for a role; `addressLookup` turns on address
  suggestions in the street field; `hideActions` for a page with its own save
  bar (`submit()`, `reset()`, `valid`, `dirty` are exposed). The form is laid
  out in sections with a heading and one explaining line each;
  `surface="cards"` makes every section a surface of its own (a page that
  lays the form straight on the page), `headingTag` sets the level of the
  section headings, and `hideContactPersons` leaves the contact persons out
  — neither shown nor sent — for an owner that keeps them somewhere else.
  A company has no field for «the contact person»: its `contact_name` is its
  primary contact person, the first in the list, kept in step by the register
  (SIGN-2073). The form never sends it; a prefilled `contact_name` becomes the
  first contact person. `contactRecipients` puts a primary person without
  channels of their own on the company's channel, once.
- **`ContactDetailsCard`**, **`ContactPersonsCard`** — the cards of a contact
  page. `ContactPersonsCard` has `#person-actions="{ person }"` and
  `#head-action` (the way to where the persons are kept).
- **`ContactPersonsPanel`** — a company's contact persons as a surface of
  their own (Sign: the contact's «Contact persons» tab): the persons with
  role, phone and e-mail, and with `canManage` «Add», «Edit», «Make primary»
  and «Remove». A person has no id: every change hands the owner's
  `save(persons)` the whole new list, and the owner saves the contact. One
  person is a small form in a dialog; `#person-actions="{ person }"` as on
  the card.
- **`ContactQuickCreateForm`** — the small form inside the picker. The owner
  runs the duplicate check (`submit` → `matches`) and saves.
- **`ContactPickerField`** — the field in a form that shows the chosen contact
  and asks the owner to open the picker (`NkContactPickerDialog`).
- **`ContactSuggestField`** (SIGN-2291) — the contact field the person types
  in, for a short form where the name is known («New project» in Sign). The
  owner's hits stand in a list under the field (`groups`, heading by heading:
  the owner's own suggestions first, then the register), a typed name that is
  not listed gets the row «Add as new customer» (`allowCreate` → `create`),
  and a name left in the field without a row picked is handed over as
  `commit`. A chosen contact is a card with «Remove»; one that is not in the
  register yet says so and lets the person say person or company
  (`update:kind`) — the owner creates it when the form is saved. `prefilled`
  gives the card the surface for what the product filled in itself. The
  picker dialog is still the standard where a contact is chosen among many.
- **`ContactRoleChip`**, the types (`Contact`, `ContactInput`, `ContactRole` …)
  and the rules (`CONTACT_ROLES`, `contactHasRole`, `contactRoleLabel`,
  `contactPickerItem`, `contactAddressLine`, `initialContactKind` …).
- **Texts** — one file per language in `src/contacts/texts/`, read with
  `contactTexts(locale)`; every component takes `locale`. A new language is a
  new file; `tests/contacts/texts.test.ts` fails when a file lacks a key.
- `contacts.d.ts` is written by hand like the other declaration files, and
  `npm run type-check` compares it with what `src/contacts` exports
  (`src/contacts/declarations.check.ts`).

### `@nordikode/components/procedure-document` (the procedure document, SIGN-2105)

ONE implementation of the procedure document — the reading view, the comparison
between two versions and the editor — for every app that shows or writes
procedures. It moved here from Proof, so Proof (the company's procedures) and
Backoffice (Nordikode's procedure templates) use the same editor. The document
is a ProseMirror document of blocks with fixed ids, in the format the services
validate (backend proof `docs/PROCEDURES.md`, chapter 2). The app owns its
data — where a document comes from, how it is saved, where its files are
stored, where a reference to another procedure leads — and gives the
components the document and the user's locale.

```ts
import { ProcedureDocumentView, ProcedureComparison, ProcedureEditor, asDocument, type ProcedureDocument } from '@nordikode/components/procedure-document'
```

- **The document** (`ProcedureDocument`, `BlockNode`, `InlineNode`, `DocMark`,
  `ReferenceAttrs`, `ProcessStep`, `DiffStatus`, …), `asDocument` (the service's
  loosely typed scalar as the format; anything else is an empty document),
  `emptyDocument`, `newBlockId`, `documentInput`, and the helpers that read a
  document or a comparison: `changeSegments`, `changeCount`,
  `nestedAdditionsAndRemovals`, `collectReferences`, `headingOutline`,
  `inlineText`, `diffStatusOf`. The shapes the components take besides the
  document: `ProcedureDocumentAsset` (a file: `id`, `kind` `IMAGE`/`DOCUMENT`,
  `name`, `mimeType`, `bytes`, `width`, `height`, `url` — a signed, short-lived
  link), `ProcedureDocumentReferenceTarget` (a procedure a reference points at:
  `id`, `number`, `title`, `available`), `ProcedureDocumentProcedureOption`
  (what the reference picker lists: `id`, `number`, `title`).
- **`ProcedureDocumentView`** — a document to read. Props `document`, `assets`,
  `references`, `locale`, `procedureLink`. The `#after` slot is inside the
  document's context: a page lists the references there with
  **`ProcedureInline`** (`content`), and they look like the ones in the text.
- **`ProcedureComparison`** — a comparison the service made (blocks with
  `attrs.diff`, text with the marks `diffInsert`/`diffDelete`): each change
  where it stands, with its label; with `fold` (default `true`) what did not
  change between the changes is folded to one line. Every change carries
  `data-change-index` for «next change». Same props as the view, plus `fold`.
- **`procedureLink`** (`ProcedureDocumentLinkResolver`:
  `(procedureId) => { href, navigate? } | null`) says where a reference to
  another procedure leads; the package has no router. `navigate` gets a plain
  click (main button, no modifier key — a click with one follows `href` in the
  browser); the app prevents the default and routes. Without a resolver, or
  for a procedure that is not `available`, the reference is shown as text.
  Proof builds it from its router:

  ```ts
  const procedureLink = (procedureId: string) => {
    const to = { name: 'procedure', params: { procedureId } }
    return { href: router.resolve(to).href, navigate: (event: MouseEvent) => { event.preventDefault(); void router.push(to) } }
  }
  ```
- **`ProcedureEditor`** — TipTap on exactly the document format: a toolbar, «/»
  on an empty line, tables, highlighted boxes, references in a dialog, process
  maps edited in place (the steps as rows under the map, «Ferdig» keeps them;
  a new map opens with one step), a hint under the text, and text pasted from
  Word kept with its lists. Props `initial` (read once), `assets`,
  `references`, `procedures` (what a reference can point at — leave out the
  one being written), `locale`, `toolbarTarget` (a selector for a band the page
  has under its top bar: the toolbar goes there, full width; left out, it
  stands over the sheet) and `upload`
  (`ProcedureDocumentUpload`: `(file: Blob, filename, kind: 'IMAGE' | 'DOCUMENT') => Promise<ProcedureDocumentAsset>`;
  a picture is made smaller first). Emits `ready(document)` (the baseline, after
  the editor's own small normalisations), `change(document)`, `asset(asset)`
  (add it to `assets`) and `error(message, cause)` — the editor shows no toast;
  the app does, with `message` in the person's language or its own reading of
  `cause`. Exposes `focus`, `undo`, `redo`, `canUndo`, `canRedo` for the app's
  own undo buttons (`procedureDocumentTexts(locale).editor.undo`/`.redo` name
  them). The `#head` slot is the top of the sheet (Proof's title field).
  **Without `upload` the editor offers no picture and no attachment at all**: no
  picture button, no «/» item, a picture pasted or dropped is ignored, a pasted
  picture block is left out and a pasted file reference becomes its words, and
  a reference has no «Attachment» kind, and the hint leaves out pictures.
  The page owns the draft: the editor never saves.
- **The sheet is the app's.** The editor puts its text in
  `<article class="procedure-sheet procedure-editor__sheet">`; the paper look
  of `.procedure-sheet` (surface, border, radius, width, padding) comes from the
  app (Proof's `procedureLayout.css`). The document's own look —
  `.procedure-doc` and everything in it — is here, in `style.css`, from tokens.
- **Texts live in this package**, one file per language in
  `src/procedure-document/texts/`, read with `procedureDocumentTexts(locale)`;
  `fillProcedureDocumentText(text, values)` fills `{placeholders}` and
  `pluralProcedureDocumentText(forms, count, locale)` picks a counted text's
  form by `Intl.PluralRules` (one form per plural category of the language —
  Polish has one, few, many and other). A new language is a new file;
  `tests/procedure-document/texts.test.ts` fails when a file lacks a key, a
  placeholder or a plural form.
- **TipTap is an optional peer dependency** (`@tiptap/core`, `@tiptap/vue-3`,
  `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-table`,
  `@tiptap/extension-unique-id`, `@tiptap/extensions`, ^3.35.0) and is never
  bundled here: an app that uses this entry installs it. The build keeps the
  parts in files of their own under `dist/procedure-document/` — the document
  (`model.js`), showing (`view.js`) and editing (`editor.js`) — so a page that
  only shows a document does not get the editor or TipTap. **An app that
  gathers `node_modules` in one vendor chunk must leave these files out of
  it**, or the vendor chunk pulls in the editor and TipTap at start-up:

  ```ts
  // vite.config.ts → build.rollupOptions.output.manualChunks
  if (id.includes('/@nordikode/components/dist/procedure-document')) return undefined
  ```
- `procedure-document.d.ts` is written by hand like the other declaration
  files, and `npm run type-check` compares it with what
  `src/procedure-document` exports (`src/procedure-document/declarations.check.ts`).

### `@nordikode/components/camera` (the camera and the photo editor, SIGN-2195)

ONE camera and ONE photo editor for every place a photo is taken — «like
Snapchat», and the same everywhere. They moved here from Sign's customer
intake: the full-screen camera (SIGN-1892, video SIGN-1893) and the editor
(SIGN-1959, design variant A). Proof uses them on every place it takes a
photo; Sign moves its intake to them once its own camera work is merged.

```ts
import { NkPhotoCapture, NkCamera, NkPhotoEditor, type CameraShot, type PhotoCaptureItem, type PhotoEditorResult } from '@nordikode/components/camera'
```

- **`NkPhotoCapture`** — the finished camera with the editor. The camera
  fills the screen and stays open for the next photo; the phone checks every
  photo's sharpness and light and marks it in the row (a tick when it looks
  good, an arrow when it should be retaken — with a word in the bubble and
  «Keep the photo»; the next photo replaces it). The tools by the last photo
  (draw, arrow, text, blur) open the editor right in the tool, and a photo
  drawn on replaces the one in the row. The gallery inside the camera (and
  the file choice when the page has no camera) takes what `accept` says.
  Props `locale`, `title` and `message` (the bubble: what the photo belongs
  to and what it is of — empty means no bubble), `video` (a short recording
  too), `videoMaxSeconds`, `accept` (default `image/*,.heic,.heif`),
  `multiple` (default `true`; `false` keeps only the last photo), `labels`
  (the editor's labels) and `mode` (`simulated` shows a drawn room — Storybook
  and demos). Emits `done(files, items)` when the person is done — «Done»,
  «Not now», close or Escape — with the files in the order they were taken,
  empty when nothing was taken. A photo the phone was unsure of goes with them
  too: the person never loses a photo. `items` has the same files in the same
  order, each with what the person did with it (`PhotoCaptureItem`: `file`,
  and `edited` when the person drew, wrote, blurred or cropped it in the
  editor — `file` is then the edited photo; Proof's photo page, SIGN-2205,
  shows the photos that were marked or edited). An app that only needs the
  files listens with `(files) => …` as before. **It uploads nothing**: the app
  closes it on `done` and uploads the files the way it always has (one after
  the other when its answers replace each other).
- **`NkCamera`** — the camera alone, for an app that runs it itself (Sign's
  intake, where a conversation speaks in the bubble and every photo is
  uploaded and assessed while the camera stays open). It shows the `shots`
  it is handed (`CameraShot`: `id`, `previewUrl`, `kind`
  `photo`/`document`/`video`, `status`, `editable`) with their marks
  (`CameraShotStatus`: `checking`, `ok`, `good`, `retake`, `neutral`,
  `uploading`, `uploaded`) and the bubble (`speaker`, `message`, `canKeep`),
  and says what the person did: `capture` (a `CameraCapture` with the
  phone's check), `gallery`, `keep`, `remove` (after two taps), `edit(shotId,
  tool)`, `done`, and for video `captureMode`, `recording`, `videoStarted`,
  `videoChunk`, `video` (the file and the stills picked from it),
  `videoDiscarded`, `videoLimitReached`. Further props: `mode`, `demo`,
  `videoEnabled`, `videoMaxSeconds`, `initialCapture`, `recordingAudio`,
  `voice`/`voiceMuted` (a mute button for a voice that reads the bubble),
  `errorMessage`, `accept`, `multiple`.
- **`NkPhotoEditor`** — the editor alone: draw (freehand, arrow, circle,
  rectangle), text in three styles, emoji and labels, blur, crop and rotate,
  undo. Props `image`, `locale`, `labels`, `initialTool`, `hint` (what the
  person was asked to show) and the `#photos` slot (photos to switch
  between). Emits `use({ file, original, edited })` — a new JPEG next to the
  untouched original — or `skip(original)`, also when the browser cannot open
  the photo (HEIC). It closes itself and gives the focus back.
- **The surfaces are always dark** (`--nk-surface-inverse` with
  `--nk-on-surface-inverse`): the photo is in focus and the controls lie on
  it. The drawing colours are ink on the photo, not theme, and are fixed.
- **Texts live in this package**, one file per language in
  `src/camera/texts/`, read with `cameraTexts(locale)`; `fillCameraText` fills
  `{placeholders}` and `pluralCameraText` picks a counted text's form by
  `Intl.PluralRules`. `tests/camera/texts.test.ts` fails when a file lacks a
  key, a placeholder or a plural form.
- For the apps that run the camera themselves, the services under it are
  exported too: the camera in the page (`openCameraStream`,
  `stopCameraStream`, `captureVideoFrame`, `hasSeveralCameras`,
  `createSimulatedCamera`), the phone's check (`analyzePhotoFile`,
  `needsDeviceRetake`, `PHOTO_QUALITY_THRESHOLDS`) and the recording helpers
  (`openRecordingMicrophone`, `formatRecordingTime`, `VIDEO_MAX_SECONDS`,
  `isVideoStillName`).
- An app that generates its icon registry from this package's `dist`
  (`nk-mdi-registry`) runs it again after taking this version: the camera and
  the editor bring icons of their own.
- `camera.d.ts` is written by hand like the other declaration files, and
  `npm run type-check` compares it with what `src/camera` exports
  (`src/camera/declarations.check.ts`).

## Address field (SIGN-2048)

`NkAddressField` is the one address field with suggestions. It is a `v-combobox`
where free text is always valid; suggestions come from the lookup the app hands
it (`createAddressLookup()` in `@nordikode/app-core` asks the platform, which
asks the provider — no app holds a key or calls a third party from the browser).

```vue
<NkAddressField
  v-model="address"
  :label="t('project.address')"
  :lookup="addressLookup"
  name="project-address"
  density="comfortable"
  variant="outlined"
/>
```

- `fill="singleLine"` (default) writes the whole address (a project's address);
  `fill="street"` writes the street line, and the form fills postal code, city
  and country from `@pick` (`NkAddressDetails`).
- The lookup is asked 300 ms after the typing stops, from three characters, and
  only while the field has focus. An answer to an older text is dropped. One
  session token per typing session, renewed after a pick.
- `available: false` or a failing lookup leaves a plain text field: no list and
  no message. The provider's `attribution` is shown under the suggestions as it
  is (`translate="no"`); no client hardcodes it.
- `countryCode` is passed only when the person chose a country (it limits the
  results). Without it the platform prefers the company's country.
- `name` is required: the field stops the browser's own address suggestions
  with Vuetify's `autocomplete="suppress"`, which needs a name (SIGN-1907).
- An empty field is `null` or an empty string: an owner that keeps the address
  as text can hand in `''`, and the label rests in the field as it does for
  `null` (to the combobox itself an empty string is a value).
- `labels.suggestions` names the list for screen readers; `labels.noMatches`
  turns on a «no addresses» row. Both are optional.

## Package consumption

Applications should consume `@nordikode/components` as a published package from GitHub Packages.
Do not commit `file:` dependencies from app repositories, since isolated CI/deploy builds will not have access to sibling repositories.

## Local development

For immediate local changes without cutting a new package release first, use `npm link`:

```bash
cd frontend/nordikode_components
npm link

cd ../sign-web
npm link @nordikode/components

cd ../nordikode_backoffice
npm link @nordikode/components
```

Import styles once in the consuming app:

```ts
import '@nordikode/components/style.css'
```

When a consuming app is linked locally, its `dev` and `build` scripts will automatically rebuild the linked component package first.

## Checks before a pull request

```bash
npm test                # vitest over tests/**/*.test.ts; also a CI step — a red test stops the PR and the publish
npm run type-check      # vue-tsc over src/ (components and stories); also a CI step
npm run build
npm run build-storybook
```

Tests live in `tests/` and run with vitest (`vitest.config.ts`, separate from the
library build). Pure functions are tested directly; a component test mounts the
component with `createApp` in a browser-like DOM by putting
`// @vitest-environment happy-dom` at the top of the file (see
`tests/appHeader.test.ts`), and a Vuetify component also installs `createVuetify`
with the components it renders (see `tests/phoneNumberInput.test.ts`,
`tests/dialog.test.ts`). Behaviour that must be the same in every app belongs
here, not in the apps.

`index.d.ts`, `web.d.ts`, `tokens.d.ts`, `floor-plan.d.ts`, `project-list.d.ts`, `contacts.d.ts`, `procedure-document.d.ts` and `camera.d.ts` are written by hand,
and they are where consuming apps get their types from. The type check does not
read the first three: a type changed in `src/` must be changed in the matching
`.d.ts` in the same pull request. `floor-plan.d.ts` is compared with
`src/floor-plan` by the type check (SIGN-2041), which names the export that
differs; `project-list.d.ts` and `contacts.d.ts` are compared with their
sources in the same way (SIGN-2048), and so are `procedure-document.d.ts`
(SIGN-2105) and `camera.d.ts` (SIGN-2195).

## Design tokens

Produkttemaer: `signTheme` (Sign), `timeTheme`, `sketchTheme` (Nordikode Sketch — Signs
nøytraler med teal som handling og rail, SIGN-2039), `backofficeTheme` og `platformTheme`
(Nordikode-paletten for plattformappene company, account og developer — SIGN-657).

`@nordikode/components/tokens` er kilden til sannhet for farger, radius, spacing
og typografi — per produkt (Sign, Time, Sketch, Backoffice), light + dark.

```ts
// src/plugins/vuetify.ts i en app:
import { buildVuetifyThemes, nkFieldDefaults, signTheme } from '@nordikode/components/tokens'

createVuetify({
  theme: {
    defaultTheme: signTheme.vuetifyThemeName,
    themes: buildVuetifyThemes(signTheme),
  },
  defaults: {
    ...nkFieldDefaults(),
    VBtn: { color: 'primary', variant: 'flat' },
  },
})
```

`nkFieldDefaults()` (SIGN-1907) er felt-standardene alle innloggede apper deler:
samme utseende på `VTextField`, `VTextarea`, `VSelect`, `VAutocomplete` og
`VCombobox`, og **nettleserens autoforslag av** (`autocomplete="off"`) på alle
felt med tekstinntasting. Appene har ingen egen kopi. Et felt som gjelder
brukeren selv (egen e-post, eget telefonnummer, innlogging) setter
`autocomplete` eksplisitt og vinner over standarden; `autocomplete="off"`
skrives aldri for hånd.

```ts
// Generere appens :root / :root.nk-dark CSS-variabler:
import { productCss, signTheme } from '@nordikode/components/tokens'
productCss(signTheme)
```

Sign-paletten (SIGN-604, 2026-09-09) har engelske fargenavn og én jobb per
farge: tar (blekk og mørk flate), plum (`textTitle`, overskrifter), berry
(`primary`/`link` i lys modus), light berry (`primary` i mørk modus og merket),
lime (`success*`), gold
(`attention`/`warning*`) og mauve (`mutedSoft`). Siden 0.43.0 (SIGN-679) er
blått Nordikodes farge (`platformTheme`) og `info`/`infoSoft` nøytral
grå/dempet tint. Siden 0.45.0 (SIGN-690) er berry handling, og siden 0.48.0
(SIGN-752) også railen: `surfaceRail` er ren berry i begge moduser, `frame`
(aktiv rail-knapp) er berry løftet med hvit 20 %, `secondary` (avatarer, firmabrikker)
er mauve-tinten med tar-initial, og `surfaceSoftAccent` (valgt rad, aktivt
filter) er en kald tar-tint. `IdentityAvatar` leser temaets on-farge for
initialen.
Rollene `frame`, `mutedSoft` og `textTitle` ble lagt til i 0.30.0; time og
backoffice har avledede verdier til de adopterer paletten.
Rollen `prefillSoft`/`onPrefillSoft` (`--nk-prefill-soft`, SIGN-2291) er flaten
for det produktet har fylt inn selv: et felt eller en flate som holder det
Sign leste ut av filene, til personen endrer innholdet. I Sign er den berry
6 % over hvit; time og backoffice har avledede verdier. Den er aldri knapp og
aldri status.

Kundevendte dokumenter (tilbudet i Sign) er «papir» og skal være lyse
uansett appens fargemodus. De bruker derfor det lys-bare settet `--nk-doc-*`
(`documentScheme` / `documentCssVariables()`, SIGN-610): arket (`paper`,
`paperSoft`, `border`), blekk (`ink`, `inkSoft`, `inkMuted`, `title`), båndet
(`band`/`onBand`), handling (`accent*`, berry), venter (`attention*`, gold) og
fullført (`success*`). `productCss()` genererer dem i én `:root`-blokk uten
`.nk-dark`-variant; verdiene leses fra lys Sign-palett, så de følger paletten.
Bruk aldri vanlige `--nk-*`-variabler i et dokument — de bytter til mørk modus.

Kanoniske CSS-variabelnavn: `--nk-page` (sidebakgrunn) og `--nk-surface`
(kort/flate) erstatter det tvetydige `--nk-bg-base`, som betydde forskjellige
ting i ulike apper. Se `src/tokens/` for beslutningslogg (design-audit
2026-08-18).

Monospace: `--nk-font-mono` (`nkFontMono`, siden 0.57.0 — SIGN-1193) er fonten
for tekst som leses tegn for tegn: ID-er, IP-adresser, koder, nøkler og JSON.
Verdien er systemets egne fonter (`ui-monospace`, SF Mono, Menlo, Consolas,
Liberation Mono), så ingenting lastes ned. Tokenet er bare fontfamilien;
størrelse, vekt og farge arves. Bruk `font-family: var(--nk-font-mono)` — aldri
en håndskrevet fontliste, og aldri en reserveverdi (`var(--nk-font-mono, …)`):
variabelen genereres av `cssStaticVariables()`/`productCss()` og finnes alltid.

Tekststørrelser: rollene i `nkTypography` blir `--nk-text-heading` (1.5rem),
`--nk-text-body` (1rem, 16 px), `--nk-text-body-compact` (0.875rem, 14 px),
`--nk-text-label` (0.78rem) og `--nk-text-button` (0.875rem).

Kompakt brødtekst: `--nk-text-body-compact` (`nkTypography.bodyCompact`, siden
0.92.0 — SIGN-1942) er brødteksten i smale sidemenyer og paneler på PC, der
16 px blir for stort. Regelen:

- Brukes for tekst, felt, avkrysningsbokser og titler (halvfet) i panelet.
- Sidene ellers bruker fortsatt `--nk-text-body` (16 px).
- På berøringsskjerm brukes 16 px i felt. Mindre tekst får nettleseren på
  telefonen til å zoome inn. Sett derfor `--nk-text-body` som utgangspunkt og
  bytt til `--nk-text-body-compact` i `@media (hover: hover) and (pointer: fine)`.
- Grå hjelpetekst i samme panel bruker `--nk-text-label`.

Eksempel og CSS: Storybook «Design system/Tokens/Grunnlag → Kompakt brødtekst».

Layout-token for flytende handlinger: `--nk-fab-reserve` (88px) er plassen
bunnhandlinger til høyre (send, lagre) holder unna en flytende figur/FAB nede
til høyre (SIGN-466). Bruk `padding-right: var(--nk-fab-reserve)` på raden.
