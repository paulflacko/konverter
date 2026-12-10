# Roadmap – Konverter

Datei-Konverter für Bilder, PDF, Dokumente, Tabellen, Audio, Video, Archive und mehr. Läuft komplett im Browser (GitHub Pages, PWA): **Dateien werden nicht hochgeladen**.

Legende: `[x]` erledigt · `[ ]` offen · 🚧 in Arbeit

---

## v0.1 – Grundgerüst & MVP (Issue #1) ✅
- [x] Projekt-Setup: Vite + TypeScript, Vitest, Ordnerstruktur
- [x] Automatisches Deployment auf GitHub Pages per GitHub Actions
- [x] PWA: Manifest, Icons, Service Worker (offline)
- [x] Modulare Werkzeug-Architektur (jedes Werkzeug = eigenes Modul, wird erst bei Bedarf geladen)
- [x] Drag & Drop / Dateiauswahl für mehrere Dateien, Download einzeln oder als ZIP
- [x] Bilder: JPG ↔ PNG ↔ WebP, Größe ändern, Qualität einstellen, Handyfotos automatisch richtig gedreht (Metadaten wie GPS werden entfernt)
- [x] PDF: mehrere PDFs zusammenfügen
- [x] PDF: Bilder → PDF
- [x] PDF: Seiten drehen / löschen / einzelne Seiten extrahieren
- [x] Unit-Tests für die Kernfunktionen
- [x] Dark Mode, Handy-taugliches Layout

## v0.2 – Bilder komplett (Issue #3) ✅
- [x] ImageMagick als WebAssembly, wird erst bei Bedarf geladen (nicht im Offline-Vorabcache, danach gecacht)
- [x] Lesen: zusätzlich HEIC/HEIF (iPhone), TIFF, PSD, JPEG XL, SVG, ICO, TGA
- [x] Schreiben: zusätzlich AVIF, JPEG XL, GIF, BMP, TIFF, ICO
- [x] SVG → PNG/JPG/… in wählbarer Auflösung
- [x] Neues Werkzeug „Drehen, spiegeln, zuschneiden“ (Seitenverhältnisse 1:1, 4:3, 3:2, 16:9, Hochformate, A4)
- [x] Stapelverarbeitung mit gemeinsamen Einstellungen
- [x] Favicon-Generator (favicon.ico mit 16/32/48 px, PNGs, Apple-Touch-Icon, App-Icons, HTML-Schnipsel)

## v0.3 – PDF komplett (Issue #5) ✅
- [x] PDF → Bilder (PNG/JPG, 72/150/300 dpi, Seitenauswahl) mit pdf.js
- [x] PDF → Text (mit Hinweis, wenn es ein Scan ist)
- [x] OCR für Bilder und gescannte PDFs (tesseract.js, Deutsch/Englisch) – Worker, Kern und Sprachdaten lokal ausgeliefert
- [x] PDF teilen (jede Seite einzeln oder nach Abschnitten)
- [x] Seitenzahlen (3 Formate, Position, Deckblatt) und Wasserzeichen
- [ ] Später: Seiten sortieren per Drag & Drop mit Vorschau, PDF komprimieren, durchsuchbares PDF aus OCR

## v0.4 – Datenschutz & Tabellen (Issue #7) ✅
- [x] Metadaten anzeigen & entfernen (Fotos: GPS, Kamera, Aufnahmezeit … · PDF: Autor, Software, XMP)
- [x] Bereiche schwärzen, verpixeln oder weichzeichnen (Maus/Finger)
- [x] Text anonymisieren (E-Mail, Telefon, IBAN/Karte mit Prüfsumme, IP, Kennzeichen, Datum, Links)
- [x] CSV ↔ Excel (.xlsx) ↔ JSON (papaparse, read/write-excel-file statt SheetJS – MIT, aktuell auf npm)
- [x] CSV-Trennzeichen (; , Tab) und Zeichensatz (UTF-8 mit/ohne BOM, Windows-1252) umwandeln

## v0.4.x – Daten (später)
- [ ] JSON ↔ YAML ↔ XML ↔ TOML
- [ ] PDF schwärzen (Bereiche auf PDF-Seiten, als Bild neu gerendert)

## v0.5 – Audio & Video (ffmpeg.wasm)
- [ ] coi-serviceworker für Multithreading auf GitHub Pages
- [ ] Audio: MP3, WAV, FLAC, OGG, M4A/AAC, Opus; schneiden; Lautstärke normalisieren
- [ ] Tonspur aus Video extrahieren
- [ ] Video: MP4, WebM, MOV, MKV, AVI; Auflösung ändern; komprimieren; schneiden
- [ ] Video → GIF
- [ ] Fortschrittsanzeige und Abbrechen

## v0.6 – Dokumente
- [ ] DOCX, ODT, Markdown, HTML, EPUB, Text untereinander (Pandoc als WebAssembly)
- [ ] DOCX → PDF (vereinfacht im Browser)
- [ ] Optional: originalgetreues Office → PDF über eigenen Homeserver-Dienst (z. B. Gotenberg)

## v0.7 – Archive, 3D & Sonstiges
- [ ] ZIP erstellen/entpacken, 7z/RAR/TAR entpacken (libarchive.js)
- [ ] 3D: STL ↔ OBJ ↔ 3MF mit Vorschau
- [ ] Schriften: TTF ↔ WOFF2
- [ ] Base64 kodieren/dekodieren, Prüfsummen (SHA-256, MD5), Zeichensatz umwandeln

## Später / Ideen
- [ ] Linting/Formatierung (ESLint, Prettier)
- [ ] Ende-zu-Ende-Tests im Browser (Playwright) in der CI
- [ ] „Was kann ich mit dieser Datei machen?“ – automatische Vorschläge nach Dateityp
- [ ] Verlauf der Einstellungen pro Werkzeug
- [ ] Teilen-Ziel der PWA (Dateien vom Handy direkt an den Konverter senden)

---

## Änderungsprotokoll
- 2026-12-10: Roadmap angelegt.
- 2026-12-10: v0.1 umgesetzt (PR zu Issue #1): Werkzeug-Registry mit Lazy Loading, Bilder umwandeln, Bilder → PDF, PDFs zusammenfügen, PDF-Seiten bearbeiten, ZIP-Download, PWA, 10 Tests.
