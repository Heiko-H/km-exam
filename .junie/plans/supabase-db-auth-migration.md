---
sessionId: session-261126-203906-ubvz
---

# Requirements

### Overview & Goals
Die PWA (Vite/React, GitHub Pages) speichert künftig alle Daten in **Supabase** (PostgreSQL, Region Frankfurt) und nutzt **Supabase Auth** für den Login jedes einzelnen Prüfers. Das gemeinsame `APP_PASSWORD` und die Verschlüsselung der Daten beim Build fallen weg. Alle Prüfer sehen dieselben Prüfungscontainer und Bewertungen. Offline in der Halle arbeitet die App mit einem lokalen Cache weiter und synchronisiert, sobald wieder Netz da ist.

### Scope
**In Scope**
- Supabase-CLI-Projekt im Repo (`supabase/`) mit Migrationen für Schema, Hilfsfunktionen und RLS-Policies.
- Seed mit allen Stammdaten aus `data/*.json` (Techniken, Übersetzungen, Tags, Prüfer). Das Seed wird aus dem bestehenden Generator erzeugt und kann beliebig oft ausgeführt werden.
- Login, „Passwort vergessen“, „Neues Passwort setzen“ und Passwortänderung im Profil über Supabase Auth.
- ~~Nur Admins (`examiners.is_admin`) dürfen Techniken und Tags schreiben.~~ Ersetzt durch feingranulare Berechtigungen und Rollen (siehe „Berechtigungen und Benutzerverwaltung“, Steps 7–10).
- Prüfungscontainer bearbeiten: Ersteller und verknüpfte Prüfer. Löschen: nur der Ersteller. Bewertungen schreibt jeder Prüfer nur für sich selbst.
- Offline-Cache und Warteschlange für Änderungen, Sync mit Last-Write-Wins nach `modification_date`.
- Migration der bestehenden lokalen Daten: JSON-Export in der alten App, danach Import-Skript nach Supabase.
- Skript, das alle Prüfer einlädt, sowie GitHub-Workflows für DB-Migrationen und einen Keep-Alive gegen die Pausierung.
- **Ein Konsolenbefehl `pnpm db:setup`**, der nach dem Ausfüllen von `.env` alles einrichtet: Werte prüfen, Auth-Einstellungen und SMTP setzen, Projekt verknüpfen, Migrationen und Seed einspielen, Typen erzeugen, Prüfer einladen und Admins setzen. Der Befehl kann beliebig oft ausgeführt werden. Schlägt ein Schritt fehl (z. B. wegen eines falschen Werts in `.env`), bricht er mit einer klaren Meldung ab. Nach der Korrektur wiederholt er den fehlgeschlagenen und alle betroffenen Schritte.
- README mit einer Einrichtungsanleitung.

**Out of Scope**
- Selbstregistrierung (nur per Einladung).
- Echtzeit-Updates (Realtime-Subscriptions).
- Eigene Domain.
- Die Bereiche „News“ und „Events“ selbst (nur ihre Berechtigungen werden angelegt, der Ausbau erfolgt separat).

### User Stories
- Als Prüfer melde ich mich mit meiner E-Mail und meinem eigenen Passwort an.
- Als Prüfer setze ich mein Passwort über einen Link per E-Mail zurück.
- Als Prüfer sehe ich die Container, die ich erstellt habe oder mit denen ich verknüpft bin, auf allen Geräten.
- Als Prüfer bewerte ich auch ohne Netz. Die Daten werden später automatisch hochgeladen.
- Als User mit `write_techniques` pflege ich Techniken und Tags. Andere mit `read_techniques` sehen diese nur.
- Als User mit `edit_users` lade ich User in der App ein, bearbeite Profile, Rechte, Rollen und Passwörter und lösche User. Admins kann ich dabei nur lesen.
- Als Admin habe ich immer alle Rechte und bin der Einzige, der andere Admins bearbeiten und `is_admin` vergeben darf.
- Als Betreiber übernehme ich einmalig die bisher lokal gespeicherten Container.
- Als Betreiber trage ich meine Zugangsdaten in `.env` ein und richte mit einem Befehl alles ein. Habe ich mich vertippt, korrigiere ich `.env` und starte denselben Befehl einfach noch einmal.

### Functional Requirements
- **Login:** E-Mail und Passwort über `signInWithPassword`. Bei falschen Angaben erscheint eine verständliche Fehlermeldung, die Rate-Limits übernimmt Supabase. Die Sitzung endet wie bisher um 0 Uhr, dann wird `signOut` aufgerufen.
- **Passwort vergessen:** Ein Link auf der Login-Seite öffnet ein E-Mail-Feld und ruft `resetPasswordForEmail(email, { redirectTo })` auf. Die Bestätigung ist immer gleich, egal ob die E-Mail existiert.
- **Neues Passwort:** Beim Ereignis `PASSWORD_RECOVERY` (oder nach dem Einladungslink) erscheint ein Formular mit Passwort und Wiederholung (mindestens 12 Zeichen), danach wird `updateUser({ password })` aufgerufen.
- **Profil:** Die Passwortfelder speichern jetzt wirklich (`updateUser`). Die E-Mail-Änderung läuft über `updateUser({ email })` mit Bestätigung per Mail.
- **Techniken/Tags:** Für Nicht-Admins sind Bearbeiten und Anlegen in `TechniqueManager` ausgeblendet.
- **Offline:** Alle Lese- und Schreibvorgänge laufen über den lokalen Cache. Ein Hinweis zeigt „offline / n Änderungen ausstehend“. Der Sync startet bei `online`, Fokus und nach jeder Änderung.
- Alle neuen Texte gibt es in DE, EN, FR, IT und ES (`src/i18n/messages.ts`).
- Neue Seiten verwenden `app-container`. Druckansichten bleiben unverändert (keine Hintergründe oder Schatten).

