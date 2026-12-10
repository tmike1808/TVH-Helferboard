# Changelog

## V24.0.8.3 – Administrative Helferübersicht und Export

- Die geschützte Cup-Verwaltung zeigt alle aktiven Helferbuchungen und Kuchenzusagen nach Datum, Dienstgruppe und Begegnung. Belegte, freie und reservierte Plätze sind getrennt ausgewiesen.
- Aktualisierung mit Zeitstempel sowie vollständige XLSX- und PDF-Downloads ergänzt. Beide Exporte beziehen vor der Erstellung den aktuellen autorisierten Bestand.
- Die vorhandene Supabase-Berechtigung schützt die Namen und Kuchensorten. Die öffentliche Veranstaltungsansicht und der reguläre Spielbetrieb verwenden weiterhin ihre bisherigen Datenzugriffe.
- Lokale Umsetzung und Prüfung dokumentiert. [Prüfbericht](reports/V24.0.8.3-Administrative-Helferuebersicht-und-Export.md)

## V24.0.8.2 – Deckert Cup stabilisieren

- Jede Popcorn-Schicht ist mit einem bestätigten Erwachsenen ausreichend besetzt. Der zweite Platz bleibt buchbar. Beim Verkauf sind weiterhin zwei Personen einschließlich eines Erwachsenen erforderlich.
- Der Browser speichert Auftrag und Austragenachweis vor dem Senden. Wiederholungen verwenden denselben Auftrag. Die Datenbank schützt den letzten freien Platz und reservierte Erwachsenenplätze transaktional.
- Anwurfzeiten werden in der Veranstaltungsverwaltung durchgängig als Berliner Zeit eingegeben und angezeigt.
- Der Übersichtskalender markiert den 16. Januar 2027 als „Cup“. Die Markierung öffnet die Veranstaltungsansicht direkt und bleibt bei gesetzten Spielfiltern sichtbar.
- 296 automatisierte Tests, Build, vollständige lokale Supabase-Abnahme und produktive Browserprüfung abgeschlossen. Am 10. Dezember 2026 produktiv veröffentlicht. [Prüfbericht](reports/V24.0.8.2-Deckert-Cup-Stabilization.md)

## V24.0.8.1 – Opel Deckert Cup - Halbfinalturnier A

- Kuchenabgabe im Verkaufsraum. Die Annahmeverantwortung entfällt.
- Die Vorschau zeigt sechs nummerierte Begegnungen ohne Mannschaftsnamen und Anwurfzeiten. Freigegebene Spieldienste sind bei sichtbaren Begegnungen auch vor Veröffentlichung der Anwurfzeiten buchbar.
- Freitagsaufbau auf acht Plätze mit Mindestbesetzung vier gesetzt. Der Samstagsaufbau beginnt um 08:30 Uhr. Beim Samstagsabbau sind fünf Helfer erforderlich.
- Veranstaltungsname „Opel Deckert Cup - Halbfinalturnier A“ sowie Ablauf und Mannschaften in der Infobox ergänzt. Die Selbstauskunft für den reservierten Erwachsenenplatz genügt.
- Spieldienste stehen am Samstag zuerst. Je Spiel bleibt ein zweiter Wischerplatz buchbar, die Mindestbesetzung beträgt einen Wischer. Zeitnehmer und Sekretär erhalten den Lizenzhinweis.
- 270 Tests und Produktions-Build erfolgreich. Die Prüfung und die offenen Freigabepunkte sind im [Versionsbericht](reports/V24.0.8.1-Opel-Deckert-Cup.md) dokumentiert.

