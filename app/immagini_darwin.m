// ImageIO: copie in JPEG raddrizzate secondo l'EXIF, sRGB a 8 bit su fondo bianco, e il JPEG dell'esportazione coi dati di
// scatto. Gli oggetti Core Foundation si rilasciano a mano (ARC non li tocca); ogni funzione chiamata
// da Go ha il suo @autoreleasepool, perché i thread di Go non ne hanno uno.
#import <Foundation/Foundation.h>
#include <CoreGraphics/CoreGraphics.h>
#include <ImageIO/ImageIO.h>
#include <copyfile.h>
#include <errno.h>
#include <stdlib.h>
#include <string.h>
#include "immagini_darwin.h"

static const double QUALITA_COPIE = 0.85;
static const double QUALITA_ESPORTA = 0.9;

static CGImageSourceRef sorgente(const char *percorso) {
  CFURLRef url = CFURLCreateFromFileSystemRepresentation(NULL, (const UInt8 *)percorso, strlen(percorso), false);
  if (!url) return NULL;
  CGImageSourceRef s = CGImageSourceCreateWithURL(url, NULL);
  CFRelease(url);
  return s;
}

// Tutto ciò che ImageIO sa dell'immagine, dalle intestazioni. Da rilasciare.
static CFDictionaryRef proprieta(const char *percorso) {
  CGImageSourceRef s = sorgente(percorso);
  if (!s) return NULL;
  CFDictionaryRef p = CGImageSourceCopyPropertiesAtIndex(s, 0, NULL);
  CFRelease(s);
  return p;
}

static CFDictionaryRef sotto(CFDictionaryRef d, CFStringRef chiave) {
  CFTypeRef v = CFDictionaryGetValue(d, chiave);
  return v && CFGetTypeID(v) == CFDictionaryGetTypeID() ? (CFDictionaryRef)v : NULL;
}

static long long intero(CFDictionaryRef d, CFStringRef chiave) {
  CFTypeRef v = CFDictionaryGetValue(d, chiave);
  long long n = 0;
  if (!v || CFGetTypeID(v) != CFNumberGetTypeID() || !CFNumberGetValue((CFNumberRef)v, kCFNumberLongLongType, &n)) return 0;
  return n;
}

static char *in_c(CFStringRef s) {
  CFIndex n = CFStringGetMaximumSizeForEncoding(CFStringGetLength(s), kCFStringEncodingUTF8) + 1;
  char *c = malloc(n);
  if (c && !CFStringGetCString(s, c, n, kCFStringEncodingUTF8)) {
    free(c);
    return NULL;
  }
  return c;
}

static char *testo(CFDictionaryRef d, CFStringRef chiave) {
  if (!d) return NULL;
  CFTypeRef v = CFDictionaryGetValue(d, chiave);
  return v && CFGetTypeID(v) == CFStringGetTypeID() ? in_c((CFStringRef)v) : NULL;
}

int leggi_intestazione(const char *percorso, Intestazione *fuori) {
  @autoreleasepool {
    CFDictionaryRef tutte = proprieta(percorso);
    if (!tutte) return -1;
    long long w = intero(tutte, kCGImagePropertyPixelWidth);
    long long h = intero(tutte, kCGImagePropertyPixelHeight);
    if (w <= 0 || h <= 0 || w > UINT32_MAX || h > UINT32_MAX) {
      CFRelease(tutte);
      return -1;
    }
    // Gli orientamenti da 5 a 8 sono coricati.
    long long giro = intero(tutte, kCGImagePropertyOrientation);
    fuori->larghezza = giro >= 5 && giro <= 8 ? h : w;
    fuori->altezza = giro >= 5 && giro <= 8 ? w : h;
    CFDictionaryRef exif = sotto(tutte, kCGImagePropertyExifDictionary);
    CFDictionaryRef tiff = sotto(tutte, kCGImagePropertyTIFFDictionary);
    fuori->data = testo(exif, kCGImagePropertyExifDateTimeOriginal);
    fuori->frazione = testo(exif, kCGImagePropertyExifSubsecTimeOriginal);
    fuori->marca = testo(tiff, kCGImagePropertyTIFFMake);
    fuori->modello = testo(tiff, kCGImagePropertyTIFFModel);
    CFRelease(tutte);
    return 0;
  }
}

