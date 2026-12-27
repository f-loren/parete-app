// ImageIO e la copia identica (immagini_darwin.m).
#pragma once
#include <stdbool.h>
#include <stddef.h>

typedef struct {
  long long larghezza, altezza; // già raddrizzate
  char *data, *frazione, *marca, *modello; // da liberare; NULL se non ci sono
} Intestazione;

typedef struct {
  void *dati; // da liberare
  size_t lunga;
} Uscita;

// Rendono 0 se va bene.
int leggi_intestazione(const char *percorso, Intestazione *fuori);
int fai_copie(const char *percorso, const int *lati, int quanti, Uscita *uscite);
int jpeg_ridotto(const char *percorso, int lato, bool togli_gps, Uscita *uscita);
int copia_file(const char *da, const char *a); // altrimenti errno