## V24.0.8.0 – Deckert Cup 2027
- Eigenen Veranstaltungsbereich mit stabilem Direktlink `?event=deckert-cup` ergänzt; Aufbau am 15.01.2027 und Turniertag am 16.01.2027 werden gemeinsam geführt
- Dienstgruppen nach Datum gegliedert, anfangs eingeklappt und per Mehrfachauswahl filterbar
- 112 Helferplätze als 88 Turnierdienst- und 24 interne Spieldienstplätze sowie 15 getrennte Kuchenzusagen modelliert
- Mindestbesetzung für Kasse und Ordner je Schicht festgelegt. Dienste werden bei erfüllter Mindestbesetzung grün markiert.
- Zweistufige Freigabe für einzelne Turnierdienste und bestätigte Begegnungen mit serverseitigen Freigabe-, Platzart- und Kapazitätsprüfungen umgesetzt
- Reservierte Erwachsenenplätze bei Verkauf und Popcorn von numerischer Mindestbesetzung und bestätigter Volljährigkeit getrennt
- Namen und Kuchensorten auf geschützte Koordinationsansichten begrenzt; öffentlich sind Kapazität, Bedingungen und der eigene browsergebundene Eintrag sichtbar
- Buchungen und Austragen über transaktionale RPCs mit Zeilensperre, Idempotenzschlüssel, Geheimnachweis und wiederholbarer Abmeldung abgesichert
- Geschützte Veranstaltungsverwaltung für Zeiten, Mindestzahlen, Freigaben, Begegnungen und Kuchenabgabe ergänzt
- Veranstaltungsbezogene Koordinationszugänge mit Zugriff ausschließlich auf zugewiesene Veranstaltungen vorbereitet
- Lokale Testvorschau mit sechs Musterbegegnungen und Kuchenabgabe ab 09:00 Uhr am 16.01.27 (Änderung vorbehalten) ergänzt
- 268 Tests und Produktions-Build erfolgreich. Offene Abnahmepunkte stehen im [Prüfbericht](reports/V24.0.8.0-Deckert-Cup.md).
- Migration ausschließlich lokal vorbereitet und nicht produktiv ausgeführt; öffentlicher XLSX-Export bleibt deaktiviert

## V24.0.7.7 – Einzelne Spiele per Direktlink teilen
- Stabile, zentral erzeugte Direktlinks im Schema `?game=<game-id>` ohne hart codierte Domain oder mitgeteilte Filterparameter ergänzt
- Jede MatchCard um eine kompakte, zugängliche 40×40-Pixel-Aktion „Spiel teilen“ erweitert
- Native Web Share API bevorzugt und Zwischenablage- sowie DOM-Kopierfallback ohne neue Abhängigkeit umgesetzt
- Kurzen Share-Text ausschließlich aus öffentlichen Spieldaten, vorhandener Datums-/Zeitformatierung und Direktlink aufgebaut
- Zielspiel nach dem asynchronen Dashboard-Laden einmalig geöffnet, zentriert und vorübergehend dezent hervorgehoben
- Direktlink-Ausnahme für abweichende Filter, gespeicherte Ansichten, Spieltagsfilter und vergangene Spiele ergänzt, ohne persönliche Voreinstellungen zu verändern
- Unbekannte Spiel-ID mit unaufdringlicher Meldung abgefangen; normales Dashboard bleibt bedienbar
- 25 automatisierte Direktlink-, Share-, Datenschutz-, Fallback- und Navigationsprüfungen ergänzt sowie zeitabhängige bestehende Filtertests reproduzierbar fixiert
- Keine neue Abhängigkeit sowie keine Supabase-, Datenbank-, Migration-, RLS-, Policy-, Grant- oder produktive Datenänderung vorgenommen
- Öffentlicher XLSX-Export bleibt unverändert deaktiviert

