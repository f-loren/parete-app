// La finestra oltre ciò che Wails lascia scegliere: semafori nella barra, rilasci dal Finder, dischi,
// JavaScript verso la pagina senza aspettare, e l'uscita che salva.
#import <AppKit/AppKit.h>
#import <WebKit/WebKit.h>
#import <objc/runtime.h>
#include <stdlib.h>
#include <string.h>
#include "finestra_darwin.h"
#include "_cgo_export.h"

static NSWindow *finestra;
static WKWebView *pagina;

// Conserva l'ordine, non aspetta, e gira anche mentre macOS aspetta dopo terminate: (nei modi comuni;
// la coda principale di GCD no, se si è già dentro un suo blocco).
static void sul_principale(dispatch_block_t blocco) {
  CFRunLoopPerformBlock(CFRunLoopGetMain(), kCFRunLoopCommonModes, blocco);
  CFRunLoopWakeUp(CFRunLoopGetMain());
}

void chiama_pagina(const char *codice) {
  @autoreleasepool {
    NSString *js = [NSString stringWithUTF8String:codice];
    if (!js) return;
    // Senza la pagina ancora pronta il messaggio si perde.
    sul_principale(^{ [pagina evaluateJavaScript:js completionHandler:nil]; });
  }
}

void fuoco_pagina(void) {
  @autoreleasepool {
    sul_principale(^{ [finestra makeFirstResponder:pagina]; });
  }
}

void rispondi_uscita(bool esci) {
  @autoreleasepool {
    sul_principale(^{ [NSApp replyToApplicationShouldTerminate:esci]; });
  }
}

// I semafori a {20, 27}: la stessa geometria di tao 0.38 (inset_traffic_lights), su cui è disegnata la
// barra della pagina.
static void semafori(void) {
  static BOOL mettendo; // spostare la barra rifà la notizia che ci ha chiamati
  if (mettendo || (finestra.styleMask & NSWindowStyleMaskFullScreen)) return;
  NSButton *chiudi = [finestra standardWindowButton:NSWindowCloseButton];
  NSButton *contrai = [finestra standardWindowButton:NSWindowMiniaturizeButton];
  NSButton *ingrandisci = [finestra standardWindowButton:NSWindowZoomButton];
  NSView *barra = chiudi.superview.superview;
  if (!barra || !contrai || !ingrandisci) return;
  // L'altezza dei pulsanti è quella della barra normale, letta la prima volta: ridimensionando, AppKit
  // li ricentra nella barra già alzata e salirebbero di 9 punti.
  static CGFloat y = -1;
  if (y < 0) y = chiudi.frame.origin.y;
  mettendo = YES;
  NSRect r = barra.frame;
  r.size.height = chiudi.frame.size.height + 27;
  r.origin.y = finestra.frame.size.height - r.size.height;
  barra.frame = r;
  CGFloat passo = contrai.frame.origin.x - chiudi.frame.origin.x;
  int i = 0;
  for (NSButton *b in @[ chiudi, contrai, ingrandisci ]) {
    [b setFrameOrigin:NSMakePoint(20 + i++ * passo, y)];
  }
  mettendo = NO;
}

// AppKit rimette a posto la barra da sé: a ogni notizia si rifà.
static void a_ogni(NSNotificationName notizia, id di_chi) {
  [NSNotificationCenter.defaultCenter addObserverForName:notizia
                                                  object:di_chi
                                                   queue:nil
                                              usingBlock:^(NSNotification *n) { semafori(); }];
}

// I file trascinati dal Finder: i percorsi vanno a Go, mai nella pagina. Sta sopra la pagina e non
// prende il mouse: i trascinamenti AppKit li dà per registrazione e geometria, non per hitTest:.
@interface Rilasci : NSView
@end

static NSArray<NSURL *> *trascinati(id<NSDraggingInfo> chi) {
  return [chi.draggingPasteboard readObjectsForClasses:@[ NSURL.class ]
                                               options:@{NSPasteboardURLReadingFileURLsOnlyKey : @YES}];
}

@implementation Rilasci
- (instancetype)initWithFrame:(NSRect)cornice {
  if ((self = [super initWithFrame:cornice])) [self registerForDraggedTypes:@[ NSPasteboardTypeFileURL ]];
  return self;
}
- (NSView *)hitTest:(NSPoint)punto {
  return nil;
}
- (BOOL)mouseDownCanMoveWindow {
  return NO;
}
- (NSDragOperation)draggingEntered:(id<NSDraggingInfo>)chi {
  if (trascinati(chi).count == 0) return NSDragOperationNone;
  goTrascina(1);
  return NSDragOperationCopy;
}
- (void)draggingExited:(id<NSDraggingInfo>)chi {
  goTrascina(0);
}
- (BOOL)performDragOperation:(id<NSDraggingInfo>)chi {
  NSArray<NSURL *> *file = trascinati(chi);
  goTrascina(0);
  if (file.count == 0) return NO;
  // Il punto nella pagina: y dall'alto.
  NSPoint p = [pagina convertPoint:chi.draggingLocation fromView:nil];
  double y = pagina.isFlipped ? p.y : pagina.bounds.size.height - p.y;
  char **percorsi = calloc(file.count, sizeof *percorsi);
  int quanti = 0;
  for (NSURL *u in file) {
    // filePathURL: il Finder può dare un riferimento (file:///.file/id=…).
    NSString *percorso = u.filePathURL.path;
    if (percorso) percorsi[quanti++] = strdup(percorso.UTF8String);
  }
  goRilascio(percorsi, quanti, p.x, y);
  while (quanti > 0) free(percorsi[--quanti]);
  free(percorsi);
  return YES;
}
@end

