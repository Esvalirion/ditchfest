# Ditchfest Signs

Vue 3 + Express/Postgres site for Ditchfest, a Trackmania mapping event.
Прод: https://df.esvalirion.tech, зеркало — https://ditchfest.su (тот же
VPS/контейнер/БД, второй домен просто добавлен в `server_name` того же
nginx-блока — см. `redirectUri()`/`frontendBase()` в `routes/auth.js`, они
берут домен из запроса, а не из конфига, ровно чтобы работать на нескольких
доменах сразу). Один Docker-образ отдаёт и API, и клиент — `server/` в проде
раздаёт собранный `client/dist` как статику.

Бэкенд — не оригинальный: он **переписан с нуля на Express/Postgres**, сверен
построчно с реальным `tm-votes` (закрытый Cloudflare Worker + D1, лежит вне
этого репозитория) так, чтобы API-контракт и бизнес-правила совпадали.
Расхождения с оригиналом ниже помечены явно — это не баги, а осознанные
решения при переносе.

## Статус (2026-11-26)

- Хвосты ревью 26.11 (в проде с 2026-11-26): настоящий HTTP 404 для неизвестных путей SPA. Маршруты вынесены в `client/src/router/routes.js`, Vite-плагин в `vite.config.js` пишет из них `dist/routes.json`, `server/services/spaRoutes.js` сверяет путь в catch-all `app.js`. Неизвестный путь, `/map/:uid` не из каталога и `/mapper/:id`, которого база не знает (ни карт, ни голосов, ни рекордов, ни линков, ни ачивок), получают тот же index.html со статусом 404. Ошибка БД → 200 с дефолтной карточкой (`cached()` в `og.js` больше не глотает ошибки). Ровно один h1 на страницу (`.visually-hidden` в `base.css`, где видимого заголовка нет). Тач-цели ≥44px на `(pointer: coarse)`: меню, Login, кнопки, иконки строки карты, табы Activities, футер, `.back-link`; строка карты (`MapRow`, топ-3 на главной) кликабельна целиком (растянутый `::after` у ссылки). Осталось: http→https и `www` для ditchfest.su в Cloudflare. Зона ditchfest.su не Макса, делает её владелец (инструкция или `scripts/cloudflare-https-www.py` с его токеном).

- Прямое скачивание карты (2026-11-08, в проде): `GET /api/map/:uid/file` (`routes/map.js`) стримит файл Nadeo (`core.trackmania.nadeo.live/maps/<id>/file`, id из `thumbnail_url`, fallback `fileUrl` из tm.io `/api/map`) с именем `<name>.Map.Gbx` (у CDN файл называется голым UUID). Только карты из каталога, не открытый прокси. Иконка ⬇ в `MapRow.vue` и на Missing on TMX ведёт сюда вместо trackmania.io, на странице карты кнопка «⬇ Download» (`downloadUrl` в `/api/map/:uid`). Хелпер `utils/mapFile.js`, событие Umami то же `map-download`.
- Copy TMX ID (2026-11-08): иконка в `MapRow.vue` после ▶ (Maps: Editions и Top Maps, страница маппера), кнопка «Copy TMX ID · N» на странице карты (`tmxId` в `/api/map/:uid`). На тач-устройствах id подтягивается при появлении строки на экране; на ширине ≤560px действия строки уходят второй строкой под название. Общий `utils/clipboard.js`. Событие Umami `copy-tmx-id`. Карта без TMX копирует UID (событие `copy-map-uid`): та же иконка в строке, «Copy UID» на странице карты, отдельная кнопка на Missing on TMX; сбой TMX-лукапа не кешируется и кнопку не показывает (повтор при следующем наведении).
- Ревью прода (`REVIEW.md`), пункты 1–7 и 9 в проде с 2026-10-30: `.map-name` с ellipsis (block), JSON 404 для неизвестных `/api`/`/auth`, страница 404 (`NotFoundView.vue`, `res/404.webp`: рендер CarSport в скине new6 из `tmskin/tools/render.swift`, сцену собрал Codex, края прозрачные + CSS-маска), `robots.txt`/`sitemap.xml` (`services/seo.js`), `/maps` рендерит строки только открытых эдишенов, `/assets` кешируются на год, `og-default.jpg` 162 КБ, заголовки HSTS (только хост, 180 дн.)/nosniff/SAMEORIGIN/Referrer-Policy без CSP. Осталось: 8 и 10 (http→https и `www` для ditchfest.su в Cloudflare/DNS), 11–13 (title, h1, тач-цели), неизвестные пути SPA всё ещё отдают HTTP 200.
- Авто-эдишен из «Ditchfest latest» (`services/latest.js`, миграция `011_auto_latest.sql`, env `TM_LATEST_CAMPAIGN_ID=106540`) в проде с 2026-10-30: первый прогон создал папку «#135» (`-52`, 14 карт), #134 не тронут (11). Перед включением снят дамп `/opt/ditchfest-signs/backups/pre-auto-latest-2026-10-30.sql.gz` и копия `.env` рядом. Тема у «#135» пустая, ставит админ в `/admin/campaigns`.
- Кнопки «Play in game» (2026-10-30): иконка ▶ в строке карты (`MapRow.vue`) и кнопка на странице карты (`MapView.vue`), ссылка `trackmania://openplanet/play/<uid>` (`utils/playInGame.js`) на встроенный плагин Play из Openplanet. Без Openplanet не работает; на маке через CrossOver схема, скорее всего, не зарегистрирована. Umami-событие `map-play`.
- Работает в проде (`df.esvalirion.tech`, `ditchfest.su`). Последнее: API для плагина Ditchfest (`routes/plugin.js`): `room-maps` (плейлист комнаты с названиями, авторами, голосами) `vote` (токен Openplanet Auth в теле, проверяется на каждый голос) `random` (одна случайная карта из видимых эдишенов) и `fest` (`isFestDay`, следующий старт и текст баннера, `services/fest.js`, опорная пятница та же, что `FEST_ANCHOR` в `HomeView.vue`). Секрет `OPENPLANET_AUTH_SECRET` в `/opt/ditchfest-signs/.env` на VPS.
- Плагин и фест-рума (2026-10-26): `GET /api/plugin/room-maps?accountId=` читает руму через tm-api (`/live/club/:club/room/:room`, клуб/рума в `DF_ROOM_*`), отдаёт плейлист с голосами. Булевы поля в эндпоинтах плагина с `is`/`has` (`isRunning`, `isShuffled`, `hasVoted`, `isOnSite`, `isFestDay`), старые поля сайта и `/plugin/maps` без префикса не трогаем. `POST /api/plugin/vote`: карта на сайте → обычный голос, карта только в руме → `pending_votes` (миграция 010). Порядок на фесте: рума с картами без кампании → после феста админ создаёт кампанию → sync забирает карты и `resolvePendingVotes` переносит голоса в `votes` (старше 30 дней чистятся).