## V24.0.7.6 – Kasse Eintritt und vorläufig deaktivierter XLSX-Export
- Neue Aktive-Helferrolle `Kasse Eintritt` mit zwei Slots, Mindestbesetzung eins und fachlicher Position zwischen Wischer und Verkauf vorbereitet
- Wiederholbare, additive Datenmigration ergänzt; bestehende Aktive-Rollen werden ohne feste IDs kollisionsfrei auf die Reihenfolge 1 bis 6 gesetzt
- Seed-Daten auf denselben vollständigen Rollenstand mit `Kasse Eintritt`, `slots = 2` und `minimum_staff = 1` aktualisiert
- Rollenfilterpriorität für Aktive und Alle zentral erweitert; Jugend bleibt unverändert und unbekannte Rollen folgen weiterhin alphabetisch
- Generische Mindestbesetzungs-, Gesamtstatus-, KPI-, Offenfilter- und Voreinstellungslogik für 0/2, 1/2 und 2/2 automatisiert abgesichert
- Öffentliche XLSX-Aktion vorläufig ausschließlich aus `App.jsx` entfernt; Komponente, Service, Modell, Abhängigkeit und Tests bleiben erhalten
- Exportmodell bewusst auf dem freigegebenen V24.0.7.5-Stand mit 13 Spalten ohne `Kasse Eintritt` eingefroren
- Keine Remote-Migration, keine Änderung produktiver Spiele oder Helferzuordnungen und keine RLS-, Policy- oder Grant-Änderung vorgenommen

## V24.0.7.5 – Filterbasierter XLSX-Helferexport
- Öffentlichen, vollständig clientseitigen XLSX-Export für exakt den aktuell gefilterten Dashboard-Spielbestand ergänzt
- Feste 13-spaltige Helferplanstruktur mit dynamischer Rollenmatrix, `FREI` je offenem Slot und `-` für kategoriefremde Rollen umgesetzt
- Slotbasierte Ausgabe bewusst von `minimum_staff` getrennt und Helfernamen deterministisch nach `created_at` beziehungsweise stabiler Bestandsreihenfolge angeordnet
- Arbeitsmappe mit hervorgehobener und eingefrorener Kopfzeile, angepassten Spaltenbreiten, Zeilenumbruch und mehrzeiligen Rollenfeldern formatiert
- Exportaktion mit Leer-, Lade-, Erfolgs- und Fehlerzustand sowie synchronem Schutz gegen Mehrfachauslösung im Filter-/Kalenderbereich ergänzt
- MIT-lizenzierte, browserfähige Schreibbibliothek `write-excel-file 4.1.1` nach Sicherheitsprüfung ergänzt; keine neue hohe oder kritische Schwachstelle eingeführt
- MatchCard-Aktionen auf zugängliche 40×40-Pixel-Buttons mit ✓/× verdichtet und mehr Platz für Helfernamen geschaffen
- 34 automatisierte Exportmodell-, Slot-, Matrix-, Filterbasis-, Dateinamen-, Leerzustands- und Arbeitsmappentests ergänzt
- Keine Supabase-, Datenbank-, Migration-, RLS-, Policy-, Grant- oder produktive Datenänderung vorgenommen

## V24.0.7.4 – Persönliche Dashboard-Voreinstellungen
- Lokale, versionierte Speicherung der persönlichen Dashboard-Ansicht ohne Benutzerkonto ergänzt
- Ausschließlich Kategorie, Mannschaften, Helferrollen und der zugehörige Offenfilter werden im Browser gespeichert
- Gespeicherte Werte werden nach dem Datenladen gegen aktuelle Teams und dynamische Rollen geprüft und kaskadierend bereinigt
- Spieltagsauswahl, Vergangenheitsanzeige und sichtbarer Kalendermonat bleiben bewusst temporär und starten nach jedem vollständigen Laden im Standardzustand
- Speichern, Löschen, dauerhafter Status sowie verständliche Erfolgs- und Speicherfehlermeldungen in die bestehende Filterleiste integriert
- Filterreset und Löschen der Voreinstellung fachlich getrennt: Reset behält die Speicherung, Löschen behält die aktuelle Ansicht
- 38 automatisierte Speicher-, Schema-, Fehler-, Bereinigungs-, Reload- und Beispielszenarien ergänzt
- Keine neue Abhängigkeit sowie keine Supabase-, Datenbank-, Migration-, RLS-, Policy-, Grant- oder Datenänderung vorgenommen

