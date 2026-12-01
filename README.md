# KM Prüfungsprogramm

Eine responsive, offline-fähige PWA zur Vorbereitung und Durchführung von Kampfsportprüfungen. Das Frontend (Vite, React, TypeScript und Tailwind CSS) wird über GitHub Pages ausgeliefert; Authentifizierung und PostgreSQL-Datenbank laufen über Supabase.

## Lokal starten

1. `pnpm install`
2. `.env.example` nach `.env` kopieren und `VITE_SUPABASE_URL` sowie `VITE_SUPABASE_PUBLISHABLE_KEY` eintragen.
3. `pnpm dev`

Tests laufen mit `pnpm test`, ein produktionsnaher Build mit `pnpm build`.

## Supabase einrichten

### 1. Im Supabase-Dashboard (einmalig, von Hand)

1. **New project**: Name `km-exam`, Region **Central EU (Frankfurt)**, ein starkes Database Password erzeugen (→ `SUPABASE_DB_PASSWORD`).
2. **Project Settings → API Keys**: Project URL (→ `VITE_SUPABASE_URL`), Publishable Key (→ `VITE_SUPABASE_PUBLISHABLE_KEY`), Secret Key (→ `SUPABASE_SECRET_KEY`). Die Project Reference ist der Teil vor `.supabase.co` (→ `SUPABASE_PROJECT_REF`).
3. **Account → Access Tokens**: Token erzeugen (→ `SUPABASE_ACCESS_TOKEN`).
4. Optional **resend.com**: Domain verifizieren, API Key erzeugen (→ `RESEND_API_KEY`, `SMTP_SENDER_EMAIL`).
5. **Authentication → Emails → Templates**: Die Vorlagen *Invite user* und *Reset password* auf Deutsch anpassen. `{{ .ConfirmationURL }}` muss erhalten bleiben.
6. **Authentication → Users**: Hier werden alle Prüfer verwaltet (*Invite user* bzw. *Add user*). Für jeden Supabase-User legt ein Datenbank-Trigger automatisch ein Prüferprofil in `examiners` an (Name aus dem E-Mail-Präfix, eindeutiges Kürzel, Land `DE`). Name, Kürzel und Land passt der Prüfer danach im Profil der App an. Wird ein User gelöscht, bleiben seine Container und Bewertungen erhalten.
7. **Organization → Legal Documents**: Den AVV (DPA) abschließen, bei Resend ebenso.

Alle übrigen Einstellungen (Site URL, Redirect URLs, Signup aus, Passwortlänge 12, *Secure email change*, SMTP, Mail-Rate-Limit) setzt `pnpm db:setup` automatisch.

### 2. Zugangsdaten

| Wert | `.env` (lokal, nicht eingecheckt) | GitHub → Settings → Secrets and variables → Actions |
|---|---|---|
| `VITE_SUPABASE_URL` | ✔ | **Variable** |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | ✔ | **Variable** (öffentlich unkritisch) |
| `SUPABASE_PROJECT_REF` | ✔ | **Variable** |
| `SUPABASE_DB_PASSWORD` | ✔ | **Secret** |
| `SUPABASE_ACCESS_TOKEN` | ✔ | **Secret** |
| `SUPABASE_SECRET_KEY` | ✔ (nur Skripte) | – nie hinterlegen |
| `APP_SITE_URL` | ✔ | – |
| `ADMIN_EMAILS` (E-Mails bestehender Supabase-User) | ✔ | – |
| `RESEND_API_KEY`, `SMTP_SENDER_EMAIL`, `SMTP_SENDER_NAME` | optional | – |
| `APP_PASSWORD` (alt) | entfernen | Secret nach dem Legacy-Export löschen |

Werte mit `VITE_`-Präfix landen im Browser-Bundle. Geheime Werte tragen dieses Präfix deshalb **nie**.

### 3. Alles einrichten

```powershell
Copy-Item .env.example .env      # danach .env ausfüllen
pnpm install
pnpm db:setup --dry-run          # optional: zeigt nur, was passieren würde
pnpm db:setup
```

`pnpm db:setup` führt nacheinander diese Schritte aus: `env-check` (Formate und Live-Test aller Schlüssel), `auth-config`, `link`, `seed`, `push` (Migrationen und Seed), `types` und `admins` (`is_admin` laut `ADMIN_EMAILS`). Das Setup legt **keine** User an und verschickt **keine** E-Mails; die Benutzerverwaltung liegt vollständig in Supabase Auth. Der Status steht in `.supabase-setup-state.json`. Ein erneuter Lauf überspringt erfolgreiche Schritte mit unveränderten Eingaben. Fehlgeschlagene Schritte und solche mit geänderten Werten wiederholt er, ebenso alle Folgeschritte. Bei einem Fehler endet der Befehl mit Exit-Code 1 und nennt die vermutlich falsche Variable (Geheimwerte nur maskiert). Wert in `.env` korrigieren und denselben Befehl erneut starten.

Optionen: `--only <schritt>`, `--from <schritt>`, `--force`, `--dry-run`. Einzelbefehle: `pnpm db:link`, `db:push`, `db:types`, `db:seed:generate`, `db:admins` (nach dem Anlegen neuer Admin-User erneut ausführen), `db:import-legacy`.