## Стек

| Слой | Технологии |
|---|---|
| `client/` | Vue 3 + Pinia + vue-router + Vite, ESM, SFC |
| `server/` | Node, Express 5, `pg`, CommonJS (`require`) |
| БД | PostgreSQL — своя `ditchfest_db`, может жить в общем Postgres-контейнере с другими проектами |
| Деплой | Docker multi-stage → GHCR → VPS, GitHub Actions |

## Как устроена страница/запрос

Один SPA вместо кучи HTML-файлов: `client/src/router/index.js` — маршруты,
`App.vue` — шапка/футер/оверлеи + `<RouterView/>`. `main.js` создаёт Pinia и
**обязательно** вызывает `useSessionStore().consumeRedirect()` до `app.mount()`
— так весь остальной код видит уже готовую сессию (JWT из `#tm_token=` в URL).

В dev клиент и сервер — два процесса: `vite dev` (:5173) проксирует `/api` и
`/auth` на Express (:3000), см. `client/vite.config.js`. В проде один процесс:
`server/app.js` отдаёт API и `express.static(server/public)` с fallback на
`index.html` для клиентских маршрутов.

## Стили клиента: токены → общие классы → scoped

Три уровня, в порядке приоритета при добавлении нового:

1. **`client/src/styles/tokens.css`** — все цвета (палитра тёмной темы,
   лестницы серого текста/бордеров, alpha-оверлеи), радиусы, тени,
   `--font-family-base`/`--font-family-mono`, **z-слои** (`--z-nav` <
   `--z-toast` < `--z-tooltip` < `--z-popover` < `--z-topmost`) и
   **длительности transition** (`--transition-instant/fast/medium/slow`).
   Новое значение цвета/отступа сначала ищется здесь; производные прозрачности
   делаются через `color-mix(in srgb, var(--token) N%, transparent)`, а не
   рукописным `rgba()` (canvas — исключение: Chart.js не понимает `color-mix`,
   там хелпер `withAlpha()` в `HomeView.vue`).
2. **`client/src/styles/base.css`** — глобальный reset + кросc-страничные
   классы, которые раньше копипастились: `.auth-btn`, `.filter-btn`,
   `.icon-btn`, `.vote-btn`, `.ach-empty`, `.back-link`, `.map-thumb` /
   `.map-name` / `.map-author`, admin-набор (`.admin-card`/`-label`/`-input`/
   `-msg`/`-err`/`-row`…), `.parallax-hero` (общий дрейфующий фон карточек)
   и `:focus-visible`-кольцо. Два канонических размера кнопок-табов: большой
   (`.filter-btn`, 10px 22px / 1rem) и компактный (8px 16px / 0.9rem —
   студийные тулбары, activities-табы) — третьего не заводить.
3. **`<style scoped>` компонента** — только то, что уникально для него.

Параллакс hero-фонов (`--hero-x/--hero-y` по mousemove) — один composable
`useParallax(getEl)` в `client/src/utils/parallax.js`; класс `.parallax-hero`
даёт механику (absolute, inset −6%, translate по переменным), компонент
добавляет только свой filter/opacity.

`MapRow.vue` — общая строка карты. Пропы: `votable: false` прячет кнопку
голосования (страница Missing on TMX), `actionsVisibility: 'hover' | 'always'`
управляет показом кластера действий, слот `#actions` заменяет дефолтный набор
(play + copy TMX id + download) своим. Copy TMX id есть только у карт на TMX:
id лениво берётся из `/api/map/:uid/tmx` (`utils/tmxId.js`) при наведении
на строку, а на тач-устройствах (`hover: none`) при появлении строки в
экране (IntersectionObserver). На странице карты кнопка «Copy TMX ID» рядом
с Play in game, id приходит в `/api/map/:uid` полем `tmxId`. Копирование:
`utils/clipboard.js` `copyText()`.

## Карта модулей (`server/`)

| Файл | Зона ответственности |
|---|---|
| `routes/auth.js` | OAuth-флоу с api.trackmania.com (`/auth/login`, `/auth/callback`) |
| `routes/home.js` | главная страница: `GET /api/home` — метрики, последний дичфест, серия для графика |
| `routes/editions.js`, `votes.js` | каталог, голосование, кто проголосовал |
| `routes/campaigns.js` | admin-only управление кампаниями-«папками» (`/admin/campaigns`): тема, переименование, скрытие, создание кастомных папок, перенос карт между кампаниями, ручная сортировка |
| `routes/map.js` | страница одной карты (`/api/map/:uid`): ссылки на trackmania.io/TMX, топ-5 таймов, рейтинг |
| `routes/missing.js`, `services/missingTmx.js` | публичный `GET /api/missing-tmx` — карты, подтверждённо отсутствующие на TMX (та же семантика, что `onTmx: false`); питает тихую страницу `/missing-tmx` |
| `routes/mapper.js` | публичная страница аккаунта (`/api/mapper`), `/api/me` |
| `routes/mappers.js` | топ мапперов |
| `routes/players.js`, `services/playerStats.js` | вкладка Players — внутриигровые рекорды (`GET /api/results/players`) |
| `services/records.js` | свип рекордов (свой cron раз в 5 мин, `server.js`): медальные времена карт + полный лидерборд (`db/backfillRecords.js` — разовый полный бэкфилл) |
| `routes/onboarding.js` | пошаговое голосование новичка |
| `routes/admins.js`, `links.js` | список админов, объединение аккаунтов |
| `routes/sync.js` | ручной триггер синка каталога |
| `middleware/auth.js` | Bearer JWT → `req.accountId`, `isAdmin()`, `first_login`-грант на каждый валидный токен |
| `services/jwt.js` | подпись/проверка сессионного токена (HS256) |
| `services/links.js` | объединение аккаунтов: `canon()` — SQL-фрагмент identity-резолва, `groupMembers`/`groupAlts` |
| `services/homeStats.js` | агрегаты для главной (`getHomeStats`): totals / последний дичфест / серия карт-по-эдишенам; переиспользует `canon()` и те же правила `getEditions()`, отдельной БД-таблицы нет |
| `services/achievements.js` | каталог ачивок + `earnedFromStats()` |
| `services/grants.js` | выдача статистических ачивок (`refreshAccount`, `refreshEveryone`) |
| `services/sync.js`, `tmio.js`, `catalog.js` | синк каталога с trackmania.io каждые 30 мин; `tmio.js` также отдаёт топ-5 таймов карты для `routes/map.js` |
| `services/latest.js` | после синка раскладывает карты текущего феста из клубной кампании «Ditchfest latest» в виртуальную папку «#N» (см. «Авто-эдишен из latest») |
| `services/tmx.js` | поиск карты на Trackmania Exchange по `map_uid` + её стиль/теги (StyleName + раскрытие числовых ID тегов через кешируемую таблицу `/api/meta/tags`) — best-effort, не все карты там есть |
| `services/names.js` | accountId → ник через TM OAuth (client credentials) |
| `db.js` | `pg.Pool`, `DATABASE_URL` |
| `services/analytics.js` | тег трекера Umami, вшивается в `index.html` при старте (`app.js`) |