## V24.0.7.3 – Kalender-Kaskade und Vergangenheitslogik
- Vergangene Spiele standardmäßig anhand des lokalen Kalendertags in `Europe/Berlin` aus Dashboardliste und KPIs ausgeblendet
- Zugänglichen Filter „Vergangene Spiele anzeigen“ ergänzt; heutige Spiele bleiben unabhängig von ihrer Anwurfzeit den gesamten Tag sichtbar
- Explizite Spieltagsauswahl über Kalender oder Multiselect als Vorrang vor dem normalen Vergangenheitsfilter umgesetzt
- Kalender und Spieltag-Multiselect auf eine gemeinsame, von Kategorie und Mannschaften kaskadierte Spieltagsmenge umgestellt
- Rollen-, Offen- und Vergangenheitsfilter bewusst ohne Einfluss auf Kalendermarkierungen gehalten
- Ungültig gewordene Spieltagsauswahlen bei Kategorie- oder Teamänderungen automatisch entfernt, weiterhin gültige Auswahlen erhalten
- Bestehende Samstag/Sonntag-Gruppen und IDs auch bei nur einem relevanten Spiel unverändert beibehalten
- Filterreset, differenzierte Leerzustände und automatisierte Zeit-, Kaskaden-, Kombinations- und Zeitzonentests ergänzt
- Browser-/Tab-Titel auf „TVH Dashboard“ vereinheitlicht
- Zugänglichen Kalenderbutton „Heute“ ergänzt, der ausschließlich zum aktuellen Berliner Monat navigiert und sämtliche Filter unverändert lässt
- Keine neue Abhängigkeit sowie keine Datenbank-, Migration-, RLS-, Policy-, Grant- oder Datenänderung vorgenommen

## V24.0.7.2 – Kalenderansicht für Spieltage
- Kompakte, mobile Monatsansicht als zweite Bedienoberfläche für den bestehenden Spieltagfilter ergänzt
- Vollständige Spieltagsgruppen, stabile IDs, Zeitraumlabels und Europe/Berlin-Logik ausschließlich aus den Sprint-6-Helpern wiederverwendet
- Einzelne Spieltage und gemeinsame Samstag/Sonntag-Gruppen im Kalender markiert und zugänglich auswählbar gemacht
- Kalender-Einzelauswahl, erneutes Abwählen und bestehende Multiselect-Mehrfachauswahl auf demselben Filterzustand synchronisiert
- Initialmonat, Monatsnavigation, Heute-Kennzeichnung, mobile Touchziele und verständliche ARIA-Zustände ergänzt
- Reine Kalenderhelper und automatisierte Tests für Monatsmatrix, Auswahl, Grenzfälle, Filterstabilität und Zeitzone ergänzt
- Keine neue Abhängigkeit sowie keine Datenbank-, Migration-, RLS-, Policy-, Grant- oder Datenänderung vorgenommen

## V24.0.7.1 – Mindestbesetzung und Durchführbarkeitsstatus
- `helper_roles.minimum_staff` mit sicherer Migration, NOT-NULL- und Werteconstraint eingeführt
- Mindestbesetzung für Aktive/Verkauf und Aktive/Ordner auf 3 von 4, für alle übrigen Rollen auf die vollständige Slotzahl gesetzt
- Rollen- und Spielstatus in reine Helperlogik mit Bedarf, Durchführbarkeit und Vollbelegung gekapselt
- MatchCards um verständliche textliche Statusangaben einschließlich weiterhin offener Plätze ergänzt
- KPI „Offene Dienste“ und Rollen-Offenfilter ausdrücklich auf tatsächlich freie Slots begrenzt
- Seed-Daten und automatisierte Status-, KPI-, Offenfilter- und Spielstatusprüfungen ergänzt
- Keine RLS-, Policy- oder Grant-Änderungen und keine dauerhaften Spiele-, Helfer- oder Importdatenänderungen vorgenommen
- Migration kontrolliert und idempotent auf der echten Instanz angewendet; RLS, Policies, Grants und Bestandszahlen blieben unverändert
- Reale 2/4-, 3/4-, 4/4-, KPI-, Offenfilter- und Mobile-Abnahme durchgeführt und sämtliche Testhelfer bereinigt