### 4. Altdaten übernehmen

Auf jedem Gerät in der alten App unter **Profil → „Lokale Daten exportieren“** die JSON-Datei sichern und danach importieren:

```powershell
pnpm db:import-legacy .\export-geraet1.json .\export-geraet2.json
```

Pro `id` gewinnt das neuere `modification_date`. Neuere Daten in Supabase werden nicht überschrieben, der Import kann also beliebig oft wiederholt werden. Prüferprofile aus dem Export werden ignoriert; Container, deren Prüfer nicht als Supabase-User existieren, werden mit einer Meldung übersprungen.

### 5. GitHub-Workflows

- `deploy.yml` baut mit den Variablen `VITE_SUPABASE_URL` und `VITE_SUPABASE_PUBLISHABLE_KEY`.
- `db-migrate.yml` spielt Migrationen und Seed bei Änderungen in `supabase/**` oder `data/**` ein (oder manuell per *Run workflow*).
- `keepalive.yml` ruft Supabase wöchentlich auf, damit das kostenlose Projekt nicht pausiert wird.

### Datenschutz

Region Frankfurt, AVV mit Supabase und Resend. Der lokale Offline-Cache ist unverschlüsselt und wird beim Abmelden (auch automatisch um 0 Uhr) gelöscht. Nur noch nicht synchronisierte Änderungen bleiben bis zur nächsten Anmeldung erhalten, damit offline erfasste Bewertungen nicht verloren gehen.

## Anmeldung

Jeder Prüfer meldet sich mit seiner eigenen E-Mail-Adresse und seinem Supabase-Passwort an. Neue Konten werden ausschließlich im Supabase-Dashboard (Authentication → Users) angelegt oder eingeladen; Selbstregistrierung ist abgeschaltet. „Passwort vergessen“ versendet einen Reset-Link; die Sitzung endet automatisch um 0 Uhr.

## Prüfungsdaten pflegen

- Techniken **und** allgemeine Aufgaben stehen gemeinsam in `data/techniques.json`; allgemeine Aufgaben haben `category: "general"`. Titel müssen eindeutig sein.
- Tags stehen in `data/tags.json`. Prüfer werden nicht als Datei gepflegt, sondern entstehen aus den Supabase-Usern.
- Für jeden Eintrag können Übersetzungen in `translations.en`, `translations.fr`, `translations.it` und `translations.es` ergänzt werden. Jede Übersetzung enthält `title` und optional `teaser` und `details`. Deutsch bleibt die Ausgangssprache; fehlende Übersetzungen fallen auf Englisch und anschließend auf Deutsch zurück. Der Build weist auf fehlende Übersetzungen hin.
- Die Oberfläche ist auf Deutsch, Englisch, Französisch, Italienisch und Spanisch verfügbar. Die gewählte Sprache wird im Browser gespeichert und beim nächsten Öffnen wiederhergestellt.
- Supabase Auth verwaltet Sitzungen und Passwort-Reset. Die Datenbank erzwingt Zugriffsrechte mit Row Level Security; im Frontend werden nur Project URL und Publishable Key verwendet.

## Datenmodell, Speicherung und Migration

- **IDs** sind immer UUIDs.
- **Kategorien:** `level-1` … `level-5`, `general` (allgemeine Aufgaben) und `other` („Sonstige“, z. B. für spätere Trainings; nicht Teil von Prüfungen).
- **Technik:** `id`, `category`, `tags` (Tag-UUIDs), `modification_date`, `title`, `teaser` (Kurzbeschreibung, max. 200 Zeichen), `details` (HTML aus dem WYSIWYG-Editor Tiptap; wird vor der Anzeige mit DOMPurify bereinigt), `translations`.
- **Tag:** `id`, `title`, `modification_date`, `translations`. Ein Tag kann vielen Techniken zugeordnet sein und umgekehrt.
- **Prüfer** (Tabelle `examiners`, Profil zu genau einem Supabase-User über `user_id`): `id`, `name`, `email` (aus Supabase Auth synchronisiert), `shortcode` (eindeutig, wird überall als Kürzel-Tag angezeigt; der Name erscheint als Tooltip), `country`, `details`, `is_admin`.
- **Prüfungscontainer** (Menüpunkt „Prüfung“): Ort, Datum, Beginn, Archiviert, verknüpfte Prüfer, Details, enthaltene Prüfungen (eigene Reihenfolge oder initiale Zufallsauswahl) und Prüflinge (Name, E-Mail, Stufen, Prüfer-Kürzel, abgesagt). Nach dem Anlegen lassen sich alle Prüfungen unabhängig von ihrer Entstehungsart über „Techniken hinzufügen“ bearbeiten. Prüfungen und Prüflinge gehören immer genau zu einem Container. Bearbeiten dürfen Ersteller und verknüpfte Prüfer, löschen nur der Ersteller. Die Übersicht ist nach Datum und danach nach Ort sortiert; archivierte Container erscheinen nur mit dem Filter „Archiviert“.
- **Bewertungen** werden pro Prüfung, Prüfling und Prüfer getrennt gespeichert (Bestanden, Wiederholt, T/R/K/S, Notizen, allgemeine Prüfernotiz und Gesamtentscheidung je Stufe). Beim Durchführen werden nur nicht abgesagte Prüflinge der passenden Stufe angeboten.
- **Übergang der lokalen Daten:** Die alte App speichert Daten verschlüsselt im Browser. Vor dem Wechsel muss auf jedem Gerät mit der Übergangsversion unter Profil → „Lokale Daten exportieren“ eine JSON-Datei erstellt werden; die neue Version kann den alten verschlüsselten Speicher nicht übernehmen.
- **Synchronisierung:** Supabase wird die gemeinsame Datenquelle. Ein lokaler Cache mit Warteschlange ermöglicht den Offline-Betrieb; Änderungen werden nach Wiederherstellung der Verbindung synchronisiert.
- **Datenbankschema:** PostgreSQL-Tabellen, Funktionen und Row-Level-Security-Policies liegen als Migrationen unter `supabase/migrations/`. `pnpm db:seed:generate` erzeugt aus den JSON-Dateien den wiederholbar ausführbaren Stammdaten-Seed `supabase/seed.sql`.