Правило: роут парсит запрос и формирует ответ, домен-специфичные SQL-запросы —
в соответствующем `services/*.js`, доменные решения (что считается
достижением) — в `achievements.js`. Новый роут = новый файл в `routes/` +
строка в `routes/index.js`.

## Ключевые переменные (`server/.env`, см. `.env.example`)

- `TM_CLIENT_ID`/`TM_CLIENT_SECRET` — TM OAuth-приложение (api.trackmania.com).
  **Сейчас переиспользуется приложение проекта COTD** (`42cf3d7ca92aadc403df`)
  — не своё; у оригинального `tm-votes` было отдельное. Redirect URI
  регистрируется в кабинете api.trackmania.com отдельной строкой на каждый
  домен, где крутится сайт.
- `TM_FRONTEND_URL` — куда редиректить после логина (не путать с redirect_uri
  самого OAuth — тот собирается динамически из запроса в `routes/auth.js`,
  чтобы работать на нескольких доменах без правки конфига).
- `JWT_SECRET` — свой, не переиспользовать секрет другого проекта.
- `ROOT_ADMIN_ID` — один accountId, всегда админ, не хранится в таблице
  `admins` и не может быть удалён через `/api/admins/remove`.
- `TM_CLUB_ID=52818`, `TM_FOLDER_ID=829200` — клуб/папка Ditchfest на
  trackmania.io, реальные значения из оригинального `tm-votes`.
- `SYNC_SECRET` — заголовок `X-Sync-Secret` для ручного `POST /api/sync`.
- `TMIO_USER_AGENT` — User-Agent для trackmania.io. Обязательно описательный
  («проект + контакт»): голый/дефолтный UA получает SPA-HTML вместо JSON
  (грабля, см. раздел Players ниже).

## Объединение аккаунтов (`services/links.js`)

Несколько Ubisoft-аккаунтов — один человек. Ничего не мержится в хранилище:
голос остаётся на аккаунте, которым он отдан, карта — на реальном авторе.
Все агрегаты (счётчик голосов, топ мапперов, ачивки) резолвят аккаунт в
идентичность **на чтении** через SQL-фрагмент `canon(col)` — не забывать
оборачивать `account_id`/`author_account_id` в `canon()` в новых запросах,
иначе привязанные аккаунты будут считаться отдельно.

## Достижения

Каталог — в коде (`services/achievements.js`), в БД только `code`.
**Код ачивки, который уже отгружен, нельзя переименовывать** — на него
ссылаются реальные строки в таблице `achievements`. Два вида:
- событийные — `grantAchievement()` в месте, где происходят (`first_login` —
  `middleware/auth.js`, `onboarding_complete` — `routes/onboarding.js`);
- статистические — правило в `earnedFromStats()`, выдаёт `grants.js`:
  `refreshAccount()` при заходе на страницу аккаунта/после голоса,
  `refreshEveryone()` — из каждого прогона синка каталога (ловит «был в
  топ-10» и для тех, чью страницу никто не открывает).

## Синк каталога (`services/sync.js`)

`editions`/`maps` не вводятся руками — cron (`node-cron`, `7,37 * * * *` в
`server.js`, та же частота, что была в оригинальном Worker-триггере) тянет
клубную папку Ditchfest с trackmania.io и складывает в Postgres.
`POST /api/sync` с `X-Sync-Secret` — ручной прогон для теста/бэкфилла.

**Грабли: у trackmania.io мягкий рейт-лимит (~2 req/s).** Ручные повторные
прогоны подряд (чаще раз в минуту) словят `sync_failed` — это не баг кода,
подождать хотя бы 60 секунд между ручными прогонами.


## Авто-эдишен из «Ditchfest latest» (`services/latest.js`)

Админы клуба кладут карты каждого феста в кампанию «Ditchfest latest»
(`TM_LATEST_CAMPAIGN_ID=106540`, корень клуба, не в папке синка), а в папку
потом добавляют их в уже существующую кампанию («DITCHFEST 134-135») или
вообще не сразу. Шаг после синка делает то же, что раньше админ руками для
#133: виртуальная папка «#N» + `display_campaign_id`. Карты, которых ещё нет
ни в одной кампании, вставляются прямо в папку (`campaign_id` = id папки),
синк потом перезапишет `campaign_id` на настоящий, override держит их в папке.

Подстраховки (всё, в чём не уверен, — не трогает): выключен без
`TM_LATEST_CAMPAIGN_ID` и без миграции 011; N — номер «DF<n>» большинством
(≥3 карт и ≥2/3 пронумерованных), иначе ничего; N должен быть новее всех
остальных DF-номеров на сайте (устаревший latest ничего не двигает); двигает
только карты 3 новейших реальных кампаний, без override, и только из
смешанной кампании; каждая карта обрабатывается один раз (`auto_latest_maps`),
поэтому вернувшего карту админа не перебивает; удалённую админом папку не
пересоздаёт (`auto_latest_editions`). Карта, вставленная шагом и пропавшая из
latest до попадания в реальную кампанию (замена с новым uid), удаляется, её
голоса уходят обратно в `pending_votes`; если так выходит больше половины
папки — не трогает. Одна транзакция + advisory lock.

## Стили карт с TMX (`services/tmx.js`, `services/editions.js`, `routes/map.js`)

Под подписью автора карты (`by …`) рисуются маленькие цветные теги стилей
(компонент `client/src/components/StyleTags.vue`) — во всех трёх местах:
каталог/голосование (`MapRow`), onboarding и страница одной карты. Источник —
TMX. Не все Ditchfest-карты там выложены (многие — Discord-only мемы), и это
**нормальный сценарий**: для подтверждённо отсутствующей на TMX карты рисуется
одна серая карточка «Not on TMX».

TMX API хранит стиль и теги по-разному, и это важно при правках:
- `StyleName` — читаемая строка (`"SpeedMapping"`, `"Tech"`…).
- `Tags` — **числовые ID через запятую** (`"60,12,1"`), НЕ названия. ID→название
  (и цвет) берутся с `/api/meta/tags`, таблица из ~70 тегов; кешируется
  in-process на 24ч (`getTagsTable` в `services/tmx.js`), чтобы не дёргать на
  каждую карту. При сбое TMX таблица остаётся пустой → теги просто не
  раскроются, стиль всё равно покажется.