// Disegna l'immagine, alla misura data, in un contesto sRGB a 8 bit su fondo bianco.
static CGImageRef in_srgb(CGImageRef immagine, size_t w, size_t h) {
  CGColorSpaceRef srgb = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
  if (!srgb) return NULL;
  CGContextRef c = CGBitmapContextCreate(NULL, w, h, 8, 0, srgb, (uint32_t)kCGImageAlphaNoneSkipLast);
  CGColorSpaceRelease(srgb);
  if (!c) return NULL;
  CGRect tutto = CGRectMake(0, 0, w, h);
  CGContextSetRGBFillColor(c, 1, 1, 1, 1);
  CGContextFillRect(c, tutto);
  CGContextSetInterpolationQuality(c, kCGInterpolationHigh);
  CGContextDrawImage(c, tutto, immagine);
  CGImageRef fuori = CGBitmapContextCreateImage(c);
  CGContextRelease(c);
  return fuori;
}

static CGImageRef decodifica(const char *percorso, int lato) {
  CGImageSourceRef s = sorgente(percorso);
  if (!s) return NULL;
  long long massimo = lato;
  CFNumberRef n = CFNumberCreate(NULL, kCFNumberLongLongType, &massimo);
  const void *chiavi[] = {kCGImageSourceCreateThumbnailFromImageAlways, kCGImageSourceCreateThumbnailWithTransform,
                          kCGImageSourceThumbnailMaxPixelSize, kCGImageSourceShouldCache};
  const void *valori[] = {kCFBooleanTrue, kCFBooleanTrue, n, kCFBooleanFalse};
  CFDictionaryRef opzioni = CFDictionaryCreate(NULL, chiavi, valori, 4, &kCFTypeDictionaryKeyCallBacks,
                                               &kCFTypeDictionaryValueCallBacks);
  CGImageRef mini = CGImageSourceCreateThumbnailAtIndex(s, 0, opzioni);
  CFRelease(opzioni);
  CFRelease(n);
  CFRelease(s);
  if (!mini) return NULL;
  CGImageRef fuori = in_srgb(mini, CGImageGetWidth(mini), CGImageGetHeight(mini));
  CGImageRelease(mini);
  return fuori;
}

// Rimpicciolisce sul lato lungo, senza ingrandire.
static CGImageRef ridotta(CGImageRef immagine, int lato) {
  size_t w = CGImageGetWidth(immagine), h = CGImageGetHeight(immagine);
  double scala = (double)lato / (double)(w > h ? w : h);
  if (scala > 1) scala = 1;
  size_t rw = (size_t)llround(w * scala), rh = (size_t)llround(h * scala);
  return in_srgb(immagine, rw ? rw : 1, rh ? rh : 1);
}

// Un JPEG con la qualità data e, in più, le proprietà di `altre` (può essere NULL).
static int jpeg(CGImageRef immagine, double qualita, CFDictionaryRef altre, Uscita *uscita) {
  CFMutableDataRef dati = CFDataCreateMutable(NULL, 0);
  if (!dati) return -1;
  CGImageDestinationRef d = CGImageDestinationCreateWithData(dati, CFSTR("public.jpeg"), 1, NULL);
  if (!d) {
    CFRelease(dati);
    return -1;
  }
  CFMutableDictionaryRef opzioni =
      altre ? CFDictionaryCreateMutableCopy(NULL, 0, altre)
            : CFDictionaryCreateMutable(NULL, 0, &kCFTypeDictionaryKeyCallBacks, &kCFTypeDictionaryValueCallBacks);
  CFNumberRef q = CFNumberCreate(NULL, kCFNumberDoubleType, &qualita);
  CFDictionarySetValue(opzioni, kCGImageDestinationLossyCompressionQuality, q);
  CGImageDestinationAddImage(d, immagine, opzioni);
  int esito = -1;
  if (CGImageDestinationFinalize(d)) {
    size_t lunga = (size_t)CFDataGetLength(dati);
    uscita->dati = malloc(lunga);
    if (uscita->dati) {
      memcpy(uscita->dati, CFDataGetBytePtr(dati), lunga);
      uscita->lunga = lunga;
      esito = 0;
    }
  }
  CFRelease(q);
  CFRelease(opzioni);
  CFRelease(d);
  CFRelease(dati);
  return esito;
}

// Si decodifica una volta sola, al primo lato; le altre si ricavano da quella.
int fai_copie(const char *percorso, const int *lati, int quanti, Uscita *uscite) {
  @autoreleasepool {
    CGImageRef grande = decodifica(percorso, lati[0]);
    if (!grande) return -1;
    int esito = jpeg(grande, QUALITA_COPIE, NULL, &uscite[0]);
    for (int i = 1; esito == 0 && i < quanti; i++) {
      CGImageRef piccola = ridotta(grande, lati[i]);
      esito = piccola ? jpeg(piccola, QUALITA_COPIE, NULL, &uscite[i]) : -1;
      CGImageRelease(piccola);
    }
    CGImageRelease(grande);
    return esito;
  }
}