### Übergangs-Release: Lokale Daten exportieren

Vor der Umstellung auf Supabase zuerst diese Version der alten App veröffentlichen. Anschließend auf **jedem Gerät** in der App unter **Profil → „Lokale Daten exportieren“** eine JSON-Datei herunterladen und sicher aufbewahren. Der Export enthält Prüfungscontainer, Bewertungen, Techniken und Tags und wird später mit dem Import-Skript nach Supabase übernommen (Prüferprofile daraus werden ignoriert).

## Authentifizierung und Sicherheitsgrenzen

Passwörter werden ausschließlich von Supabase Auth verwaltet. Das Frontend enthält nur den öffentlichen Publishable Key; Secret Key, Datenbankpasswort und Access Token gehören nicht in den Browser-Build. RLS in PostgreSQL schützt die Daten auch dann, wenn jemand den Client verändert.

Die JSON-Quelldateien mit Stammdaten bleiben Bestandteil des öffentlichen Git-Repositories. Personenbezogene Prüfungsdaten werden deshalb nicht in den Frontend-Build eingebettet, sondern über Supabase und die Datenbankrichtlinien geschützt.

## Zufall und Persistenz

Eine Zufallsprüfung nutzt SHA-256 über `Ort|Datum|Stufe|laufende Nummer der Prüfung im Container` und Fisher-Yates zuerst innerhalb jeder Stufe und danach über alle ausgewählten Techniken. Die Liste wird einmalig beim Anlegen erzeugt und gespeichert; danach lässt sie sich wie eine eigene Prüfung bearbeiten. Bewertungen werden pro Prüfer getrennt in Supabase gespeichert und nach dem Offline-Abgleich wieder auf allen Geräten verfügbar.

## Bedienung und Druck

- Die Termin-Uhrzeit wird mit einem nativen Timepicker ausgewählt, nie mit Stunden- oder Minuten-Buttons. Zulässig sind Zeiten von 08:00 bis 20:00 Uhr in 15-Minuten-Schritten.
- Druckausgaben verwenden keine Hintergrundfarben oder Schatten. Der Druckhintergrund bleibt transparent, damit keine Druckerfarbe verschwendet wird.
- Inhaltsseiten verwenden den gemeinsamen Container `app-container` mit 100 % Breite, maximal 64 rem und zentral definierten Breakpoints: 0,75 rem Seitenabstand, ab 40 rem 1,5 rem und ab 64 rem 2 rem. Neue Seiten müssen dieselbe Klasse nutzen, damit alle Container gleich breit ausgerichtet bleiben.

## GitHub Pages

Das Repository muss `km-exam` heißen (Base-Pfad `/km-exam/`). In den Repository-Einstellungen unter **Secrets and variables → Actions** werden `VITE_SUPABASE_URL` und `VITE_SUPABASE_PUBLISHABLE_KEY` als Variablen hinterlegt. GitHub Pages muss als Veröffentlichungsquelle **GitHub Actions** verwenden; der Workflow `.github/workflows/deploy.yml` testet und veröffentlicht `dist`.

## App installieren

Die veröffentlichte Website ist eine Progressive Web App (PWA). Öffne sie über HTTPS und installiere sie über die Browserfunktion **App installieren** (Chrome/Android und unterstützte Desktop-Browser). Auf iPhone und iPad öffnest du die Seite in Safari, tippst auf **Teilen** und wählst **Zum Home-Bildschirm**. Die App kann anschließend wie eine installierte Anwendung im eigenen Fenster gestartet werden.

Die App prüft beim Öffnen, danach stündlich und bei Rückkehr in den Vordergrund auf neue Versionen. Bei einem Update erscheint ein Hinweis; die App wird nicht automatisch neu geladen. Wähle **App neu starten**, wenn du das Update sofort übernehmen möchtest, oder starte die App später selbst erneut.