Чтобы каталог не делал N TMX-запросов на каждый просмотр страницы, стили
**кешируются в БД** (колонки `maps.tmx_style` / `tmx_tags` / `tmx_styles_updated_at`,
миграция `007_map_styles.sql`) — их заполняет тот же прогон синка:
`services/sync.js` ротационно refreshing по `MAX_TMX_STYLES_PER_RUN` (12) карт
за прогон через `getMapsMissingTmxStyles()` (наименее свежие / вообще не
проверенные). `tmx_tags` хранится **сырой строкой ID** (`"60,12,1"`), а не
раскрытыми названиями — так обновление таблицы тегов потом переразрешит имена
без нового TMX-фетча.

Семантика `tmx_styles_updated_at`: заполненная дата с пустыми `tmx_style` И
`tmx_tags` = «подтверждённо не на TMX» — синк её не переспрашивает каждый
прогон (только когда протухнет, 30 дней). При сетевой ошибке TMX таймстемп **не
трогается**, чтобы карта попала на повтор в следующем прогоне. `upsertMap` в
`catalog.js` эти колонки намеренно не пишет — ими управляет только
`updateMapTmxStyles()`, иначе каждый прогон синка обнулял бы стили у карт не из
текущего батча.

Каталог (`services/editions.js` `getEditions()`) раскрывает ID тегов в
`{name,color}` одним вызовом `getTagsTable` на весь каталог и отдаёт в каждой
карте `style`/`tags`/`onTmx`. Страница одной карты (`routes/map.js`) берёт стили
из live-lookup (TMX там и так дёргается на каждый запрос) с fallback на
сохранённые в БД колонки — транзитный сбой TMX не обнуляет теги. `onTmx: false`
только при подтверждённом отсутствии (live null или синк-таймстемп + пустые
колонки); для ещё не проверенной карты `onTmx: true`, и «Not on TMX» не
рисуется.

Style-колонки пишет только синк (`services/catalog.js`
`updateMapTmxStyles`/`getMapsMissingTmxStyles`), и его TMX-свип обёрнут в
try/catch — сетевой сбой свипа логируется, но синк не ломает.

## Страница «Not on TMX» (`/missing-tmx`, `routes/missing.js` + `services/missingTmx.js`, `client/src/views/MissingTmxView.vue`)

Тихая страница для тех, кто хочет это починить, — не вкладка в NavBar. Список
карт с подтверждённым отсутствием на TMX (`tmx_styles_updated_at` заполнен,
`tmx_style`/`tmx_tags` пусты — тот же критерий, что `onTmx: false` в каталоге;
непроверенные карты не попадают). Точки входа: ссылка «Missing on TMX» в футере
и disabled-пилюля «Not on TMX» на странице карты — та становится ссылкой на
список только при `onTmx === false`, не при сбое TMX (тогда `tmxUrl` null, но
это не подтверждённое отсутствие). Маршрут подсвечивает вкладку Maps через
`meta.navGroup`. Эффективная кампания и видимость эдишена — по правилам
`getEditions()` (`COALESCE(display_campaign_id, campaign_id)`, скрытые папки
отбрасываются): чего нет в каталоге, нет и в списке.

`routes/map.js` при живом TMX-lookup на странице карты пишет положительный хит
обратно в кеш-колонки (`updateMapTmxStyles`), если в БД стиль/теги пусты:
ротация синка переспрашивает карту лишь раз в 30 дней, и без этого выложенная
на TMX карта висела бы в списке месяц. Пишется только хит с непустым
style/tags и только по пустой записи — нет UPDATE на каждый просмотр и нет
ложных штампов «подтверждённо нет» для TMX-карт без тегов. Кроме того,
`POST /api/missing-tmx/:mapUid/recheck` (кнопка «обновить» в строке, только
на этой странице) форсит перепроверку одной карты и возвращает `{onTmx}` —
true убирает строку сразу. Известная дыра
(не чинится сознательно): карта, реально лежащая на TMX без StyleName и
тегов, проходит по формальному критерию как «не на TMX».

## Соавторы карт / коллаборации (`services/coauthors.js`, `routes/coauthors.js`)

Nadeo кредитует у карты одного автора (`maps.author_account_id`), но реально
карту могут строить несколько мапперов (коллаборации). Соавторов добавляет
админ вручную — на странице карты (`MapView.vue`, admin-only блок), по
accountId, любое число. Хранятся в `map_coauthors` (`008_map_coauthors.sql`)
— отдельная many-to-many таблица, не колонка на `maps`, потому что соавторов
может быть сколько угодно.

**То же правило, что у admin-override колонок 003/004:** синк (`services/catalog.js`
`upsertMap`) эту таблицу **никогда не трогает** — только основного автора из
Nadeo. Соавторы живут отдельно и переживают каждый прогон синка.

**Соавторы засчитываются всем.** Карта идёт каждому соавтору в рейтинг
мапперов (`services/mapperRanking.js` — `UNION ALL` основного автора и
`map_coauthors` в CTE `map_authors`), в счётчики достижений (`services/grants.js`
`getMapCounts`/`getAccountCounts`/`getSelfVoteCounts` — тот же UNION), и в
список карт на странице маппера (`routes/mapper.js` `getMapperMaps`). Голоса
карты тоже засчитываются каждому соавтору — осознанное решение: коллаба —
совместная работа, «популярность» карты у всех соавторов. `account_id` из
`map_coauthors` везде оборачивается в `canon()`, как и `author_account_id`, —
иначе альт-аккаунт соавтора считался бы отдельной личностью. Дедуп
основного автора и соавтора (если админ случайно добавил автора же) идёт на
уровне `GROUP BY canon(account_id)`.

## Кампании-«папки» и переопределения (`routes/campaigns.js`, `services/editions.js`)

Nadeo ограничивает кампанию 25 картами; когда в эдишене карт больше, его
приходится дробить на несколько реальных кампаний на trackmania.io — синк
заводит их как отдельные, формально не связанные строки в `editions`.
Чтобы админ мог показать это на сайте одним целым (и вообще управлять
подписью/видимостью кампании), у `editions`/`maps` есть отдельный слой
admin-редактируемых колонок, которые `services/sync.js`/`services/catalog.js`
**никогда не пишут** — правило то же, что и у `admins`/`account_links`: синк
не должен затирать ручные правки при следующем прогоне.

- `editions.theme`, `editions.display_name`, `editions.hidden` —
  публичная тема, переименование (не трогая синкнутое `name`), скрытие с
  сайта независимо от того, есть ли карты.
- `editions.sort_order` — ручной порядок колонок/эдишенов; `NULL` (по
  умолчанию) — сортировка как раньше, по `campaign_id`/новизне карт внутри.