// Il dizionario `chiave` dell'originale, da poter cambiare; vuoto se non c'è.
static CFMutableDictionaryRef copia_di(CFDictionaryRef tutte, CFStringRef chiave) {
  CFDictionaryRef originale = sotto(tutte, chiave);
  return originale
             ? CFDictionaryCreateMutableCopy(NULL, 0, originale)
             : CFDictionaryCreateMutable(NULL, 0, &kCFTypeDictionaryKeyCallBacks, &kCFTypeDictionaryValueCallBacks);
}

// Solo EXIF, TIFF, IPTC e (se si vuole) GPS: il blocco XMP, che può avere coordinate, non passa.
// shortcut: restano fuori anche le parole che stanno solo nell'XMP e le note del costruttore; se
// servono, si copiano con CGImageMetadata togliendo una per una le voci con la posizione.
int jpeg_ridotto(const char *percorso, int lato, bool togli_gps, Uscita *uscita) {
  @autoreleasepool {
    CGImageRef immagine = decodifica(percorso, lato);
    if (!immagine) return -1;
    CFDictionaryRef tutte = proprieta(percorso);
    if (!tutte) {
      CGImageRelease(immagine);
      return -1;
    }
    long long uno = 1, w = (long long)CGImageGetWidth(immagine), h = (long long)CGImageGetHeight(immagine);
    // I pixel sono già dritti: senza questo, chi apre il file lo ruota una seconda volta.
    CFNumberRef dritta = CFNumberCreate(NULL, kCFNumberLongLongType, &uno);
    CFNumberRef x = CFNumberCreate(NULL, kCFNumberLongLongType, &w);
    CFNumberRef y = CFNumberCreate(NULL, kCFNumberLongLongType, &h);

    CFMutableDictionaryRef exif = copia_di(tutte, kCGImagePropertyExifDictionary);
    CFDictionarySetValue(exif, kCGImagePropertyExifPixelXDimension, x);
    CFDictionarySetValue(exif, kCGImagePropertyExifPixelYDimension, y);
    // 1 = sRGB: l'originale poteva dire «non calibrato» (Adobe RGB).
    CFDictionarySetValue(exif, kCGImagePropertyExifColorSpace, dritta);
    CFMutableDictionaryRef tiff = copia_di(tutte, kCGImagePropertyTIFFDictionary);
    CFDictionarySetValue(tiff, kCGImagePropertyTIFFOrientation, dritta);
    CFDictionaryRef iptc = sotto(tutte, kCGImagePropertyIPTCDictionary);
    CFDictionaryRef gps = togli_gps ? NULL : sotto(tutte, kCGImagePropertyGPSDictionary);

    CFMutableDictionaryRef altre =
        CFDictionaryCreateMutable(NULL, 0, &kCFTypeDictionaryKeyCallBacks, &kCFTypeDictionaryValueCallBacks);
    CFDictionarySetValue(altre, kCGImagePropertyOrientation, dritta);
    CFDictionarySetValue(altre, kCGImagePropertyExifDictionary, exif);
    CFDictionarySetValue(altre, kCGImagePropertyTIFFDictionary, tiff);
    if (iptc) CFDictionarySetValue(altre, kCGImagePropertyIPTCDictionary, iptc);
    if (gps) CFDictionarySetValue(altre, kCGImagePropertyGPSDictionary, gps);
    if (togli_gps) CFDictionarySetValue(altre, kCGImageMetadataShouldExcludeGPS, kCFBooleanTrue);
    int esito = jpeg(immagine, QUALITA_ESPORTA, altre, uscita);

    CFRelease(altre);
    CFRelease(tiff);
    CFRelease(exif);
    CFRelease(y);
    CFRelease(x);
    CFRelease(dritta);
    CFRelease(tutte);
    CGImageRelease(immagine);
    return esito;
  }
}

// Clone su APFS, altrimenti copia con date e attributi. COPYFILE_CLONE
// non scrive mai sopra un file che c'è (è anche COPYFILE_EXCL).
// shortcut: clonando si copia anche il blocco «Bloccato» del Finder; se un originale lo ha e la serie
// fallisce, la cartella temporanea resta. Serve chflags se capita.
int copia_file(const char *da, const char *a) {
  return copyfile(da, a, NULL, COPYFILE_CLONE) == 0 ? 0 : errno;
}