### Non-Functional Requirements
- Kosten: 0 € (Supabase Free, Resend Free, GitHub Pages).
- Im Frontend landet nur der **Publishable/Anon Key**. Secret- bzw. Service-Role-Key, DB-Passwort und Access Token kommen nie ins Bundle.
- DSGVO: Region Frankfurt, AVV mit Supabase und Resend abschließen. Der lokale Cache wird beim Logout gelöscht.

# Berechtigungen und Benutzerverwaltung (Änderung nach Rückmeldung des Users)

### Entscheidungen des Users
1. Alle User werden in der App gepflegt (Einladen, Bearbeiten, Passwort setzen, Löschen). Supabase Auth bleibt die einzige Quelle der Konten.
2. Standardrechte neuer User: alle `read_*` (`read_techniques`, `read_news`, `read_events`).
3. `edit_users` darf alle Rechte und Rollen vergeben, außer `is_admin`.
4. Der letzte Admin kann `is_admin` nicht verlieren und nicht gelöscht werden (in der Datenbank erzwungen).
5. Rollen als Bündel von Rechten werden benötigt.
6. `write_*` schließt `read_*` ein, `create_exams` schließt `participate_exams` ein, `is_admin` schließt alles ein.
7. `create_exams` sieht **alle** Container (Filter „meine“ in der UI). `participate_exams` sieht nur verknüpfte bzw. selbst erstellte.
8. Jeder darf Name, Kürzel, Land und Details seines eigenen Profils ändern.
9. News/Events: nur die Rechte werden angelegt.
10. `examiners` wird zu `profiles` umbenannt (offizielles Supabase-Muster).

### Datenmodell
```sql
profiles(id uuid primary key references auth.users on delete cascade, name, email, shortcode unique, country, details, modification_date)
permissions(code text primary key, sort integer)                 -- Katalog per Seed, Texte per i18n
roles(id uuid primary key, name text unique, description text, is_default boolean, modification_date)
role_permissions(role_id → roles on delete cascade, permission → permissions, primary key(role_id, permission))
user_roles(user_id → profiles on delete cascade, role_id → roles on delete cascade, primary key(user_id, role_id))
user_permissions(user_id → profiles on delete cascade, permission → permissions, primary key(user_id, permission))
```
- Rechte-Katalog: `is_admin`, `read_techniques`, `write_techniques`, `participate_exams`, `create_exams`, `read_news`, `write_news`, `read_events`, `write_events`, `edit_users`.
- Effektive Rechte = direkte Rechte ∪ Rechte der Rollen, danach Implikationen (Entscheidung 6). Funktion `effective_permissions(uid)` und `has_permission(code)` (`security definer`, `stable`).
- `is_admin` darf nur direkt vergeben werden, nicht über Rollen (Constraint/Trigger), damit „Admin“ immer sichtbar und geschützt bleibt.
- Seed: Rechte-Katalog und Rolle „Leser“ (`is_default = true`, alle `read_*`). Der Auth-Trigger legt das Profil an und weist alle Default-Rollen zu.
- Container-Verweise (`created_by`, `examiner_id`, …) zeigen auf `profiles(id)`. Wird ein User gelöscht, bleiben Container/Bewertungen erhalten (`on delete set null` bzw. bisheriges Verhalten), Details klärt die Migration.

### Schutzregeln (Trigger + RLS, nicht nur UI)
- Profile: lesen alle angemeldeten; ändern der eigenen Zeile oder mit `edit_users`; Zeilen von Admins ändert nur ein Admin.
- `user_permissions`/`user_roles`: schreiben nur mit `edit_users`; `is_admin` vergeben/entziehen nur Admins; Rechte/Rollen eines Admins ändert nur ein Admin; der letzte Admin verliert `is_admin` nicht.
- `roles`/`role_permissions`: schreiben mit `edit_users`; Rolle mit `is_admin` ist verboten.
- Techniken/Tags: lesen `read_techniques`, schreiben `write_techniques`.
- Container: lesen `create_exams` (alle) oder `participate_exams` + verknüpft/erstellt; anlegen `create_exams`; bearbeiten Ersteller + verknüpfte (mit `participate_exams`); löschen nur Ersteller. Bewertungen: `participate_exams` und nur die eigene.

### Edge Function `admin-users` (Supabase, kostenlos)
- Läuft mit dem Secret Key serverseitig, prüft den Aufrufer per JWT über `effective_permissions` und erzwingt die Admin-Regel.
- Aktionen: `invite` (`inviteUserByEmail` mit `redirectTo` = `APP_SITE_URL`), `setPassword`, `setEmail`, `delete` (letzter Admin geschützt).
- Einladungen gehen nur an die Adresse, die ein berechtigter User in der App eingibt. Setup und Skripte versenden weiterhin **keine** E-Mails.
- Deployment über neuen Setup-Schritt `functions` (`supabase functions deploy admin-users`).

### Frontend
- Neue Seiten „Benutzer“ (Liste, Einladen, Bearbeiten von Profil/Rechten/Rollen, Passwort setzen, Löschen) und „Rollen“, sichtbar mit `edit_users`; Admin-Zeilen für Nicht-Admins nur lesbar. `app-container`, i18n in 5 Sprachen.
- Navigation und Aktionen nach effektiven Rechten (`usePermissions`); `TechniqueManager` nach `read/write_techniques`, Prüfungen nach `participate_exams`/`create_exams`, Filter „Meine Container“.
- `Examiner`-Typ → `Profile` mit `permissions: string[]`; Cache/Sync: `saveExaminer` → `saveProfile`.
- `ADMIN_EMAILS` dient nur noch zum Bootstrap: Setup-Schritt `admins` vergibt `is_admin`, entzieht es aber niemandem mehr.

