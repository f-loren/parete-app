// La chiave pubblica con cui l'app verifica le versioni nuove: la leggono l'app e app/firma.
package pubblica

// Chiave ed25519 in base64. La privata è il segreto PARETE_CHIAVE del repository. Se cambia, le app già
// installate rifiutano le versioni nuove e si aggiornano a mano.
const Chiave = "t1lVu5KdRWrCvTZCNbjPZr+UbuSaF+qmXXbF2lIhs40="
