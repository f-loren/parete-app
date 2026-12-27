# Foto di prova

File piccoli (64 punti) creati una volta e salvati: le prove del Mac (`app/mac_darwin_test.go`) li leggono.
Sono quadrati di colore fatti al computer, non foto di nessuno. Il profilo Adobe RGB è
`compatibleWithAdobeRGB1998.icc` del pacchetto `icc-profiles-free` (licenza zlib).

Creati su Linux con ImageMagick, exiftool e heif-enc, da questa cartella:

```sh
ICC=/usr/share/color/icc
# Coricata (orientamento 6): il quadrato rosso in alto a sinistra va in alto a destra.
convert -size 64x48 xc:'#2060c0' -fill '#d02020' -draw 'rectangle 0,0 15,15' -quality 95 orientamento-6.jpg
exiftool -q -overwrite_original -n -Orientation=6 -Make=FUJIFILM -Model=X-T5 \
  -DateTimeOriginal='2026:09:14 16:05:00' -SubSecTimeOriginal=12 \
  -GPSLatitude=0.5 -GPSLatitudeRef=N -GPSLongitude=0.5 -GPSLongitudeRef=E orientamento-6.jpg
# Due scatti della stessa raffica, nello stesso secondo.
for n in 1:05 2:50; do
  convert -size 64x48 xc:'#808080' -quality 90 raffica-${n%:*}.jpg
  exiftool -q -overwrite_original -DateTimeOriginal='2026:09:14 16:05:07' -SubSecTimeOriginal=${n#*:} raffica-${n%:*}.jpg
done
convert -size 64x48 gradient:'#203040-#e0c0a0' -depth 16 -type TrueColor -compress none rgb-16.tif
convert -size 64x48 gradient:black-white -depth 16 -colorspace Gray -type Grayscale -compress none grigio-16.tif
# Verde che in sRGB è (40, 180, 60), scritto coi numeri di Adobe RGB.
convert -size 64x48 xc:'rgb(40,180,60)' -profile $ICC/sRGB.icc -profile $ICC/compatibleWithAdobeRGB1998.icc -quality 95 adobe-rgb.jpg
# Quadrate, così il codificatore non aggiunge ritagli. La .heic è a 8 bit come quelle dell'iPhone, la .HIF
# a 10 come quelle Fujifilm (serve il pacchetto libheif-plugin-x265).
convert -size 64x64 gradient:'#306040-#f0e0d0' -depth 8 tmp.png && heif-enc -q 80 tmp.png -o chiara.heic
convert -size 64x64 gradient:'#306040-#f0e0d0' -depth 16 tmp.png && heif-enc -q 80 -b 10 tmp.png -o fujifilm.HIF && rm tmp.png
# Un RAW finto: basta l'intestazione, si prova solo che si salta.
printf 'II*\000\010\000\000\000' > DSC_0415.NEF
```