# Supabase-Einrichtung

### 1. Projekt anlegen
1. Im Dashboard **New project**: Name `km-exam`, Region **Central EU (Frankfurt)**, ein starkes **Database Password** erzeugen und im Passwortmanager speichern. Es wird später als `SUPABASE_DB_PASSWORD` gebraucht.
2. Die **Project Reference** (`https://<ref>.supabase.co`) notieren.

### 2. API-Schlüssel
**Project Settings → API Keys**:
- **Project URL** wird zu `VITE_SUPABASE_URL`.
- **Publishable key** (`sb_publishable_…`, alternativ der Legacy-`anon`-Key) wird zu `VITE_SUPABASE_PUBLISHABLE_KEY`. Dieser Schlüssel darf öffentlich sein, weil RLS die Daten schützt.
- **Secret key** (`sb_secret_…`, alternativ Legacy-`service_role`) wird zu `SUPABASE_SECRET_KEY`. Er gehört **nur** in `.env` für die Skripte, niemals ins Frontend oder in Pages.

### 3. Authentication
> Die folgenden Einstellungen in den Abschnitten 3 und 4 setzt `pnpm db:setup` (Schritt `auth-config`) automatisch über die Supabase Management API. Voraussetzung ist ein `SUPABASE_ACCESS_TOKEN` in `.env`. Von Hand bleiben nur die E-Mail-Vorlagen und die Domain-Verifizierung bei Resend. Die Liste dient zur Kontrolle im Dashboard.
- **Authentication → Sign In / Providers → Email:** aktiviert lassen, *Confirm email* an, *Secure password change* an, minimale Passwortlänge 12.
- **Authentication → Sign In / Providers → User Signups:** *Allow new users to sign up* **ausschalten**. Neue Nutzer kommen nur per Einladung.
- **Authentication → URL Configuration:**
  - Site URL: `https://<github-user>.github.io/km-exam/`
  - Redirect URLs: `https://<github-user>.github.io/km-exam/**` und `http://localhost:5173/km-exam/**`
- **Authentication → Emails → Templates:** Die Vorlagen *Invite user* und *Reset password* auf Deutsch anpassen. Der Platzhalter `{{ .ConfirmationURL }}` muss erhalten bleiben.

### 4. SMTP (Resend, kostenlos)
1. Account bei resend.com anlegen, wenn möglich eine Domain verifizieren (DNS-Einträge setzen) und einen **API Key** erzeugen.
2. Supabase: **Authentication → Emails → SMTP Settings → Enable custom SMTP**
   - Host `smtp.resend.com`, Port `465`, Username `resend`, Password = Resend-API-Key
   - Sender: `pruefung@<deine-domain>`, Name „IKMI Prüfung“
3. **Authentication → Rate Limits:** E-Mails pro Stunde z. B. auf 30 setzen.

### 5. Alles einrichten (nach Umsetzung, Konsole)
```powershell
Copy-Item .env.example .env      # danach .env ausfüllen (siehe Tab „Zugangsdaten“)
pnpm install
pnpm db:setup                    # führt alle Schritte aus, beliebig oft wiederholbar
```
Schritte von `pnpm db:setup`, in dieser Reihenfolge:
1. `env-check`: Prüft die Formate der Werte (URL, Ref, Key-Präfixe, E-Mails) und ob URL und Ref zusammenpassen. Danach folgen Live-Tests: Publishable Key gegen `/auth/v1/settings`, Secret Key gegen `auth.admin.listUsers`, Access Token gegen die Management API.
2. `auth-config`: Site URL, Redirect URLs, Signup aus, Passwortlänge 12, *Secure password change*, SMTP (Resend) und Mail-Rate-Limit.
3. `link`: `supabase link --project-ref … --password …`. Hier wird das DB-Passwort geprüft.
4. `seed`: erzeugt `supabase/seed.sql` aus `data/*.json`.
5. `push`: `supabase db push --include-seed`. Bereits angewendete Migrationen überspringt die CLI, das Seed ist ein idempotenter Upsert.
6. `types`: `supabase gen types` → `src/lib/db/database.types.ts`.
7. `admins`: setzt `is_admin` für `ADMIN_EMAILS` und entfernt es bei allen anderen. (Der frühere Schritt `invite` ist entfallen: Das Setup legt keine User an und verschickt keine E-Mails. User werden ausschließlich in Supabase Auth verwaltet.)

Nützliche Optionen:
- `pnpm db:setup --only admins` (bzw. `pnpm db:admins`) führt einen einzelnen Schritt aus.
- `pnpm db:setup --from push` beginnt ab einem bestimmten Schritt.
- `pnpm db:setup --force` führt alle Schritte erneut aus.
- `pnpm db:setup --dry-run` zeigt nur, was passieren würde.

Die Einzelbefehle (`db:link`, `db:push`, `db:seed:generate`, `db:types`, `db:admins`, `db:import-legacy`) gibt es weiterhin.

### 6. Altdaten übernehmen
1. **Vor** der Umstellung in der alten App unter **Profil → „Lokale Daten exportieren“** auf jedem Gerät eine JSON-Datei herunterladen.
2. `pnpm db:import-legacy .\export-geraet1.json` (mehrere Dateien möglich, pro `id` gewinnt das neuere `modification_date`).