- `maps.display_campaign_id` — карта показывается под другой кампанией, чем
  её реальная синкнутая `campaign_id` (перенос между «папками» на
  `/admin/campaigns`, drag-n-drop или кнопка «Return»).
- Кастомная «папка» без реальной Nadeo-кампании — `editions` с отрицательным
  `campaign_id` (`editions_virtual_id_seq`); реальные id у Nadeo всегда
  положительные, коллизий не будет.

`services/editions.js`'s `getEditions()` — единственное место, которое читает
все эти колонки и решает, что реально показать (эффективная кампания карты =
`COALESCE(display_campaign_id, campaign_id)`, эффективное имя = `COALESCE(
display_name, name)`, пустые и `hidden` эдишены отбрасываются) — используется
и `routes/editions.js`, и `routes/onboarding.js`, так что обе страницы всегда
видят один и тот же каталог.

## Главная страница (`client/src/views/HomeView.vue`, `server/services/homeStats.js`)

Дашборд вместо бывшей заглушки: метрики (карты / мапперы / дичфесты / голоса),
блок последнего дичфеста (обложка, тема, топ-3 карты, топ-маппер) и линейный
график Chart.js «карты по дичфестам». Один запрос страницы = один API-вызов
`GET /api/home`, без оркестрации на клиенте.

**Сервис `homeStats.js` собирает всё в один объект и жёстко следует правилам
остального приложения** — поэтому главная не может разойтись с каталогом:
- `canon()` оборачивает `author_account_id`/`account_id` везде (иначе
  привязанные аккаунты считаются дважды), как в `mapperRanking.js`.
- Эффективная кампания = `COALESCE(display_campaign_id, campaign_id)`, критерий
  «публичный эдишн с картами» и `ORDER BY` — копия `getEditions()`, так что
  «последний дичфест» и график строятся ровно по тем же admin-«папкам» и
  переназначениям, что видит страница Maps.
- Своих таблиц/миграций нет — всё на существующих `maps`/`editions`/`votes`/
  `account_links`. В `topMaps` отдаётся `thumbnail_url` — обложка топ-1 карты
  идёт фоном блока последнего дичфеста (parallax по курсору, затемнён через
  CSS `filter: brightness()` чтобы текст читался на любом превью).

**Таймер до следующего дичфеста** считается целиком на клиенте, не зависит от
`/api/home` (виден сразу, даже во время загрузки). `nextFestStart()` берёт
опорную дату `FEST_ANCHOR` и крутит её вперёд на `FEST_INTERVAL_MS` (14 дней),
пока не перепрыгнет `Date.now()` — поэтому обновляется автоматически, без
правки кода при каждом новом дичфесте. Время старта (`20:45`) и опорная дата
сейчас захардкожены; когда переедут в админку — `FEST_ANCHOR`/`interval` будут
читаться из БД, а `HomeView.vue` лишь подставит значения.

**Блок Activities (фан-активности)** — таб-панель между «последним дичфестом»
и графиком. Реестр активностей — `client/src/data/homeActivities.js` (по образцу
`signStudioFormats.js`): каждая запись = `{ kind, label, description,
ctaLabel, routeName, background }`, UI блока (табы/описание/CTA/фон)
генерируется из реестра через `v-for` — новая активность = запись в реестре
+ маршрут, без правок `HomeView.vue`. По умолчанию выбрана первая
(`DEFAULT_ACTIVITY_KIND`). `background` — картинка активности как тихий
полупрозрачный слой поверх стандартной `.panel`-карточки (блок нарочно
выглядит как соседние панели) с тем же лёгким параллаксом за курсором,
что и у latest-карточки (общий `useParallax()` → `--hero-x`/`--hero-y`,
класс `.parallax-hero`). Таб-стрип — полноценный ARIA Tabs (roving
tabindex, стрелки/Home/End, `aria-controls` на панель).
Фоны лежат в `public/res/activities/` (onboarding → `ditchfest.jpg`,
mappers → `scarymappers.jpg`, ditchfests → `cube.jpg`).
Тирлисты (мапперов/дичфестов) — реальные страницы `/tierlist/mappers` и
`/tierlist/ditchfests`: один `TierlistView.vue` на оба маршрута (различает
по `route.name`, без меты), заголовок/описание берёт из того же реестра.
Классическая TierMaker-доска S/A/B/C/D/idk + пул неранжированного внизу;
чипы — `components/TierlistChip.vue` (текстовые пилюли для мапперов,
карточки с обложкой для эдишенов; у эдишенов без обложки — заглушка
с номером эдишена в том же формате карточки; наведение на карточку
эдишена показывает тултип с названием и темой). Элементы — `GET /api/results/mappers`
(только реально имеющие карты, сортировка по имени) и `GET /api/editions`.
Перетаскивание — нативный HTML5 drag&drop (десктоп; тач не поддерживается —
страница заточена под скриншоты). **На сервер не пишется ничего**: раскладка
живёт в `localStorage` (свой ключ на тирлист; при загрузке выметаются id,
которых больше нет в каталоге, новое появляется в пуле), Reset —
двухшаговый (первый клик взводит кнопку на 3 сек), сбрасывает всё в пул.
Онбординг-таб ведёт на реальный `/onboarding`. Маршруты активностей — не
вкладки NavBar, `meta.navGroup` у них сознательно нет (как у `/onboarding`).

## Вкладка Players: внутриигровые рекорды (миграция `009_player_records.sql`)

Рекорды и медали игроков **на картах Ditchfest** — вкладка сознательно не про
маппинг и не про ачивки сайта. Источник — тот же публичный trackmania.io, что
и синк каталога: `GET /api/map/{uid}` — медальные времена (поля
`authorScore`/`goldScore`/`silverScore`/`bronzeScore`; **эндпоинт
сингулярный**, множественный `/api/maps/{uid}` отдаёт SPA-HTML) и
`GET /api/leaderboard/map/{uid}?offset&length` — топ финишеров (имена игроков
приходят прямо в ответе, `stripFormat()` их чистит). Данные:

- медальные времена — колонки на `maps` (`author_time_ms`…, по образцу
  tmx-стилей из 007: их пишет только свип рекордов, `upsertMap` не трогает);
- `map_records` — лучшее время на (карта, игрок) из **полного лидерборда**
  (свип ходит по страницам по 100 — на популярных картах 500+ финишеров,
  окно топ-N молча недосчитало бы медали именно на них; `MAX_RECORDS_PER_MAP
  = 1000` — страховочный кап от аномальных карт, не смысловой порог).
  При каждом обновлении строки карты **заменяются целиком** (delete+insert
  в одной транзакции) — вылетевший игрок не зависает со старым временем.
  `position` — ранг на момент фетча, `records_playercount` — всего финишеров;
- `player_names` — кеш ников (не accounts: только ник на момент финиша,
  никакой identity/авторизации).

