# Parete

App per Mac dove le foto si dispongono come stampe su una parete. Le stampe si raggruppano in riquadri colorati: dentro un riquadro ogni stampa ha un posto e un numero, e la serie si esporta in ordine (`mare-01.jpg`, `mare-02.jpg`…). Gli originali non si toccano mai.

Go e Wails 3, interfaccia in HTML, CSS e JavaScript senza framework. Più avanti la stessa interfaccia girerà anche su un server.

## Installare

Servono macOS 13 o più e un Mac con chip Apple. L'ultima versione è in [Releases](https://github.com/f-loren/parete-app/releases/latest). Le versioni dopo si installano dall'app: menu Parete › Informazioni su Parete.

L'app non è notarizzata da Apple: al primo avvio macOS può chiedere di confermare in Impostazioni di Sistema › Privacy e sicurezza.

## Documenti

- Specifica: `docs/SPEC.md` · Decisioni: `docs/INTENZIONI.md` · Percorso: `docs/PERCORSO.md`
- Disegno: `DESIGN.md`, `PRODUCT.md`
- Stato: `STATO.md`

Licenza: GNU AGPL-3.0 (`LICENSE`).

I pezzi dell'interfaccia sono di [PindotUI](https://github.com/f-loren/PindotUI), GNU AGPL-3.0 (`ui/pindot/LICENZA.txt`), copiati senza modifiche. Dentro: il carattere Jost (OFL, `ui/pindot/Jost-OFL.txt`), le icone Lucide (ISC, `ui/pindot/icone-LICENZA.txt`) e parti di Basecoat (MIT, `ui/pindot/BASECOAT-LICENZA.txt`).