### 7. Sonstiges
- **Organization → Legal Documents:** AVV (DPA) anfordern bzw. abschließen. Bei Resend genauso.
- **Account → Access Tokens:** Ein Token für GitHub Actions erzeugen (`SUPABASE_ACCESS_TOKEN`).
- Gegen die Pausierung nach 7 Tagen Inaktivität sorgt der Workflow `keepalive.yml` für einen wöchentlichen Aufruf.

# Zugangsdaten

### Übersicht: Was wird wo hinterlegt?

| Wert | Woher | `.env` (lokal, per `.gitignore` ausgeschlossen) | GitHub → Settings → Secrets and variables → Actions | Supabase-Dashboard |
|---|---|---|---|---|
| `VITE_SUPABASE_URL` | Project Settings → API Keys | ✔ | **Variable** | – |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Project Settings → API Keys | ✔ | **Variable** (öffentlich unkritisch) | – |
| `SUPABASE_SECRET_KEY` | Project Settings → API Keys | ✔ (`invite`, `admins`, `import-legacy`) | ✘ nicht nötig | – |
| `SUPABASE_DB_PASSWORD` | beim Projekt-Anlegen | ✔ (für `db:link`/`db:push`) | **Secret** | – |
| `SUPABASE_PROJECT_REF` | URL `<ref>.supabase.co` | ✔ | **Variable** | – |
| `SUPABASE_ACCESS_TOKEN` | Account → Access Tokens | ✔ (CLI ohne Browser-Login, `auth-config`) | **Secret** | – |
| `APP_SITE_URL` | `https://<user>.github.io/km-exam/` | ✔ (Site URL, Einladungs-Links) | – | wird per Setup gesetzt |
| `ADMIN_EMAILS` | deine Wahl, kommagetrennt | ✔ | – | – |
| `RESEND_API_KEY` | resend.com → API Keys | ✔ optional (ohne Wert wird SMTP übersprungen) | ✘ | wird per Setup als SMTP-Passwort gesetzt |
| `SMTP_SENDER_EMAIL`, `SMTP_SENDER_NAME` | verifizierte Resend-Domain | ✔ optional | – | wird per Setup gesetzt |
| `APP_PASSWORD` | alt | **entfernen** | **Secret löschen** (nach dem Legacy-Export) | – |

### `.env.example` (neu)
```dotenv

# Frontend (landet im Bundle – nur öffentliche Werte!)

VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxx

# Nur lokale Skripte – NIE committen, NIE mit VITE_-Präfix

SUPABASE_PROJECT_REF=<ref>
SUPABASE_DB_PASSWORD=
SUPABASE_SECRET_KEY=sb_secret_xxx
SUPABASE_ACCESS_TOKEN=sbp_xxx
APP_SITE_URL=https://<github-user>.github.io/km-exam/
ADMIN_EMAILS=heiko@gmail.com

# Optional: SMTP über Resend

RESEND_API_KEY=re_xxx
SMTP_SENDER_EMAIL=pruefung@<deine-domain>
SMTP_SENDER_NAME=IKMI Prüfung
```
Die bestehende `.gitignore` schließt `/.env` und `/.env.*` bereits aus, `.env.example` ist erlaubt. Vite liest `.env` automatisch, die Node-Skripte über `dotenv`. Werte mit `VITE_`-Präfix gibt Vite an den Client weiter, deshalb tragen geheime Werte dieses Präfix **nie**. `http://localhost:5173/km-exam/**` wird vom Setup automatisch zu den Redirect URLs hinzugefügt.

# Technical Design

### Current Implementation
- `src/App.tsx` entschlüsselt `virtual:encrypted-data` (`build/encrypt-plugin.ts`, `src/lib/crypto.ts`) mit `APP_PASSWORD` und führt das Ergebnis per `mergeByModificationDate` (`src/lib/dataStore.ts`) mit dem verschlüsselten `localStorage` (`src/lib/secureStorage.ts`, Keys `km-exam:v2:local-data`, `km-exam:v2:events`) zusammen.
- `ExamEvent` (`src/lib/types.ts`) ist verschachtelt: `exams[]`, `candidates[]` (mit `examinerIds[]`, `levels[]`) und `results[examId][candidateId][examinerId]`.
- `build/generate-sql-migration.mjs` erzeugt SQLite-SQL in `migrations/001_initial.sql`.
- `Login.tsx` nutzt `onUnlock(email, password)` und die Sperre aus `lockout.ts`. `Profile.tsx` hat Passwortfelder, die nichts speichern.
- `deploy.yml` übergibt `APP_PASSWORD` an `pnpm build`.

### Key Decisions
1. **Normalisierte Tabellen** (Entscheidung des Users). Das bestehende Schema wird nach PostgreSQL übertragen: `uuid`, `boolean`, `date`, `time`, `timestamptz`. Ergänzt werden `candidate_examiners`, `exams.random_config jsonb`, `modification_date` auf `candidates`/`evaluations`/`task_evaluations`, `examiners.user_id`/`is_admin`. `password_hash` entfällt.
2. **Schreiben über zwei RPC-Funktionen** (`security invoker`, damit RLS greift):
   - `save_exam_event(payload jsonb)` speichert Kopf, Prüfer, Prüfungen, Techniken und Prüflinge des Containers in einer Transaktion, aber **ohne** Bewertungen.
   - `save_evaluation(payload jsonb)` speichert nur die Bewertung des angemeldeten Prüfers.
   - So überschreiben sich parallel bewertende Prüfer nicht gegenseitig. Beide Funktionen ignorieren Payloads mit älterem `modification_date` (Last-Write-Wins auf dem Server).