Свип — `services/records.js` `sweepRecords`, крутится **своим cron'ом**
(`RECORDS_CRON = '*/5 * * * *'` в `server.js`, `RECORD_MAPS_PER_RUN = 8`),
не внутри синка каталога. Оба cron-джоба идут через одну очередь
`runExclusive()` — строго по очереди, потому что лимит trackmania.io (~2
req/s) у них общий; джоб, чей прошлый прогон ещё в очереди, скипается.
Порядок батча (`getRecordSweepBatch`): непроверенные карты → «горячие»
(карты 3 новейших реальных `campaign_id` — там почти все новые финиши),
протухшие старше часа → самые старые из остального каталога. Итог: рекорды
текущего дичфеста свежие в пределах ~часа, весь каталог прокручивается
примерно за 2 дня. Лидерборд обходится постранично несколько секунд, поэтому
игрок, улучшившийся посреди обхода, может прийти дважды — `refreshMapRecords`
дедупит по accountId (лучшее время), иначе `INSERT … ON CONFLICT DO UPDATE`
падает. Полный бэкфилл ~1900 карт — разово
`node db/backfillRecords.js [limit]` (≈ час при ~2 req/s, безопасно
прерывать/перезапускать, штампованные карты пропускаются). UI — контент-таб
**Medals** (первый из будущих: записи/стили/…), внутри — шапки колонок
WR/Author/Gold/Silver/Bronze сами являются сортировкой (дефолт Author; WR —
число карт, где у identity `position = 1`, т.е. ничьи разрешает сам Nadeo),
пассивная последняя колонка Finisher — просто число финишированных карт
(считаются все места, полный лидерборд).
Игроков ~18k, поэтому сортировка, поиск по нику и пагинация — на сервере:
`GET /api/results/players?sort=wr|author|…&q=&offset=&limit=` (по 200, кнопка «Show
more»). Агрегат — полный скан `map_records`, поэтому `playerStats.js`
кеширует готовую доску in-process на 60с (по списку на каждый sort-ключ) и
режет её в JS; `rank` — место в полной доске, в поиске игрок сохраняет его.

**Деплой-локдаун:** код может уехать на прод РАНЬШЕ миграции 009 (её применяет
человек вручную, возможно другой). `services/records.js`
`isRecordsSchemaReady()` (кеш: позитив навсегда, негатив 60с) гейтит всё, что
трогает схему рекордов: свип молча скипается (одна строка в лог),
`getPlayerRecords()` отдаёт `{pending: true}` (вкладка пишет «not live on
this server yet»), `backfillRecords` отказывается с понятной ошибкой. Сайт
без миграции работает целиком, кроме этой вкладки. Читалка — `services/playerStats.js`: медали считаются
**накопительно, как у Nadeo** (время ниже gold даёт очко и в gold, и в
silver, и в bronze; взял авторку — получили все четыре),
`canon()` склеивает линкованные аккаунты (сначала лучшее время на пару
identity×карта, потом счёт — финиш основы и альта на одной карте = один), знаменатель «проверено X из Y
карт» — только карты со штампом `records_updated_at`, чтобы во время
бэкфилла счётчик не врал. Профиль аккаунта (`/api/mapper`) показывает блок
«In-game records» из того же агрегата: `getPlayerStats(accountId)` в
`playerStats.js` берёт строку identity из кеша доски (ранг в author-сортировке
+ WR/author/finishes, gold/silver/bronze — заделом) и отдаёт `null` без
единого финиша и до миграции 009 — страница тогда прячет блок целиком; сбой
доски не валит профиль (try/catch в роуте). Заделы без дополнительных миграций: рейтинговые
формулы (карты разной «солидности») и срезы по стилям TMX — стиль уже лежит
на `maps.tmx_style`, срез делается join'ом на чтении.

## API для Openplanet-плагина (`routes/plugin.js`, `services/pluginCatalog.js`)

Внутриигровой браузер карт Ditchfest (аналог Better TOTD) живёт **отдельным
проектом** `~/Desktop/projects/trackmania/ditchfest-openplanet`, сайт отдаёт
ему два публичных эндпоинта:

- `GET /api/plugin/maps` — весь каталог плоским списком: `editions[]`
  (индекс = порядок `getEditions()`, 0 — новейший) и `maps[]` с `edition`
  (индекс), голосами, `finishers` (`records_playercount`), медальными
  временами, `medalCounts` (identity через `canon()`, накопительно, как
  вкладка Players), `wr` (`{name, timeMs}` — место 1 + ник из
  `player_names`), `recordsStored`/`slowestStoredMs` (сырые места в
  `map_records` и самое медленное из них: при `finishers > recordsStored`
  лидерборд обрезан капом 1000, счётчик медали с порогом медленнее
  `slowestStoredMs` — нижняя граница, плагин рисует «N+»). Строится поверх `getEditions()`, поэтому папки/скрытие/
  переименования те же, что на Maps. Кеш in-process 5 мин. До миграции 009
  рекордные поля `null`, `recordsReady: false`.
- `GET /api/plugin/records/:accountId` — `{records: {uid: [timeMs, position]}}`
  из `map_records` по **сырому** аккаунту (без `canon()`: это «мой PB в
  игре», игра про альтов не знает). Кривой id → 400, до 009 →
  `{records: {}, pending: true}`.

Зачем через сайт: ToS Openplanet не пускает плагины, которые тянут полные
лидерборды у Nadeo, и сам советует кешировать их на своём сервере. Свип
рекордов это уже делает. Контракт полей не ломать без правки плагина.

## Sign Studio (`client/src/views/StudioView.vue`, `client/src/components/SignStudio.vue`, `client/src/utils/gradientRenderer.js`, `client/src/data/signStudioGradients.js`, `client/src/data/signStudioFormats.js`)

Клиентский «конструктор фонов» для знаков Trackmania — отдельный маршрут
**`/studio`** (`StudioView.vue` монтирует `SignStudio.vue`; в NavBar
подсвечивается вкладка **Signs** через `meta.navGroup: 'signs'`, как
`/map/:uid` под `maps`). Раньше студия была фейковым фильтром `studio` внутри
`/signs` — вынесена, чтобы развязать UI галереи и конструктора. Точка входа
из галереи — CTA-кнопка «Studio →» в ряду фильтров `SignsView.vue`.

Юзер выбирает формат (aspect ratio), стиль градиента и цвета, превью
рисуется на `<canvas>` в браузере, кнопка **Download** выгружает JPEG через
`canvas.toBlob`. Свой бэкенд не участвует (галерейные оверлеи проксируются
через публичный wsrv.nl — см. ниже, единственная внешняя зависимость ради
CORS); для использования в Trackmania картинку нужно захостить внешне
(например, на dashmap.live).

