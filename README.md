# Quadretti

App gratuita per iPad per prendere appunti e studiare. È una web app: niente App Store, account, pubblicità o server.

## Metterla sull'iPad

1. L’app è su https://gmpippobaudo.github.io/quadretti/
2. Apri l’indirizzo in Safari sull'iPad.
3. Condividi > Aggiungi alla schermata Home.

Dopo la prima apertura funziona anche senza rete. Serve iPadOS 16.4 o successivo.

## File

- `data.js`: archivio sul dispositivo (IndexedDB), backup
- `ink.js`: tratti, carta, PDF, forme, esportazione
- `editor.js`: Apple Pencil, strumenti, lazo, audio sincronizzato
- `indice.js`: indice della nota
- `app.js`: schermata principale, timer
- `sw.js`: uso offline. A ogni aggiornamento cambia il numero in `V`.

## Licenze incluse

PDF.js 3.11.174 (Apache 2.0). Caratteri Gabarito, Figtree e Patrick Hand (SIL Open Font License 1.1).
