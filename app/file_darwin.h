// Chi è un file: UUID del volume e segnalibri di macOS (file_darwin.m).
#pragma once
#include "immagini_darwin.h"

char *uuid_del_volume(const char *percorso);  // da liberare; NULL se non ne ha
Uscita segnalibro_crea(const char *percorso); // dati NULL se non riesce
// Dove porta, da liberare, o NULL. Senza finestre di macOS e senza montare dischi.
char *segnalibro_risolvi(const void *dati, size_t lunga, bool *vecchio);