## V24.0.7.0 – Spieltagsgruppierung und Spieltagfilter
- MatchCards dynamisch nach lokalen Spieltagen gruppiert; Samstag und der unmittelbar folgende Sonntag bilden eine gemeinsame Gruppe
- Stabile Spieltags-IDs, korrekte Zeitraumlabels sowie chronologische Gruppen- und Spielsortierung ergänzt
- Datums- und Uhrzeitbehandlung explizit auf `Europe/Berlin` vereinheitlicht, ohne gespeicherte `start_time`-Werte zu verändern
- Unabhängigen Spieltag-Multiselect mit OR innerhalb und AND zu Kategorie, Teams, Rollen und Offenstatus ergänzt
- Filterreset und KPI-Basis um die Spieltagsauswahl erweitert
- Ungültige oder fehlende Startzeiten bleiben in der Fallbackgruppe „Datum unbekannt“ sichtbar
- Automatisierte Tests für Gruppierungsregeln, Zeitzonen, Grenzfälle, Filterkombinationen, Reset und KPIs ergänzt
- Keine Datenbank-, RLS-, Policy-, Grant-, CRUD- oder Importänderungen vorgenommen

## V24.0.6.4 – Fachliche Sortierung der Helferrollen
- Rollenoptionen im Dashboardfilter abhängig von `Alle`, `Aktive` oder `Jugend` in die festgelegte fachliche Reihenfolge gebracht
- Dynamische Ermittlung, kategorieübergreifende Deduplizierung und Rollenauflösung nach Spielkategorie unverändert beibehalten
- Unbekannte zukünftige Rollen weiterhin sichtbar hinter den priorisierten Rollen und dort deterministisch alphabetisch sortiert
- Sortierungs- und Fallbacktests ergänzt; keine Datenbank-, RLS-, Policy-, Grant- oder sonstige Filterlogik geändert

## V24.0.6.3 – Header- und App-Branding
- Dashboard-Titel und motivierenden Vereinsuntertitel gemäß Branding-Vorgabe aktualisiert
- Bereitgestelltes TVH-Logo in Desktop-Sidebar und mobiler Kopfzeile eingebunden
- Sidebar-Branding auf „TVH“ und „Dashboard“ sowie den Primärton Dunkelrot umgestellt
- Keine Funktions-, Logik-, Datenbank-, RLS-, Policy- oder Rechteänderungen vorgenommen

## V24.0.6.2 – Sprint 5 Hierarchische Dashboard-Filter
- Kategorie als stärksten Einfachfilter mit den Zuständen Alle, Aktive und Jugend beibehalten
- Mannschafts- und Helferrollenfilter als zugängliche Mehrfachauswahl ohne neue UI-Abhängigkeit umgesetzt
- Team- und Rollenoptionen dynamisch aus Kategorie, Teams und `helper_roles` abgeleitet
- Ungültige nachgelagerte Team- und Rollenauswahlen bei Kategorieänderungen automatisch bereinigt
- Gleichnamige Rollen kategorieübergreifend einmal angezeigt und je Spielkategorie auf die korrekte Rollen-ID aufgelöst
- Optionalen Filter für Spiele mit mindestens einer offenen ausgewählten Rolle ergänzt; `assignmentCount < slots` bleibt die einzige Offenregel
- Dashboardliste und KPIs konsistent auf denselben gefilterten Spielbestand umgestellt
- Zentralen Filterreset, verständlichen Leerzustand und responsive Multiselect-Popover ergänzt
- 33 automatisierte Filter-, Rollenauflösungs-, Offenstatus-, Reset- und KPI-Tests ergänzt
- Keine Datenbank-, RLS-, Admin-CRUD- oder Importänderungen vorgenommen

