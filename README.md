# Wallet

Wallet è un'applicazione web per la gestione delle finanze personali. Tiene separati il conto e i contanti, registra in automatico gli abbonamenti, prevede il saldo di fine mese e tiene traccia degli obiettivi di acquisto. Segue il tema chiaro o scuro del dispositivo oppure quello scelto nelle impostazioni, permette di scegliere tra sette colori pastello e può essere installata sulla schermata Home come una normale app.

**Indirizzo:** https://acbruni.github.io/wallet/

## Sezioni

Il menu comprende tre sezioni e le impostazioni. Su telefono è collocato in basso, sul computer in alto; il titolo della pagina è centrato in cima.

### Conto

- **Saldo del conto**, con entrate e uscite del mese corrente e saldo previsto a fine mese
- **IBAN (facoltativo):** per ogni conto si può salvare l'IBAN, che viene verificato e mostrato sotto il saldo con un pulsante per condividerlo o copiarlo.
- **Più conti (facoltativo):** dalle Impostazioni si può aggiungere un secondo conto, con un nome e il suo saldo iniziale; da quel momento la pagina Conto diventa una lista di conti apribili uno alla volta, ciascuno con saldo, abbonamenti, movimenti e storico propri. Con un conto solo la pagina resta com'era
- **Abbonamenti:** uscite fisse mensili o annuali, registrate automaticamente a ogni scadenza, con il costo mensile complessivo. Una modifica può essere salvata come **Nuovo prezzo**, valida dal prossimo addebito senza alterare lo storico, oppure come **Modifica**, che corregge anche i movimenti già registrati. Eliminando un abbonamento vengono rimossi anche tutti i movimenti che ha generato
- **Mese in corso**, nella sezione *Movimenti*, come tendina con la ripartizione delle uscite per categoria, i filtri per entrate e uscite e l'elenco dei movimenti
- **Storico** in una pagina dedicata, con la ricerca tra tutti i movimenti, compresi quelli del mese in corso, e l'elenco degli anni dal più recente; ogni anno apre una propria pagina in cui i mesi sono tendine con la stessa struttura del mese in corso. Ogni movimento può essere modificato o eliminato, e l'eliminazione si riflette ovunque. La modifica di un addebito generato da un abbonamento vale soltanto per quel mese e non viene sovrascritta da successive modifiche dell'abbonamento

### Contanti

- **Saldo del denaro liquido**, separato dai movimenti digitali
- **Entrate e uscite in contanti** del mese corrente, con il mese in corso a tendina
- **Storico dedicato**, organizzato come quello del conto, con ricerca, anni e mesi

### Salvadanaio

- **Obiettivi** di acquisto, suddivisi tra in corso, raggiunti e acquistati, ciascuno con la cifra da raggiungere, quanto è già stato accantonato, quanto manca e la percentuale raggiunta. Un obiettivo raggiunto può essere segnato come acquistato indicando il metodo di pagamento (contanti o uno dei conti) e la data: l'uscita corrispondente viene registrata con la categoria Obiettivi e scalata dal saldo
- **Link facoltativo** al prodotto, che si apre in una nuova scheda dall'icona accanto al nome

### Impostazioni

Le impostazioni sono organizzate come un elenco di voci, ciascuna con una propria pagina:

- ricerca tra le voci delle impostazioni
- scelta del colore dell'interfaccia tra sette tonalità pastello e del tema chiaro, scuro o automatico, sincronizzati su tutti i dispositivi quando GitHub è collegato
- account GitHub e sincronizzazione manuale
- saldo iniziale dei conti e dei contanti, con possibilità di aggiungere, rinominare o eliminare un conto
- esportazione in CSV, backup completo e importazione; dai file CSV vengono saltati i movimenti già presenti, così da evitare duplicati
- cancellazione completa dei dati, locali o sincronizzati
- tour guidato dell'applicazione, con una banconota animata che accompagna passo passo tra le sezioni e può essere interrotto in qualsiasi momento
- guida all'uso, informativa sulla privacy e collegamento al codice sorgente

## Gestione dei dati e privacy

Il codice sorgente di Wallet è pubblico, alle condizioni indicate nella sezione Licenza; l'applicazione non dispone di alcun server. Questo repository contiene esclusivamente il codice dell'applicazione.

Al primo avvio è possibile scegliere dove conservare i propri movimenti:

- **Solo sul dispositivo.** Non è richiesto alcun account; i dati possono essere esportati in qualsiasi momento.
- **In un repository privato GitHub.** I dati vengono sincronizzati tra tutti i dispositivi e ogni modifica è registrata nella cronologia del repository.

In entrambi i casi i dati non transitano da server di terze parti e non vengono raccolti, analizzati o condivisi. Anche i conti aggiuntivi e gli obiettivi stanno nello stesso posto degli altri dati e vengono cancellati con **Cancella tutto**. Il token di accesso a GitHub è conservato esclusivamente sul dispositivo. Anche i caratteri tipografici sono inclusi nell'applicazione: il sito non effettua richieste a servizi esterni, a parte GitHub quando la sincronizzazione è attiva. Il colore e il tema scelti per l'interfaccia sono salvati sul dispositivo e, se la sincronizzazione è attiva, anche nel file dei dati, così da valere su tutti i dispositivi collegati; **Cancella tutto** li rimuove dal file insieme al resto. I link associati agli obiettivi non vengono visitati automaticamente: il sito indicato è aperto soltanto su richiesta, toccando l'apposita icona. Eventuali parametri di tracciamento presenti nel link sono conservati così come inseriti e vengono letti dal sito di destinazione solo al momento dell'apertura.