3. **Lokaler Cache und Warteschlange** (Entscheidung des Users). `localStorage` enthält pro User einen Snapshot und eine Liste ausstehender Operationen (`saveEvent`, `deleteEvent`, `saveEvaluation`, `saveTechnique`, `saveTag`, `saveExaminer`). Die UI arbeitet nur mit dem Cache. Der Sync lädt zuerst die Warteschlange hoch und holt danach den aktuellen Stand (Pull). Der Cache ist nicht mehr verschlüsselt, weil das Passwort nicht mehr lokal vorliegt. Er wird beim Logout gelöscht.
4. **Rechte über Hilfsfunktionen** (`security definer`, `stable`): `current_examiner_id()`, `is_admin()`, `can_access_event(event_id)`. Sie verhindern Rekursion zwischen den Policies.
5. **Prüferprofile aus Supabase Auth** (Entscheidung des Users, Migration `20260101000300_examiners_from_auth.sql`): `examiners` bleibt als Profiltabelle (Kürzel, Land, `is_admin`, Fremdschlüssel), wird aber nicht mehr geseedet (`data/examiners.json` entfernt, Test-Prüfer gelöscht). Ein Trigger auf `auth.users` (after insert/update of email) legt für jeden User ein Profil an (`id = user_id = auth.uid`, eindeutiges Kürzel) und synchronisiert die E-Mail. Bestehende User werden nachgetragen.
6. **Altdaten per Export/Import.** Das Build-Salt ist zufällig (`randomBytes(16)` in `encrypt-plugin.ts`), deshalb kann die neue App den alten Cache nicht verlässlich entschlüsseln. Die alte App bekommt vorab einen JSON-Export, ein Node-Skript importiert ihn mit dem Secret Key.
7. **Seed statt Datenmigration.** Die Stammdaten kommen idempotent nach `supabase/seed.sql` (`insert … on conflict (id) do update … where excluded.modification_date > …`) und werden mit `supabase db push --include-seed` angewendet.
8. **Wiederholbares Setup (`scripts/setup.mjs`).** Jeder Schritt ist idempotent: Er prüft zuerst den Ist-Zustand, z. B. „Nutzer existiert schon“, „Migration schon angewendet“ oder „Auth-Konfiguration ist bereits gleich“. In `.supabase-setup-state.json` (gitignored) speichert das Skript pro Schritt den Status und einen Hash der verwendeten `.env`-Werte. Ein erneuter Lauf überspringt erfolgreiche Schritte, deren Eingaben unverändert sind. Fehlgeschlagene Schritte und solche mit geänderten Werten führt er erneut aus, ebenso alle Folgeschritte. Bei einem Fehler endet das Skript mit Exit-Code 1 und nennt die vermutlich falsche Variable, z. B. „SUPABASE_DB_PASSWORD falsch – in .env korrigieren und `pnpm db:setup` erneut starten“. Geheimwerte gibt es nur maskiert aus. Die CLI läuft ohne Eingaben: `SUPABASE_ACCESS_TOKEN` aus der Umgebung, `--password` explizit übergeben.
9. **Auth-Einstellungen per Management API** (`PATCH https://api.supabase.com/v1/projects/{ref}/config/auth`): `site_url`, `uri_allow_list`, `disable_signup`, `password_min_length`, `mailer_secure_email_change_enabled`, `smtp_*` und `rate_limit_email_sent`. So bleiben die Dashboard-Klicks wiederholbar und nachvollziehbar.

### Data Models / Contracts
```sql
-- Auszug supabase/migrations/…_schema.sql
create table examiners (id uuid primary key, user_id uuid unique references auth.users on delete set null,
  name text not null, email text not null unique, shortcode text not null unique, country text not null,
  details text, is_admin boolean not null default false, modification_date timestamptz not null);
create table exam_events (id uuid primary key, location text not null, exam_date date not null,
  start_time time not null, archived boolean not null default false, details text,
  created_by uuid not null references examiners(id), modification_date timestamptz not null);
create table candidate_examiners (candidate_id uuid references candidates on delete cascade,
  examiner_id uuid references examiners, primary key (candidate_id, examiner_id));

-- Auszug …_rls.sql
create policy events_select on exam_events for select to authenticated using (can_access_event(id));
create policy events_insert on exam_events for insert to authenticated with check (created_by = current_examiner_id());
create policy events_update on exam_events for update to authenticated using (can_access_event(id));
create policy events_delete on exam_events for delete to authenticated using (created_by = current_examiner_id());
create policy techniques_read on techniques for select to authenticated using (true);
create policy techniques_write on techniques for all to authenticated using (is_admin()) with check (is_admin());
create policy eval_write on evaluations for all to authenticated
  using (can_access_event((select event_id from exams where id = exam_id)) and examiner_id = current_examiner_id())
  with check (examiner_id = current_examiner_id());
-- examiners: select für alle authenticated; update nur eigene Zeile, is_admin per Trigger geschützt (nur Admin darf ändern)
```
Kindtabellen (`exams`, `exam_techniques`, `candidates`, `candidate_levels`, `candidate_examiners`, `exam_event_examiners`) verwenden durchgehend `can_access_event(event_id)`. Das gilt für Lesen und Schreiben, für das Lesen der Bewertungen anderer Prüfer ebenfalls.

```ts
// src/lib/sync/types.ts
type PendingOp =
  | { kind: 'saveEvent'; event: ExamEvent }
  | { kind: 'deleteEvent'; id: string }
  | { kind: 'saveEvaluation'; eventId: string; examId: string; candidateId: string; evaluation: ExaminerEvaluation; modification_date: string }
  | { kind: 'saveTechnique'; item: Technique } | { kind: 'saveTag'; tag: Tag } | { kind: 'saveExaminer'; examiner: Examiner };

// src/lib/db/mappers.ts
export function eventToPayload(e: ExamEvent): SaveEventPayload;      // ohne results
export function rowsToEvent(rows: EventRows): ExamEvent;              // inkl. results
export function techniqueFromRows(t: TechniqueRow, tr: TranslationRow[], tags: string[]): Technique;
export const normalizeDate = (iso: string) => string;                // einheitlich ISO für mergeByModificationDate
```