## V24.0.6.1 – Sprint 4 RB-2 und kompakte Teamnamen
- Admin-Spieleverwaltung um Checkboxen, Auswahlzähler sowie „Alle auswählen/abwählen“ ergänzt
- Bestätigte Sammellöschung mit begrenzter Spielvorschau, Cascade-Hinweis und mobiler Dialogdarstellung umgesetzt
- Sequenziellen Service-Workflow mit ID-Validierung, Einzelergebnissen, Teilfehlern, Fortschritt und Parallelitätsschutz ergänzt
- Adminliste und Dashboard nach erfolgreichen Teillöschungen ohne Browserreload aktualisiert; fehlgeschlagene Spiele bleiben ausgewählt
- Sichtbare Namen der acht Vereinsmannschaften über eine idempotente Datenmigration auf die bestätigten Kurzformen umgestellt
- `import_name`, Team-IDs, Spielezuordnungen, Helferzuordnungen, RLS und Policies unverändert gelassen
- Seed- und Supabase-Setup-Dokumentation auf die kompakten Teamnamen aktualisiert
- Auswahl-, Sammellösch-, Refresh-, Teilfehler-, Parallelitäts- und Import-Mapping-Tests ergänzt
- RB-1, RB-3, RB-4, RB-5 sowie `minimum_staff` bewusst nicht umgesetzt

## V24.0.6.0 – Sprint 3 Mobile UX / Responsive Fix
- Mobile Navigation als einklappbaren Drawer mit ausreichend großen Touch-Zielen umgesetzt
- KPI-Bereich mobil auf ein belastbares 2×2-Grid und Desktop weiterhin auf vier Spalten umgestellt
- Team- und Kategoriefilter mobil auf volle Breite gestapelt und den bekannten Body-Overflow beseitigt
- MatchCards für lange Team- und Gegnernamen sowie Rollen auf ein responsives 1-/2-/3-/5-Spaltenraster umgestellt
- Anwurfzeit aus `games.start_time` lokal als `HH:mm Uhr` auf Mobil und Desktop ergänzt
- Admin-Listen, Formulare, Dialoge, Login und Importansicht gegen schmale Viewports abgesichert
- Breite Importtabellen weiterhin ausschließlich innerhalb ihres begrenzten Containers horizontal scrollbar gehalten
- Dashboard-Spiele als kleine präsentationale RB-8-Korrektur chronologisch nach `start_time` sortiert
- Drei automatisierte Tests für lokale Datums-/Zeitformatierung ergänzt
- Keine Datenbank-, RLS-, Migrations- oder Importlogik geändert

## V24.0.5.6 – Sprint 2B
- Bestätigten Excel-Import für ausschließlich erneut geprüfte Heimspiele ergänzt
- Vor jeder Mutation vorhandene Spiele erneut geladen und Remote- sowie Dateiduplikate nochmals geprüft
- Zeilenweise Insert-Strategie mit exakten Payload-Feldern, Fortschritt und nachvollziehbaren Teilerfolgen umgesetzt
- Bestätigungsdialog, synchroner Mehrfachauslösungsschutz und verständlicher Abschlussbericht ergänzt
- Admin-Referenzdaten und Dashboard-Store nach erfolgreichen Imports ohne Seitenreload aktualisiert
- Freiwilliges Speichern manueller `import_name`-Zuordnungen ohne Überschreiben vorhandener Aliase vorbereitet
- Keine neue Spiele-Unique-Regel eingeführt, da ohne fachliche Spiel-ID keine zweifelsfrei belastbare Datenbankidentität belegt ist
- Zehn zusätzliche Workflow-, Duplikat-, Payload-, Fehler-, Refresh- und Alias-Tests ergänzt
- Die vollständige `Spiele.xlsx` bleibt bis zur ausdrücklichen Produktivfreigabe unangetastet

