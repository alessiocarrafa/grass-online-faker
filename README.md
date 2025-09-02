# Grass Proxy Network Client

Una applicazione Node.js per connettersi alla rete proxy Grass, gestendo autenticazione, inoltro di richieste HTTP e mantenimento di connessioni persistenti con riconnessione automatica.

> **🌐 Sito ufficiale Grass**: [https://app.grass.io](https://app.grass.io)

## 📖 Cos'è Grass?

Grass è una rete proxy decentralizzata che consente agli utenti di condividere la propria larghezza di banda inutilizzata in cambio di ricompense. Questo client Node.js si connette alla rete Grass e partecipa al network fornendo capacità di proxy per altri utenti della rete.

## 🚀 Caratteristiche

- **Gestione connessioni WebSocket** con riconnessione automatica
- **Supporto proxy SOCKS5** per connessioni anonime
- **Inoltro richieste HTTP** per il network Grass
- **Sistema di autenticazione** completo
- **Monitoraggio della salute** della connessione con ping/pong
- **Logging completo** con Pino per debugging e monitoring
- **Gestione errori** robusta e recovery automatico
- **Shutdown graceful** con gestione dei segnali

## 📋 Prerequisiti

- Node.js 16.x o superiore
- npm o yarn
- Account Grass registrato su [app.grass.io](https://app.grass.io)
- User ID Grass valido (ottenibile dal dashboard)
- Accesso a un proxy SOCKS5 (opzionale ma raccomandato per privacy)

## 🛠️ Installazione

1. Clona il repository:
```bash
git clone https://github.com/alessiocarrafa/grass-online-faker.git
cd grass-online-faker
```

2. Installa le dipendenze:
```bash
npm install
```

3. **Ottieni il tuo USER_ID da Grass**:
   - Vai su [app.grass.io](https://app.grass.io)
   - Registrati o accedi al tuo account
   - Nel dashboard, trova il tuo User ID
   - Copia l'ID per usarlo come parametro

## 🎯 Utilizzo

### Comandi disponibili

```bash
# Avvio con proxy SOCKS5
npm start

# Avvio senza proxy (connessione diretta)
npm run start-no-proxy

# Avvio con logging debug dettagliato
npm run start-debug

# Avvio con logging minimo (solo errori)
npm run start-silent
```

### Avvio manuale

```bash
# Con proxy SOCKS5
node index.js [USER_ID] [SOCKS5_PROXY]

# Senza proxy
node index.js [USER_ID]
```

#### Parametri

- `USER_ID`: Il tuo ID utente Grass (richiesto)
  - Ottenibile dal tuo dashboard su [app.grass.io](https://app.grass.io)
  - Esempio: `2efc3IZMPN6Zg2K6YJ778ihM263`
- `SOCKS5_PROXY`: URL del proxy SOCKS5 nel formato `socks5://username:password@host:port` (opzionale)
  - Raccomandato per privacy e anonimato
  - Migliora le performance della rete

### Esempi

```bash
# Esempio con proxy
node index.js 2efc3IZMPN6Zg2K6YJ778ihM263 socks5://user:pass@proxy.example.com:1080

# Esempio senza proxy
node index.js 2efc3IZMPN6Zg2K6YJ778ihM263
```

## ⚙️ Configurazione

### Variabili d'ambiente

- `LOG_LEVEL`: Livello di logging (`debug`, `info`, `warn`, `error`)
  - Default: `info`
  - Esempio: `LOG_LEVEL=debug node index.js ...`

### Configurazione interna

La configurazione è centralizzata nell'oggetto `CONFIG` in `index.js`:

```javascript
const CONFIG = {
  // Endpoint WebSocket
  WEBSOCKET_URLS: [
    'wss://proxy.wynd.network:4650', 
    'wss://proxy.wynd.network:4444'
  ],
  
  // Impostazioni connessione
  RECONNECT_DELAY: 5000,        // Ritardo riconnessione (ms)
  PING_INTERVAL: 20 * 1000,     // Intervallo ping (ms)
  MESSAGE_TIMEOUT: 29,          // Timeout massimo senza messaggi (s)
  SAFE_SEND_MAX_FAILS: 3,       // Max tentativi safeSend falliti
  
  // Metadati applicazione
  APP_VERSION: '3.3.2',
  DEVICE_TYPE: 'extension',
  
  // User Agent per richieste HTTP
  USER_AGENT: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ...'
};
```

## 📊 Logging

L'applicazione utilizza [Pino](https://github.com/pinojs/pino) per il logging strutturato con i seguenti livelli:

- **debug**: Informazioni dettagliate per debugging
- **info**: Informazioni generali sull'operazione
- **warn**: Avvisi per situazioni anomale ma non critiche
- **error**: Errori che richiedono attenzione

### Formato log

```json
{
  "level": 30,
  "time": "2024-01-15 10:30:45",
  "msg": "WebSocket connection established successfully",
  "url": "wss://proxy.wynd.network:4650",
  "attempt": 1,
  "proxy": "socks5://user:pass@proxy.example.com:1080"
}
```

## 🔧 Architettura

### Componenti principali

1. **AppState**: Gestione dello stato dell'applicazione
2. **WebSocketManager**: Gestione delle connessioni WebSocket
3. **RPC Handlers**: Gestori per i diversi tipi di messaggio
4. **HTTP Request Handler**: Inoltro delle richieste HTTP

### Flusso operativo

1. **Inizializzazione**: Setup del logger e dello stato
2. **Connessione**: Stabilimento della connessione WebSocket
3. **Autenticazione**: Invio delle credenziali al network
4. **Operazione**: Gestione ping/pong e inoltro richieste
5. **Recovery**: Riconnessione automatica in caso di problemi

### Gestione degli errori

- **Riconnessione automatica** per disconnessioni di rete
- **Timeout management** per richieste HTTP
- **Retry logic** con backoff per operazioni critiche
- **Graceful shutdown** su segnali di sistema

## 🚨 Troubleshooting

### Problemi comuni

#### Connessione fallita
```
Error: WebSocket connection failed
```
**Soluzione**: Verifica la connessione internet e i parametri del proxy

#### Proxy non raggiungibile
```
Error: SOCKS5 proxy connection failed
```
**Soluzione**: Controlla le credenziali e l'endpoint del proxy

#### Autenticazione fallita
```
Error: Authentication failed
```
**Soluzione**: Verifica che l'USER_ID sia valido

### Debug avanzato

Per debugging dettagliato:

```bash
LOG_LEVEL=debug node index.js [USER_ID] [PROXY]
```

Questo mostrerà:
- Tutti i messaggi WebSocket in entrata/uscita
- Dettagli delle richieste HTTP
- Informazioni sullo stato delle connessioni
- Timer e intervalli attivi

## 📈 Monitoraggio

### Metriche importanti

- **Connection attempts**: Numero di tentativi di connessione
- **Message frequency**: Frequenza dei messaggi ricevuti
- **HTTP request latency**: Latenza delle richieste HTTP
- **Reconnection frequency**: Frequenza delle riconnessioni

### Health checks

L'applicazione implementa diversi controlli di salute:

- **Ping/Pong**: Verifica la connessione ogni 20 secondi
- **Message timeout**: Riconnessione se nessun messaggio per 29 secondi
- **Send failures**: Riconnessione dopo 3 invii falliti consecutivi

## 🔒 Sicurezza

### Best practices implementate

- **No hardcoded credentials**: Tutte le credenziali tramite parametri
- **Timeout su richieste HTTP**: Prevenzione di hanging requests
- **Input validation**: Validazione dei messaggi ricevuti
- **Error isolation**: Gli errori non propagano al livello superiore

### Raccomandazioni

- Usa sempre un proxy SOCKS5 per anonimizzare le connessioni
- Monitora i log per attività sospette
- Mantieni aggiornate le dipendenze

## 🤝 Contribuire

1. Fork del repository
2. Crea un branch per la feature (`git checkout -b feature/AmazingFeature`)
3. Commit delle modifiche (`git commit -m 'Add some AmazingFeature'`)
4. Push del branch (`git push origin feature/AmazingFeature`)
5. Apri una Pull Request

## 📄 Licenza

Questo progetto è rilasciato sotto licenza ISC. Vedi il file `LICENSE` per dettagli.

## 🙏 Ringraziamenti

- **[Grass Network](https://app.grass.io)** per l'infrastruttura proxy decentralizzata
- **Pino** per il sistema di logging
- **axios** per le richieste HTTP
- **ws** per la gestione WebSocket

## 🔗 Link Utili

- **Sito ufficiale**: [https://app.grass.io](https://app.grass.io)
- **Dashboard utente**: Accedi al tuo account per ottenere l'USER_ID
- **Documentazione API**: Disponibile nel dashboard sviluppatori
- **Supporto**: Contatta il team Grass per assistenza

---

**Nota**: Questo software è fornito "as is" senza garanzie. L'uso è a proprio rischio e responsabilità. Assicurati di rispettare i termini di servizio di Grass Network.