### File Structure
```
supabase/config.jsonc                              (neu, supabase init; CLI 3.5.0 Standard)
supabase/migrations/20260101000000_schema.sql      (neu)
supabase/migrations/20260101000100_functions.sql   (neu: Helper, Auth-Trigger, RPCs)
supabase/migrations/20260101000200_rls.sql         (neu)
supabase/seed.sql                                  (generiert)
build/generate-sql-migration.mjs → build/generate-seed.mjs   (umgeschrieben, Postgres-Upserts)
migrations/001_initial.sql                         (gelöscht)
scripts/setup.mjs                                  (neu: Orchestrator für pnpm db:setup)
scripts/lib/env.mjs, scripts/steps/*.mjs           (neu: dotenv laden, validieren, maskieren; ein Modul pro Schritt)
scripts/admins.mjs                                 (neu: nur is_admin laut ADMIN_EMAILS, ersetzt invite-examiners.mjs)
.gitignore                                         (geändert: .supabase-setup-state.json, supabase/.temp)
scripts/import-legacy.mjs                          (neu)
src/lib/supabase.ts                                (neu: createClient)
src/lib/db/database.types.ts                       (generiert: supabase gen types)
src/lib/db/mappers.ts, repository.ts               (neu)
src/lib/sync/localCache.ts, syncQueue.ts, useSync.ts (neu)
src/lib/legacyExport.ts                            (neu, nur Übergangs-Release)
src/components/ForgotPassword.tsx, ResetPassword.tsx, SyncStatus.tsx (neu)
src/App.tsx, Login.tsx, Profile.tsx, TechniqueManager.tsx, i18n/messages.ts, vite-env.d.ts (geändert)
build/encrypt-plugin.ts, src/lib/crypto.ts, secureStorage.ts, lockout.ts (+ Tests) (gelöscht nach Übergang)
vite.config.ts, package.json, .env.example, README.md   (geändert)
.github/workflows/deploy.yml (geändert), db-migrate.yml, keepalive.yml (neu)
```
`package.json`: Abhängigkeit `@supabase/supabase-js`, devDependencies `supabase` (CLI) und `dotenv`. Scripts: `db:setup`, `db:link`, `db:push` (`supabase db push --include-seed`), `db:seed:generate`, `db:types`, `db:invite`, `db:import-legacy`. Es heißt bewusst nicht `setup`, weil `pnpm setup` ein eingebauter pnpm-Befehl ist.

### Architecture Diagram
```mermaid
graph LR
UI[React UI] --> Cache[localCache]
UI --> Queue[syncQueue]
Queue --> Repo[repository]
Repo --> SB[supabase-js]
SB --> Auth[Supabase Auth]
SB --> RPC[save_exam_event / save_evaluation]
SB --> PG[(Postgres + RLS)]
RPC --> PG
Repo --> Cache
CLI[supabase CLI] --> PG
Scripts[invite / import-legacy] --> PG
```

### Risks
- **Datumsformate:** In JSON stehen Werte wie `2026-11-26`, Postgres liefert ISO-`timestamptz`. `normalizeDate` sorgt für einheitliche ISO-Strings, bevor verglichen wird.
- **Recovery-Redirect bei Base `/km-exam/`:** `redirectTo` wird aus `import.meta.env.BASE_URL` und `location.origin` gebildet. Die Redirect-URLs in Supabase müssen `/**` erlauben.
- **Service Worker:** Er darf Anfragen an `*.supabase.co` nicht cachen. Workbox cacht standardmäßig nur Precache-Assets, das prüfe ich.
- **Pausierung im Free-Tarif:** Dagegen läuft `keepalive.yml`. Ist das Projekt doch pausiert, arbeitet die App mit dem Cache weiter und zeigt den Status „offline“.
- **Unverschlüsselter Cache:** Er wird beim Logout und um 0 Uhr gelöscht. Das wird in der README dokumentiert.
- **Falsche Werte in `.env`:** Die Live-Prüfung in `env-check` erkennt die meisten Fehler, bevor etwas verändert wird. Alle Schritte sind idempotent, ein erneuter Lauf ist deshalb immer gefahrlos.
- **Management-API-Felder:** Feldnamen der Auth-Konfiguration können sich ändern. Unbekannte Felder führen zu einer klaren Fehlermeldung mit einem Hinweis auf die manuelle Einstellung im Dashboard.

# Testing

### Validation Approach
- `pnpm test` (Vitest) für Mapper, Sync-Queue und Seed-Generator, `pnpm build` für Typen und Bundle.
- `pnpm db:seed:generate` ausführen und die erzeugte `supabase/seed.sql` prüfen.
- Optional, falls Docker verfügbar ist: `supabase start` und `supabase db reset` lokal, um Migrationen, Seed und RLS zu verifizieren (pgTAP über `supabase test db`).
- `pnpm db:setup --dry-run` mit einer Test-`.env` (Dummy-Werte) prüft Validierung, Fehlermeldungen und Reihenfolge, ohne Supabase zu verändern.