// «Esci» dal Dock e lo spegnimento del Mac chiamano terminate:. Il metodo di Wails sa solo dire subito
// sì o no, e un no fermerebbe lo spegnimento: davanti gli si mette il nostro, che sa dire «dopo».
static IMP di_wails;

static NSApplicationTerminateReply dovrei_uscire(id self, SEL comando, NSApplication *app) {
  switch (goDovreiUscire()) { // motore.Subito
  case 1:
    return NSTerminateLater;
  case 2:
    return NSTerminateCancel;
  default: // la pagina ha salvato: avanti con ciò che fa Wails
    return di_wails ? ((NSApplicationTerminateReply(*)(id, SEL, NSApplication *))di_wails)(self, comando, app)
                    : NSTerminateNow;
  }
}

bool sostituisci_uscita(void) {
  Class classe = NSClassFromString(@"AppDelegate"); // quella di Wails: il delegato nasce in Run
  Method m = class_getInstanceMethod(classe, @selector(applicationShouldTerminate:));
  if (!m) return false;
  IMP prima = method_setImplementation(m, (IMP)dovrei_uscire);
  if (prima != (IMP)dovrei_uscire) di_wails = prima;
  return true;
}

// Come tao, con l'evento di adesso qualunque sia (un trackpad manda anche quelli di pressione), ma solo
// se il tasto è ancora giù.
void sposta_finestra(void) {
  NSEvent *e = NSApp.currentEvent;
  if (e && (NSEvent.pressedMouseButtons & 1)) [finestra performWindowDragWithEvent:e];
}

void ingrandisci_finestra(void) {
  if (!(finestra.styleMask & NSWindowStyleMaskFullScreen)) [finestra zoom:nil];
}

bool senza_trasparenza(void) {
  return NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceTransparency;
}

void prepara_finestra(void *nativa, int larghezza, int altezza, int minima_larghezza, int minima_altezza) {
  @autoreleasepool {
    finestra = (__bridge NSWindow *)nativa;
    NSView *dentro = finestra.contentView;
    for (NSView *v in dentro.subviews) {
      if ([v isKindOfClass:WKWebView.class]) pagina = (WKWebView *)v;
    }
    // Wails crea la finestra con la barra del titolo e poi le stende sotto il contenuto: si rimettono
    // le misure chieste, e la pagina grande quanto la finestra.
    [finestra setContentSize:NSMakeSize(larghezza, altezza)];
    finestra.contentMinSize = NSMakeSize(minima_larghezza, minima_altezza);
    [finestra center];
    pagina.frame = dentro.bounds;
    // Sotto la pagina il colore dello sfondo, non il bianco di WebKit.
    finestra.opaque = YES;
    [pagina setValue:@NO forKey:@"drawsBackground"];
    pagina.underPageBackgroundColor = finestra.backgroundColor;
    // La finestra si sposta solo dalla barra della pagina (ui/js/ponte.js).
    finestra.movableByWindowBackground = NO;

    Rilasci *sopra = [[Rilasci alloc] initWithFrame:dentro.bounds];
    sopra.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    [dentro addSubview:sopra];

    semafori();
    a_ogni(NSWindowDidResizeNotification, finestra);
    a_ogni(NSWindowDidExitFullScreenNotification, finestra);
    NSButton *chiudi = [finestra standardWindowButton:NSWindowCloseButton];
    for (NSView *v in @[ chiudi.superview.superview, chiudi ]) {
      v.postsFrameChangedNotifications = YES;
      a_ogni(NSViewFrameDidChangeNotification, v);
    }

    [NSWorkspace.sharedWorkspace.notificationCenter addObserverForName:NSWorkspaceDidMountNotification
                                                                object:nil
                                                                 queue:nil
                                                            usingBlock:^(NSNotification *n) { goDisco(); }];
    [NSWorkspace.sharedWorkspace.notificationCenter
        addObserverForName:NSWorkspaceAccessibilityDisplayOptionsDidChangeNotification
                    object:nil
                     queue:nil
                usingBlock:^(NSNotification *n) { goTrasparenza(); }];
    // «Esci» dal Dock e lo spegnimento non passano dalla chiusura di Wails: l'ultimo momento è questo.
    [NSNotificationCenter.defaultCenter addObserverForName:NSApplicationWillTerminateNotification
                                                    object:nil
                                                     queue:nil
                                                usingBlock:^(NSNotification *n) { goFine(); }];
    NSApp.windowsMenu = [NSApp.mainMenu itemWithTitle:@"Finestra"].submenu;
    [finestra makeFirstResponder:pagina];
  }
}

// Con un pannello aperto Annulla, Ripeti e Seleziona tutto vanno a lui; le altre voci non fanno nulla
// alla parete dietro.
bool nel_pannello(const char *comando) {
  @autoreleasepool {
    if (!finestra.attachedSheet) return false;
    SEL azione = NULL;
    if (strcmp(comando, "annulla") == 0) azione = @selector(undo:);
    if (strcmp(comando, "ripeti") == 0) azione = @selector(redo:);
    if (strcmp(comando, "tutto") == 0) azione = @selector(selectAll:);
    if (azione) [NSApp sendAction:azione to:nil from:nil];
    return true;
  }
}

void chiudi_fogli(void) {
  @autoreleasepool {
    NSWindow *foglio = finestra.attachedSheet;
    if (foglio) [finestra endSheet:foglio];
  }
}
