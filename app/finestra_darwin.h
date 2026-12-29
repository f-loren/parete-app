// La parte di macOS della finestra e dell'uscita (finestra_darwin.m).
#pragma once
#include <stdbool.h>

// «Riduci trasparenza» nelle impostazioni di accessibilità del Mac.
bool senza_trasparenza(void);

// Sul thread principale.
void prepara_finestra(void *finestra, int larghezza, int altezza, int minima_larghezza, int minima_altezza); // NSWindow*, una volta sola
bool nel_pannello(const char *comando);
void chiudi_fogli(void);
void sposta_finestra(void);
void ingrandisci_finestra(void);

// Da qualunque thread, senza aspettare.
void chiama_pagina(const char *codice);
void fuoco_pagina(void);
void rispondi_uscita(bool esci);

// applicationShouldTerminate: di Wails diventa il nostro. Falso se Wails non l'ha più.
bool sostituisci_uscita(void);