### Key Scenarios
- `rowsToEvent(eventToPayload(e) + evaluations)` ergibt für ein Beispiel-`ExamEvent` wieder dasselbe Objekt (Hin- und Rückweg).
- Die Queue lädt Operationen der Reihe nach hoch und entfernt sie erst nach Erfolg. Bei einem Netzwerkfehler bleiben sie erhalten.
- Ein Merge nach dem Pull wählt pro `id` das neuere `modification_date`.
- Seed: Booleans sind `true`/`false`, Strings mit `'` werden escaped, jede Tabelle hat `on conflict`.
- Setup-State: Ein erfolgreicher Schritt mit unverändertem Hash wird übersprungen. Ändert sich ein Wert in `.env`, laufen der betroffene Schritt und seine Folgeschritte erneut, ebenso ein zuvor fehlgeschlagener Schritt.
- Env-Validierung: Ein fehlender Wert, ein falsches Key-Präfix oder eine Ref, die nicht zur URL passt, führt zu Exit-Code 1 mit Variablennamen und maskiertem Wert.
- Die Login-Komponente ruft `signInWithPassword` auf (Supabase-Client gemockt), und „Passwort vergessen“ ruft `resetPasswordForEmail` mit dem korrekten `redirectTo` auf.

### Edge Cases
- Ein Nicht-Admin sieht in `TechniqueManager` keine Bearbeiten-Aktionen.
- Eine verspätete Offline-Änderung mit älterem `modification_date` überschreibt den Server nicht.
- Ein Login mit einer E-Mail ohne Prüferprofil führt zu einer Fehlermeldung und zum Logout.
- RLS (pgTAP, optional): Ein fremder Prüfer sieht den Container nicht, ein verknüpfter Prüfer darf ihn ändern, aber nicht löschen.

### Test Changes
- Neu: `mappers.test.ts`, `syncQueue.test.ts`, `generate-seed.test.ts`, `legacyExport.test.ts`, `scripts/setup.test.mjs` (State-Logik, Env-Validierung, Fetch/CLI gemockt).
- Entfernt: `crypto.test.ts`, `secureStorage.test.ts`, `lockout.test.ts` (zusammen mit dem Code).
- Anpassen: `dataStore.test.ts` (ISO-Normalisierung).

# Delivery Steps

### ✓ Step 1: Übergangs-Release: JSON-Export der lokalen Daten in der alten App
Die aktuelle App kann alle lokal gespeicherten Daten als JSON-Datei exportieren, bevor die Umstellung kommt.

- `src/lib/legacyExport.ts`: baut aus `data` und `events` ein Objekt `{ version: 1, exportedAt, events, techniques, tags, examiners }`.
- In `Profile.tsx` einen Button „Lokale Daten exportieren“ ergänzen (Download per Blob), Texte in allen 5 Sprachen in `messages.ts`.
- Test `legacyExport.test.ts`.
- Hinweis in der README: Release deployen und auf jedem Gerät exportieren.

### ✓ Step 2: Supabase-Projekt im Repo: Schema, Funktionen, RLS und Seed
`supabase/` enthält lauffähige Migrationen und ein Seed, das alle Stammdaten aus `data/*.json` in Supabase anlegt.

- `supabase` CLI als devDependency, `supabase init` → `supabase/config.jsonc` (CLI-Standard).
- `…_schema.sql`: PostgreSQL-Version von `001_initial.sql` plus `candidate_examiners`, `random_config`, `modification_date`-Spalten, `examiners.user_id`/`is_admin`, Indizes.
- `…_functions.sql`: `current_examiner_id()`, `is_admin()`, `can_access_event()`, Auth-Trigger zum Verknüpfen per E-Mail, Schutz-Trigger für `is_admin`, RPCs `save_exam_event` und `save_evaluation` mit Last-Write-Wins.
- `…_rls.sql`: RLS auf allen Tabellen aktivieren und die Policies wie im Design anlegen.
- `build/generate-sql-migration.mjs` → `build/generate-seed.mjs` schreibt idempotente Upserts nach `supabase/seed.sql`, `migrations/001_initial.sql` wird entfernt.
- `package.json`-Scripts `db:link`, `db:push`, `db:seed:generate`, `db:types`.
- Test `generate-seed.test.ts`.

### ✓ Step 3: Supabase Auth: Login, Passwort vergessen, Passwort setzen
Prüfer melden sich mit eigenem Supabase-Konto an, `APP_PASSWORD` und die Verschlüsselung beim Build sind entfernt.

- `@supabase/supabase-js`, `src/lib/supabase.ts`, Env-Typen in `vite-env.d.ts`, neue `.env.example`.
- `Login.tsx` auf `signInWithPassword` umstellen, Link „Passwort vergessen“ → `ForgotPassword.tsx` (`resetPasswordForEmail` mit `redirectTo` aus `BASE_URL`).
- `ResetPassword.tsx` für `PASSWORD_RECOVERY` und Einladungslinks (`updateUser({ password })`), alles in `app-container`.
- `App.tsx`: Session über `getSession`/`onAuthStateChange`, Prüfer über `user_id` laden, Logout und Sperre um 0 Uhr per `signOut`.
- `Profile.tsx`: Die Passwortänderung speichert über `updateUser`.
- `encrypt-plugin.ts`, `crypto.ts`, `secureStorage.ts`, `lockout.ts` samt Tests entfernen, `vite.config.ts` bereinigen.
- i18n-Texte in 5 Sprachen.

### ✓ Step 4: Datenschicht für Stammdaten und Admin-Rechte
Techniken, Tags und Prüfer werden aus Supabase geladen, gecacht und gespeichert. Schreiben dürfen nur Admins.

- `src/lib/db/database.types.ts` generieren (`pnpm db:types`).
- `src/lib/db/mappers.ts` und `repository.ts` für Techniken inkl. Übersetzungen und Tags, für Tags und Prüfer, dazu `normalizeDate`.
- `src/lib/sync/localCache.ts`: Snapshot pro User in `localStorage`, Löschen beim Logout.
- `TechniqueManager.tsx`: Bearbeiten und Anlegen nur bei `examiner.is_admin`.
- `Examiner`-Typ um `is_admin` erweitern, `dataStore.test.ts` anpassen, `mappers.test.ts`.

