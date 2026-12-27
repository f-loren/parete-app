// UUID del volume e segnalibri. Chiamate e opzioni restano queste: identità e segnalibri già salvati
// dalla 0.2.1 e precedenti devono valere ancora.
#import <Foundation/Foundation.h>
#include <stdlib.h>
#include <string.h>
#include "file_darwin.h"

// nil se il percorso non è UTF-8.
static NSURL *url(const char *percorso) {
  NSString *testo = [NSString stringWithUTF8String:percorso];
  return testo ? [NSURL fileURLWithPath:testo] : nil;
}

char *uuid_del_volume(const char *percorso) {
  @autoreleasepool {
    id valore = nil;
    if (![url(percorso) getResourceValue:&valore forKey:NSURLVolumeUUIDStringKey error:NULL]) return NULL;
    return [valore isKindOfClass:NSString.class] ? strdup([valore UTF8String]) : NULL;
  }
}

Uscita segnalibro_crea(const char *percorso) {
  @autoreleasepool {
    Uscita u = {NULL, 0};
    NSData *dati = [url(percorso) bookmarkDataWithOptions:0
                           includingResourceValuesForKeys:nil
                                            relativeToURL:nil
                                                    error:NULL];
    if (dati.length && (u.dati = malloc(dati.length))) {
      memcpy(u.dati, dati.bytes, dati.length);
      u.lunga = dati.length;
    }
    return u;
  }
}

char *segnalibro_risolvi(const void *dati, size_t lunga, bool *vecchio) {
  @autoreleasepool {
    BOOL invecchiato = NO;
    NSURL *u = [NSURL URLByResolvingBookmarkData:[NSData dataWithBytes:dati length:lunga]
                                         options:NSURLBookmarkResolutionWithoutUI |
                                                 NSURLBookmarkResolutionWithoutMounting
                                   relativeToURL:nil
                             bookmarkDataIsStale:&invecchiato
                                           error:NULL];
    *vecchio = invecchiato;
    return u.path ? strdup(u.path.UTF8String) : NULL;
  }
}