**Форматы** — реестр `FORMATS` в `signStudioFormats.js`. Каждый формат —
канон Nadeo `<ширина>x<высота>` (1×1, 2×1, 4×1, 6×1) с пиксельными
размерами (все с высотой 512: 512², 1024×512, 2048×512, 3072×512). Дефолт —
`4x1` (родной размер маски/базы). UI сегмент-контрола генерируется из реестра
через `v-for` (как и селектор стилей) — добавить формат = новая запись,
без правок рендера/UI. Канвас и превью принимают размер/`aspect-ratio`
выбранного формата; смена формата перерисовывает холст, **цвета не
сбрасываются** (палитра не зависит от формы холста). Канон Nadeo — `4x1`
(ширина×высота); существующие лейблы галереи `1x4`/`1x6` в `SignsView.vue`
им рассинхронены и оставлены как есть (отдельная задача).

**Стек рендера** (снизу вверх): тело градиента → дизер против бандинга →
dots-tile (сетка, опционально) → base overlay (рамки/логотипы, опционально)
→ **пользовательский оверлей** (опционально, самый верхний слой). Все три
нижних слоя включаются/выключаются чекбоксами (в UI: **Background** /
Dots / **Ditchfest Frame**; в коде — showGradient/showDots/showBase), по
умолчанию все включены. **Gradient off** — холст реально прозрачный: каждый рендер начинается с
`clearRect` (раньше тело градиента неявно закрывало весь холст, и без него
висели пиксели прошлого кадра), дизер тоже пропускается, превью показывает
шахматку. Экспорт — **две кнопки всегда**: Download JPEG и Download PNG
(`downloadJpeg`/`downloadPng`); PNG хранит альфу, JPEG меньше весит, но
прозрачные пиксели запекаются в чёрный. Цветовые пикеры при выключенном
градиенте гасятся (`zones.disabled`).