## V24.0.5.5 – Sprint 2A
- Geschützte Adminseite „Spielimport“ mit rein clientseitiger `.xlsx`-Dateiauswahl ergänzt
- Excel-Blätter, Spaltenüberschriften, Datum und Anwurfzeit robust normalisiert
- Importvorschau mit Statusübersicht, verständlichen Fehlern und responsive Tabelle mit horizontalem Scrollbereich umgesetzt
- Automatisches Team-Mapping über das neue nullable Feld `teams.import_name` ergänzt
- Eindeutige fallunabhängige Importnamen über einen partiellen Unique-Index abgesichert
- Vier anhand der echten Teamliste und `Spiele.xlsx` belegte Importnamen in Migration und Seed hinterlegt
- Fehlende Jugendteams `mD1`, `mD2`, `wC` und `wE` über eine reine Datenmigration und den Seed ergänzt
- Kein `teams.order_index` erfunden: Das Feld existiert weder im versionierten Schema noch in der aktuellen Instanz
- Lokales manuelles Mapping für alle gleichen Excel-Mannschaftsnamen umgesetzt
- Duplikate gegen vorhandene Supabase-Spiele und innerhalb derselben Datei erkannt
- Kein Schreiben auf `games` oder `teams` aus der Importvorschau; Import bleibt für Sprint 2B deaktiviert
- Neun automatisierte Parser-, Normalisierungs- und Negativtests mit Node Test ergänzt
- `read-excel-file` als einzige neue Laufzeitabhängigkeit ergänzt; die bevorzugte Bibliothek `xlsx` wegen ungefixter hoher Sicherheitsmeldungen verworfen

## V24.0.5.4 – Sprint 1D
- Admin-Spielverwaltung um Bearbeiten und bestätigtes Löschen erweitert
- `gameService` mit strukturierten Update-/Delete-Abläufen und begrenzten Schreib-Payloads vervollständigt
- Gemeinsames `GameForm` für Create und Edit mit vollständiger Vorbelegung
- Eindeutige Bearbeiten-/Löschen-Aktionen in Desktop- und Mobilansicht ergänzt
- Löschdialog mit Spielidentifikation und Hinweis auf kaskadierte Helfereintragungen umgesetzt
- Doppelklickschutz und verständliche Fehlerzustände für Update und Delete ergänzt
- Adminliste und Dashboard-Store werden nach jeder erfolgreichen Spielmutation ohne Seitenreload aktualisiert
- Bestehende Team- und Kategoriefilter bleiben beim Datenrefresh erhalten

## V24.0.5.3 – Sprint 1C.1
- Technische Platzhalterwerte in `helper_roles` durch offizielle Vereinswerte ersetzt
- Rollenbedarf für Aktive auf 1, 1, 2, 4 und 4 Plätze aktualisiert
- Rollenbedarf für Jugend auf 1, 1, 1, 2, 3, 1 und 1 Plätze aktualisiert
- Jugendrolle „Brezeln“ in „Brezeln / Sonstiges“ umbenannt
- Neue reine Datenmigration für bestehende Supabase-Projekte
- Seed-Daten für neu angelegte Datenbanken aktualisiert
- KPI „Offene Dienste“ auf die dynamische Summe der geladenen Rollenplätze umgestellt

