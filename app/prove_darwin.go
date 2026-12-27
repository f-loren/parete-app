//go:build darwin && prove

// Gli aiuti in Objective-C delle prove sul Mac (i file _test.go non possono usare cgo).

package main

/*
#import <AppKit/AppKit.h>
#import <ImageIO/ImageIO.h>
#include <stdlib.h>
#include <string.h>
#include "finestra_darwin.h"

// Le proprietà EXIF, TIFF, GPS… dell'immagine, in XML.
static char *proprieta_xml(const char *percorso) {
  @autoreleasepool {
    NSURL *u = [NSURL fileURLWithPath:[NSString stringWithUTF8String:percorso]];
    CGImageSourceRef sorgente = CGImageSourceCreateWithURL((__bridge CFURLRef)u, NULL);
    if (!sorgente) return NULL;
    NSDictionary *p = CFBridgingRelease(CGImageSourceCopyPropertiesAtIndex(sorgente, 0, NULL));
    CFRelease(sorgente);
    if (!p) return NULL;
    NSData *xml = [NSPropertyListSerialization dataWithPropertyList:p format:NSPropertyListXMLFormat_v1_0
                                                            options:0 error:NULL];
    return xml ? strndup(xml.bytes, xml.length) : NULL;
  }
}

// Il delegato di Wails col nostro metodo. Wails lo crea in Run, che qui non
// parte: si crea il suo (NSApp non lo trattiene). shuttingDown: così non chiude l'app, che qui non
// gira e si bloccherebbe. Falso se Wails non ha più quel metodo.
static bool prepara_delegato(void) {
  @autoreleasepool {
    static id d;
    d = [NSClassFromString(@"AppDelegate") new];
    NSApplication.sharedApplication.delegate = d;
    if (!d) return false;
    [d setValue:@YES forKey:@"shuttingDown"];
    return sostituisci_uscita();
  }
}

static int chiedi_di_uscire(void) {
  @autoreleasepool {
    return (int)[NSApp.delegate applicationShouldTerminate:NSApp];
  }
}
*/
import "C"

import "unsafe"

func proprietaXML(percorso string) string {
	p := C.CString(percorso)
	defer C.free(unsafe.Pointer(p))
	return prendi(C.proprieta_xml(p))
}

// preparaDelegato e chiediDiUscire: applicationShouldTerminate: come lo chiama AppKit.
func preparaDelegato() bool { return bool(C.prepara_delegato()) }

func chiediDiUscire() int { return int(C.chiedi_di_uscire()) }