### ✓ Step 5: Prüfungscontainer und Bewertungen mit Offline-Sync
Container und Bewertungen werden zwischen Geräten synchronisiert und funktionieren auch offline.

- Mapper `eventToPayload` und `rowsToEvent` inkl. `results`-Aufbau aus `evaluations`/`task_evaluations`.
- `syncQueue.ts` mit `PendingOp`, Push über die RPCs bzw. `delete`, anschließend Pull und Merge, Wiederholung bei Fehlern.
- `useSync.ts`-Hook (Trigger: Änderung, `online`, Fokus) und `SyncStatus.tsx`-Anzeige.
- `App.tsx`: `setEvents` erzeugt Operationen (Event-Diff gegen den vorigen Stand: Container-Änderung vs. eigene Bewertung).
- Tests `syncQueue.test.ts` und Mapper-Hin- und Rückweg.

### ✓ Step 6: Benutzer einladen, Altdaten importieren, Workflows und README
Prüfer sind eingeladen, die Altdaten liegen in Supabase, das Deployment läuft mit den neuen Variablen.

- `scripts/invite-examiners.mjs`: Für jeden Prüfer ohne Auth-Konto `auth.admin.inviteUserByEmail` mit `APP_SITE_URL` aufrufen, vorhandene Konten überspringen, `--resend <email>` ermöglichen.
- `scripts/setup.mjs` mit den Schritten `env-check`, `auth-config`, `link`, `seed`, `push`, `types`, `invite`, `admins`. Dazu State-Datei mit Eingabe-Hashes, die Optionen `--only`, `--from`, `--force` und `--dry-run` sowie klare Fehlermeldungen mit Exit-Code 1.
- `.env.example`, `.gitignore`-Ergänzungen, `dotenv`, Script `db:setup`, Test `setup.test.mjs`.
- `scripts/import-legacy.mjs`: liest Export-JSONs, merged pro `id` und schreibt mit dem Secret Key in alle Tabellen.
- `deploy.yml`: `APP_PASSWORD` durch `vars.VITE_SUPABASE_URL` und `vars.VITE_SUPABASE_PUBLISHABLE_KEY` ersetzen.
- `db-migrate.yml` (manuell oder bei Änderungen in `supabase/**`): `supabase link` und `db push --include-seed` mit `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_REF`.
- `keepalive.yml`: wöchentlicher Cron, der eine REST-Anfrage an Supabase schickt.
- README: Supabase-Einrichtung, Tabelle der Zugangsdaten, Befehlsreihenfolge, DSGVO-Hinweise.

### ✓ Step 7: Datenbank: Profile, Rechte und Rollen
`examiners` heißt `profiles`, Rechte und Rollen liegen in eigenen Tabellen und werden in der Datenbank erzwungen.

- Neue Migration: `examiners` → `profiles` umbenennen, `user_id` und `is_admin` entfernen (bestehendes Admin-Recht nach `user_permissions` übernehmen), Fremdschlüssel nach `auth.users` mit `on delete cascade`.
- Tabellen `permissions`, `roles`, `role_permissions`, `user_roles`, `user_permissions`; Funktionen `effective_permissions`, `has_permission`; `is_admin()`/`current_examiner_id()` darauf umstellen.
- Auth-Trigger: Profil anlegen, Default-Rollen zuweisen, E-Mail synchronisieren.
- Schutz-Trigger: Admin-Zeilen nur durch Admins, `is_admin` nur durch Admins, nicht in Rollen, letzter Admin geschützt.
- RLS aller Tabellen auf die neuen Rechte umstellen (Container-Sichtbarkeit nach Entscheidung 7), RPCs anpassen.
- Seed: Rechte-Katalog und Rolle „Leser“; Generator-Test erweitern.

### ✓ Step 8: Edge Function `admin-users` und Setup
User lassen sich sicher aus der App einladen, ändern und löschen.

- `supabase/functions/admin-users/index.ts` mit Aktionen `invite`, `setPassword`, `setEmail`, `delete` und Rechteprüfung.
- Setup-Schritt `functions` (Deploy), Schritt `admins` vergibt nur noch `is_admin` (Bootstrap, entzieht nichts).
- `db-migrate.yml` deployt die Function mit; Tests für Setup-Schritte und Rechteprüfung (Logik als reine Funktion testbar).

### ✓ Step 9: Frontend: Rechte, Benutzer- und Rollenverwaltung
Die App zeigt Bereiche und Aktionen nach effektiven Rechten, berechtigte User verwalten User und Rollen.

- Typ `Profile` mit `permissions`, Repository/Mapper/Cache/Sync von `examiners` auf `profiles` umstellen.
- `usePermissions` bzw. `can(code)`, Navigation und `TechniqueManager` danach steuern, Prüfungsbereich nach `participate_exams`/`create_exams`, Filter „Meine Container“.
- Seiten `UserManager.tsx` und `RoleManager.tsx` in `app-container`; Admin-Zeilen für Nicht-Admins nur lesbar.
- i18n in 5 Sprachen (inkl. Namen aller Rechte), Tests für Rechte-Logik.

### ✓ Step 10: Abschluss: Typen, README und Verifikation
- `pnpm db:setup` gegen das Projekt (Migration, Seed, Function, Typen), `pnpm test`, `pnpm build`.
- README und Zugangsdaten-Tabelle auf Rechte, Rollen, Benutzerverwaltung in der App und `ADMIN_EMAILS` als Bootstrap aktualisieren.