## V24.0.5.3 – Sprint 1C
- Admin-Authentifizierung über Supabase Auth mit E-Mail und Passwort
- Adminfreigabe ausschließlich über `public.admin_users`
- Sichere, RLS-taugliche Funktion `public.is_admin()` mit begrenztem Ausführungsrecht
- Insert-, Update- und Delete-Policies für `games`, `teams` und `helper_roles` ausschließlich für freigeschaltete Admins
- Bestehende öffentliche Lese- und Helferrechte unverändert beibehalten
- Kontrollierte Login-Seite ohne Registrierung, Passwort-Reset oder Social Login
- Sessionprüfung beim App-Start und Reaktion auf Auth-Statusänderungen
- Geschützter Adminbereich ohne kurzzeitiges Anzeigen vor abgeschlossener Berechtigungsprüfung
- Logout mit sofortiger lokaler Sperrung und Rückkehr zum Dashboard
- Keine neue Routing- oder State-Abhängigkeit

## DB-0 – Reproduzierbare Supabase-Datenbankgrundlage
- Initiale Migration für `teams`, `games`, `helper_roles` und `helper_assignments`
- UUID-Schlüssel, Fremdschlüssel, Constraints, Zeitstempel und Indizes festgelegt
- `games.start_time` als `timestamptz` und `helper_roles.slots` als Mengenfeld bestätigt
- Nach Spiel-Löschung werden Helferzuordnungen kaskadiert entfernt; Team- und Rollenlöschungen mit Abhängigkeiten werden blockiert
- RLS für alle Tabellen mit öffentlichen Leserechten und öffentlichen Helferaktionen vorbereitet
- Keine anonymen Schreibrechte oder Policies für Spiele und andere Admin-Daten
- Anpassbare Beispielteams und vorläufige Rollen-Slot-Werte in `supabase/seed.sql`
- Einrichtungs- und Sicherheitsanleitung in `SUPABASE_SETUP.md`

## V24.0.5.1 – Sprint 1B
- Funktionales Formular zum Anlegen von Spielen im Adminbereich
- Mannschaftsauswahl aus der vorhandenen `teams`-Tabelle
- Validierung von Datum, Uhrzeit, Mannschaften und Heim-/Auswärtszuordnung
- Lokalzeitbewusste Umwandlung von Datum und Uhrzeit nach `start_time`
- Speichern ausschließlich über `gameService.createGame()`
- Sichtbare Lade-, Erfolgs- und Fehlerzustände mit Doppelklickschutz
- Automatischer Refresh der Adminliste nach erfolgreichem Anlegen
- Aktualisierung der Dashboard-Daten beim nächsten Öffnen
- Supabase-Konfiguration über Vite-Umgebungsvariablen und `.env.example`

## V24.0.5.1 – Sprint 1A.1
- Sprint-1A-Codepfad auf ungenutzte und unnötige Logik geprüft
- Doppelte Datenaufbereitung in GameTable zusammengeführt
- GameTable gegen fehlende games-Props abgesichert
- Redundante State-Updates beim Laden der Adminseite entfernt
- Dashboard-Fehlerbehandlung bewahrt vorhandene Daten und protokolliert Supabase-Fehler
- Unerwartete Promise-Fehler beim initialen Dashboard-Laden werden behandelt

## V24.0.5.1 – Sprint 1A
- Reload-freie Navigation zwischen Dashboard und Spieleverwaltung
- Aktiver Seitenzustand in der Sidebar
- Lesender Admin-Datenfluss über gameService
- Spiele und Teamdaten nach start_time sortiert geladen
- Responsive GameTable mit deutscher Datums- und Uhrzeitdarstellung
- Lade-, Fehler- und Leerzustand der Admin-Spieleübersicht
- Dashboard-Store normalisiert fehlgeschlagene Supabase-Daten auf leere Arrays

## STABILIZATION_01
- Rollensortierung über order_index
- trim() für Helfernamen
- Doppelte Einträge auf derselben Rolle verhindert
- Fehlerbehandlung beim Speichern/Löschen


## V24.0.5
- Grundstruktur Admin Games
- gameService hinzugefügt
- AdminGamesPage angelegt