In fondo alle Impostazioni, **Cancella tutto** elimina movimenti, abbonamenti, conti, saldi iniziali e obiettivi. Se la sincronizzazione è attiva, svuota anche il file nella repository privata, e la cancellazione si estende così a tutti i dispositivi collegati; al termine GitHub viene scollegato e il token rimosso. La cronologia della repository conserva però le versioni precedenti del file: per eliminarle del tutto occorre cancellare la repository da GitHub e revocare il token.

### Configurazione della sincronizzazione

1. Creare un repository **privato** denominato `wallet-dati`.
2. Generare un *fine-grained personal access token* limitato al solo repository dei dati, con il permesso **Contents: Read and write** e scadenza di un anno.
3. Nell'applicazione, aprire **Impostazioni → Account GitHub** e inserire nome utente e token.

La pagina **Account GitHub** dell'applicazione riporta gli stessi passaggi in dettaglio, con collegamenti che precompilano sia il repository sia il token.

Per configurare ulteriori dispositivi non occorre ripetere la procedura: sul dispositivo già collegato si sceglie **Collega un altro dispositivo**, che mostra un codice QR e il relativo link; sul nuovo dispositivo, in **Impostazioni → Account GitHub**, si preme **Inquadra il codice QR** oppure si incolla il link. La lettura avviene all'interno dell'applicazione, quindi funziona anche quando Wallet è installata sulla schermata Home, che su iPhone conserva i dati separatamente da Safari. La fotocamera viene attivata solo per la lettura del codice e le immagini non vengono salvate né trasmesse.

> **Attenzione:** il codice QR e il link contengono il token di accesso a GitHub, quindi vanno trattati come una password: non vanno mostrati, fotografati o inviati ad altri. Se si sospetta che qualcuno l'abbia visto, è bene revocare il token dalle impostazioni di GitHub e crearne uno nuovo.

La sincronizzazione avviene all'apertura dell'app, al ritorno sull'app e periodicamente mentre è in uso; può essere avviata manualmente da **Impostazioni → Sincronizza ora**.

## Installazione e piattaforme

- **iPhone e iPad:** in Safari, *Condividi → Aggiungi alla schermata Home*.
- **Android:** in Chrome, *menu → Installa app*.
- **Mac:** in Safari, *File → Aggiungi al Dock*.

L'icona installata corrisponde al tema attivo al momento dell'aggiunta: nera con il tema scuro, chiara con il tema chiaro. I sistemi operativi non consentono alle applicazioni web di cambiare icona automaticamente al variare del tema.

L'interfaccia si adatta al sistema operativo: su iPhone, iPad e Mac adotta lo stile Apple, con una barra di navigazione flottante e semitrasparente in basso, a forma di capsula e con le sole icone; su Android segue Material 3, con indicatori di navigazione, pannelli dal basso, supporto al tasto Indietro e scorciatoie sull'icona dell'app. Sul computer le sezioni sono raggiungibili anche dalla tastiera. Nell'applicazione installata sulla schermata Home, trascinando verso il basso dall'inizio di una pagina, l'applicazione sincronizza i dati e verifica la presenza di una nuova versione: se disponibile la scarica e si ricarica, altrimenti segnala che è già aggiornata.

## Sviluppo

```sh
npm install
npm run dev
```

Tecnologie: React, TypeScript, Vite, Tailwind CSS. Il carattere Outfit, rilasciato con licenza SIL Open Font License 1.1, è distribuito insieme all'applicazione; le icone provengono da Lucide (licenza ISC), la generazione e la lettura dei codici QR si basano su qrcode-generator (licenza MIT) e jsQR (licenza Apache 2.0). Le illustrazioni fanno parte del progetto.

La pubblicazione su GitHub Pages avviene automaticamente a ogni push sul branch `main`.

## Manutenzione

- **Dipendenze:** Dependabot verifica il primo giorno di ogni mese la presenza di aggiornamenti per le librerie e per le GitHub Actions e, se necessario, apre una pull request. In caso di errori di compilazione la pubblicazione si interrompe e il sito resta alla versione precedente.
- **Token:** il token di sincronizzazione ha una scadenza (un anno, se creato dal collegamento dell'applicazione). Alla scadenza, e quando possibile nei quattordici giorni precedenti, un avviso invita a rigenerarlo seguendo i passaggi della pagina **Account GitHub**; nel frattempo i dati restano disponibili sul dispositivo.
- **Compatibilità dei dati:** il file dei dati riporta un numero di versione; le versioni precedenti vengono lette e convertite automaticamente.

## Licenza

Il codice sorgente, le illustrazioni e il nome Wallet sono distribuiti con licenza [PolyForm Noncommercial 1.0.0](LICENSE). L'uso, la copia e la modifica sono consentiti per scopi non commerciali, come l'uso personale, lo studio, la ricerca e le attività di enti senza scopo di lucro. Qualsiasi uso commerciale, inclusa la vendita dell'applicazione o di versioni derivate, richiede l'autorizzazione dell'autore. Le copie ottenute in precedenza con licenza ISC restano soggette a quella licenza. I componenti di terze parti indicati sopra conservano le rispettive licenze.