**Пользовательский оверлей** (`compositeUserOverlay` в `gradientRenderer.js`,
блок «Overlay» в UI) — любой PNG из галереи `/signs` категорий Overlays /
Memes / Mappers (реэкспорт `OVERLAY_CATEGORIES` в `signs.js`). **Один за
раз:** выбор нового заменяет старый, есть снятие. Сосуществует с Dots и Base
(те — отдельные независимые toggle'ы). Масштабируется contain-fit'ом
(`scale = min(W/nW, H/nH) × zoom`) — весь оверлей виден целиком, центрирован,
aspect сохранён железно на любом формате/масштабе. Для ассетов 2048×512 это
даёт одинаковый абсолютный размер на всех форматах (все холсты 512 высоты):
на 1×1/2×1 режутся бока, 4×1 — точное попадание, 6×1 — по центру с полями
градиента. Слайдер зума (10–200%; 100% = contain, больше — растёт с обрезкой
краёв). Размеры берутся из натуральных
`naturalWidth/Height` уже загруженного image. Изображение передаётся в рендер
напрямую через `paint()` → `options.userOverlay` каждый кадр (модульных
сеттеров нет — `setUserOverlay`/`getUserOverlay` были мёртвым кодом и убраны).

**CORS-прокси для оверлеев** (`loadOverlayImage` в `SignStudio.vue`) —
ассеты галереи лежат на dashmap.live, который **не отдаёт
`Access-Control-Allow-Origin`** (и шлёт `Content-Type: text/plain` вместо
`image/png`). Загрузка напрямую + `drawImage` делает canvas **tainted**, что
ломает `getImageData` (дизер, композит маски `>`) и `toBlob` (Download JPEG).
Поэтому оверлеи грузятся через публичный image-proxy `https://wsrv.nl/?url=…`
с `crossOrigin='anonymous'`: wsrv отдаёт те же байты с
`Access-Control-Allow-Origin: *` и корректным `Content-Type`, canvas остаётся
clean/exportable. Same-origin ассеты (маска/dots/base) грузятся обычным
`loadImage` без прокси. UI оверлея: сворачиваемый пикер (таб-стрип категорий
+ grid превьюшек с `loading="lazy"`, активный подсвечен accent-рамкой) + чип
активного (превью + имя + ✕) + слайдер. При ошибке загрузки оверлей снимается.

**Реестр стилей** — `GRADIENTS` в `signStudioGradients.js`. Каждый стиль
описан как `{ kind, label, description, groups: [{ legend, stops: [{ key,
label, default }] }] }`. UI (селектор стиля и color-picker'ы) генерируется
из реестра через `v-for`, поэтому селектор появляется автоматически, как
только в `GRADIENTS` больше одного пункта; при переключении стиля цвета
сбрасываются на дефолты выбранного.

**Диспетч рендера** — `renderGradient(canvas, options)` в
`gradientRenderer.js` читает `options.format` (`{width,height}`), `options.kind`
и `options.colors` (map по ключам стопов), выставляет `canvas.width/height`
под формат и вызывает `renderXxxGradient(ctx, W, H, colors)` для нужного
стиля. Добавление нового стиля = (1) запись в `GRADIENTS` и (2) ветка `case`
+ функция `renderXxxGradient` в рендерере — **без правок в `SignStudio.vue`**.
Сейчас два стиля: `arrow` (стрелка-трафарет по маске `bckgrnask.png`, две
зоны × по два цвета) и `linear` (простой 3-стоповый left→right).

**Стиль `arrow`** — stencil-композит: бинарная маска `bckgrnask.png`
(native 2048×512, white vs near-black, форма `>`) делит canvas на две
половины. Каждая зона получает свой left→right 2-стоповый градиент,
рассчитанный на своей половине canvas (не на весь canvas) — иначе юзер
видел бы только половину каждого градиента. Композит идёт попиксельно через
`ImageData`: для каждого пикселя — интерполяция между цветом правой зоны
(маска white) и левой (маска black), граница 110–150 smoothstep против
бритвенного края. **Маска и base overlay — native size по центру:** оба
ассета автораны под 2048×512 и рисуются в свой реальный размер,
отцентрированные по горизонтали на холсте, **без растяжения**. Высота холста
всегда 512 = native, поэтому по вертикали они всегда совпадают; по
горизонтали — на широких форматах (6×1, 3072×512) маска сидит в центре, по
бокам чистый градиент правой зоны; на узких (1×1, 2×1) видна центральная
часть маски (кроп). Так форма `>` и логотип сохраняют геометрию на любом
формате. Маска растеризуется один раз в native-размер (`getMaskData()`, кеш
в module-scope); пиксели вне её central footprint заливаются градиентом
правой зоны как фон.

**Ассеты** лежат в `client/public/Signs/Studio/` и грузятся по фиксированным
путям (см. `getAssetUrls()`): `bckgrnask.png` (маска), `dots-tile.png`
(сетка), `ditchfest_base.png` (оверлей). Рендерер деградирует мягко: если
чего-то нет — просто не рисует этот слой, студия не падает. При замене
ассета менять код не нужно. Маска и base автораны под 4×1 (native 2048×512);
для остальных форматов размещаются native-size-центр (см. выше).

**Производительность**: композит `arrow` ходит попиксельно по всему холсту
(1.05М пикселей для 4×1, 1.57М для 6×1), поэтому `paint()` дебаунсится
(60мс) — частые движения color-picker'а не съедают кадр. Канвас в пикселях =
экспорт 1:1, CSS `aspect-ratio` (инлайн из активного формата) масштабирует
превью под ширину контейнера.

## Аналитика (Umami, self-hosted)

Свой Umami — контейнер `umami` в том же compose-проекте на VPS (своя
`umami_db` в общем `tm-postgres`, `127.0.0.1:3006`). Первичная настройка —
`scripts/umami-setup.sh` (идемпотентный: БД+роль, `.env`, контейнер, nginx);
CI `docker-compose.yml` на VPS **не синкает**, при правке — `scp` руками.

- Трекер отдаётся **same-origin**: nginx на сайтовых доменах проксирует в
  Umami **ровно два адреса** — `/stats/s.js` (скрипт, переименован через
  `TRACKER_SCRIPT_NAME` мимо адблок-списков) и `/stats/api/send` (сбор).
  Не открывать весь `/stats/` — так наружу вылезет сам Umami с логином.
  Работает на всех доменах-зеркалах без CORS. Дашборд — отдельный блок
  `stats.esvalirion.tech`, пароль admin — `/root/umami-admin.txt` на VPS.
- Тег вставляет сервер (`services/analytics.js`) в `index.html` при старте,
  **только если задан `UMAMI_WEBSITE_ID`** — в клиентский билд ничего не
  зашито, dev не репортит.
- Просмотры страниц — без кода (трекер ловит `history.pushState` vue-router).
  Кастомные события — `track(name, data)` из `client/src/utils/analytics.js`
  (no-op без трекера). **Имя события не переименовывать** — в дашборде
  история разъедется на два. Сейчас: `login`, `vote` (`value` on/off,
  `source` list/map/onboarding), `onboarding-complete`, `map-download`,
  `copy-tmx-id`, `copy-map-uid`, `sign-copy`, `studio-download` (`type`/`format`/`style`),
  `activity-cta` (`kind`), `players-show-more`.
- IP/страну Umami берёт из `CF-Connecting-IP`/`CF-IPCountry` (Cloudflare),
  nginx пробрасывает их как есть.

## Известные грабли

- **`app.set('trust proxy', 1)` в `app.js` обязателен.** Без него
  `req.protocol` всегда `'http'` за nginx, и `redirectUri()` в
  `routes/auth.js` соберёт `http://` вместо `https://` — TM OAuth отклонит
  как redirect_uri mismatch.
- **Cloudflare в режиме Flexible** (проверено на проде): коннект
  Cloudflare→origin идёт по HTTP, значит nginx-`$scheme` для этого
  соединения — всегда `http`, даже если реальный посетитель зашёл по
  `https`. `proxy_set_header X-Forwarded-Proto` должен быть захардкожен в
  `https`, а не `$scheme` — иначе та же ошибка redirect_uri, что и выше.
- **Не форсить редирект HTTP→HTTPS в nginx** (`certbot --redirect` это
  делает по умолчанию) при Cloudflare Flexible — получится редирект-луп
  через Cloudflare. Один server-блок на оба порта, без forced redirect —
  см. рабочий конфиг у COTD на том же VPS.
- Нет таблицы `accounts` — намеренно, как в оригинале. Имена резолвятся
  живьём через `services/names.js` (тот же TM OAuth client credentials, что
  и логин) и денормализуются на `maps.author_name`/`admins.display_name`.
- Ачивки/линковка написаны под Postgres, но структурно 1:1 с D1-оригиналом
  — если когда-нибудь появится доступ к реальным данным `tm-votes`, миграция
  голосов возможна через публичное API (`/api/editions` +
  `/api/map-voters?mapUid=`), не обязательно через экспорт D1.
- `routes/map.js` дёргает trackmania.io и trackmania.exchange напрямую (не
  через `services/sync.js`), на каждый запрос страницы карты — оба вызова
  обёрнуты в `try/catch` и best-effort: сбой одного не валит страницу, просто
  `leaderboard: []` / `tmxUrl: null`.
- **Пост-логин редирект в проде берётся из самого запроса, не из
  `TM_FRONTEND_URL`.** `routes/auth.js`'s `frontendBase()` проверяет
  `req.app.locals.servesClient` (true в проде, где `server/public` реально
  раздаётся) — если true, редиректит на `req.protocol`/`req.get('host')`, а
  не на статичный `TM_FRONTEND_URL`. Без этого залогинившийся с ditchfest.su
  после OAuth улетал бы на df.esvalirion.tech (или наоборот, смотря что
  прописано в `.env`) — так уже было один раз, когда мирроринг только
  добавили. В dev (raw `TM_FRONTEND_URL=http://localhost:5173`,
  `servesClient` = false) поведение не изменилось.
- **Опорная дата таймера (`FEST_ANCHOR` в `HomeView.vue`) обязана быть
  правильной пятницей и правильным годом.** Дичфесты идут раз в 2 недели по
  пятницам 20:45 МСК (UTC+3, без DST). Ловушка, в которую уже попали раз:
  сверять день недели «07.08 — пятница?» по другому году (в 2025 это четверг,
  в 2026 — пятница), а ещё проще перепутать 07/08 августа (08.08.2026 —
  суббота). Ошибся на день → таймер бьёт в четверг/субботу вместо пятницы, а
  расхождение заметно не сразу. Правка: выставить `FEST_ANCHOR` на реальную
  прошедшую пятницу дичфеста и проверить `node -e`-one-liner'ом, что
  `nextFestStart()` падает на пятницу. Алгоритм (`+14 дней до будущего
  момента`) правок не требует — он сам обновляется с каждым новым дичфестом.

## Как проверять изменения

- `cd server && npm run dev` (:3000) + `cd client && npm run dev` (:5173) —
  или одной командой из корня: `./scripts/dev.sh` (поднимает оба, `Ctrl+C`
  гасит оба).
- `server/db/seed.js` — фикстуры для локального теста без реального
  trackmania.io/Postgres прод-данных.
- Перед пушем: `node --check` на изменённые файлы сервера (нет TS/линтера),
  `npm run build` в `client/` должен проходить чисто.
- Новые SQL-миграции — идемпотентные файлы `server/db/00N_*.sql` (как
  `002_schema.sql`), применяются вручную через `psql` (нет раннера
  миграций) — и локально, и на проде (`docker exec` в контейнер
  `tm-postgres` на VPS).
